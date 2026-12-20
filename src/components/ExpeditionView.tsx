import React, { useState } from 'react';
import {
  CAMP_MODS_LIST,
  CHAPTER_MAP,
  CONSUMABLE_LIST,
  EQUIPMENT_MAP,
  EVENTS_MAP,
  getAdventurerStats,
  getRationTier,
  getSellPrice,
  getStarLabel,
  SEALS_MAP,
} from '../game/data';
import { distToPlayer, getTile, getVisionRadius } from '../game/dungeon';
import type { DungeonTile, GameState } from '../game/types';
import { CombatView } from './CombatView';
import { ExpeditionResultView } from './ExpeditionResultView';
import { Portrait } from './Portrait';

interface Props {
  state: GameState;
  onStepTile: (x: number, y: number) => void;
  onChooseSeal: (sealId: string) => void;
  onRerollSeal: () => void;
  onResolveEvent: (optionIndex: number) => void;
  onCloseEvent: () => void;
  onResolveShrine: (choice: 'blood_lamp' | 'silver_seal' | 'smash_elite') => void;
  onCloseShrine: () => void;
  onCastSkill: (advId: string) => void;
  onAdvanceRound: (autoCast: boolean) => void;
  onSwapFront: (advId: string) => void;
  onFocusEnemy: (enemyUid: string) => void;
  onUseCombatConsumable: (cid: string) => void;
  onFinishVictory: () => void;
  onFinishDefeat: () => void;
  onToggleAuto: () => void;
  onCycleSpeed: () => void;
  onOpenChest: (forceOpen: boolean) => void;
  onCloseChest: () => void;
  onBrazierBank: () => void;
  onCloseBrazier: () => void;
  onGather: (deep: boolean) => void;
  onCloseGather: () => void;
  onCampAction: (action: 'heal' | 'mod' | 'seal', modId?: string) => void;
  onCloseCamp: () => void;
  onBuyCaravan: (offerId: string) => void;
  onCaravanRefill: () => void;
  onCaravanSellMats: () => void;
  onCaravanSellEquip: (uid: string) => void;
  onCloseCaravan: () => void;
  onUseMapConsumable: (cid: string) => void;
  onToggleSundial: () => void;
  onRetreat: (safe: boolean) => void;
  onDismissResult: () => void;
}

const LAYER_NAMES: Record<1 | 2 | 3, string> = {
  1: '第 1 层 · 浅井迷宫',
  2: '第 2 层 · 旧道石窟',
  3: '第 3 层 · 脉室深处',
};

