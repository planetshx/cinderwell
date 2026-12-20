export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PwaStatus {
  supported: boolean;
  secureContext: boolean;
  isProd: boolean;
  isOnline: boolean;
  isStandalone: boolean;
  isIos: boolean;
  offlineReady: boolean;
  updateAvailable: boolean;
  canInstall: boolean;
  checkingUpdate: boolean;
  lastCheckMessage: string | null;
}

type Listener = (status: PwaStatus) => void;

const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
const isIosDevice =
  /iPhone|iPad|iPod/i.test(ua) ||
  (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return Boolean(window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone);
}

let status: PwaStatus = {
  supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
  secureContext: typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false,
  isProd: import.meta.env.PROD,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isStandalone: detectStandalone(),
  isIos: isIosDevice,
  offlineReady: false,
  updateAvailable: false,
  canInstall: false,
  checkingUpdate: false,
  lastCheckMessage: null,
};

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
let swRegistration: ServiceWorkerRegistration | null = null;
let initialized = false;
let refreshingOnController = false;

const listeners = new Set<Listener>();

function emit(patch: Partial<PwaStatus>): void {
  status = { ...status, ...patch };
  for (const fn of listeners) fn(status);
}

export function getPwaStatus(): PwaStatus {
  return status;
}

export function subscribePwaStatus(fn: Listener): () => void {
  listeners.add(fn);
  fn(status);
  return () => {
    listeners.delete(fn);
  };
}

export function initPwa(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('online', () => emit({ isOnline: true }));
  window.addEventListener('offline', () => emit({ isOnline: false }));

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e as BeforeInstallPromptEvent;
    emit({ canInstall: true });
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    emit({ canInstall: false, isStandalone: true });
  });

  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext) {
    return;
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshingOnController) {
      window.location.reload();
    } else {
      emit({ offlineReady: true });
    }
  });

  const swUrl = new URL('./sw.js', window.location.href).href;
  navigator.serviceWorker
    .register(swUrl)
    .then((reg) => {
      swRegistration = reg;

      if (reg.active && navigator.serviceWorker.controller) {
        emit({ offlineReady: true });
      }
      if (reg.waiting) {
        emit({ offlineReady: true, updateAvailable: true });
      }

      const trackInstalling = (worker: ServiceWorker | null) => {
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed') {
            if (navigator.serviceWorker.controller) {
              emit({ offlineReady: true, updateAvailable: true, lastCheckMessage: '发现新版本，点击即可刷新更新' });
            } else {
              emit({ offlineReady: true, lastCheckMessage: '离线资源已缓存完成，断网也可游玩' });
            }
          } else if (worker.state === 'activated') {
            emit({ offlineReady: true });
          }
        });
      };

      trackInstalling(reg.installing);
      reg.addEventListener('updatefound', () => {
        trackInstalling(reg.installing);
      });

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine && swRegistration) {
          swRegistration.update().catch(() => {});
        }
      });
    })
    .catch(() => {
      emit({ offlineReady: false });
    });
}

export async function promptInstallPwa(): Promise<boolean> {
  if (!deferredInstallPrompt) return false;
  await deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  if (choice.outcome === 'accepted') {
    deferredInstallPrompt = null;
    emit({ canInstall: false });
    return true;
  }
  return false;
}

export function applyPwaUpdate(): void {
  if (swRegistration?.waiting) {
    refreshingOnController = true;
    swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    setTimeout(() => {
      window.location.reload();
    }, 1200);
  } else {
    window.location.reload();
  }
}

export async function checkForPwaUpdate(): Promise<void> {
  if (!swRegistration) {
    emit({ lastCheckMessage: import.meta.env.PROD ? '当前环境未启用离线服务（需 HTTPS 访问）' : '开发预览模式会自动实时同步更新' });
    return;
  }
  if (!navigator.onLine) {
    emit({ lastCheckMessage: '当前处于离线状态，联网后可检查更新' });
    return;
  }
  emit({ checkingUpdate: true, lastCheckMessage: '正在检查更新…' });
  try {
    await swRegistration.update();
    if (swRegistration.waiting) {
      emit({ checkingUpdate: false, updateAvailable: true, lastCheckMessage: '发现新版本！点击下方按钮立即升级' });
    } else if (swRegistration.installing) {
      emit({ checkingUpdate: false, lastCheckMessage: '正在后台下载新版本资源…' });
    } else {
      emit({ checkingUpdate: false, lastCheckMessage: '当前已是最新版本（离线缓存已同步）' });
    }
  } catch {
    emit({ checkingUpdate: false, lastCheckMessage: '检查更新失败，请确认网络畅通' });
  }
}
