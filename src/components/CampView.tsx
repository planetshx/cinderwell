import React, { useState } from 'react';
import {
  BUILDINGS_DATA,
  CHAPTER_RESOURCES,
  formatResourceCost,
  getBuildingLevelDef,
  getCurrentWeather,
  getFireTier,
  getGatherToolLevelDef,
  getProductionRatesPerMin,
  getRationTier,
  getWoodTier,
  hasResourceCost,
  HEARTH_RUNES,
  METAL_RESOURCES,
} from '../game/data';
import { FIRE_LIGHT_WOOD_COST, GATHER_CONFIG, getCurrentObjective, getGatherActionMetrics } from '../game/engine';
import type { BuildingId, GameState, GatherActionId, HearthRuneId, ResourceCost } from '../game/types';

interface Props {
  state: GameState;
  nowMs: number;
  onManualGather: (action: GatherActionId) => void;
  onUpgradeBuilding: (bid: BuildingId) => void;
  onUpgradeRune: (runeId: HearthRuneId) => void;
  onBuyMerchant: (offerId: string) => void;
  onDismissMerchant: () => void;
}

function getVisibleBuildings(state: GameState): BuildingId[] {
  if (!state.unlocks.fireLit) return [];
  const list: BuildingId[] = ['kitchen', 'lumber'];
  if (state.stage >= 2 || state.unlocks.iron) {
    list.push('smelter', 'wellhead');
  }
  if (state.unlocks.workshop || (state.buildings.smelter ?? 0) >= 1) {
    list.push('workshop');
  }
  if (state.stage >= 3 || state.unlocks.wellhead) {
    list.push('infirmary', 'archive', 'furnace');
  }
  if (state.unlocks.market) {
    list.push('market');
  }
  return list;
}

