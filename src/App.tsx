import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArchiveModal, CampaignStoryOverlay } from './components/CampaignModals';
import { CampView } from './components/CampView';
import { ExpeditionPrepView } from './components/ExpeditionPrepView';
import { ExpeditionView } from './components/ExpeditionView';
import { MarketView } from './components/MarketView';
import { RosterView } from './components/RosterView';
import { SettingsModal } from './components/SettingsModal';
import { WarehouseView } from './components/WarehouseView';
import {
  advanceCombatRound,
  castHeroSkill,
  setFocusEnemy,
  swapFrontHero,
  useCombatConsumable,
} from './game/combat';
import { CHAPTER_RESOURCES, getTotalUnreadStories, METAL_RESOURCES } from './game/data';
import {
  advanceAdventurerClass,
  applyElapsedTime,
  assignResidentWork,
  buybackShopEquipment,
  buryFallenAdventurer,
  buyShopConsumable,
  buyShopEquipment,
  buyVisitingMerchantOffer,
  chooseFinalEnding,
  chooseLv5Passive,
  claimAchievement,
  claimBounty,
  claimPatrol,
  closeEndingModal,
  craftConsumable,
  craftEquipment,
  createInitialState,
  dismissAdventurer,
  dismissCampaignStory,
  dismissVisitingMerchant,
  enhanceEquipment,
  ensureCampaignFields,
  equipItem,
  hireAdventurer,
  loadState,
  manualGather,
  playDiceGame,
  reforgeEquipmentAffix,
  refreshBounties,
  refreshTavern,
  resolveCampaignDecision,
  resolveNpcStoryChoice,
  reviveFallenAdventurer,
  saveState,
  sellShopEquipment,
  setPartyFront,
  settlePendingGathers,
  startPatrol,
  starUpAdventurer,
  toggleLockItem,
  togglePartyMember,
  unequipItem,
  unlockAllForDebug,
  upgradeBuilding,
  upgradeGatherTool,
  upgradeHearthRune,
  upgradeResident,
} from './game/engine';
import {
  buyCaravanOffer,
  caravanRefillLamp,
  caravanSellMaterials,
  caravanSellUnbankedEquip,
  chooseSeal,
  closeBrazier,
  closeCampNode,
  closeCaravan,
  closeChest,
  closeExpeditionEvent,
  closeGather,
  closeShrine,
  dismissExpeditionResult,
  doCampAction,
  doGatherNode,
  finishCombatDefeat,
  finishCombatVictory,
  finishExpedition,
  openChest,
  rerollSealChoices,
  resolveExpeditionEvent,
  resolveShrineChoice,
  startExpedition,
  stepToTile,
  toggleSundialMode,
  useBrazierRestAndBank,
  useMapConsumable,
} from './game/expedition';
import { applyPwaUpdate, getPwaStatus, subscribePwaStatus, type PwaStatus } from './game/pwa';
import { sound } from './game/sound';
import type { BuildingId, GameState, GatherActionId } from './game/types';

type NavTab = 'camp' | 'roster' | 'expedition' | 'market' | 'warehouse';