function renderTileVisual(tile: DungeonTile, torch: number): { icon: string; sub?: string; tone?: string; clearedMark?: boolean } {
  if (tile.kind === 'wall') return { icon: '' };
  if (tile.kind === 'entrance') return { icon: '🪜', sub: '井绳' };
  if (tile.kind === 'stairs') return { icon: '⬇', sub: '下层', tone: 'treasure-tile' };
  if (tile.cleared) {
    switch (tile.kind) {
      case 'brazier':
        return { icon: '🔥', sub: '已休', clearedMark: true };
      case 'caravan':
        return { icon: '🔔', sub: '商车', clearedMark: true };
      case 'camp':
        return { icon: '⛺', sub: '已休', clearedMark: true };
      case 'chest':
        return { icon: '🧰', sub: '已开', clearedMark: true };
      case 'mine':
        return { icon: '⛏', sub: '已采', clearedMark: true };
      case 'oil':
        return { icon: '🕯', sub: '已拾', clearedMark: true };
      case 'enemy':
      case 'elite':
        return { icon: '⚔', sub: '已清', clearedMark: true };
      case 'trap':
        return { icon: '⚙', sub: '已拆', clearedMark: true };
      case 'event':
        return { icon: '❓', sub: '已遇', clearedMark: true };
      case 'shrine':
        return { icon: '⛲', sub: '已祈', clearedMark: true };
      default:
        return { icon: '·', clearedMark: true };
    }
  }
  switch (tile.kind) {
    case 'enemy':
      return { icon: '👾', sub: '魔物', tone: 'danger-tile' };
    case 'elite':
      return { icon: '👹', sub: '精英', tone: 'danger-tile' };
    case 'boss':
      return { icon: '☠', sub: '首领', tone: 'boss-tile' };
    case 'secret':
      return { icon: '🌀', sub: '秘境', tone: 'secret-tile' };
    case 'event':
      return { icon: '❓', sub: '奇遇', tone: 'secret-tile' };
    case 'shrine':
      return { icon: '⛲', sub: '古坛', tone: 'treasure-tile' };
    case 'key':
      return { icon: '🗝', sub: '钥匙', tone: 'treasure-tile' };
    case 'chest':
      return { icon: '🧰', sub: '铁箱', tone: 'treasure-tile' };
    case 'mine':
      return { icon: '⛏', sub: '矿脉', tone: 'treasure-tile' };
    case 'brazier':
      return { icon: '🔥', sub: '火盆', tone: 'treasure-tile' };
    case 'camp':
      return { icon: '⛺', sub: '营地', tone: 'treasure-tile' };
    case 'caravan':
      return { icon: '🔔', sub: '商队', tone: 'treasure-tile' };
    case 'oil':
      return { icon: '🕯', sub: '灯油', tone: 'treasure-tile' };
    case 'trap':
      return torch >= 60 ? { icon: '⚙', sub: '暗刺', tone: 'danger-tile' } : { icon: '·' };
    default:
      return { icon: '' };
  }
}

