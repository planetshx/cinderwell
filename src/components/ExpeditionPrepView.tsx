import React, { useState } from 'react';
import {
  CAMPAIGN_CHAPTERS,
  CHAPTER_MAP,
  CLASSES,
  CONSUMABLE_LIST,
  CONTRACTS_LIST,
  EQUIPMENT_MAP,
  EXP_TABLE,
  formatResourceCost,
  getActiveSetsForItems,
  getActiveTeamSynergies,
  getAdvancementDef,
  getAdventurerStats,
  getEquipGrade,
  getMaxAdventurers,
  getSlotName,
  getStarDef,
  getStarLabel,
  hasResourceCost,
  METAL_RESOURCES,
  PATROL_ROUTE_MAP,
  PATROL_ROUTES,
  RECRUIT_COSTS,
} from '../game/data';
import { isAdventurerOnPatrol } from '../game/engine';
import { getExpeditionRationCost } from '../game/expedition';
import type { Adventurer, EquipmentSlot, GameState, ResourceCost } from '../game/types';
import { Portrait } from './Portrait';

interface Props {
  state: GameState;
  nowMs: number;
  onLaunch: (
    chapterId: string,
    mode: 'story' | 'explore',
    contractId: string | null,
    carried: Record<string, number>,
    endlessDepth?: number,
  ) => void;
  onHire: (candidateUid: string, tier: 'standard' | 'elite') => void;
  onRefreshTavern: () => void;
  onStarUp: (advId: string) => void;
  onDismiss: (advId: string) => void;
  onToggleParty: (advId: string) => void;
  onSetFront: (advId: string) => void;
  onEquip: (advId: string, uid: string) => void;
  onUnequip: (uid: string) => void;
  onChooseLv5: (advId: string, choiceId: string) => void;
  onAdvance: (advId: string, branchId?: string) => void;
  onClaimBounty: (uid: string) => void;
  onRefreshBounties: () => void;
  onReviveFallen: (advId: string) => void;
  onBuryFallen: (advId: string) => void;
  onStartPatrol: (routeId: string, advIds: string[]) => void;
  onClaimPatrol: (patrolId: string) => void;
}

