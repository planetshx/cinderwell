import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  applyPwaUpdate,
  checkForPwaUpdate,
  getPwaStatus,
  promptInstallPwa,
  subscribePwaStatus,
  type PwaStatus,
} from '../game/pwa';
import type { GameState } from '../game/types';

interface Props {
  state: GameState;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<GameState['settings']>) => void;
  onReset: () => void;
  onImportSave: (json: string) => void;
  onDebugAction: (action: 'resources' | 'heal' | 'offline4h' | 'unlock_market' | 'unlock_chapters') => void;
}

export const SettingsModal: React.FC<Props> = ({
  state,
  onClose,
  onUpdateSettings,
  onReset,
  onImportSave,
  onDebugAction,
}) => {
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [pwa, setPwa] = useState<PwaStatus>(() => getPwaStatus());
  const [showSaveBox, setShowSaveBox] = useState(false);
  const [saveText, setSaveText] = useState('');
  const [showDebug, setShowDebug] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => subscribePwaStatus(setPwa), []);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    fetch('/api/lan-info')
      .then((r) => (r.ok ? r.json() : null))
      .then(async (data: { urls?: string[] } | null) => {
        if (data?.urls && data.urls.length > 0) {
          setLanUrls(data.urls);
          const url = await QRCode.toDataURL(data.urls[0], {
            width: 176,
            margin: 1,
            color: { dark: '#141516', light: '#efe3c8' },
          });
          setQrDataUrl(url);
        }
      })
      .catch(() => {});
  }, []);

  const handleExport = () => {
    setSaveText(JSON.stringify(state));
    setShowSaveBox(true);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="section-title">
          <span>设置与连接</span>
          <button className="btn btn-sm btn-ghost" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="card">
          <div className="row" style={{ marginBottom: 8 }}>
            <span>音效反馈</span>
            <button
              className={`btn btn-sm ${state.settings.soundEnabled ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => onUpdateSettings({ soundEnabled: !state.settings.soundEnabled })}
            >
              {state.settings.soundEnabled ? '已开启' : '已静音'}
            </button>
          </div>
          <div className="row">
            <span>轻触震动</span>
            <button
              className={`btn btn-sm ${state.settings.hapticEnabled ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => onUpdateSettings({ hapticEnabled: !state.settings.hapticEnabled })}
            >
              {state.settings.hapticEnabled ? '已开启' : '已关闭'}
            </button>
          </div>
        </div>

        <div className="card card-warm">
          <div className="row" style={{ marginBottom: 6 }}>
            <strong style={{ color: 'var(--ember-bright)' }}>📲 离线游玩与桌面安装</strong>
            <span className={`pill ${pwa.offlineReady ? 'pill-good' : 'pill-ember'}`}>
              {pwa.offlineReady
                ? pwa.isOnline
                  ? '✅ 离线已就绪'
                  : '✈ 离线运行中'
                : pwa.isProd
                  ? pwa.secureContext
                    ? '⏳ 缓存准备中'
                    : '⚠ 需 HTTPS 打开'
                  : '🛠 开发预览模式'}
            </span>
          </div>
          <div className="small muted" style={{ marginBottom: 8, lineHeight: 1.5 }}>
            {pwa.offlineReady
              ? '全部代码与立绘已缓存到本机，断网或飞行模式也可直接畅玩；联网打开时自动检测更新，存档保留。'
              : !pwa.isProd
                ? '当前为本地开发热更新模式；发布到 HTTPS 站点后打开一次即可离线游玩。'
                : !pwa.secureContext
                  ? '离线缓存需要通过 HTTPS 网址（或本机 localhost）访问才能启用。'
                  : '正在后台缓存游戏与立绘资源，稍等片刻后即可断网离线游玩。'}
          </div>
          {!pwa.isStandalone && (
            <div style={{ marginBottom: 8 }}>
              {pwa.canInstall ? (
                <button
                  className="btn btn-primary btn-sm btn-block"
                  onClick={() => {
                    void promptInstallPwa();
                  }}
                >
                  📲 安装到手机/电脑桌面
                </button>
              ) : (
                <div className="small" style={{ color: 'var(--text)', background: 'var(--surface-2)', padding: '7px 9px', borderRadius: 8 }}>
                  {pwa.isIos
                    ? 'iPhone 安装：点浏览器底部「分享」按钮 → 选择「添加到主屏幕」即可像 App 一样离线秒开。'
                    : '手机安装：点浏览器右上角菜单（⋮）→ 选择「添加到主屏幕 / 安装应用」即可像 App 一样离线秒开。'}
                </div>
              )}
            </div>
          )}
          <div className="row" style={{ gap: 6 }}>
            {pwa.updateAvailable ? (
              <button className="btn btn-good btn-sm" style={{ flex: 1 }} onClick={applyPwaUpdate}>
                ✨ 立即应用新版本
              </button>
            ) : (
              <button
                className="btn btn-ghost btn-sm"
                style={{ flex: 1 }}
                disabled={pwa.checkingUpdate}
                onClick={() => {
                  void checkForPwaUpdate();
                }}
              >
                {pwa.checkingUpdate ? '检查中…' : '🔄 检查游戏更新'}
              </button>
            )}
          </div>
          {pwa.lastCheckMessage && (
            <div className="small muted" style={{ marginTop: 6 }}>
              {pwa.lastCheckMessage}
            </div>
          )}
        </div>

        {lanUrls.length > 0 && (
          <div className="card card-warm" style={{ textAlign: 'center' }}>
            <div style={{ fontWeight: 600, marginBottom: 6, color: 'var(--ember-bright)' }}>
              手机扫码局域网直连（同 Wi-Fi 实时同步）
            </div>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="LAN QR"
                style={{ width: 156, height: 156, borderRadius: 8, margin: '6px auto', display: 'block' }}
              />
            )}
            <div className="small" style={{ wordBreak: 'break-all', color: 'var(--text-bright)' }}>
              {lanUrls[0]}
            </div>
            <div className="muted small" style={{ marginTop: 4 }}>
              电脑改完代码保存后，手机端会自动热更新且保留存档
            </div>
          </div>
        )}

        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: 8 }}>本地存档备份</div>
          <div className="row">
            <button className="btn btn-sm btn-ghost" style={{ flex: 1 }} onClick={handleExport}>
              导出存档文本
            </button>
            <button
              className="btn btn-sm btn-ghost"
              style={{ flex: 1 }}
              onClick={() => {
                setSaveText('');
                setShowSaveBox(true);
              }}
            >
              导入存档
            </button>
          </div>
          {showSaveBox && (
            <div style={{ marginTop: 8 }}>
              <textarea
                value={saveText}
                onChange={(e) => setSaveText(e.target.value)}
                rows={4}
                placeholder="粘贴 JSON 存档字符串..."
                style={{
                  width: '100%',
                  background: 'var(--surface-2)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  padding: 8,
                  fontSize: 12,
                }}
              />
              <div className="row" style={{ marginTop: 6 }}>
                <button
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    onImportSave(saveText);
                    setShowSaveBox(false);
                  }}
                >
                  应用导入
                </button>
                <button className="btn btn-sm btn-ghost" onClick={() => setShowSaveBox(false)}>
                  收起
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <div className="row">
            <span className="muted">掌炉人调试工具（快速测平衡）</span>
            <button className="btn btn-sm btn-ghost" onClick={() => setShowDebug(!showDebug)}>
              {showDebug ? '收起' : '展开'}
            </button>
          </div>
          {showDebug && (
            <div className="row-wrap" style={{ marginTop: 10 }}>
              <button className="btn btn-sm btn-ghost" onClick={() => onDebugAction('resources')}>
                +100 全资源
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => onDebugAction('offline4h')}>
                模拟离线 4h
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => onDebugAction('heal')}>
                立即治愈伤员
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => onDebugAction('unlock_market')}>
                跳过引导全解锁
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => onDebugAction('unlock_chapters')}>
                解锁全 6 章体验
              </button>
            </div>
          )}
        </div>

        <div style={{ marginTop: 10 }}>
          {!confirmReset ? (
            <button className="btn btn-danger btn-block btn-sm" onClick={() => setConfirmReset(true)}>
              重置存档重新开局
            </button>
          ) : (
            <div className="row">
              <button className="btn btn-danger btn-sm" style={{ flex: 1 }} onClick={onReset}>
                确认清空存档
              </button>
              <button className="btn btn-ghost btn-sm" style={{ flex: 1 }} onClick={() => setConfirmReset(false)}>
                取消
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