export const ExpeditionView: React.FC<Props> = (props) => {
  const { state } = props;
  const exp = state.expedition!;
  const [drawer, setDrawer] = useState<'none' | 'bag' | 'seals' | 'retreat'>('none');

  if (exp.activeCombat) {
    return (
      <CombatView
        state={state}
        onCastSkill={props.onCastSkill}
        onAdvanceRound={props.onAdvanceRound}
        onSwapFront={props.onSwapFront}
        onFocusEnemy={props.onFocusEnemy}
        onUseConsumable={props.onUseCombatConsumable}
        onFinishVictory={props.onFinishVictory}
        onFinishDefeat={props.onFinishDefeat}
        onToggleAuto={props.onToggleAuto}
        onCycleSpeed={props.onCycleSpeed}
        onForceRetreat={() => props.onRetreat(false)}
      />
    );
  }

  if (exp.resultBanner) {
    return <ExpeditionResultView result={exp.resultBanner} onDismiss={props.onDismissResult} />;
  }

  const floor = exp.floor;
  const ch = CHAPTER_MAP[exp.chapterId];
  const visionR = getVisionRadius(
    exp.torch,
    state.buildings.wellhead,
    exp.chapterId === 'ch5' ? exp.sundialMode : undefined,
  );
  const torchPct = Math.round((exp.torch / exp.maxTorch) * 100);
  const torchBarClass =
    exp.torch >= 65 ? 'bar-torch-high' : exp.torch >= 30 ? 'bar-torch-mid' : 'bar-torch-low';
  const torchStateLabel =
    exp.torch >= 65
      ? '亮灯'
      : exp.torch >= 30
        ? '昏光'
        : exp.torch > 0
          ? '暗行(+20%掉)'
          : `熄灯·余${Math.max(0, 3 - (exp.darkSteps ?? 0))}步`;

  const headerTitle = ch
    ? `第${ch.num}章·${ch.name} · ${floor.layer}层`
    : `无尽深度 ${exp.endlessDepth} · ${floor.layer}层`;
  const themeClass = ch ? `theme-${ch.theme}` : 'theme-ch6';

  // Smooth radial lantern halo centered on player's tile
  const lightCenterX = ((floor.playerX + 0.5) / floor.width) * 100;
  const lightCenterY = ((floor.playerY + 0.5) / floor.height) * 100;
  const lightPctRadius = Math.max(16, Math.min(54, (visionR / floor.width) * 100 * 1.45));
  const lightColor = exp.torch >= 30 ? 'rgba(240, 156, 74, 0.22)' : 'rgba(179, 58, 45, 0.22)';

  const currTile = getTile(floor, floor.playerX, floor.playerY);
  const canSafeRetreatNow = Boolean(currTile && (currTile.kind === 'brazier' || currTile.kind === 'entrance'));

  const partyClasses = new Set(
    exp.partyIds.map((id) => state.adventurers.find((a) => a.id === id)?.classId).filter(Boolean),
  );
  const mapConsumables = CONSUMABLE_LIST.filter(
    (c) => c.usableInMap && (exp.consumables[c.id] ?? 0) > 0,
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
      {/* Top Torchlight Header */}
      <div className="top-bar" style={{ borderBottomColor: exp.torch < 30 ? 'var(--danger)' : 'var(--border)' }}>
        <div className="row" style={{ marginBottom: 4 }}>
          <strong style={{ fontFamily: 'var(--font-serif)', color: 'var(--text-bright)' }}>
            {headerTitle}
          </strong>
          <div className="row-wrap">
            {exp.chapterId === 'ch3' && (
              <span className={`pill ${exp.heat >= 60 ? 'pill-danger' : 'pill-ember'}`}>
                🔥燥热 {exp.heat}%
              </span>
            )}
            {exp.chapterId === 'ch4' && (
              <span className={`pill ${exp.spore >= 60 ? 'pill-danger' : ''}`}>
                🍄幻觉 {exp.spore}%
              </span>
            )}
            {exp.chapterId === 'ch5' && (
              <button className="btn btn-sm btn-primary" style={{ padding: '2px 8px', fontSize: 12 }} onClick={props.onToggleSundial}>
                {exp.sundialMode === 'light' ? '☀ 炽光态' : '🌑 暗影态'}
              </button>
            )}
            <span className="pill pill-ember">余温 {exp.ember}</span>
            <span className="pill pill-gold">行银 {exp.unbanked.silver}</span>
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <span
            className="small"
            style={{
              whiteSpace: 'nowrap',
              color: exp.torch < 30 ? 'var(--danger-bright)' : 'var(--ember-bright)',
            }}
          >
            🕯 {Math.round(exp.torch)}% · {torchStateLabel}
          </span>
          <div className="bar-track" style={{ flex: 1 }}>
            <div className={`bar-fill ${torchBarClass}`} style={{ width: `${Math.min(100, torchPct)}%` }} />
          </div>
        </div>
        {exp.torch <= 0 && (
          <div
            className="small"
            style={{
              marginTop: 6,
              padding: '5px 8px',
              borderRadius: 6,
              background: 'rgba(196, 60, 47, 0.14)',
              border: '1px solid var(--danger)',
              color: 'var(--danger-bright)',
              fontWeight: 700,
              textAlign: 'center',
            }}
          >
            ☠ 提灯已熄 · 盲行倒数：还可走 {Math.max(0, 3 - (exp.darkSteps ?? 0))} / 3 步（归零全队消失阵亡！）
          </div>
        )}
      </div>

      {/* Main Content: Party Strip + 7x7 Fog Dungeon Grid */}
      <div className="main-content" style={{ paddingTop: 10 }}>
        {/* Compact Party HP Strip */}
        <div className="hero-strip" style={{ marginBottom: 8 }}>
          {exp.partyIds.map((aid, idx) => {
            const adv = state.adventurers.find((a) => a.id === aid)!;
            const stats = getAdventurerStats(adv, state.equipment, state.classBlessings);
            const effMaxHp = Math.round(stats.maxHp * getRationTier(state).hpMult);
            const hp = exp.partyHp[aid] ?? effMaxHp;
            return (
              <div key={aid} className={`hero-mini ${idx === 0 ? 'front' : ''}`} style={{ padding: '6px 6px' }}>
                <div className="row" style={{ gap: 5, justifyContent: 'flex-start' }}>
                  <Portrait idOrCode={adv.code} alt={adv.name} size={28} star={adv.star} round />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row">
                      <strong style={{ fontSize: 11, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {adv.name.slice(0, 4)}
                      </strong>
                    </div>
                    <div style={{ fontSize: 9, color: 'var(--gold)', lineHeight: 1 }}>
                      {getStarLabel(adv.star)}
                    </div>
                  </div>
                </div>
                <div className="bar-track" style={{ height: 6, margin: '4px 0 2px' }}>
                  <div className="bar-fill bar-hp" style={{ width: `${(hp / effMaxHp) * 100}%` }} />
                </div>
                <div style={{ fontSize: 10 }}>
                  {hp}/{effMaxHp}
                </div>
              </div>
            );
          })}
        </div>

        {/* 7x7 FOG-OF-WAR STONE DUNGEON (Explored tiles stay permanently clear!) */}
        <div className={`dungeon-frame ${themeClass}`}>
          <div
            className="dungeon-light-overlay"
            style={{
              background: `radial-gradient(circle at ${lightCenterX}% ${lightCenterY}%, ${lightColor} 0%, rgba(10,11,12,0) ${lightPctRadius}%)`,
            }}
          />

          <div className="dungeon-grid">
            {floor.tiles.map((tile) => {
              const isPlayer = tile.x === floor.playerX && tile.y === floor.playerY;
              const d = distToPlayer(floor, tile.x, tile.y);
              const inLight = d <= visionR;
              const isVisible = inLight || tile.explored;
              const isAdjacent = Math.abs(tile.x - floor.playerX) + Math.abs(tile.y - floor.playerY) === 1;
              const canStep = isAdjacent && tile.kind !== 'wall';
              const visState = isVisible ? 'lit' : 'unexplored';
              const visual = !isVisible ? { icon: '' } : renderTileVisual(tile, exp.torch);

              return (
                <button
                  key={`${tile.x}_${tile.y}`}
                  className={`tile-cell ${visState} ${tile.kind === 'wall' ? 'wall' : ''} ${
                    isPlayer ? 'player-tile' : ''
                  } ${canStep ? 'adjacent' : ''} ${visual.tone ?? ''} ${visual.clearedMark ? 'cleared-mark' : ''}`}
                  disabled={tile.kind === 'wall' || isPlayer || !isVisible}
                  onClick={() => props.onStepTile(tile.x, tile.y)}
                >
                  {isPlayer ? (
                    <div className="player-beacon">🕯</div>
                  ) : (
                    <>
                      <span>{visual.icon}</span>
                      {visual.sub && isVisible && <span className="tile-sub">{visual.sub}</span>}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Crisp 1-Line Step Feedback */}
        <div className="stage-subtitle" style={{ marginBottom: 8 }}>
          {exp.stepBanner}
        </div>

        {/* Compact Unbanked Strip */}
        <div className="row-wrap" style={{ justifyContent: 'center' }}>
          <span className="pill pill-gold">行银 {exp.unbanked.silver}</span>
          <span className="pill">铁 {exp.unbanked.iron}</span>
          <span className="pill">木 {exp.unbanked.wood}</span>
          {exp.unbanked.crystal > 0 && <span className="pill pill-ember">晶 {exp.unbanked.crystal}</span>}
          {exp.unbanked.items.length > 0 && (
            <span className="pill pill-good">装备 ×{exp.unbanked.items.length}</span>
          )}
        </div>
      </div>

      {/* Bottom Expedition Controls */}
      <div className="combat-controls" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
        <button className="btn btn-sm btn-ghost" onClick={() => setDrawer('bag')}>
          🎒 补给与背包
        </button>
        <button className="btn btn-sm btn-ghost" onClick={() => setDrawer('seals')}>
          🔥 火印({exp.seals.length})
        </button>
        <button
          className={`btn btn-sm ${canSafeRetreatNow ? 'btn-good' : 'btn-danger'}`}
          onClick={() => setDrawer('retreat')}
        >
          {canSafeRetreatNow ? '安全撤离' : '强行撤离'}
        </button>
      </div>

      {/* 1. Fire Seal 3-Choose-1 Modal */}
      {exp.pendingSealChoices && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="section-title" style={{ color: 'var(--ember-bright)' }}>
              🔥 选择本局火印（三选一）
            </div>
            {exp.pendingSealChoices.map((sid) => {
              const seal = SEALS_MAP[sid];
              if (!seal) return null;
              return (
                <div
                  key={sid}
                  className="card card-warm"
                  style={{ cursor: 'pointer' }}
                  onClick={() => props.onChooseSeal(sid)}
                >
                  <div className="row" style={{ marginBottom: 4 }}>
                    <strong style={{ color: 'var(--text-bright)' }}>{seal.name}</strong>
                    <span className="pill pill-ember">{seal.tag}</span>
                  </div>
                  <div className="small">{seal.desc}</div>
                </div>
              );
            })}
            <button
              className="btn btn-sm btn-ghost btn-block"
              disabled={Boolean(exp.sealRerolled) || exp.ember < 15}
              onClick={props.onRerollSeal}
            >
              {exp.sealRerolled
                ? '本轮已重掷过火印'
                : `🎲 重掷火印（耗 15 余温 · 当前 ${exp.ember}）`}
            </button>
          </div>
        </div>
      )}

      {/* 1b. Dungeon Oddity Event Modal */}
      {exp.activeEventId && !exp.pendingSealChoices && (() => {
        const ev = EVENTS_MAP[exp.activeEventId];
        if (!ev) return null;
        return (
          <div className="modal-backdrop">
            <div className="modal-card">
              <div className="section-title" style={{ color: 'var(--ember-bright)' }}>
                ❓ 奇遇 · {ev.title}
              </div>
              <div className="dialogue-box">
                <p>{ev.text}</p>
              </div>
              {!exp.eventResolvedText ? (
                <div>
                  {ev.options.map((opt, idx) => {
                    const lacksClass = opt.requireClass && !partyClasses.has(opt.requireClass);
                    const lacksSilver = opt.requireSilver != null && exp.unbanked.silver < opt.requireSilver;
                    const lacksEquip =
                      opt.requireEquip != null &&
                      !state.equipment.some(
                        (e) => e.itemId === opt.requireEquip && e.equippedBy && exp.partyIds.includes(e.equippedBy),
                      );
                    const disabled = Boolean(lacksClass || lacksSilver || lacksEquip);
                    return (
                      <button
                        key={idx}
                        className={`btn btn-block ${disabled ? 'btn-ghost' : 'btn-primary'}`}
                        style={{
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          textAlign: 'left',
                          marginBottom: 8,
                          padding: '9px 12px',
                        }}
                        disabled={disabled}
                        onClick={() => props.onResolveEvent(idx)}
                      >
                        <strong>{opt.label}</strong>
                        <span className="small" style={{ opacity: 0.9, fontWeight: 400, marginTop: 2 }}>
                          {opt.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div>
                  <div className="card card-warm small" style={{ color: 'var(--good-bright)', textAlign: 'center' }}>
                    ✓ {exp.eventResolvedText}
                  </div>
                  <button className="btn btn-primary btn-block" onClick={props.onCloseEvent}>
                    继续探索
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* 1c. Ancient Hearth Shrine Modal */}
      {exp.activeShrine && !exp.pendingSealChoices && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="section-title" style={{ color: 'var(--gold)' }}>
              ⛲ 祈火古坛
            </div>
            <div className="small muted" style={{ marginBottom: 10 }}>
              古老石坛中余烬未冷。你可以献祭换取赐福，或推倒石坛强夺守坛宝藏：
            </div>
            {!exp.shrineDone ? (
              <div>
                <button
                  className="btn btn-primary btn-block"
                  style={{ marginBottom: 8 }}
                  onClick={() => props.onResolveShrine('blood_lamp')}
                >
                  🩸 献血祈火（全队 -15%血 · 提灯满 100% +20余温）
                </button>
                <button
                  className={`btn btn-block ${exp.unbanked.silver >= 30 ? 'btn-good' : 'btn-ghost'}`}
                  style={{ marginBottom: 8 }}
                  disabled={exp.unbanked.silver < 30}
                  onClick={() => props.onResolveShrine('silver_seal')}
                >
                  🪙 祭银求印（耗 30 行银 · 获 1 枚火印三选一）
                </button>
                <button
                  className="btn btn-danger btn-block"
                  style={{ marginBottom: 8 }}
                  onClick={() => props.onResolveShrine('smash_elite')}
                >
                  ⚔ 推倒古坛（触发精英战 · 胜夺丰厚金属与火印）
                </button>
                <button className="btn btn-ghost btn-sm btn-block" onClick={props.onCloseShrine}>
                  礼貌离开
                </button>
              </div>
            ) : (
              <div>
                <div className="card card-warm small" style={{ textAlign: 'center', color: 'var(--good-bright)' }}>
                  ✓ {exp.stepBanner}
                </div>
                <button className="btn btn-primary btn-block" onClick={props.onCloseShrine}>
                  继续探索
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Icon-Driven Locked Iron Chest Modal (Zero Long Text!) */}
      {exp.activeChest && !exp.pendingSealChoices && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 38, marginBottom: 6 }}>🧰</div>
            <div className="section-title" style={{ justifyContent: 'center' }}>
              上锁的旧铁箱
            </div>
            {!exp.activeChest.opened ? (
              <>
                <div className="small muted" style={{ marginBottom: 14 }}>
                  {exp.torch >= 65
                    ? '灯火明亮，可以安全撬开锁扣'
                    : '光线昏暗，强行撬开可能触发暗簧'}
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => props.onOpenChest(true)}>
                    🔓 撬开铁箱
                  </button>
                  <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => props.onOpenChest(false)}>
                    跳过
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="card card-warm small" style={{ color: 'var(--good-bright)' }}>
                  {exp.activeChest.resultText}
                </div>
                <button className="btn btn-primary btn-block" onClick={props.onCloseChest}>
                  收好继续
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* 3. Brazier Modal */}
      {exp.activeBrazierNode && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 36, marginBottom: 4 }}>🔥</div>
            <div className="section-title" style={{ justifyContent: 'center', color: 'var(--ember-bright)' }}>
              井下旧火盆
            </div>
            <p className="small muted">全队回 30% 血 · 灯火 +25% · 背包物资安全入库（每座火盆仅限使用一次）</p>
            {!exp.brazierBanked ? (
              <button className="btn btn-primary btn-block" onClick={props.onBrazierBank}>
                点亮火盆 · 休整并安全入库
              </button>
            ) : (
              <div>
                <div className="card card-warm small" style={{ color: 'var(--good-bright)' }}>
                  ✓ 已恢复并安全送回炉城！
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <button className="btn btn-good" style={{ flex: 1 }} onClick={() => props.onRetreat(true)}>
                    安全回城
                  </button>
                  <button className="btn btn-primary" style={{ flex: 1 }} onClick={props.onCloseBrazier}>
                    继续探索
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Camp Modal */}
      {exp.activeCampNode && !exp.pendingSealChoices && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="row" style={{ marginBottom: 8 }}>
              <div className="section-title" style={{ margin: 0 }}>
                ⛺ 地下营地
              </div>
              <span className="pill pill-ember">余温 {exp.ember}</span>
            </div>
            {!exp.campActionDone ? (
              <div>
                <button
                  className="btn btn-good btn-block"
                  style={{ marginBottom: 8 }}
                  onClick={() => props.onCampAction('heal')}
                >
                  扎营疗伤（全队回 45% 血）
                </button>
                <button
                  className="btn btn-primary btn-block"
                  style={{ marginBottom: 10 }}
                  disabled={exp.ember < 25}
                  onClick={() => props.onCampAction('seal')}
                >
                  提炼火印三选一（耗 25 余温）
                </button>
                {CAMP_MODS_LIST.filter(
                  (m) => !exp.campMods.includes(m.id) && (m.classReq === null || partyClasses.has(m.classReq)),
                ).map((m) => (
                  <button
                    key={m.id}
                    className="btn btn-sm btn-ghost btn-block"
                    style={{
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      textAlign: 'left',
                      marginBottom: 6,
                    }}
                    disabled={exp.ember < m.cost}
                    onClick={() => props.onCampAction('mod', m.id)}
                  >
                    <strong>
                      {m.name}（{m.cost} 余温）
                    </strong>
                    <span className="muted" style={{ fontSize: 12, fontWeight: 400 }}>
                      {m.desc}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <button className="btn btn-primary btn-block" onClick={props.onCloseCamp}>
                拔营出发
              </button>
            )}
          </div>
        </div>
      )}

      {/* 5. Mine Gather Modal */}
      {exp.activeGatherNode && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 34, marginBottom: 4 }}>⛏</div>
            <div className="section-title" style={{ justifyContent: 'center' }}>
              井底矿脉
            </div>
            {!exp.gatherDone ? (
              <div className="row" style={{ gap: 8, marginTop: 10 }}>
                <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => props.onGather(false)}>
                  常规开采
                </button>
                <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => props.onGather(true)}>
                  深挖双倍 (-6%灯)
                </button>
              </div>
            ) : (
              <button className="btn btn-primary btn-block" onClick={props.onCloseGather}>
                收入背包
              </button>
            )}
          </div>
        </div>
      )}

      {/* 6. Caravan Modal */}
      {exp.activeCaravan && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="row" style={{ marginBottom: 8 }}>
              <div className="section-title" style={{ margin: 0 }}>
                🔔 铜铃商车
              </div>
              <span className="pill pill-gold">行银 {exp.unbanked.silver}</span>
            </div>
            {exp.activeCaravan.offers.map((off) => {
              const isFree = exp.seals.includes('S15') && !exp.emptyBoxUsed;
              const price = isFree ? 0 : off.price;
              return (
                <div key={off.id} className="card" style={{ padding: 9 }}>
                  <div className="row">
                    <div style={{ flex: 1 }}>
                      <strong style={{ color: 'var(--text-bright)' }}>{off.name}</strong>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {off.desc}
                      </div>
                    </div>
                    <button
                      className={`btn btn-sm ${!off.bought && exp.unbanked.silver >= price ? 'btn-primary' : 'btn-ghost'}`}
                      disabled={off.bought || exp.unbanked.silver < price}
                      onClick={() => props.onBuyCaravan(off.id)}
                    >
                      {off.bought ? '已售' : isFree ? '免费' : `${price} 行银`}
                    </button>
                  </div>
                </div>
              );
            })}
            <div className="row" style={{ gap: 6, marginBottom: 8 }}>
              <button
                className="btn btn-sm btn-ghost"
                style={{ flex: 1 }}
                disabled={exp.activeCaravan.lampRefilled || exp.unbanked.silver < 8}
                onClick={props.onCaravanRefill}
              >
                {exp.activeCaravan.lampRefilled ? '已补灯' : '补灯+15% (8银)'}
              </button>
              <button
                className="btn btn-sm btn-ghost"
                style={{ flex: 1 }}
                disabled={exp.unbanked.wood + exp.unbanked.iron <= 0}
                onClick={props.onCaravanSellMats}
              >
                卖木铁换行银
              </button>
            </div>
            {exp.unbanked.items.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                {exp.unbanked.items.map((it) => (
                  <div key={it.uid} className="row small" style={{ marginBottom: 4 }}>
                    <span>{EQUIPMENT_MAP[it.itemId]?.name}</span>
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => props.onCaravanSellEquip(it.uid)}
                    >
                      卖 +{getSellPrice(it.itemId, state)} 行银
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button className="btn btn-primary btn-block" onClick={props.onCloseCaravan}>
              离开商车
            </button>
          </div>
        </div>
      )}

      {/* Drawers */}
      {drawer === 'bag' && (
        <div className="modal-backdrop" onClick={() => setDrawer('none')}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-title">
              <span>补给与背包</span>
              <button className="btn btn-sm btn-ghost" onClick={() => setDrawer('none')}>
                关闭
              </button>
            </div>
            {mapConsumables.length > 0 ? (
              mapConsumables.map((c) => (
                <div key={c.id} className="card" style={{ padding: 9 }}>
                  <div className="row">
                    <div className="small">
                      <strong>
                        {c.name} ×{exp.consumables[c.id]}
                      </strong>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {c.desc}
                      </div>
                    </div>
                    <button className="btn btn-sm btn-good" onClick={() => props.onUseMapConsumable(c.id)}>
                      使用
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="muted small" style={{ marginBottom: 10 }}>
                暂无可用战外补给。
              </div>
            )}
            <div className="divider" />
            <div className="small">
              未入库：行银 {exp.unbanked.silver} · 铁 {exp.unbanked.iron} · 木 {exp.unbanked.wood} · 晶 {exp.unbanked.crystal}
            </div>
            {exp.bankedSummary.silver + exp.bankedSummary.iron > 0 && (
              <div className="small" style={{ color: 'var(--good-bright)', marginTop: 4 }}>
                ✓ 火盆已安全入库：银 {exp.bankedSummary.silver} · 铁 {exp.bankedSummary.iron}
              </div>
            )}
          </div>
        </div>
      )}

      {drawer === 'seals' && (
        <div className="modal-backdrop" onClick={() => setDrawer('none')}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-title">
              <span>本局火印</span>
              <button className="btn btn-sm btn-ghost" onClick={() => setDrawer('none')}>
                关闭
              </button>
            </div>
            {exp.seals.map((sid) => {
              const s = SEALS_MAP[sid];
              return s ? (
                <div key={sid} className="card card-warm" style={{ padding: 9 }}>
                  <div className="row">
                    <strong>{s.name}</strong>
                    <span className="pill pill-ember">{s.tag}</span>
                  </div>
                  <div className="small muted" style={{ marginTop: 3 }}>
                    {s.desc}
                  </div>
                </div>
              ) : null;
            })}
          </div>
        </div>
      )}

      {drawer === 'retreat' && (
        <div className="modal-backdrop" onClick={() => setDrawer('none')}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-title">{canSafeRetreatNow ? '安全撤离回城' : '强行弃辎撤离'}</div>
            <p className="small muted">
              {canSafeRetreatNow
                ? '站在井绳入口或已点亮火盆旁，可安全带回全部背包物资！'
                : '在迷宫中途强撤会丢弃未入库的行银与材料，但可保全小队与装备。'}
            </p>
            <div className="row" style={{ gap: 8, marginTop: 12 }}>
              <button
                className={`btn ${canSafeRetreatNow ? 'btn-good' : 'btn-danger'}`}
                style={{ flex: 1 }}
                onClick={() => {
                  setDrawer('none');
                  props.onRetreat(canSafeRetreatNow);
                }}
              >
                确认撤离
              </button>
              <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setDrawer('none')}>
                继续探索
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
