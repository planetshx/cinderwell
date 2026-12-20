import React, { useEffect, useRef } from 'react';
import { getHeroSkillLabel } from '../game/combat';
import { CHAPTER_RESOURCE_BY_KEY, CONSUMABLE_LIST, EQUIPMENT_MAP, getEquipGrade, getStarLabel } from '../game/data';
import type { GameState } from '../game/types';
import { Portrait } from './Portrait';
import { EnemySprite } from './Sprites';

interface Props {
  state: GameState;
  onCastSkill: (adventurerId: string) => void;
  onAdvanceRound: (autoCast: boolean) => void;
  onSwapFront: (adventurerId: string) => void;
  onFocusEnemy: (enemyUid: string) => void;
  onUseConsumable: (cid: string) => void;
  onFinishVictory: () => void;
  onFinishDefeat: () => void;
  onToggleAuto: () => void;
  onCycleSpeed: () => void;
  onForceRetreat: () => void;
}

export const CombatView: React.FC<Props> = ({
  state,
  onCastSkill,
  onAdvanceRound,
  onSwapFront,
  onFocusEnemy,
  onUseConsumable,
  onFinishVictory,
  onFinishDefeat,
  onToggleAuto,
  onCycleSpeed,
  onForceRetreat,
}) => {
  const exp = state.expedition!;
  const combat = exp.activeCombat!;
  const hideEnemyMult = exp.seals.includes('S14') && exp.torch <= 35;

  const advanceRef = useRef(onAdvanceRound);
  advanceRef.current = onAdvanceRound;

  useEffect(() => {
    if (!state.settings.autoCombat || combat.outcome !== 'ongoing') return;
    const ms = state.settings.combatSpeed === 3 ? 450 : state.settings.combatSpeed === 2 ? 720 : 1050;
    const timer = window.setTimeout(() => {
      advanceRef.current(true);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [state.settings.autoCombat, state.settings.combatSpeed, combat.round, combat.outcome]);

  const combatConsumables = CONSUMABLE_LIST.filter(
    (c) => c.usableInCombat && (exp.consumables[c.id] ?? 0) > 0,
  );

  // Order heroes left-to-right: back row on left, front row closest to enemies!
  const orderedHeroes = [...combat.heroes].sort((a, b) => Number(a.isFront) - Number(b.isFront));

  const attackers = new Set(combat.recentFx.map((f) => f.attackerId).filter(Boolean));
  const hitTargets = new Set(
    combat.recentFx
      .filter((f) => f.kind === 'hit' || f.kind === 'crit' || f.kind === 'arrow' || f.kind === 'fire' || f.kind === 'burn')
      .map((f) => f.targetId)
      .filter(Boolean),
  );

  return (
    <div className="combat-wrap">
      <div className="combat-arena">
        {/* Top Compact Combat Bar */}
        <div className="row" style={{ marginBottom: 8 }}>
          <div>
            <strong style={{ color: combat.isBoss ? 'var(--danger-bright)' : 'var(--text-bright)' }}>
              {combat.isBoss ? '☠ 缺灯者' : combat.isElite ? '★ 精英战' : '⚔ 井道交锋'}
            </strong>
            <span className="muted small" style={{ marginLeft: 8 }}>
              R{combat.round}
            </span>
          </div>
          <div className="row-wrap">
            {combat.lanternRotActive && <span className="pill pill-danger">灯蚀</span>}
            <span className={`pill ${exp.torch < 30 ? 'pill-danger' : 'pill-ember'}`}>
              🕯 {Math.round(exp.torch)}%
            </span>
          </div>
        </div>

        {/* SIDE-VIEW ANIMATED STAGE */}
        <div className={`battle-stage ${exp.torch < 30 ? 'dark-torch' : ''}`}>
          <div className="stage-lanes">
            {/* LEFT: 3 Hired Adventurers */}
            <div className="stage-side heroes">
              {orderedHeroes.map((h) => {
                const hpPct = Math.max(0, (h.hp / h.maxHp) * 100);
                const myFx = combat.recentFx.filter((f) => f.targetId === h.adventurerId);
                const isLunge = attackers.has(h.adventurerId);
                const isHit = hitTargets.has(h.adventurerId);

                return (
                  <div
                    key={`${h.adventurerId}_${combat.fxTick}`}
                    className={`actor-unit ${h.isFront ? 'front-unit' : ''} ${h.hp <= 0 ? 'dead' : ''} ${
                      isLunge ? 'lunge-right' : isHit ? 'hit-shake' : ''
                    }`}
                    onClick={() => {
                      if (!h.isFront && h.hp > 0 && combat.outcome === 'ongoing') {
                        onSwapFront(h.adventurerId);
                      }
                    }}
                  >
                    {/* Floating Damage / Heal / Shield Popups */}
                    {myFx.slice(-2).map((fx, idx) => (
                      <span
                        key={fx.id}
                        className={`fx-pop fx-${fx.kind}`}
                        style={{ top: -12 - idx * 16 }}
                      >
                        {fx.text}
                      </span>
                    ))}

                    <div style={{ fontSize: 10, color: 'var(--gold)', marginBottom: 2 }}>
                      {getStarLabel(h.star)}
                    </div>
                    <Portrait
                      idOrCode={h.code}
                      alt={h.name}
                      size={h.isFront ? 54 : 46}
                      star={h.star}
                    />

                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: h.isFront ? 'var(--ember-bright)' : 'var(--text-bright)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {h.name.slice(0, 4)}
                    </div>

                    <div className="bar-track" style={{ height: 6, marginTop: 2 }}>
                      <div className="bar-fill bar-hp" style={{ width: `${hpPct}%` }} />
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text)', marginTop: 1 }}>
                      {h.hp}
                      {h.shield > 0 && <span style={{ color: '#9dc6e0' }}>+{h.shield}🛡</span>}
                    </div>

                    <div className="pips" style={{ marginTop: 2 }}>
                      {Array.from({ length: h.maxCharge }).map((_, i) => (
                        <span
                          key={i}
                          className={`pip ${i < h.charge ? 'filled' : ''}`}
                          style={{ width: 7, height: 7 }}
                        />
                      ))}
                    </div>

                    <div className="row-wrap" style={{ justifyContent: 'center', marginTop: 2, gap: 2 }}>
                      {h.tauntTurns > 0 && <span style={{ fontSize: 10 }}>🛡嘲</span>}
                      {h.sunderTurns > 0 && <span style={{ fontSize: 10, color: '#ff7b6d' }}>破甲</span>}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* RIGHT: Enemies with Floating Intent Badges & Focus Crosshair */}
            <div className="stage-side enemies">
              {combat.enemies.map((en) => {
                const dead = en.hp <= 0;
                const hpPct = Math.max(0, (en.hp / en.maxHp) * 100);
                const nextIntent = en.intents[en.intentIndex % en.intents.length];
                const isDangerIntent =
                  nextIntent.type === 'charge' ||
                  nextIntent.type === 'boss_charge' ||
                  nextIntent.type === 'heavy' ||
                  nextIntent.type === 'boss_smash' ||
                  nextIntent.type === 'heavy_aoe';

                const isFocused = combat.focusEnemyUid === en.uid && !dead;
                const myFx = combat.recentFx.filter((f) => f.targetId === en.uid);
                const isLunge = attackers.has(en.uid);
                const isHit = hitTargets.has(en.uid);

                return (
                  <div
                    key={`${en.uid}_${combat.fxTick}`}
                    className={`actor-unit ${en.isBoss ? 'boss-unit' : ''} ${isFocused ? 'focused' : ''} ${
                      dead ? 'dead' : ''
                    } ${isHit ? 'hit-shake' : isLunge ? 'lunge-left' : ''}`}
                    onClick={() => {
                      if (!dead && combat.outcome === 'ongoing') onFocusEnemy(en.uid);
                    }}
                  >
                    {myFx.slice(-2).map((fx, idx) => (
                      <span
                        key={fx.id}
                        className={`fx-pop fx-${fx.kind}`}
                        style={{ top: -12 - idx * 16 }}
                      >
                        {fx.text}
                      </span>
                    ))}

                    {!dead && (
                      <div className={`stage-intent ${isDangerIntent || en.charging ? 'danger' : ''}`}>
                        {hideEnemyMult ? (isDangerIntent ? '⚠ 高危' : '?') : nextIntent.label}
                      </div>
                    )}

                    <EnemySprite
                      enemyId={en.enemyId}
                      isBoss={en.isBoss}
                      isElite={en.isElite}
                      size={en.isBoss ? 68 : en.isElite ? 54 : 46}
                    />

                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: en.isBoss ? 'var(--danger-bright)' : 'var(--text-bright)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {isFocused ? '🎯' : ''}
                      {en.name}
                    </div>

                    <div className="bar-track" style={{ height: 6, marginTop: 2 }}>
                      <div className="bar-fill bar-hp" style={{ width: `${hpPct}%` }} />
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text)', marginTop: 1 }}>
                      {en.hp}/{en.maxHp}
                      {en.shield > 0 && <span style={{ color: '#9dc6e0' }}> +{en.shield}🛡</span>}
                    </div>

                    <div className="row-wrap" style={{ justifyContent: 'center', marginTop: 2, gap: 3 }}>
                      {en.burn > 0 && <span style={{ fontSize: 10, color: '#ff9c42' }}>🔥{en.burn}</span>}
                      {en.sunderTurns > 0 && <span style={{ fontSize: 10, color: '#ff7b6d' }}>破</span>}
                      {en.markedTurns > 0 && <span style={{ fontSize: 10, color: 'var(--gold)' }}>🎯</span>}
                      {en.stunTurns > 0 && <span style={{ fontSize: 10, color: 'var(--good-bright)' }}>💫</span>}
                      {en.stealthTurns > 0 && <span style={{ fontSize: 10 }}>👁隐</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Crisp Single-Line Action Subtitle (Replaces Wall of Text!) */}
          <div className="stage-subtitle">{combat.lastBanner}</div>
        </div>

        <div className="muted" style={{ fontSize: 11, textAlign: 'center', marginBottom: 6 }}>
          点击敌方目标可切换集火 · 点击我方后排可切前排承伤
        </div>

        {/* Outcome Card */}
        {combat.outcome === 'victory' && combat.rewardSummary && (
          <div className="card card-warm">
            <div className="section-title" style={{ color: 'var(--good-bright)', marginBottom: 6 }}>
              战斗胜利！
            </div>
            <div className="row-wrap" style={{ marginBottom: 10 }}>
              <span className="pill pill-gold">行银 +{combat.rewardSummary.silver}</span>
              <span className="pill pill-ember">余温 +{combat.rewardSummary.ember}</span>
              <span className="pill">铁 +{combat.rewardSummary.iron}</span>
              <span className="pill">木 +{combat.rewardSummary.wood}</span>
              {combat.rewardSummary.crystal > 0 && (
                <span className="pill pill-ember">炉晶 +{combat.rewardSummary.crystal}</span>
              )}
              {combat.rewardSummary.chapterRes && (() => {
                const m = CHAPTER_RESOURCE_BY_KEY[combat.rewardSummary.chapterRes.key];
                return (
                  <span className="pill" style={{ borderColor: m.color, color: m.color }}>
                    {m.icon} {m.name} +{combat.rewardSummary.chapterRes.amount}
                  </span>
                );
              })()}
              <span className="pill pill-good">经验 +{combat.rewardSummary.exp}</span>
            </div>
            {combat.rewardSummary.dropEquip && (() => {
              const eqDef = EQUIPMENT_MAP[combat.rewardSummary.dropEquip.itemId];
              const g = getEquipGrade(eqDef);
              return (
                <div className="small row-wrap" style={{ color: 'var(--gold)', marginBottom: 8 }}>
                  <span>★ 掉落装备：</span>
                  <span className={`grade-badge grade-${g.key}`}>
                    {g.symbol} {g.label}
                  </span>
                  <strong>{eqDef?.name}</strong>
                </div>
              );
            })()}
            <button className="btn btn-primary btn-block" onClick={onFinishVictory}>
              {combat.isBoss
                ? '点亮火脉 · 凯旋回城'
                : combat.rewardSummary.dropSeal
                  ? '挑选本局火印'
                  : '返回地牢'}
            </button>
          </div>
        )}

        {combat.outcome === 'defeat' && (
          <div className="card card-danger">
            <div className="section-title" style={{ color: 'var(--danger-bright)' }}>
              小队力竭倒下
            </div>
            <button className="btn btn-danger btn-block" onClick={onFinishDefeat}>
              撤回栖火城结算
            </button>
          </div>
        )}
      </div>

      {/* Bottom Thumb-Zone Controls */}
      {combat.outcome === 'ongoing' && (
        <div className="combat-controls">
          <div className="skill-bar">
            {combat.heroes.map((h) => {
              const ready = h.hp > 0 && h.charge >= h.maxCharge;
              const label = getHeroSkillLabel(h);
              return (
                <button
                  key={h.adventurerId}
                  className={`skill-btn ${ready ? 'ready' : ''}`}
                  disabled={!ready}
                  onClick={() => onCastSkill(h.adventurerId)}
                >
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{label}</span>
                  <span style={{ fontSize: 11, color: ready ? '#ffd599' : 'var(--text-muted)' }}>
                    {h.name.slice(0, 4)} · {ready ? '释放!' : `${h.charge}/${h.maxCharge}`}
                  </span>
                </button>
              );
            })}
          </div>

          {combatConsumables.length > 0 && (
            <div className="row-wrap" style={{ marginBottom: 8 }}>
              {combatConsumables.map((c) => (
                <button
                  key={c.id}
                  className="btn btn-sm btn-ghost"
                  onClick={() => onUseConsumable(c.id)}
                  style={{ fontSize: 12, padding: '5px 8px' }}
                >
                  {c.name} ×{exp.consumables[c.id]}
                </button>
              ))}
            </div>
          )}

          <div className="row" style={{ gap: 6 }}>
            <button
              className="btn btn-primary"
              style={{ flex: 2 }}
              disabled={state.settings.autoCombat}
              onClick={() => onAdvanceRound(false)}
            >
              ⚔ 交锋回合
            </button>
            <button
              className={`btn ${state.settings.autoCombat ? 'btn-good' : 'btn-ghost'}`}
              style={{ flex: 1, fontSize: 13 }}
              onClick={onToggleAuto}
            >
              {state.settings.autoCombat ? '自动中' : '自动'}
            </button>
            <button className="btn btn-ghost" style={{ padding: '10px 10px', fontSize: 13 }} onClick={onCycleSpeed}>
              {state.settings.combatSpeed}x
            </button>
            {!combat.isBoss && (
              <button
                className="btn btn-ghost"
                style={{ padding: '10px 9px', fontSize: 12, color: 'var(--danger-bright)' }}
                onClick={onForceRetreat}
              >
                撤退
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