export const ExpeditionPrepView: React.FC<Props> = ({
  state,
  nowMs,
  onLaunch,
  onHire,
  onRefreshTavern,
  onStarUp,
  onDismiss,
  onToggleParty,
  onSetFront,
  onEquip,
  onUnequip,
  onChooseLv5,
  onAdvance,
  onClaimBounty,
  onRefreshBounties,
  onReviveFallen,
  onBuryFallen,
  onStartPatrol,
  onClaimPatrol,
}) => {
  const fallenList = state.fallenAdventurers ?? [];
  const [hubTab, setHubTab] = useState<'launch' | 'squad' | 'tavern' | 'bounty' | 'memorial'>(
    fallenList.length > 0 && state.adventurers.length < 3
      ? 'memorial'
      : state.adventurers.length < 3
        ? 'tavern'
        : 'launch',
  );
  const [confirmBuryId, setConfirmBuryId] = useState<string | null>(null);
  const [patrolRouteId, setPatrolRouteId] = useState<string>(() => {
    const high = Math.min(6, state.campaign?.highestChapterUnlocked ?? 1);
    return `patrol_ch${high}`;
  });
  const [patrolPickIds, setPatrolPickIds] = useState<string[]>([]);
  const [chapterId, setChapterId] = useState<string>(() => {
    const highest = Math.min(6, state.campaign?.highestChapterUnlocked ?? 1);
    return `ch${highest}`;
  });
  const [endlessDepth, setEndlessDepth] = useState<number>(() => (state.campaign?.bestEndlessDepth ?? 0) + 1);
  const [mode, setMode] = useState<'story' | 'explore'>('story');
  const [contractId, setContractId] = useState<string | null>(null);
  const [selectedAdvId, setSelectedAdvId] = useState<string | null>(null);
  const [equipSlotModal, setEquipSlotModal] = useState<EquipmentSlot | null>(null);
  const [confirmDismissId, setConfirmDismissId] = useState<string | null>(null);

  const [carried, setCarried] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const c of CONSUMABLE_LIST) {
      const have = state.consumables[c.id] ?? 0;
      if (have > 0) init[c.id] = Math.min(have, 1);
    }
    return init;
  });

  const maxAdv = getMaxAdventurers(state.buildings.wellhead);
  const rationCost = getExpeditionRationCost(chapterId, mode, contractId);
  const party = state.partyIds
    .map((id) => state.adventurers.find((a) => a.id === id))
    .filter((a): a is Adventurer => Boolean(a));
  const injured = party.filter((a) => a.injuredUntil > nowMs);
  const canStart = party.length === 3 && injured.length === 0 && state.resources.ration >= rationCost;
  const selectedAdv = state.adventurers.find((a) => a.id === selectedAdvId) ?? null;
  const claimableBounties = (state.bounties ?? []).filter((b) => !b.claimed && b.progress >= b.target).length;
  const selectedCh = CHAPTER_MAP[chapterId];
  const unlockedEndless = (state.campaign?.clearedChapters ?? []).includes('ch6');

  const adjustCarry = (cid: string, delta: number, maxCarry: number) => {
    const have = state.consumables[cid] ?? 0;
    const curr = carried[cid] ?? 0;
    const next = Math.max(0, Math.min(have, maxCarry, curr + delta));
    setCarried({ ...carried, [cid]: next });
  };

  return (
    <div>
      <div className="subtabs">
        <button className={`subtab ${hubTab === 'launch' ? 'active' : ''}`} onClick={() => setHubTab('launch')}>
          🕳 出发
        </button>
        <button className={`subtab ${hubTab === 'squad' ? 'active' : ''}`} onClick={() => setHubTab('squad')}>
          ⚔ 队伍({state.adventurers.length})
        </button>
        <button className={`subtab ${hubTab === 'tavern' ? 'active' : ''}`} onClick={() => setHubTab('tavern')}>
          🍺 酒馆
          {state.adventurers.length < 3 && <span className="tab-dot" />}
        </button>
        <button className={`subtab ${hubTab === 'bounty' ? 'active' : ''}`} onClick={() => setHubTab('bounty')}>
          📋 悬赏
          {claimableBounties > 0 && <span className="tab-dot" />}
        </button>
        {fallenList.length > 0 && (
          <button
            className={`subtab ${hubTab === 'memorial' ? 'active' : ''}`}
            onClick={() => setHubTab('memorial')}
            style={{ color: hubTab === 'memorial' ? 'var(--danger-bright)' : undefined }}
          >
            🪦 慰灵({fallenList.length})
          </button>
        )}
      </div>

      {/* SUBTAB 1: LAUNCH EXPEDITION */}
      {hubTab === 'launch' && (
        <div>
          {/* 6 Chapters + Endless Selector */}
          <div className="chapter-strip">
            {CAMPAIGN_CHAPTERS.map((ch) => {
              const unlocked = ch.num <= (state.campaign?.highestChapterUnlocked ?? 1);
              const cleared = (state.campaign?.clearedChapters ?? []).includes(ch.id);
              return (
                <button
                  key={ch.id}
                  className={`chapter-pill ${chapterId === ch.id ? 'active' : ''}`}
                  disabled={!unlocked}
                  onClick={() => setChapterId(ch.id)}
                >
                  <span>
                    {unlocked ? `${ch.num}.${ch.name}` : `🔒 第${ch.num}章`}
                  </span>
                  <span style={{ fontSize: 10, color: cleared ? 'var(--good-bright)' : 'var(--text-muted)' }}>
                    {cleared ? '✓ 已通关' : unlocked ? `推Lv.${ch.recLevel}` : '待解锁'}
                  </span>
                </button>
              );
            })}
            <button
              className={`chapter-pill ${chapterId === 'endless' ? 'active' : ''}`}
              disabled={!unlockedEndless}
              onClick={() => setChapterId('endless')}
            >
              <span>{unlockedEndless ? '∞ 无尽井深' : '🔒 无尽'}</span>
              <span style={{ fontSize: 10, color: 'var(--ember-bright)' }}>
                {unlockedEndless ? `最高${state.campaign.bestEndlessDepth}层` : '通6章开'}
              </span>
            </button>
          </div>

          {selectedCh ? (
            <div className="card" style={{ padding: 10 }}>
              <div className="row" style={{ marginBottom: 4 }}>
                <strong style={{ color: 'var(--text-bright)' }}>
                  第 {selectedCh.num} 章 · {selectedCh.name}《{selectedCh.subtitle}》
                </strong>
                <span className="pill pill-ember">{selectedCh.mechanicName}</span>
              </div>
              <div className="small muted" style={{ marginBottom: 6 }}>
                {selectedCh.mechanicDesc}
              </div>
              <div className="row-wrap">
                <span
                  className={`pill ${
                    state.campaign.keyItems.includes(selectedCh.keyItem.id) ? 'pill-good' : ''
                  }`}
                >
                  🗝 {selectedCh.keyItem.name}
                  {state.campaign.keyItems.includes(selectedCh.keyItem.id) ? ' ✓' : '（未寻获）'}
                </span>
                {(() => {
                  const chRes = METAL_RESOURCES.find((m) => m.chapter === selectedCh.num);
                  if (!chRes) return null;
                  return (
                    <span className="pill" style={{ borderColor: chRes.color, color: chRes.color }}>
                      {chRes.icon} 产出：{chRes.name}
                    </span>
                  );
                })()}
                <span
                  className={`pill ${
                    state.campaign.relics.includes(selectedCh.relic.id) ? 'pill-gold' : ''
                  }`}
                >
                  ✦ 秘境遗物{state.campaign.relics.includes(selectedCh.relic.id) ? ' ✓' : '（未发现）'}
                </span>
              </div>
            </div>
          ) : (
            <div className="card card-warm" style={{ padding: 10 }}>
              <div className="row">
                <strong>∞ 无尽井深 · 深度 {endlessDepth}</strong>
                <div className="row" style={{ gap: 6 }}>
                  <button
                    className="btn btn-sm btn-ghost"
                    disabled={endlessDepth <= 1}
                    onClick={() => setEndlessDepth((d) => Math.max(1, d - 1))}
                  >
                    -
                  </button>
                  <button
                    className="btn btn-sm btn-ghost"
                    disabled={endlessDepth > (state.campaign.bestEndlessDepth ?? 0) + 1}
                    onClick={() => setEndlessDepth((d) => d + 1)}
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="small muted" style={{ marginTop: 4 }}>
                怪物随深度持续增强，首领必掉黑曜/星火顶级装备与大量炉晶！
              </div>
            </div>
          )}

          <div className="subtabs">
            <button className={`subtab ${mode === 'story' ? 'active' : ''}`} onClick={() => setMode('story')}>
              主线推进（耗粮 {getExpeditionRationCost(chapterId, 'story', contractId)}）
            </button>
            <button className={`subtab ${mode === 'explore' ? 'active' : ''}`} onClick={() => setMode('explore')}>
              自由勘探（耗粮 {getExpeditionRationCost(chapterId, 'explore', contractId)}）
            </button>
          </div>

          {state.ch1Cleared && (
            <div className="card">
              <div style={{ fontWeight: 600, marginBottom: 6, color: 'var(--text-bright)' }}>难度契约（可选）</div>
              <div className="row-wrap">
                <button
                  className={`btn btn-sm ${contractId === null ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setContractId(null)}
                >
                  无契约
                </button>
                {CONTRACTS_LIST.map((c) => (
                  <button
                    key={c.id}
                    className={`btn btn-sm ${contractId === c.id ? 'btn-danger' : 'btn-ghost'}`}
                    onClick={() => setContractId(contractId === c.id ? null : c.id)}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
              {contractId && (
                <div className="small muted" style={{ marginTop: 6 }}>
                  {CONTRACTS_LIST.find((c) => c.id === contractId)?.desc}
                </div>
              )}
            </div>
          )}

          {/* Party Preview */}
          <div className="card card-warm">
            <div className="row" style={{ marginBottom: 8 }}>
              <strong style={{ color: 'var(--text-bright)' }}>出征冒险家（{party.length}/3）</strong>
              <button className="btn btn-sm btn-ghost" onClick={() => setHubTab(state.adventurers.length < 3 ? 'tavern' : 'squad')}>
                {state.adventurers.length < 3 ? '去雇佣' : '调整/升星'}
              </button>
            </div>
            <div className="hero-strip" style={{ marginBottom: 0 }}>
              {[0, 1, 2].map((idx) => {
                const adv = party[idx];
                if (!adv) {
                  return (
                    <div
                      key={idx}
                      className="hero-mini"
                      style={{ textAlign: 'center', opacity: 0.6 }}
                      onClick={() => setHubTab('tavern')}
                    >
                      <div className="muted small">{idx === 0 ? '前排空位' : '后排空位'}</div>
                      <div className="small" style={{ marginTop: 4, color: 'var(--ember-bright)' }}>
                        去雇佣
                      </div>
                    </div>
                  );
                }
                const stats = getAdventurerStats(adv, state.equipment, state.classBlessings, undefined, state.campaign);
                const isInjured = adv.injuredUntil > nowMs;
                return (
                  <div
                    key={adv.id}
                    className={`hero-mini ${idx === 0 ? 'front' : ''}`}
                    style={{ textAlign: 'center' }}
                    onClick={() => setSelectedAdvId(adv.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 4 }}>
                      <Portrait idOrCode={adv.code} alt={adv.name} size={46} star={adv.star} />
                    </div>
                    <strong style={{ fontSize: 12, color: 'var(--text-bright)', display: 'block' }}>
                      {adv.name}
                    </strong>
                    <div className="row" style={{ justifyContent: 'center', gap: 4, marginTop: 1 }}>
                      <span style={{ fontSize: 10, color: 'var(--gold)' }}>{getStarLabel(adv.star)}</span>
                      <span className="muted" style={{ fontSize: 10 }}>
                        Lv.{adv.level}
                      </span>
                    </div>
                    <div style={{ fontSize: 10, marginTop: 2 }}>
                      血{stats.maxHp} 攻{stats.atk}
                    </div>
                    {isInjured && (
                      <div className="pill pill-danger" style={{ fontSize: 10, marginTop: 3 }}>
                        休养 {Math.ceil((adv.injuredUntil - nowMs) / 60000)}m
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {(() => {
              const syns = getActiveTeamSynergies(party);
              if (syns.length === 0) return null;
              return (
                <div className="row-wrap" style={{ marginTop: 8 }}>
                  {syns.map((s) => (
                    <span key={s.id} className="pill pill-good" title={s.desc}>
                      {s.icon} {s.name}
                    </span>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* Carry Consumables */}
          <div className="card">
            <div style={{ fontWeight: 600, marginBottom: 6, color: 'var(--text-bright)' }}>携带补给</div>
            {CONSUMABLE_LIST.map((cons) => {
              const have = state.consumables[cons.id] ?? 0;
              const take = Math.min(have, carried[cons.id] ?? 0);
              return (
                <div key={cons.id} className="row" style={{ marginBottom: 6 }}>
                  <div className="small" style={{ flex: 1 }}>
                    <strong>{cons.name}</strong> <span className="muted">（库 {have}）</span>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {cons.desc}
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      className="btn btn-sm btn-ghost"
                      disabled={take <= 0}
                      onClick={() => adjustCarry(cons.id, -1, cons.maxCarry)}
                    >
                      -
                    </button>
                    <span style={{ minWidth: 18, textAlign: 'center', fontWeight: 600 }}>{take}</span>
                    <button
                      className="btn btn-sm btn-ghost"
                      disabled={take >= have || take >= cons.maxCarry}
                      onClick={() => adjustCarry(cons.id, 1, cons.maxCarry)}
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="card" style={{ borderColor: canStart ? 'var(--ember)' : 'var(--danger)' }}>
            {!canStart && (
              <div className="small" style={{ color: 'var(--danger-bright)', marginBottom: 8 }}>
                {party.length < 3
                  ? '请先在「雇佣酒馆」雇满 3 名冒险家组队。'
                  : injured.length > 0
                    ? '队列中有负伤冒险家，请等待休养或替换队员。'
                    : `口粮不足（需 ${rationCost}，当前 ${Math.floor(state.resources.ration)}）。`}
              </div>
            )}
            <button
              className="btn btn-primary btn-block"
              disabled={!canStart}
              onClick={() => onLaunch(chapterId, mode, contractId, carried, endlessDepth)}
            >
              点燃提灯 · 潜入{selectedCh ? selectedCh.name : `无尽第${endlessDepth}层`}（耗 {rationCost} 口粮）
            </button>
          </div>
        </div>
      )}

      {/* SUBTAB 2: HIRED ADVENTURERS (SQUAD, STAR-UP, GEAR) */}
      {hubTab === 'squad' && (
        <div>
          {state.adventurers.length === 0 ? (
            <div className="card card-warm" style={{ textAlign: 'center', padding: 20 }}>
              <div className="muted" style={{ marginBottom: 10 }}>
                尚未雇佣任何冒险家。栖火城居民负责留守生产，下井探险需从酒馆雇佣专业冒险家。
              </div>
              <button className="btn btn-primary" onClick={() => setHubTab('tavern')}>
                前往雇佣酒馆
              </button>
            </div>
          ) : (
            state.adventurers.map((adv) => {
              const cls = CLASSES[adv.classId];
              const stats = getAdventurerStats(adv, state.equipment, state.classBlessings);
              const inPartyIdx = state.partyIds.indexOf(adv.id);
              const inParty = inPartyIdx >= 0;
              const injuredLeft = Math.max(0, Math.ceil((adv.injuredUntil - nowMs) / 1000));
              const nextStar = adv.star < 5 ? getStarDef(adv.star + 1) : null;
              const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
              const canStarUp =
                nextStar?.cost != null &&
                highestCh >= nextStar.reqChapter &&
                adv.level >= nextStar.upgradeReqLv &&
                hasResourceCost(state.resources, nextStar.cost);

              return (
                <div key={adv.id} className={`card ${inParty ? 'card-warm' : ''}`}>
                  <div className="row" style={{ alignItems: 'center', gap: 10 }}>
                    <div onClick={() => setSelectedAdvId(adv.id)} style={{ cursor: 'pointer' }}>
                      <Portrait idOrCode={adv.code} alt={adv.name} size={58} star={adv.star} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }} onClick={() => setSelectedAdvId(adv.id)}>
                      <div className="row-wrap" style={{ marginBottom: 3 }}>
                        <strong style={{ color: 'var(--text-bright)', fontSize: 16 }}>{adv.name}</strong>
                        <span className="pill pill-gold">{getStarLabel(adv.star)}</span>
                        <span className="pill">
                          {adv.advanced && cls.advanced ? cls.advanced.name : cls.name} Lv.{adv.level}
                        </span>
                        {inParty && (
                          <span className="pill pill-ember">{inPartyIdx === 0 ? '前排' : '后排'}</span>
                        )}
                        {injuredLeft > 0 && (
                          <span className="pill pill-danger">
                            休养 {Math.floor(injuredLeft / 60)}:{String(injuredLeft % 60).padStart(2, '0')}
                          </span>
                        )}
                      </div>
                      <div className="small">
                        血 {stats.maxHp} · 攻 {stats.atk} · 甲 {stats.arm} · 速 {stats.spd}
                      </div>
                      <div className="muted small" style={{ marginTop: 2 }}>
                        {adv.trait}
                      </div>
                    </div>
                    <button
                      className={`btn btn-sm ${canStarUp ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={() => setSelectedAdvId(adv.id)}
                    >
                      {canStarUp ? '★ 升星' : '详情'}
                    </button>
                  </div>

                  <div className="divider" />
                  <div className="row-wrap">
                    <button
                      className={`btn btn-sm ${inParty ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={() => onToggleParty(adv.id)}
                    >
                      {inParty ? '移出小队' : '编入小队'}
                    </button>
                    {inParty && inPartyIdx > 0 && (
                      <button className="btn btn-sm btn-ghost" onClick={() => onSetFront(adv.id)}>
                        设为前排
                      </button>
                    )}
                    {isAdventurerOnPatrol(state, adv.id) && <span className="pill pill-shield">🧭 巡逻中</span>}
                  </div>
                </div>
              );
            })
          )}

          {/* Idle Adventurer Shallow-Well Patrols */}
          {(() => {
            const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
            const activePatrols = state.patrols ?? [];
            const idleAdvs = state.adventurers.filter(
              (a) => !state.partyIds.includes(a.id) && a.injuredUntil <= nowMs && !isAdventurerOnPatrol(state, a.id),
            );
            const availRoutes = PATROL_ROUTES.filter((r) => r.chapter <= highestCh);
            const selectedRoute = PATROL_ROUTE_MAP[patrolRouteId] ?? availRoutes[0];

            return (
              <div className="card card-warm" style={{ marginTop: 10 }}>
                <div className="row" style={{ marginBottom: 6 }}>
                  <strong style={{ color: 'var(--text-bright)' }}>🧭 替补浅井巡逻委托（零风险挂机）</strong>
                  <span className="pill">闲置 {idleAdvs.length}人</span>
                </div>

                {activePatrols.map((p) => {
                  const route = PATROL_ROUTE_MAP[p.routeId];
                  const leftSec = Math.max(0, Math.ceil((p.endsAt - nowMs) / 1000));
                  const done = leftSec <= 0;
                  const names = p.adventurerIds
                    .map((id) => state.adventurers.find((a) => a.id === id)?.name ?? '冒险家')
                    .join('、');
                  return (
                    <div key={p.id} className="card" style={{ padding: 8, marginBottom: 6 }}>
                      <div className="row">
                        <div style={{ flex: 1 }}>
                          <strong className="small">{route?.name ?? '浅井巡逻'}</strong>
                          <div className="muted" style={{ fontSize: 12 }}>
                            队员：{names} · {done ? '已凯旋，可领收获！' : `剩余 ${Math.ceil(leftSec / 60)}分${leftSec % 60}秒`}
                          </div>
                        </div>
                        <button
                          className={`btn btn-sm ${done ? 'btn-primary' : 'btn-ghost'}`}
                          disabled={!done}
                          onClick={() => onClaimPatrol(p.id)}
                        >
                          {done ? '领取收益' : '巡逻中'}
                        </button>
                      </div>
                    </div>
                  );
                })}

                {idleAdvs.length === 0 ? (
                  <div className="small muted">
                    酒馆多雇佣几名替补冒险家后，即可派他们去浅井自动巡逻赚金属与经验！
                  </div>
                ) : (
                  <div>
                    <div className="row-wrap" style={{ marginBottom: 6 }}>
                      {availRoutes.map((r) => (
                        <button
                          key={r.id}
                          className={`btn btn-sm ${patrolRouteId === r.id ? 'btn-primary' : 'btn-ghost'}`}
                          style={{ padding: '4px 8px', fontSize: 12 }}
                          onClick={() => setPatrolRouteId(r.id)}
                        >
                          {r.chapter}章·{Math.round(r.durationSec / 60)}分
                        </button>
                      ))}
                    </div>
                    {selectedRoute && (
                      <div className="small muted" style={{ marginBottom: 6 }}>
                        【{selectedRoute.name}】基础收获：{formatResourceCost({ [selectedRoute.metal]: selectedRoute.metalAmt, silver: selectedRoute.silver, ration: selectedRoute.ration })} · 经验+{selectedRoute.exp}
                      </div>
                    )}
                    <div className="row-wrap" style={{ marginBottom: 8 }}>
                      {idleAdvs.map((a) => {
                        const picked = patrolPickIds.includes(a.id);
                        return (
                          <button
                            key={a.id}
                            className={`btn btn-sm ${picked ? 'btn-good' : 'btn-ghost'}`}
                            style={{ padding: '4px 8px', fontSize: 12 }}
                            onClick={() =>
                              setPatrolPickIds((prev) =>
                                prev.includes(a.id)
                                  ? prev.filter((x) => x !== a.id)
                                  : prev.length < 3
                                    ? [...prev, a.id]
                                    : prev,
                              )
                            }
                          >
                            {picked ? '✓ ' : ''}
                            {a.name} Lv.{a.level}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      className={`btn btn-sm btn-block ${patrolPickIds.length > 0 ? 'btn-primary' : 'btn-ghost'}`}
                      disabled={patrolPickIds.length === 0 || !selectedRoute}
                      onClick={() => {
                        if (!selectedRoute) return;
                        onStartPatrol(selectedRoute.id, patrolPickIds);
                        setPatrolPickIds([]);
                      }}
                    >
                      🧭 派遣 {patrolPickIds.length} 名替补出发巡逻
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* SUBTAB 3: TAVERN HIRE */}
      {hubTab === 'tavern' && (
        <div>
          <div className="row" style={{ marginBottom: 8 }}>
            <span className="muted small">
              名额 {state.adventurers.length}/{maxAdv} · 雇佣后即可编队与升星
            </span>
            <button
              className="btn btn-sm btn-ghost"
              disabled={state.resources.ration < 10}
              onClick={onRefreshTavern}
            >
              刷新人选 (10粮)
            </button>
          </div>

          {state.tavernCandidates.map((cand) => {
            const cls = CLASSES[cand.classId];
            const std = RECRUIT_COSTS.standard;
            const elt = RECRUIT_COSTS.elite;
            const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
            const stdCost = std as ResourceCost;
            const eltCost = elt as ResourceCost & { reqChapter?: number };
            const eltReqCh = eltCost.reqChapter ?? 2;
            const canStd = state.adventurers.length < maxAdv && hasResourceCost(state.resources, stdCost);
            const canElite =
              state.unlocks.silver &&
              highestCh >= eltReqCh &&
              state.adventurers.length < maxAdv &&
              hasResourceCost(state.resources, eltCost);

            return (
              <div key={cand.uid} className="card">
                <div className="row" style={{ alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
                  <Portrait idOrCode={cand.code} alt={cand.name} size={60} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row-wrap" style={{ marginBottom: 3 }}>
                      <strong style={{ color: 'var(--text-bright)', fontSize: 16 }}>{cand.name}</strong>
                      <span className="pill pill-ember">{cls.name}</span>
                    </div>
                    <div className="small" style={{ color: 'var(--good-bright)', marginBottom: 2 }}>
                      {cand.trait}
                    </div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      【{cls.skill.name}】{cls.skill.desc}
                    </div>
                  </div>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <button
                    className={`btn btn-sm ${canStd ? 'btn-primary' : 'btn-ghost'}`}
                    style={{ flex: 1 }}
                    disabled={!canStd}
                    onClick={() => onHire(cand.uid, 'standard')}
                  >
                    ★1 雇佣（{formatResourceCost(stdCost)}）
                  </button>
                  {state.unlocks.silver && (
                    <button
                      className={`btn btn-sm ${canElite ? 'btn-good' : 'btn-ghost'}`}
                      style={{ flex: 1 }}
                      disabled={!canElite}
                      onClick={() => onHire(cand.uid, 'elite')}
                    >
                      {highestCh < eltReqCh
                        ? `★2 精锐（第${eltReqCh}章开）`
                        : `★2 精锐（${formatResourceCost(eltCost)}）`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SUBTAB 4: BLACK MARKET BOUNTY BOARD */}
      {hubTab === 'bounty' && (
        <div>
          <div className="row" style={{ marginBottom: 8 }}>
            <span className="muted small">下井自动累计进度，完成领取升星炉晶与库银</span>
            <button className="btn btn-sm btn-ghost" onClick={onRefreshBounties}>
              {(state.bounties ?? []).every((b) => b.claimed) ? '免费刷新' : '刷新(15银)'}
            </button>
          </div>
          {(state.bounties ?? []).map((b) => {
            const done = b.progress >= b.target;
            const rParts: string[] = [];
            if (b.reward.silver) rParts.push(`库银+${b.reward.silver}`);
            if (b.reward.iron) rParts.push(`铁+${b.reward.iron}`);
            if (b.reward.wood) rParts.push(`木+${b.reward.wood}`);
            if (b.reward.ration) rParts.push(`粮+${b.reward.ration}`);
            if (b.reward.crystal) rParts.push(`炉晶+${b.reward.crystal}`);
            return (
              <div key={b.uid} className={`card ${done && !b.claimed ? 'card-warm' : ''}`}>
                <div className="row">
                  <div style={{ flex: 1 }}>
                    <div className="row-wrap" style={{ marginBottom: 2 }}>
                      <strong style={{ color: 'var(--text-bright)' }}>{b.title}</strong>
                      <span className={`pill ${done ? 'pill-good' : ''}`}>
                        {b.progress}/{b.target}
                      </span>
                    </div>
                    <div className="small muted">{b.desc}</div>
                    <div className="small" style={{ color: 'var(--gold)', marginTop: 3 }}>
                      悬赏：{rParts.join(' · ')}
                    </div>
                  </div>
                  <button
                    className={`btn btn-sm ${done && !b.claimed ? 'btn-primary' : 'btn-ghost'}`}
                    disabled={!done || b.claimed}
                    onClick={() => onClaimBounty(b.uid)}
                  >
                    {b.claimed ? '已领' : done ? '领取' : '进行中'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SUBTAB 5: MEMORIAL (FALLEN ADVENTURERS — REVIVE OR BURY) */}
      {hubTab === 'memorial' && (
        <div>
          <div className="card card-danger small" style={{ padding: '8px 10px' }}>
            🪦 慰灵碑 · 提灯熄灭后盲行三步消失的冒险家将长眠于此。你可以花费材料<strong>【炉火唤魂】</strong>使其携原装备复活，或免费<strong>【安葬收遗】</strong>取回全部穿戴装备并获遗泽补偿。
          </div>

          {fallenList.length === 0 ? (
            <div className="card muted" style={{ textAlign: 'center', padding: 20 }}>
              灯火长明，当前暂无阵亡冒险家。
            </div>
          ) : (
            fallenList.map((entry) => {
              const adv = entry.adventurer;
              const cls = CLASSES[adv.classId];
              const wornGear = state.equipment.filter((e) => e.equippedBy === adv.id);
              const canRevive =
                state.adventurers.length < maxAdv && hasResourceCost(state.resources, entry.reviveCost);
              const isConfirmingBury = confirmBuryId === adv.id;

              return (
                <div key={adv.id} className="card">
                  <div className="row" style={{ alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
                    <div style={{ filter: 'grayscale(0.75) sepia(0.2)', opacity: 0.9 }}>
                      <Portrait idOrCode={adv.code} alt={adv.name} size={60} star={adv.star} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="row-wrap" style={{ marginBottom: 3 }}>
                        <strong style={{ color: 'var(--text-bright)', fontSize: 16 }}>{adv.name}</strong>
                        <span className="pill pill-gold">{getStarLabel(adv.star)}</span>
                        <span className="pill">
                          {cls.name} Lv.{adv.level}
                        </span>
                      </div>
                      <div className="small" style={{ color: 'var(--danger-bright)', marginBottom: 3 }}>
                        {entry.cause}
                      </div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        遗留装备：
                        {wornGear.length > 0
                          ? wornGear
                              .map((g) => {
                                const def = EQUIPMENT_MAP[g.itemId];
                                return `${def?.name ?? g.itemId}${g.enhance > 0 ? `+${g.enhance}` : ''}`;
                              })
                              .join('、')
                          : '无穿戴装备'}
                      </div>
                    </div>
                  </div>

                  <div className="small muted" style={{ marginBottom: 8 }}>
                    🔥 唤魂耗材：{formatResourceCost(entry.reviveCost, ' · ')}
                    {state.adventurers.length >= maxAdv ? '（队伍名额已满）' : ''}
                  </div>

                  {!isConfirmingBury ? (
                    <div className="row" style={{ gap: 8 }}>
                      <button
                        className={`btn btn-sm ${canRevive ? 'btn-primary' : 'btn-ghost'}`}
                        style={{ flex: 1.4 }}
                        disabled={!canRevive}
                        onClick={() => onReviveFallen(adv.id)}
                      >
                        🔥 炉火唤魂（完整复活）
                      </button>
                      <button
                        className="btn btn-sm btn-ghost"
                        style={{ flex: 1 }}
                        onClick={() => setConfirmBuryId(adv.id)}
                      >
                        🕯 安葬收遗
                      </button>
                    </div>
                  ) : (
                    <div className="row" style={{ gap: 8 }}>
                      <button
                        className="btn btn-sm btn-danger"
                        style={{ flex: 1 }}
                        onClick={() => {
                          onBuryFallen(adv.id);
                          setConfirmBuryId(null);
                        }}
                      >
                        确认安葬（免费取回装备）
                      </button>
                      <button
                        className="btn btn-sm btn-ghost"
                        onClick={() => setConfirmBuryId(null)}
                      >
                        取消
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Adventurer Detail, Star-Up & Equipment Modal */}
      {selectedAdv && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setSelectedAdvId(null);
            setEquipSlotModal(null);
            setConfirmDismissId(null);
          }}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            {(() => {
              const cls = CLASSES[selectedAdv.classId];
              const stats = getAdventurerStats(selectedAdv, state.equipment, state.classBlessings);
              const starDef = getStarDef(selectedAdv.star);
              const nextStar = selectedAdv.star < 5 ? getStarDef(selectedAdv.star + 1) : null;
              const nextExp = selectedAdv.level < 10 ? EXP_TABLE[selectedAdv.level + 1] : null;
              const prevExp = EXP_TABLE[selectedAdv.level] ?? 0;
              const expPct = nextExp
                ? Math.min(100, Math.max(0, ((selectedAdv.exp - prevExp) / (nextExp - prevExp)) * 100))
                : 100;

              const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
              const starLockedByCh = nextStar != null && highestCh < nextStar.reqChapter;
              const canStarUp =
                nextStar?.cost != null &&
                !starLockedByCh &&
                selectedAdv.level >= nextStar.upgradeReqLv &&
                hasResourceCost(state.resources, nextStar.cost);

              return (
                <>
                  <div className="section-title">
                    <span>
                      {selectedAdv.name} <span style={{ color: 'var(--gold)' }}>{getStarLabel(selectedAdv.star)}</span>
                    </span>
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => {
                        setSelectedAdvId(null);
                        setEquipSlotModal(null);
                        setConfirmDismissId(null);
                      }}
                    >
                      关闭
                    </button>
                  </div>

                  <div className="row" style={{ alignItems: 'center', gap: 12, marginBottom: 10 }}>
                    <Portrait idOrCode={selectedAdv.code} alt={selectedAdv.name} size={84} star={selectedAdv.star} />
                    <div style={{ flex: 1 }}>
                      <div className="small" style={{ color: 'var(--gold)', fontWeight: 600 }}>
                        {starDef.label}
                      </div>
                      <div className="muted small" style={{ marginTop: 2 }}>
                        {selectedAdv.advanced && cls.advanced ? cls.advanced.name : cls.name} Lv.{selectedAdv.level}
                      </div>
                      <div className="small" style={{ color: 'var(--good-bright)', marginTop: 2 }}>
                        {selectedAdv.trait}
                      </div>
                    </div>
                  </div>

                  <div style={{ marginBottom: 10 }}>
                    <div className="row small muted" style={{ marginBottom: 3 }}>
                      <span>经验</span>
                      <span>{nextExp ? `${selectedAdv.exp} / ${nextExp}` : '已满级'}</span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill bar-exp" style={{ width: `${expPct}%` }} />
                    </div>
                  </div>

                  <div className="card">
                    <div className="row-wrap" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                      <span>血 <strong>{stats.maxHp}</strong></span>
                      <span>攻 <strong>{stats.atk}</strong></span>
                      <span>甲 <strong>{stats.arm}</strong></span>
                      <span>速 <strong>{stats.spd}</strong></span>
                      <span>暴 <strong>{Math.round(stats.crit * 100)}%</strong></span>
                    </div>
                    <div className="small" style={{ color: 'var(--ember-bright)' }}>
                      主动【{cls.skill.name}】（倍率 {Math.round(stats.skillMult * 100)}%）：{cls.skill.desc}
                    </div>
                  </div>

                  {/* Star-Up Panel */}
                  <div className="card card-warm">
                    <div className="row" style={{ marginBottom: 4 }}>
                      <strong style={{ color: 'var(--gold)' }}>★ 冒险家升星突破</strong>
                      <span className="pill pill-gold">{starDef.label}</span>
                    </div>
                    {nextStar && nextStar.cost ? (
                      <>
                        <div className="small" style={{ marginBottom: 6 }}>
                          升至 <strong>{nextStar.label}</strong>：全属性倍率{' '}
                          <span className="stat-pos">
                            {Math.round(starDef.statMult * 100)}% → {Math.round(nextStar.statMult * 100)}%
                          </span>
                          ，技能倍率{' '}
                          <span className="stat-pos">{Math.round(nextStar.skillMult * 100)}%</span>
                          {nextStar.bonusCharge > starDef.bonusCharge ? '，开战初始充能 +1！' : ''}
                        </div>
                        <div className="muted small" style={{ marginBottom: 8 }}>
                          条件：{nextStar.reqChapter > 1 ? `第${nextStar.reqChapter}章 · ` : ''}Lv.{nextStar.upgradeReqLv} · 耗{' '}
                          {formatResourceCost(nextStar.cost, ' · ')}
                        </div>
                        <button
                          className={`btn btn-sm btn-block ${canStarUp ? 'btn-primary' : 'btn-ghost'}`}
                          disabled={!canStarUp}
                          onClick={() => onStarUp(selectedAdv.id)}
                        >
                          {starLockedByCh
                            ? `需先开启第 ${nextStar.reqChapter} 章`
                            : selectedAdv.level < nextStar.upgradeReqLv
                              ? `需练至 Lv.${nextStar.upgradeReqLv}`
                              : `★ 升至 ${nextStar.star} 星`}
                        </button>
                      </>
                    ) : (
                      <div className="small" style={{ color: 'var(--gold)' }}>
                        已达燃火传奇五星满阶！
                      </div>
                    )}
                  </div>

                  {/* Lv.5 Passive Choice */}
                  {selectedAdv.level >= 5 && !selectedAdv.lv5Choice && (
                    <div className="card card-warm">
                      <div style={{ fontWeight: 600, color: 'var(--gold)', marginBottom: 6 }}>
                        ★ 5 级被动突破（二选一）
                      </div>
                      {cls.lv5Choices.map((ch) => (
                        <button
                          key={ch.id}
                          className="btn btn-sm btn-ghost btn-block"
                          style={{ justifyContent: 'flex-start', textAlign: 'left', marginBottom: 6 }}
                          onClick={() => onChooseLv5(selectedAdv.id, ch.id)}
                        >
                          <span>
                            <strong>{ch.name}</strong>：{ch.desc}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Active Equipment Sets */}
                  {(() => {
                    const wornIds = state.equipment
                      .filter((e) => e.equippedBy === selectedAdv.id)
                      .map((e) => e.itemId);
                    const sets = getActiveSetsForItems(wornIds);
                    if (sets.length === 0) return null;
                    return (
                      <div className="card card-warm" style={{ padding: 9 }}>
                        <div className="small" style={{ color: 'var(--good-bright)', fontWeight: 700, marginBottom: 4 }}>
                          ✦ 激活装备套装共鸣
                        </div>
                        {sets.map(({ set, count }) => (
                          <div key={set.id} className="small muted">
                            <strong style={{ color: 'var(--text-bright)' }}>
                              {set.name}({count}件)
                            </strong>
                            ：{set.bonus2.desc}
                            {count >= 3 ? ` · ${set.bonus3.desc}` : ''}
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                  {/* Lv.10 Advancement (2-Branch Choice for ALL 4 Classes!) */}
                  {selectedAdv.level >= 10 && !selectedAdv.advanced && (cls.advChoices || cls.advanced) && (
                    <div className="card card-warm">
                      <div style={{ fontWeight: 600, color: 'var(--gold)', marginBottom: 6 }}>
                        ★ 10 级终阶转职（二选一）
                      </div>
                      {(cls.advChoices ?? (cls.advanced ? [cls.advanced] : [])).map((br) => (
                        <button
                          key={br.id}
                          className="btn btn-sm btn-primary btn-block"
                          style={{
                            flexDirection: 'column',
                            alignItems: 'flex-start',
                            textAlign: 'left',
                            marginBottom: 6,
                            padding: '8px 10px',
                          }}
                          onClick={() => onAdvance(selectedAdv.id, br.id)}
                        >
                          <strong>{br.name}</strong>
                          <span className="small" style={{ opacity: 0.92, fontWeight: 400, marginTop: 2 }}>
                            {br.desc}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {selectedAdv.advanced && getAdvancementDef(selectedAdv) && (
                    <div className="card" style={{ padding: 8 }}>
                      <span className="pill pill-gold">已转职 · {getAdvancementDef(selectedAdv)!.name}</span>
                      <div className="small muted" style={{ marginTop: 3 }}>
                        {getAdvancementDef(selectedAdv)!.desc}
                      </div>
                    </div>
                  )}

                  {/* 3 Equipment Slots */}
                  <div className="section-title" style={{ marginTop: 8, fontSize: 15 }}>
                    装备栏位
                  </div>
                  {(['weapon', 'armor', 'trinket'] as EquipmentSlot[]).map((slot) => {
                    const equipped = state.equipment.find(
                      (e) => e.equippedBy === selectedAdv.id && EQUIPMENT_MAP[e.itemId]?.slot === slot,
                    );
                    const def = equipped ? EQUIPMENT_MAP[equipped.itemId] : null;
                    const grade = def ? getEquipGrade(def) : null;
                    return (
                      <div key={slot} className={`card ${grade ? `card-grade-${grade.key}` : ''}`} style={{ padding: 9 }}>
                        <div className="row">
                          <div>
                            <div className="muted" style={{ fontSize: 12 }}>
                              {getSlotName(slot)}
                            </div>
                            <div className="row-wrap" style={{ marginTop: 2 }}>
                              {grade && (
                                <span className={`grade-badge grade-${grade.key}`}>
                                  {grade.symbol} {grade.label}
                                </span>
                              )}
                              <span style={{ fontWeight: 600, color: def ? 'var(--text-bright)' : 'var(--text-muted)' }}>
                                {def ? `${def.name}${equipped!.enhance > 0 ? ` +${equipped!.enhance}` : ''}` : '空栏位'}
                              </span>
                            </div>
                            {def && <div className="small muted">{def.effectText}</div>}
                          </div>
                          <div className="row-wrap">
                            {equipped && (
                              <button className="btn btn-sm btn-ghost" onClick={() => onUnequip(equipped.uid)}>
                                卸下
                              </button>
                            )}
                            <button
                              className="btn btn-sm btn-primary"
                              onClick={() => setEquipSlotModal(equipSlotModal === slot ? null : slot)}
                            >
                              更换
                            </button>
                          </div>
                        </div>

                        {equipSlotModal === slot && (
                          <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                            {(() => {
                              const candidates = state.equipment.filter(
                                (e) =>
                                  EQUIPMENT_MAP[e.itemId]?.slot === slot &&
                                  e.equippedBy !== selectedAdv.id,
                              );
                              if (candidates.length === 0) {
                                return <div className="muted small">仓库暂无闲置{getSlotName(slot)}。</div>;
                              }
                              return candidates.map((cand) => {
                                const cdef = EQUIPMENT_MAP[cand.itemId];
                                const cgrade = getEquipGrade(cdef);
                                const owner = cand.equippedBy
                                  ? state.adventurers.find((a) => a.id === cand.equippedBy)?.name
                                  : null;
                                return (
                                  <div key={cand.uid} className="row" style={{ marginBottom: 6 }}>
                                    <div className="small">
                                      <div className="row-wrap">
                                        <span className={`grade-badge grade-${cgrade.key}`}>
                                          {cgrade.label}
                                        </span>
                                        <strong>
                                          {cdef.name}
                                          {cand.enhance > 0 ? ` +${cand.enhance}` : ''}
                                        </strong>
                                      </div>
                                      <div className="muted" style={{ fontSize: 12 }}>
                                        {cdef.effectText}
                                        {owner ? `（${owner}穿戴）` : ''}
                                      </div>
                                    </div>
                                    <button
                                      className="btn btn-sm btn-primary"
                                      onClick={() => {
                                        onEquip(selectedAdv.id, cand.uid);
                                        setEquipSlotModal(null);
                                      }}
                                    >
                                      装备
                                    </button>
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Dismiss Adventurer */}
                  <div style={{ marginTop: 10 }}>
                    {confirmDismissId !== selectedAdv.id ? (
                      <button
                        className="btn btn-sm btn-ghost btn-block"
                        style={{ color: 'var(--danger-bright)' }}
                        onClick={() => setConfirmDismissId(selectedAdv.id)}
                      >
                        遣散该冒险家（返还部分铁料与银币）
                      </button>
                    ) : (
                      <div className="row">
                        <button
                          className="btn btn-sm btn-danger"
                          style={{ flex: 1 }}
                          onClick={() => {
                            onDismiss(selectedAdv.id);
                            setSelectedAdvId(null);
                            setConfirmDismissId(null);
                          }}
                        >
                          确认遣散
                        </button>
                        <button
                          className="btn btn-sm btn-ghost"
                          style={{ flex: 1 }}
                          onClick={() => setConfirmDismissId(null)}
                        >
                          取消
                        </button>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
