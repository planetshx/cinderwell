import React, { useEffect, useRef, useState } from 'react';
import { AFFIX_MAP, EQUIPMENT_MAP, EXP_TABLE, getEquipGrade, getStarLabel } from '../game/data';
import { sound } from '../game/sound';
import type { ExpeditionResultBanner } from '../game/types';
import { Portrait } from './Portrait';

interface Props {
  result: ExpeditionResultBanner;
  onDismiss: () => void;
}

function getLevelAndPct(expVal: number): { level: number; pct: number; into: number; span: number } {
  let lv = 1;
  while (lv < 10 && expVal >= EXP_TABLE[lv + 1]) {
    lv += 1;
  }
  if (lv >= 10) {
    return { level: 10, pct: 100, into: EXP_TABLE[10], span: EXP_TABLE[10] };
  }
  const prev = EXP_TABLE[lv] ?? 0;
  const next = EXP_TABLE[lv + 1] ?? prev + 100;
  const span = Math.max(1, next - prev);
  const into = Math.max(0, Math.floor(expVal - prev));
  const pct = Math.min(100, Math.max(0, ((expVal - prev) / span) * 100));
  return { level: lv, pct, into, span };
}

export const ExpeditionResultView: React.FC<Props> = ({ result, onDismiss }) => {
  const [progress, setProgress] = useState(0);
  const [leveledIds, setLeveledIds] = useState<Record<string, boolean>>({});
  const chimedRef = useRef<Set<string>>(new Set());

  const isGood = result.status === 'victory' || result.status === 'retreat_safe';
  const heroes = result.heroes ?? [];
  const loot = result.loot ?? [];
  const lostLoot = result.lostLoot ?? [];
  const equipDrops = result.equipDrops ?? [];

  useEffect(() => {
    let rafId = 0;
    const startAt = performance.now() + 220; // tiny beat after modal enters
    const duration = 1150;

    const tick = (now: number) => {
      if (now < startAt) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const raw = Math.min(1, (now - startAt) / duration);
      // Ease-out cubic for satisfying deceleration
      const eased = 1 - Math.pow(1 - raw, 3);
      setProgress(eased);

      // Fire level-up celebration right as a hero crosses their level threshold!
      for (const h of heroes) {
        if (h.levelAfter > h.levelBefore && !chimedRef.current.has(h.id)) {
          const curExp = h.expBefore + (h.expAfter - h.expBefore) * eased;
          if (curExp >= (EXP_TABLE[h.levelBefore + 1] ?? Infinity)) {
            chimedRef.current.add(h.id);
            sound.victory();
            setLeveledIds((prev) => ({ ...prev, [h.id]: true }));
          }
        }
      }

      if (raw < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [heroes]);

  return (
    <div className="main-content" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div className={`card result-enter ${isGood ? 'card-warm' : 'card-danger'}`} style={{ padding: 14 }}>
        {/* Animated Header */}
        <div style={{ textAlign: 'center', marginBottom: 8 }}>
          <div style={{ fontSize: 28, lineHeight: 1.1, marginBottom: 4 }}>
            {result.status === 'victory'
              ? '🏆'
              : result.status === 'retreat_safe'
                ? '🪜'
                : result.status === 'dark_death'
                  ? '🪦'
                  : '🕯'}
          </div>
          <div
            className="section-title"
            style={{
              justifyContent: 'center',
              fontSize: 19,
              marginBottom: 2,
              color: isGood ? 'var(--ember-bright)' : 'var(--danger-bright)',
            }}
          >
            {result.title}
          </div>
          {result.subtitle && (
            <div className="muted" style={{ fontSize: 12 }}>
              {result.subtitle}
            </div>
          )}
        </div>

        <div className="divider" />

        {/* Two-Column Split: Left = Hero EXP/Level-Up Animation | Right = Dedicated Loot Column */}
        <div className="result-split">
          {/* LEFT COLUMN: PARTY EXP & LEVEL-UP */}
          <div className="result-col">
            <div className="result-col-head">⚔ 小队成长</div>
            {heroes.length === 0 ? (
              <div className="small muted">无队员记录</div>
            ) : (
              heroes.map((h, idx) => {
                const curExp = h.expBefore + (h.expAfter - h.expBefore) * progress;
                const { level: dispLv, pct } = getLevelAndPct(curExp);
                const didLevelUp = Boolean(leveledIds[h.id]) || (progress >= 1 && h.levelAfter > h.levelBefore);
                const dispGain = Math.round(h.expGained * progress);

                return (
                  <div
                    key={h.id}
                    className={`result-hero-card ${didLevelUp ? 'leveled-up' : ''}`}
                    style={{ animationDelay: `${idx * 90}ms` }}
                  >
                    <div className="row" style={{ gap: 7, alignItems: 'center', marginBottom: 5 }}>
                      <div style={h.fallen ? { filter: 'grayscale(0.9)', opacity: 0.7 } : undefined}>
                        <Portrait idOrCode={h.code} alt={h.name} size={34} star={h.star} round />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="row" style={{ gap: 4 }}>
                          <strong
                            style={{
                              fontSize: 12,
                              color: 'var(--text-bright)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {h.name}
                          </strong>
                          <span style={{ fontSize: 10, color: 'var(--gold)', flexShrink: 0 }}>
                            {getStarLabel(h.star)}
                          </span>
                        </div>
                        <div className="row" style={{ marginTop: 1 }}>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              color: didLevelUp ? 'var(--ember-bright)' : 'var(--text-muted)',
                            }}
                          >
                            Lv.{dispLv}
                            {didLevelUp ? ` ↑` : ''}
                          </span>
                          {h.expGained > 0 && (
                            <span style={{ fontSize: 10, color: 'var(--good-bright)', fontWeight: 700 }}>
                              +{dispGain} EXP
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {h.fallen ? (
                      <div className="pill pill-danger" style={{ fontSize: 10, width: '100%', justifyContent: 'center' }}>
                        🪦 已移入慰灵碑
                      </div>
                    ) : (
                      <>
                        <div className="bar-track" style={{ height: 7 }}>
                          <div
                            className={`bar-fill ${didLevelUp ? 'bar-torch-high' : 'bar-exp'}`}
                            style={{ width: `${pct}%`, transition: 'none' }}
                          />
                        </div>
                        {didLevelUp && (
                          <div className="levelup-badge">
                            ✨ 升级！Lv.{h.levelBefore} → Lv.{h.levelAfter}
                          </div>
                        )}
                        {h.injuredMin && (
                          <div style={{ fontSize: 10, color: 'var(--danger-bright)', marginTop: 3 }}>
                            🩹 休养 {h.injuredMin} 分钟
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* RIGHT COLUMN: DEDICATED LOOT & GEAR */}
          <div className="result-col">
            <div className="result-col-head">🎒 本次物资</div>

            {loot.length === 0 && equipDrops.length === 0 ? (
              <div className="small muted" style={{ padding: '6px 2px' }}>
                本次未带回物资
              </div>
            ) : (
              <div className="result-loot-list">
                {loot.map((item, idx) => {
                  const shown = Math.max(1, Math.round(item.amount * progress));
                  return (
                    <div
                      key={item.key}
                      className="result-loot-row"
                      style={{ animationDelay: `${120 + idx * 80}ms` }}
                    >
                      <span className="small" style={{ color: 'var(--text)' }}>
                        {item.icon} {item.label}
                      </span>
                      <strong
                        style={{
                          fontSize: 13,
                          fontVariantNumeric: 'tabular-nums',
                          color: item.color ?? 'var(--text-bright)',
                        }}
                      >
                        +{progress <= 0 ? 0 : shown}
                      </strong>
                    </div>
                  );
                })}
              </div>
            )}

            {equipDrops.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>
                  获得装备（×{equipDrops.length}）
                </div>
                {equipDrops.map((eq, idx) => {
                  const def = EQUIPMENT_MAP[eq.itemId];
                  if (!def) return null;
                  const g = getEquipGrade(def);
                  const af = eq.affixId ? AFFIX_MAP[eq.affixId] : null;
                  return (
                    <div
                      key={eq.uid}
                      className="result-loot-row"
                      style={{
                        animationDelay: `${260 + idx * 90}ms`,
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        gap: 2,
                      }}
                    >
                      <span className={`grade-badge grade-${g.key}`}>
                        {g.symbol} {g.label}
                      </span>
                      <strong style={{ fontSize: 12, color: 'var(--text-bright)' }}>
                        {af ? `${af.name}·` : ''}
                        {def.name}
                      </strong>
                    </div>
                  );
                })}
              </div>
            )}

            {lostLoot.length > 0 && (
              <div style={{ marginTop: 8, paddingTop: 6, borderTop: '1px dashed var(--border)' }}>
                <div style={{ fontSize: 11, color: 'var(--danger-bright)', marginBottom: 3 }}>
                  💨 背包遗失
                </div>
                {lostLoot.map((item) => (
                  <div key={item.key} className="row" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    <span>
                      {item.icon} {item.label}
                    </span>
                    <span>-{item.amount}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Extra Story / Milestone Highlights */}
        {result.lines.length > 0 && (
          <div className="result-milestones">
            {result.lines.map((line, i) => (
              <div
                key={i}
                className="result-milestone-line"
                style={{ animationDelay: `${300 + i * 90}ms` }}
              >
                • {line}
              </div>
            ))}
          </div>
        )}

        <button className="btn btn-primary btn-block" style={{ marginTop: 12 }} onClick={onDismiss}>
          {result.status === 'dark_death' ? '前往慰灵碑' : '返回栖火城'}
        </button>
      </div>
    </div>
  );
};