export function App() {
  const [state, setState] = useState<GameState>(() => {
    const loaded = loadState();
    sound.enabled = loaded.settings.soundEnabled;
    sound.haptic = loaded.settings.hapticEnabled;
    return loaded;
  });
  const [tab, setTab] = useState<NavTab>('camp');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showSettings, setShowSettings] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pwaStatus, setPwaStatus] = useState<PwaStatus>(() => getPwaStatus());
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => subscribePwaStatus(setPwaStatus), []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (state.version !== 3 || !Array.isArray(state.adventurers) || !state.campaign) {
      setState(loadState());
    }
  }, [state]);

  useEffect(() => {
    if (state.version === 3 && Array.isArray(state.adventurers) && state.campaign) {
      saveState(state);
    }
  }, [state]);

  useEffect(() => {
    let lastResourceTick = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);

      const pend = stateRef.current.pendingGathers;
      const hasReady = pend
        ? Object.values(pend).some((p) => Boolean(p && p.readyAt <= now))
        : false;
      const needIdleTick = now - lastResourceTick >= 1000;

      if (hasReady) {
        const cloned = structuredClone(stateRef.current);
        const settled = settlePendingGathers(cloned, now, true);
        let nextState = settled.state;
        if (needIdleTick) {
          lastResourceTick = now;
          nextState = applyElapsedTime(nextState, now, false).state;
        }
        stateRef.current = nextState;
        setState(nextState);
        if (settled.changed && settled.gainedText) {
          showToast(settled.gainedText);
        }
      } else if (needIdleTick) {
        lastResourceTick = now;
        setState((prev) => applyElapsedTime(prev, now, false).state);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [showToast]);

  const update = useCallback((fn: (s: GameState) => GameState) => {
    setState((prev) => fn(structuredClone(prev)));
  }, []);

  const updateWithCheck = useCallback(
    (
      fn: (s: GameState) => {
        state: GameState;
        error?: string;
        milestone?: string;
        gainedText?: string;
        hiredName?: string;
      },
      fallbackSuccess?: string,
    ) => {
      setState((prev) => {
        const res = fn(structuredClone(prev));
        if (res.error) {
          showToast(res.error);
          return prev;
        }
        const msg =
          res.milestone ??
          res.gainedText ??
          (res.hiredName ? `成功雇佣【${res.hiredName}】！` : fallbackSuccess);
        if (msg) showToast(msg);
        return res.state;
      });
    },
    [showToast],
  );

  const campaignOverlay = (
    <CampaignStoryOverlay
      state={state}
      onDismissStory={() => update((s) => dismissCampaignStory(s))}
      onChooseDecision={(sid, cid) => updateWithCheck((s) => resolveCampaignDecision(s, sid, cid))}
      onChooseEnding={(eid) => update((s) => chooseFinalEnding(s, eid))}
      onCloseEnding={() => update((s) => closeEndingModal(s))}
    />
  );

  if (state.expedition) {
    return (
      <div className="app-shell">
        {toast && <div className="toast">{toast}</div>}
        <ExpeditionView
          state={state}
          onStepTile={(x, y) => update((s) => stepToTile(s, x, y))}
          onChooseSeal={(sid) => update((s) => chooseSeal(s, sid))}
          onRerollSeal={() => update((s) => rerollSealChoices(s))}
          onResolveEvent={(optIdx) => update((s) => resolveExpeditionEvent(s, optIdx))}
          onCloseEvent={() => update((s) => closeExpeditionEvent(s))}
          onResolveShrine={(ch) => update((s) => resolveShrineChoice(s, ch))}
          onCloseShrine={() => update((s) => closeShrine(s))}
          onCastSkill={(aid) => update((s) => castHeroSkill(s, aid))}
          onAdvanceRound={(autoCast) => update((s) => advanceCombatRound(s, autoCast))}
          onSwapFront={(aid) => update((s) => swapFrontHero(s, aid))}
          onFocusEnemy={(uid) => update((s) => setFocusEnemy(s, uid))}
          onUseCombatConsumable={(cid) => update((s) => useCombatConsumable(s, cid))}
          onFinishVictory={() => update((s) => finishCombatVictory(s))}
          onFinishDefeat={() => update((s) => finishCombatDefeat(s))}
          onToggleAuto={() =>
            update((s) => ({
              ...s,
              settings: { ...s.settings, autoCombat: !s.settings.autoCombat },
            }))
          }
          onCycleSpeed={() =>
            update((s) => {
              const next: 1 | 2 | 3 =
                s.settings.combatSpeed === 1 ? 2 : s.settings.combatSpeed === 2 ? 3 : 1;
              return { ...s, settings: { ...s.settings, combatSpeed: next } };
            })
          }
          onOpenChest={(force) => update((s) => openChest(s, force))}
          onCloseChest={() => update((s) => closeChest(s))}
          onBrazierBank={() => update((s) => useBrazierRestAndBank(s))}
          onCloseBrazier={() => update((s) => closeBrazier(s))}
          onGather={(deep) => update((s) => doGatherNode(s, deep))}
          onCloseGather={() => update((s) => closeGather(s))}
          onCampAction={(action, modId) => update((s) => doCampAction(s, action, modId))}
          onCloseCamp={() => update((s) => closeCampNode(s))}
          onBuyCaravan={(oid) => update((s) => buyCaravanOffer(s, oid))}
          onCaravanRefill={() => update((s) => caravanRefillLamp(s))}
          onCaravanSellMats={() => update((s) => caravanSellMaterials(s))}
          onCaravanSellEquip={(uid) => update((s) => caravanSellUnbankedEquip(s, uid))}
          onCloseCaravan={() => update((s) => closeCaravan(s))}
          onUseMapConsumable={(cid) => update((s) => useMapConsumable(s, cid))}
          onToggleSundial={() => update((s) => toggleSundialMode(s))}
          onRetreat={(safe) => update((s) => finishExpedition(s, safe ? 'retreat_safe' : 'retreat_forced'))}
          onDismissResult={() => {
            const wasDarkDeath = state.expedition?.resultBanner?.status === 'dark_death';
            update((s) => dismissExpeditionResult(s));
            setTab(wasDarkDeath ? 'expedition' : 'camp');
          }}
        />
        {campaignOverlay}
      </div>
    );
  }

  const claimableBounties = (state.bounties ?? []).filter((b) => !b.claimed && b.progress >= b.target).length;
  const navTabs: { id: NavTab; icon: string; label: string; badge?: boolean }[] = [
    { id: 'camp', icon: '🔥', label: '炉火' },
  ];
  if (state.unlocks.roster) {
    navTabs.push({ id: 'roster', icon: '🏠', label: '居民', badge: getTotalUnreadStories(state) > 0 });
  }
  if (state.unlocks.wellhead) {
    navTabs.push({
      id: 'expedition',
      icon: '🕳',
      label: '深井',
      badge:
        state.adventurers.length < 3 ||
        state.runsCompleted === 0 ||
        claimableBounties > 0 ||
        (state.fallenAdventurers?.length ?? 0) > 0,
    });
  }
  if (state.unlocks.market) {
    navTabs.push({ id: 'market', icon: '⚖', label: '集市', badge: state.runsCompleted === 1 });
  }
  if (state.unlocks.workshop) navTabs.push({ id: 'warehouse', icon: '⚒', label: '工坊' });

  const activeTab: NavTab = navTabs.some((t) => t.id === tab) ? tab : 'camp';

  return (
    <div className="app-shell">
      {toast && <div className="toast">{toast}</div>}
      {pwaStatus.updateAvailable && (
        <div
          style={{
            background: 'var(--good)',
            color: '#fff',
            padding: '7px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            fontSize: 12,
          }}
        >
          <span>✨ 炉城已发布新版本（刷新后生效，存档保留）</span>
          <button
            className="btn btn-sm"
            style={{ background: '#fff', color: 'var(--good)', border: 'none', padding: '4px 10px' }}
            onClick={applyPwaUpdate}
          >
            立即更新
          </button>
        </div>
      )}

      <header className="top-bar">
        <div className="top-bar-row">
          <div className="res-chips">
            <span className="res-chip">
              <span className="lbl">木</span>
              <span className="val">{Math.floor(state.resources.wood)}</span>
            </span>
            {state.unlocks.ration && (
              <span className={`res-chip ${state.unlocks.wellhead && state.resources.ration < 12 ? 'warn' : ''}`}>
                <span className="lbl">口粮</span>
                <span className="val">{Math.floor(state.resources.ration)}</span>
              </span>
            )}
            {state.unlocks.crystal && (
              <span className="res-chip crystal">
                <span className="lbl">炉晶</span>
                <span className="val">{Math.floor(state.resources.crystal)}</span>
              </span>
            )}
            {state.unlocks.silver && (
              <span className="res-chip silver">
                <span className="lbl">库银</span>
                <span className="val">{Math.floor(state.resources.silver)}</span>
              </span>
            )}
          </div>
          <div className="row" style={{ gap: 6 }}>
            {state.unlocks.wellhead && (
              <button className="icon-btn" onClick={() => setShowArchive(true)}>
                📜 纪事
                {(state.achievements?.unlocked ?? []).some(
                  (id) => !(state.achievements?.claimed ?? []).includes(id),
                ) && <span className="tab-dot" style={{ marginLeft: 2 }} />}
              </button>
            )}
            <button className="icon-btn" onClick={() => setShowSettings(true)}>
              ⚙
            </button>
          </div>
        </div>
        {state.unlocks.iron && (
          <div className="top-bar-row" style={{ marginTop: 4, paddingLeft: 4 }}>
            <div className="res-chips" style={{ gap: 8 }}>
              {METAL_RESOURCES.filter((r) => r.chapter <= (state.campaign?.highestChapterUnlocked ?? 1)).map((r) => (
                <span key={r.key} className="res-chip" style={{ fontSize: 12 }}>
                  <span className="lbl" style={{ color: r.color }}>
                    {r.icon}
                    {r.short}
                  </span>
                  <span className="val" style={{ color: r.color }}>
                    {Math.floor(state.resources[r.key] ?? 0)}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </header>

      <main className="main-content">
        {activeTab === 'camp' && (
          <CampView
            state={state}
            nowMs={nowMs}
            onManualGather={(act: GatherActionId) => updateWithCheck((s) => manualGather(s, act))}
            onUpgradeBuilding={(bid: BuildingId) =>
              updateWithCheck((s) => upgradeBuilding(s, bid), '建造完成')
            }
            onUpgradeRune={(rid) => updateWithCheck((s) => upgradeHearthRune(s, rid), '火脉符文已点亮！')}
            onBuyMerchant={(oid) => updateWithCheck((s) => buyVisitingMerchantOffer(s, oid), '交易成功！')}
            onDismissMerchant={() => update((s) => dismissVisitingMerchant(s))}
          />
        )}

        {activeTab === 'roster' && (
          <RosterView
            state={state}
            onAssignWork={(rid, bid) => updateWithCheck((s) => assignResidentWork(s, rid, bid))}
            onUpgradeResident={(rid) => updateWithCheck((s) => upgradeResident(s, rid), '居民培养完成！')}
            onResolveStory={(storyId, choiceIndex) => {
              let out: { reply?: string; rewardText?: string } = {};
              setState((prev) => {
                const res = resolveNpcStoryChoice(structuredClone(prev), storyId, choiceIndex);
                out = { reply: res.reply, rewardText: res.rewardText };
                return res.state;
              });
              return out;
            }}
          />
        )}

        {activeTab === 'expedition' && (
          <ExpeditionPrepView
            state={state}
            nowMs={nowMs}
            onLaunch={(chapterId, mode, contractId, carried, depth) =>
              updateWithCheck((s) => startExpedition(s, chapterId, mode, contractId, carried, depth))
            }
            onHire={(candUid, tier) => updateWithCheck((s) => hireAdventurer(s, candUid, tier))}
            onRefreshTavern={() => updateWithCheck((s) => refreshTavern(s), '酒馆已换新一批冒险家')}
            onStarUp={(aid) => updateWithCheck((s) => starUpAdventurer(s, aid))}
            onDismiss={(aid) => updateWithCheck((s) => dismissAdventurer(s, aid))}
            onToggleParty={(aid) => updateWithCheck((s) => togglePartyMember(s, aid))}
            onSetFront={(aid) => update((s) => setPartyFront(s, aid))}
            onEquip={(aid, uid) => update((s) => equipItem(s, aid, uid))}
            onUnequip={(uid) => update((s) => unequipItem(s, uid))}
            onChooseLv5={(aid, cid) => update((s) => chooseLv5Passive(s, aid, cid))}
            onAdvance={(aid, branchId) => update((s) => advanceAdventurerClass(s, aid, branchId))}
            onClaimBounty={(uid) => updateWithCheck((s) => claimBounty(s, uid))}
            onRefreshBounties={() => updateWithCheck((s) => refreshBounties(s), '悬赏板已刷新')}
            onReviveFallen={(aid) => updateWithCheck((s) => reviveFallenAdventurer(s, aid), '炉火唤魂成功！')}
            onBuryFallen={(aid) => updateWithCheck((s) => buryFallenAdventurer(s, aid), '已安葬并收回遗物')}
            onStartPatrol={(rid, aids) => updateWithCheck((s) => startPatrol(s, rid, aids))}
            onClaimPatrol={(pid) => updateWithCheck((s) => claimPatrol(s, pid))}
          />
        )}

        {activeTab === 'market' && (
          <MarketView
            state={state}
            onBuyEquipment={(id, to) =>
              updateWithCheck((s) => buyShopEquipment(s, id, to), '购置成功！')
            }
            onBuyConsumable={(cid) =>
              updateWithCheck((s) => buyShopConsumable(s, cid), '补给已入库')
            }
            onSellEquipment={(uid) =>
              updateWithCheck((s) => sellShopEquipment(s, uid), '已售出（可原价回购）')
            }
            onBuyback={(idx) =>
              updateWithCheck((s) => buybackShopEquipment(s, idx), '已原价回购')
            }
            onToggleLock={(uid) => update((s) => toggleLockItem(s, uid))}
            onPlayDice={(bet) => {
              const res = playDiceGame(structuredClone(stateRef.current), bet);
              if (res.error) {
                showToast(res.error);
                return {};
              }
              stateRef.current = res.state;
              setState(res.state);
              return { dice: res.dice, resultText: res.resultText, won: res.won };
            }}
          />
        )}

        {activeTab === 'warehouse' && (
          <WarehouseView
            state={state}
            onEnhance={(uid) => updateWithCheck((s) => enhanceEquipment(s, uid), '强化成功！')}
            onReforge={(uid) => updateWithCheck((s) => reforgeEquipmentAffix(s, uid), '重铸完成！')}
            onCraft={(id) => updateWithCheck((s) => craftEquipment(s, id), '打造完成！')}
            onCraftConsumable={(cid) => updateWithCheck((s) => craftConsumable(s, cid), '补给炼制完成！')}
            onToggleLock={(uid) => update((s) => toggleLockItem(s, uid))}
            onUpgradeBuilding={(bid) => updateWithCheck((s) => upgradeBuilding(s, bid), '工坊扩建完成！')}
            onUpgradeTool={(tid) => updateWithCheck((s) => upgradeGatherTool(s, tid), '采具升级完成！')}
          />
        )}
      </main>

      {navTabs.length > 1 && (
        <nav
          className="bottom-nav"
          style={{ gridTemplateColumns: `repeat(${navTabs.length}, 1fr)` }}
        >
          {navTabs.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
              {item.badge && <span className="nav-badge" />}
            </button>
          ))}
        </nav>
      )}

      {campaignOverlay}
      {showArchive && (
        <ArchiveModal
          state={state}
          onClose={() => setShowArchive(false)}
          onClaimAchievement={(aid) => updateWithCheck((s) => claimAchievement(s, aid))}
        />
      )}

      {state.lastOfflineReport && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="section-title" style={{ color: 'var(--ember-bright)' }}>
              📜 栖火城 · 离线炉账
            </div>
            <p className="small muted">
              离开 {state.lastOfflineReport.elapsedMinutes} 分钟期间挂机收获：
            </p>
            <div className="card card-warm row-wrap">
              <span className="pill pill-good">
                口粮 {(state.lastOfflineReport.gains.ration ?? 0) >= 0 ? '+' : ''}
                {state.lastOfflineReport.gains.ration ?? 0}
              </span>
              <span className="pill">木料 +{state.lastOfflineReport.gains.wood ?? 0}</span>
              <span className="pill">铁料 +{state.lastOfflineReport.gains.iron ?? 0}</span>
              {CHAPTER_RESOURCES.map((r) => {
                const g = state.lastOfflineReport?.gains[r.key] ?? 0;
                if (g <= 0) return null;
                return (
                  <span key={r.key} className="pill" style={{ borderColor: r.color, color: r.color }}>
                    {r.icon}
                    {r.name} +{g}
                  </span>
                );
              })}
            </div>
            {state.lastOfflineReport.healedNames.length > 0 && (
              <div className="small" style={{ color: 'var(--good-bright)', marginBottom: 10 }}>
                伤员已康复：{state.lastOfflineReport.healedNames.join('、')}
              </div>
            )}
            <button
              className="btn btn-primary btn-block"
              onClick={() => update((s) => ({ ...s, lastOfflineReport: null }))}
            >
              收好账页
            </button>
          </div>
        </div>
      )}

      {showSettings && (
        <SettingsModal
          state={state}
          onClose={() => setShowSettings(false)}
          onUpdateSettings={(patch) => {
            update((s) => {
              const next = { ...s.settings, ...patch };
              sound.enabled = next.soundEnabled;
              sound.haptic = next.hapticEnabled;
              return { ...s, settings: next };
            });
          }}
          onReset={() => {
            const fresh = createInitialState();
            setState(fresh);
            setShowSettings(false);
            setTab('camp');
            showToast('已重置存档，回到熄灭的炉台');
          }}
          onImportSave={(json) => {
            try {
              const parsed = JSON.parse(json) as GameState;
              if (parsed.version !== 3 || !Array.isArray(parsed.adventurers)) {
                showToast('存档格式无效');
                return;
              }
              ensureCampaignFields(parsed);
              setState(parsed);
              showToast('存档导入成功！');
            } catch {
              showToast('JSON 解析失败');
            }
          }}
          onDebugAction={(act) => {
            if (act === 'resources') {
              update((s) => {
                const highCh = s.campaign?.highestChapterUnlocked ?? 1;
                return {
                  ...s,
                  resources: {
                    ...s.resources,
                    ration: s.resources.ration + 200,
                    wood: s.resources.wood + 200,
                    iron: s.resources.iron + 150,
                    crystal: s.resources.crystal + 5,
                    silver: s.resources.silver + 200,
                    copper: (s.resources.copper ?? 0) + (highCh >= 2 ? 60 : 0),
                    steel: (s.resources.steel ?? 0) + (highCh >= 3 ? 60 : 0),
                    amber: (s.resources.amber ?? 0) + (highCh >= 4 ? 60 : 0),
                    obsidian: (s.resources.obsidian ?? 0) + (highCh >= 5 ? 60 : 0),
                    starshard: (s.resources.starshard ?? 0) + (highCh >= 6 ? 60 : 0),
                  },
                };
              });
              showToast('已注入调试物资（含已解锁章节基础资源）');
            } else if (act === 'heal') {
              update((s) => ({
                ...s,
                adventurers: s.adventurers.map((a) => ({ ...a, injuredUntil: 0 })),
              }));
              showToast('全体冒险家伤势已恢复');
            } else if (act === 'offline4h') {
              update((s) => {
                s.lastTickAt -= 4 * 3600 * 1000;
                return applyElapsedTime(s, Date.now(), true).state;
              });
              setShowSettings(false);
            } else if (act === 'unlock_market') {
              update((s) => unlockAllForDebug(s));
              setShowSettings(false);
              showToast('已跳过引导，雇佣 3 名初始冒险家');
            } else if (act === 'unlock_chapters') {
              update((s) => {
                const next = unlockAllForDebug(s);
                next.campaign.highestChapterUnlocked = 6;
                next.campaign.clearedChapters = ['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6'];
                next.ch1Cleared = true;
                next.resources.crystal += 12;
                next.resources.silver += 500;
                next.resources.ration += 300;
                next.resources.wood += 400;
                next.resources.iron += 300;
                next.resources.copper = (next.resources.copper ?? 0) + 50;
                next.resources.steel = (next.resources.steel ?? 0) + 50;
                next.resources.amber = (next.resources.amber ?? 0) + 50;
                next.resources.obsidian = (next.resources.obsidian ?? 0) + 50;
                next.resources.starshard = (next.resources.starshard ?? 0) + 50;
                return next;
              });
              setShowSettings(false);
              showToast('已解锁全部 6 章、无尽井深与章节基础资源！');
            }
          }}
        />
      )}
    </div>
  );
}