export const CampView: React.FC<Props> = ({
  state,
  nowMs,
  onManualGather,
  onUpgradeBuilding,
  onUpgradeRune,
  onBuyMerchant,
  onDismissMerchant,
}) => {
  const [subTab, setSubTab] = useState<'gather' | 'build' | 'runes'>('gather');
  const [showMerchant, setShowMerchant] = useState(false);

  const rates = getProductionRatesPerMin(state, nowMs);
  const fireTier = getFireTier(state);
  const woodTier = getWoodTier(state);
  const rationTier = getRationTier(state);
  const weather = getCurrentWeather(state);
  const buffLeftSec = Math.max(0, Math.ceil((state.stokeBuffUntil - nowMs) / 1000));
  const objective = getCurrentObjective(state);
  const showRunesTab = state.unlocks.crystal || state.runsCompleted >= 1;
  const canUpgradeAnyRune =
    showRunesTab &&
    HEARTH_RUNES.some((r) => {
      const lv = state.hearthRunes?.[r.id] ?? 0;
      return lv < r.maxLevel && hasResourceCost(state.resources, r.costs[lv]);
    });

  const visibleBuildings = getVisibleBuildings(state);

  const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
  const unlockedMetals = state.unlocks.iron
    ? METAL_RESOURCES.filter((r) => r.chapter <= highestCh)
    : [];

  const canBuildSomething = visibleBuildings.some((bid) => {
    const def = BUILDINGS_DATA.buildings[bid];
    const lv = state.buildings[bid] ?? 0;
    if (lv >= def.maxLevel) return false;
    const furnaceDef = getBuildingLevelDef('furnace', state.buildings.furnace) as { otherMaxLv?: number };
    const reqFurnace = (def as { requiresFurnace?: number }).requiresFurnace ?? 1;
    if (bid !== 'furnace' && (state.buildings.furnace < reqFurnace || (lv > 0 && lv >= (furnaceDef.otherMaxLv ?? 2)))) {
      return false;
    }
    const nextDef = def.levels.find((l) => l.level === lv + 1) as {
      reqChapter?: number;
      cost?: ResourceCost | null;
    };
    if (!nextDef?.cost) return false;
    if (highestCh < (nextDef.reqChapter ?? 1)) return false;
    return hasResourceCost(state.resources, nextDef.cost);
  });

  const gatherActions: GatherActionId[] = ['wood'];
  if (!state.unlocks.fireLit) {
    gatherActions.push('stoke');
  } else {
    if (state.unlocks.ration) gatherActions.push('ration');
    gatherActions.push('stoke');
  }

  const hasAutoRates = rates.rationGross > 0 || rates.wood > 0 || rates.iron > 0;
  const flameTierClass = !state.unlocks.fireLit
    ? 'unlit'
    : `${fireTier.tier === 3 ? 'tier3' : fireTier.tier === 2 ? 'tier2' : ''} ${rates.isStoked ? 'stoked' : ''}`;

  return (
    <div>
      {/* Minimal Furnace Hero */}
      <div style={{ textAlign: 'center', padding: '10px 0 12px' }}>
        <div className={`flame-wrap ${flameTierClass}`} style={{ width: 64, height: 64, marginBottom: 6 }}>
          <div className="flame-core" />
        </div>
        <div style={{ fontFamily: 'var(--font-serif)', fontSize: 18, color: 'var(--text-bright)' }}>
          {state.unlocks.fireLit ? `长明炉 · ${fireTier.name}` : '熄灭的旧炉台'}
        </div>
        {rates.isStoked ? (
          <div className="small" style={{ color: 'var(--ember-bright)', marginTop: 2 }}>
            🔥 旺火中 · 挂机与采集+{Math.round((fireTier.buffMult - 1) * 100)}%（{buffLeftSec}s）
          </div>
        ) : state.unlocks.fireLit && (rationTier.buffText || fireTier.tier >= 2) ? (
          <div className="row-wrap" style={{ justifyContent: 'center', marginTop: 4 }}>
            {fireTier.tier >= 2 && <span className="pill pill-ember">{fireTier.desc}</span>}
            {rationTier.buffText && <span className="pill pill-good">{rationTier.icon} {rationTier.buffText}</span>}
          </div>
        ) : null}
      </div>

      {/* Clear 1-line Current Objective */}
      <div className="objective-bar">
        <span style={{ color: 'var(--ember-bright)', fontWeight: 700 }}>指引</span>
        <span>{objective}</span>
      </div>

      {/* Compact 1-line Camp Weather & Optional Visiting Merchant Banner */}
      {state.unlocks.fireLit && (
        <div className="row-wrap" style={{ justifyContent: 'center', marginBottom: 8 }}>
          <span className="pill" title={weather.desc}>
            {weather.icon} {weather.name} · {weather.desc}
          </span>
        </div>
      )}
      {state.visitingMerchant && (
        <button
          className="btn btn-sm btn-primary btn-block"
          style={{ marginBottom: 10 }}
          onClick={() => setShowMerchant(true)}
        >
          {state.visitingMerchant.title}（点击淘金词条装 / 金属置换）
        </button>
      )}

      {/* Clean Category Switch */}
      {state.unlocks.fireLit && (
        <div className="subtabs">
          <button
            className={`subtab ${subTab === 'gather' ? 'active' : ''}`}
            onClick={() => setSubTab('gather')}
          >
            🔥 采集
          </button>
          <button
            className={`subtab ${subTab === 'build' ? 'active' : ''}`}
            onClick={() => setSubTab('build')}
          >
            🏗 建造
            {canBuildSomething && <span className="tab-dot" />}
          </button>
          {showRunesTab && (
            <button
              className={`subtab ${subTab === 'runes' ? 'active' : ''}`}
              onClick={() => setSubTab('runes')}
            >
              🏛 圣坛
              {canUpgradeAnyRune && <span className="tab-dot" />}
            </button>
          )}
        </div>
      )}

      {/* TAB 1: Manual Short-Cooldown Gathering */}
      {(!state.unlocks.fireLit || subTab === 'gather') && (
        <div>
          <div className="gather-grid">
            {gatherActions.map((act) => {
              const cfg = GATHER_CONFIG[act];
              const isLightFireAction = act === 'stoke' && !state.unlocks.fireLit;
              const metrics = getGatherActionMetrics(state, act, nowMs);
              const pending = state.pendingGathers?.[act];
              const actualCd = pending?.durationMs ?? metrics.cooldownMs;
              const readyAt = state.gatherCooldowns[act] ?? 0;
              const leftMs = isLightFireAction ? 0 : Math.max(0, readyAt - nowMs);
              const cooling = leftMs > 0;
              const progressPct = cooling ? Math.min(100, Math.max(0, ((actualCd - leftMs) / actualCd) * 100)) : 0;

              const canLightFire = isLightFireAction && state.resources.wood >= FIRE_LIGHT_WOOD_COST;

              let icon = cfg.icon;
              let label = isLightFireAction ? '添柴生火' : cfg.name;
              let meta = '';

              if (act === 'wood') {
                icon = woodTier.icon;
                label = woodTier.name;
                meta = cooling
                  ? `采集中 ${(leftMs / 1000).toFixed(1)}s`
                  : `+${metrics.amount}${metrics.bonusIron ? ` / 铁+${metrics.bonusIron}` : ''} · ${(metrics.cooldownMs / 1000).toFixed(1)}s`;
              } else if (act === 'ration') {
                icon = rationTier.icon;
                label = rationTier.name;
                meta = cooling
                  ? `采集中 ${(leftMs / 1000).toFixed(1)}s`
                  : `+${metrics.amount} · ${(metrics.cooldownMs / 1000).toFixed(1)}s`;
              } else if (isLightFireAction) {
                meta = canLightFire
                  ? `耗 ${FIRE_LIGHT_WOOD_COST} 木 · 点亮炉火`
                  : `需要 ${FIRE_LIGHT_WOOD_COST} 木 (${Math.floor(state.resources.wood)}/${FIRE_LIGHT_WOOD_COST})`;
              } else {
                label = fireTier.tier === 3 ? '地脉脉冲' : '鼓风旺火';
                meta = cooling
                  ? `${(leftMs / 1000).toFixed(1)}s`
                  : `${fireTier.buffSec}s 旺火 · ${(metrics.cooldownMs / 1000).toFixed(0)}s冷却`;
              }

              return (
                <button
                  key={act}
                  className={`gather-btn ${!cooling ? 'ready' : ''} ${canLightFire ? 'highlight' : ''}`}
                  disabled={cooling || (isLightFireAction && !canLightFire)}
                  onClick={() => onManualGather(act)}
                >
                  {cooling && <div className="gather-fill" style={{ width: `${progressPct}%` }} />}
                  <span className="gather-icon">{icon}</span>
                  <span className="gather-name">{label}</span>
                  <span className="gather-meta">{meta}</span>
                </button>
              );
            })}
          </div>

          {/* Metal Resources Manual Gathering (Ch.1 Iron -> Ch.6 Starshard, scaling up to 30s) */}
          {unlockedMetals.length > 0 && (
            <div style={{ marginTop: 4, marginBottom: 8 }}>
              <div className="muted small" style={{ marginBottom: 6, fontWeight: 600 }}>
                金属资源
              </div>
              <div className="gather-grid" style={{ marginBottom: 0 }}>
                {unlockedMetals.map((r) => {
                  const metrics = getGatherActionMetrics(state, r.key, nowMs);
                  const pending = state.pendingGathers?.[r.key];
                  const actualCd = pending?.durationMs ?? metrics.cooldownMs;
                  const readyAt = state.gatherCooldowns[r.key] ?? 0;
                  const leftMs = Math.max(0, readyAt - nowMs);
                  const cooling = leftMs > 0;
                  const progressPct = cooling ? Math.min(100, Math.max(0, ((actualCd - leftMs) / actualCd) * 100)) : 0;
                  const btnName = r.key === 'iron' && state.buildings.smelter >= 2 ? '熔炼精铁' : r.gatherName;
                  return (
                    <button
                      key={r.key}
                      className={`gather-btn ${!cooling ? 'ready' : ''}`}
                      style={{ borderColor: !cooling ? r.color : undefined }}
                      disabled={cooling}
                      onClick={() => onManualGather(r.key)}
                    >
                      {cooling && <div className="gather-fill" style={{ width: `${progressPct}%` }} />}
                      <span className="gather-icon">{r.icon}</span>
                      <span className="gather-name" style={{ color: r.color }}>
                        {btnName}
                      </span>
                      <span className="gather-meta">
                        {cooling
                          ? `采集中 ${(leftMs / 1000).toFixed(1)}s`
                          : `+${metrics.amount} · ${(metrics.cooldownMs / 1000).toFixed(1)}s`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Compact 1-line Active Tool Synergy Summary (only when any tool upgraded) */}
          {((state.tools?.axe ?? 0) > 0 || (state.tools?.basket ?? 0) > 0 || (state.tools?.pickaxe ?? 0) > 0) && (() => {
            const axe = getGatherToolLevelDef('axe', state.tools?.axe ?? 0);
            const basket = getGatherToolLevelDef('basket', state.tools?.basket ?? 0);
            const pick = getGatherToolLevelDef('pickaxe', state.tools?.pickaxe ?? 0);
            const maxHaste = Math.max(axe.metalHasteMs, basket.metalHasteMs);
            return (
              <div className="row-wrap" style={{ justifyContent: 'center', marginBottom: 8 }}>
                <span className="muted small">采具：</span>
                {axe.level > 0 && <span className="pill">🪓Lv.{axe.level}</span>}
                {basket.level > 0 && <span className="pill">🧺Lv.{basket.level}</span>}
                {pick.level > 0 && <span className="pill">⛏Lv.{pick.level}</span>}
                {maxHaste > 0 && (
                  <span className="pill pill-good">⚡ 采木/粮加速金属 -{(maxHaste / 1000).toFixed(1)}s</span>
                )}
              </div>
            );
          })()}

          {/* Per-Minute Idle Production Strip */}
          {hasAutoRates && (
            <div className="row-wrap" style={{ justifyContent: 'center', marginBottom: 10 }}>
              <span className="muted small">挂机：</span>
              {rates.rationGross > 0 && (
                <span className={`pill ${rates.rationNet >= 0 ? 'pill-good' : 'pill-danger'}`}>
                  粮 {rates.rationNet >= 0 ? '+' : ''}
                  {rates.rationNet.toFixed(1)}/分
                </span>
              )}
              {rates.wood > 0 && <span className="pill">木 +{rates.wood.toFixed(1)}/分</span>}
              {rates.iron > 0 && <span className="pill">铁 +{rates.iron.toFixed(1)}/分</span>}
              {CHAPTER_RESOURCES.map((r) => {
                const val = rates[r.key];
                if (val <= 0) return null;
                return (
                  <span key={r.key} className="pill" style={{ borderColor: r.color, color: r.color }}>
                    {r.short} +{val.toFixed(1)}/分
                  </span>
                );
              })}
            </div>
          )}

          {/* Minimal 2-line Camp Chronicle */}
          {state.campLogs.length > 0 && (
            <div className="camp-feed">
              {state.campLogs.slice(0, 2).map((log) => (
                <div key={log.id} className="camp-feed-line">
                  {log.text}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Progressive Building List */}
      {state.unlocks.fireLit && subTab === 'build' && (
        <div>
          {visibleBuildings.map((bid) => {
            const def = BUILDINGS_DATA.buildings[bid];
            const lv = state.buildings[bid] ?? 0;
            const lvDef = getBuildingLevelDef(bid, lv) as {
              ratePerMin?: number;
              slots?: number;
              note?: string;
            };
            const nextDef = def.levels.find((l) => l.level === lv + 1) as
              | {
                  reqChapter?: number;
                  cost?: ResourceCost | null;
                }
              | undefined;
            const workers = state.residents.filter((r) => r.workBuilding === bid);
            const reqChapter = nextDef?.reqChapter ?? 1;
            const lockedByChapter = highestCh < reqChapter;
            const canAfford = !lockedByChapter && hasResourceCost(state.resources, nextDef?.cost);

            const reqFurnace = (def as { requiresFurnace?: number }).requiresFurnace ?? 1;
            const furnaceDef = getBuildingLevelDef('furnace', state.buildings.furnace) as {
              otherMaxLv?: number;
            };
            const lockedByFurnace =
              bid !== 'furnace' &&
              (state.buildings.furnace < reqFurnace || (lv > 0 && lv >= (furnaceDef.otherMaxLv ?? 2)));

            const tierHint =
              bid === 'lumber' && lv === 1
                ? ' · Lv.2解锁黑炭'
                : bid === 'kitchen' && lv === 1
                  ? ' · Lv.2解锁菌汤'
                  : bid === 'furnace' && lv === 1
                    ? ' · Lv.2解锁炽火'
                    : '';

            return (
              <div key={bid} className={`card ${lv === 0 && canAfford ? 'card-warm' : ''}`} style={{ padding: 10 }}>
                <div className="row">
                  <div style={{ flex: 1 }}>
                    <div className="row-wrap" style={{ marginBottom: 2 }}>
                      <strong style={{ color: 'var(--text-bright)' }}>{def.name}</strong>
                      <span className="pill pill-ember">{lv === 0 ? '未建' : `Lv.${lv}/${def.maxLevel}`}</span>
                      {lvDef.slots ? (
                        <span className="pill">
                          {workers.length}/{lvDef.slots}人
                        </span>
                      ) : null}
                    </div>
                    <div className="muted small">
                      {lv === 0
                        ? def.desc
                        : lvDef.ratePerMin
                          ? `每工 ${lvDef.ratePerMin}/分${lvDef.note ? ` · ${lvDef.note}` : ''}${workers.length > 0 ? ` · ${workers.map((w) => w.name).join('、')}` : ''}${tierHint}`
                          : `${lvDef.note ?? def.desc}${tierHint}`}
                    </div>
                  </div>

                  {nextDef ? (
                    <div style={{ textAlign: 'right', minWidth: 102 }}>
                      <button
                        className={`btn btn-sm ${canAfford && !lockedByFurnace && !lockedByChapter ? 'btn-primary' : 'btn-ghost'}`}
                        disabled={!canAfford || lockedByFurnace || lockedByChapter}
                        onClick={() => onUpgradeBuilding(bid)}
                      >
                        {lockedByChapter ? `第${reqChapter}章开` : lv === 0 ? '建造' : `升Lv.${lv + 1}`}
                      </button>
                      <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                        {lockedByChapter
                          ? `需先开启第${reqChapter}章`
                          : lockedByFurnace
                            ? `需炉Lv.${Math.max(reqFurnace, state.buildings.furnace + 1)}`
                            : formatResourceCost(nextDef.cost)}
                      </div>
                    </div>
                  ) : (
                    <span className="pill pill-gold">满级</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: HEARTH RUNES (PERMANENT CITY BLESSINGS) */}
      {state.unlocks.fireLit && subTab === 'runes' && (
        <div>
          <div className="muted small" style={{ marginBottom: 8 }}>
            以炉晶与章节金属祝圣城邦火脉，为全城与所有冒险家提供永久增益。
          </div>
          {HEARTH_RUNES.map((rune) => {
            const lv = state.hearthRunes?.[rune.id] ?? 0;
            const cost = lv < rune.maxLevel ? rune.costs[lv] : null;
            const canUp = cost != null && hasResourceCost(state.resources, cost);
            return (
              <div key={rune.id} className={`card ${canUp ? 'card-warm' : ''}`} style={{ padding: 10 }}>
                <div className="row">
                  <div style={{ flex: 1 }}>
                    <div className="row-wrap" style={{ marginBottom: 2 }}>
                      <strong style={{ color: 'var(--text-bright)' }}>
                        {rune.icon} {rune.name}
                      </strong>
                      <span className="pill pill-ember">
                        Lv.{lv}/{rune.maxLevel}
                      </span>
                    </div>
                    <div className="small muted">{rune.perLevelDesc}</div>
                  </div>
                  {cost ? (
                    <div style={{ textAlign: 'right', minWidth: 104 }}>
                      <button
                        className={`btn btn-sm ${canUp ? 'btn-primary' : 'btn-ghost'}`}
                        disabled={!canUp}
                        onClick={() => onUpgradeRune(rune.id)}
                      >
                        点亮Lv.{lv + 1}
                      </button>
                      <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                        {formatResourceCost(cost)}
                      </div>
                    </div>
                  ) : (
                    <span className="pill pill-gold">满阶恒燃</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Visiting Black Market Merchant Modal */}
      {showMerchant && state.visitingMerchant && (
        <div className="modal-backdrop" onClick={() => setShowMerchant(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-title" style={{ color: 'var(--ember-bright)' }}>
              <span>{state.visitingMerchant.title}</span>
              <button className="btn btn-sm btn-ghost" onClick={() => setShowMerchant(false)}>
                关闭
              </button>
            </div>
            <div className="small muted" style={{ marginBottom: 10 }}>
              {state.visitingMerchant.subtitle}
            </div>
            {state.visitingMerchant.offers.map((off) => {
              const canBuy = !off.bought && hasResourceCost(state.resources, off.cost);
              return (
                <div key={off.id} className={`card ${!off.bought ? 'card-warm' : ''}`}>
                  <div className="row" style={{ alignItems: 'flex-start' }}>
                    <div style={{ flex: 1 }}>
                      <strong style={{ color: 'var(--text-bright)' }}>{off.title}</strong>
                      <div className="small muted" style={{ marginTop: 2 }}>
                        {off.desc}
                      </div>
                      <div className="small" style={{ color: 'var(--gold)', marginTop: 4 }}>
                        需：{formatResourceCost(off.cost, ' · ')}
                      </div>
                    </div>
                    <button
                      className={`btn btn-sm ${canBuy ? 'btn-primary' : 'btn-ghost'}`}
                      disabled={!canBuy}
                      onClick={() => onBuyMerchant(off.id)}
                    >
                      {off.bought ? '已售' : '换购'}
                    </button>
                  </div>
                </div>
              );
            })}
            <button
              className="btn btn-sm btn-ghost btn-block"
              onClick={() => {
                onDismissMerchant();
                setShowMerchant(false);
              }}
            >
              送别商队
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
