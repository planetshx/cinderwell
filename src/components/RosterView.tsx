import React, { useState } from 'react';
import {
  BUILDINGS_DATA,
  formatResourceCost,
  getBuildingLevelDef,
  getResidentClassAuraLabel,
  getResidentLevelDef,
  getUnreadStoriesForResident,
  hasResourceCost,
  NPC_BIOS,
  NPC_STORIES,
  RESIDENT_LEVEL_CURVE,
  RESIDENT_MAX_LEVEL,
  type NpcStoryDef,
} from '../game/data';
import type { BuildingId, GameState, Resident } from '../game/types';
import { Portrait } from './Portrait';

interface Props {
  state: GameState;
  onAssignWork: (residentId: string, buildingId: BuildingId | null) => void;
  onUpgradeResident: (residentId: string) => void;
  onResolveStory: (storyId: string, choiceIndex: number) => { reply?: string; rewardText?: string };
}

const WORK_BUILDINGS: BuildingId[] = ['kitchen', 'lumber', 'smelter', 'workshop', 'market', 'infirmary', 'archive'];

export const RosterView: React.FC<Props> = ({ state, onAssignWork, onUpgradeResident, onResolveStory }) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeStory, setActiveStory] = useState<NpcStoryDef | null>(null);
  const [storyReply, setStoryReply] = useState<{ reply: string; rewardText: string } | null>(null);

  const selectedResident: Resident | null = state.residents.find((r) => r.id === selectedId) ?? null;
  const highestCh = state.campaign?.highestChapterUnlocked ?? 1;

  const builtWorkBuildings = WORK_BUILDINGS.filter(
    (bid) => state.buildings[bid] > 0 && (bid !== 'market' || state.marketUnlocked),
  );

  return (
    <div>
      <div className="section-title">
        <span>栖火城居民（{state.residents.length} 人）</span>
        <span className="muted small">负责留守生产与炉边闲谈</span>
      </div>

      {state.residents.map((res) => {
        const unreadStories = getUnreadStoriesForResident(res.id, state);
        const lv = res.level ?? 1;
        const lvDef = getResidentLevelDef(lv);
        const nextDef = RESIDENT_LEVEL_CURVE.find((l) => l.level === lv + 1);
        const lockedByCh = nextDef != null && highestCh < nextDef.reqChapter;
        const canUpgrade = nextDef?.cost != null && !lockedByCh && hasResourceCost(state.resources, nextDef.cost);

        return (
          <div key={res.id} className="card">
            <div className="row" style={{ alignItems: 'center', gap: 10 }}>
              <div onClick={() => setSelectedId(res.id)} style={{ cursor: 'pointer' }}>
                <Portrait idOrCode={res.id} alt={res.name} size={54} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }} onClick={() => setSelectedId(res.id)}>
                <div className="row-wrap" style={{ marginBottom: 3 }}>
                  <strong style={{ color: 'var(--text-bright)', fontSize: 16 }}>{res.name}</strong>
                  <span className="pill pill-ember">
                    Lv.{lv}/{RESIDENT_MAX_LEVEL}
                  </span>
                  {res.workBuilding ? (
                    <span className="pill pill-good">
                      {BUILDINGS_DATA.buildings[res.workBuilding].name}
                      {res.workBuilding === res.specialty ? ' ★' : ''}
                    </span>
                  ) : (
                    <span className="pill">待命</span>
                  )}
                </div>
                <div className="muted small">
                  {lvDef.title} · 效率 {Math.round(lvDef.workMult * 100)}% · 专精：{res.specialtyLabel}
                </div>
              </div>

              <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
                {unreadStories.length > 0 && (
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      setActiveStory(unreadStories[0]);
                      setStoryReply(null);
                    }}
                  >
                    💬 闲谈
                  </button>
                )}
                {nextDef ? (
                  <button
                    className={`btn btn-sm ${canUpgrade ? 'btn-good' : 'btn-ghost'}`}
                    disabled={!canUpgrade}
                    title={lockedByCh ? `需先开启第${nextDef.reqChapter}章` : formatResourceCost(nextDef.cost)}
                    onClick={() => onUpgradeResident(res.id)}
                  >
                    {lockedByCh ? `第${nextDef.reqChapter}章` : `⬆ Lv.${nextDef.level}`}
                  </button>
                ) : (
                  <span className="pill pill-gold">满级</span>
                )}
                <button className="btn btn-sm btn-ghost" onClick={() => setSelectedId(res.id)}>
                  详情
                </button>
              </div>
            </div>
            {nextDef && !lockedByCh && (
              <div className="small muted" style={{ marginTop: 4 }}>
                升级至 Lv.{nextDef.level}（效率 {Math.round(nextDef.workMult * 100)}%）：耗 {formatResourceCost(nextDef.cost)}
              </div>
            )}

            {builtWorkBuildings.length > 0 && (
              <>
                <div className="divider" />
                <div className="row-wrap">
                  {builtWorkBuildings.map((bid) => {
                    const active = res.workBuilding === bid;
                    const bDef = BUILDINGS_DATA.buildings[bid];
                    const lvDef = getBuildingLevelDef(bid, state.buildings[bid]) as { slots?: number };
                    const count = state.residents.filter((r) => r.workBuilding === bid).length;
                    const full = count >= (lvDef.slots ?? 0) && !active;
                    const isSpec = res.specialty === bid;
                    return (
                      <button
                        key={bid}
                        className={`btn btn-sm ${active ? 'btn-good' : 'btn-ghost'}`}
                        disabled={full}
                        onClick={() => onAssignWork(res.id, active ? null : bid)}
                        style={{ fontSize: 12, padding: '5px 8px' }}
                      >
                        {bDef.name}
                        {isSpec ? '★' : ''}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        );
      })}

      {/* NPC Bio & Story Archive Modal */}
      {selectedResident && (
        <div className="modal-backdrop" onClick={() => setSelectedId(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-title">
              <span>{selectedResident.name} · 栖火城居民</span>
              <button className="btn btn-sm btn-ghost" onClick={() => setSelectedId(null)}>
                关闭
              </button>
            </div>
            <div className="row" style={{ alignItems: 'flex-start', gap: 12, marginBottom: 10 }}>
              <Portrait idOrCode={selectedResident.id} alt={selectedResident.name} size={88} />
              <div style={{ flex: 1 }}>
                <div className="row-wrap" style={{ marginBottom: 6 }}>
                  <span className="pill pill-ember">
                    Lv.{selectedResident.level ?? 1}/{RESIDENT_MAX_LEVEL} · {getResidentLevelDef(selectedResident.level ?? 1).title}
                  </span>
                  <span className="pill">专精：{selectedResident.specialtyLabel}</span>
                </div>
                {NPC_BIOS[selectedResident.id] && (
                  <div className="small" style={{ color: 'var(--text)', lineHeight: 1.55 }}>
                    {NPC_BIOS[selectedResident.id]}
                  </div>
                )}
              </div>
            </div>

            {(() => {
              const lv = selectedResident.level ?? 1;
              const lvDef = getResidentLevelDef(lv);
              const nextDef = RESIDENT_LEVEL_CURVE.find((l) => l.level === lv + 1);
              const lockedByCh = nextDef != null && highestCh < nextDef.reqChapter;
              const canUpgrade =
                nextDef?.cost != null && !lockedByCh && hasResourceCost(state.resources, nextDef.cost);
              return (
                <div className="card card-warm">
                  <div className="row" style={{ marginBottom: 4 }}>
                    <strong className="small" style={{ color: 'var(--gold)' }}>
                      ★ 居民培养与炉火祝福
                    </strong>
                    <span className="pill pill-good">当前效率 {Math.round(lvDef.workMult * 100)}%</span>
                  </div>
                  <div className="small muted" style={{ marginBottom: 6 }}>
                    每升 1 级：岗位产出/功能强化 +22%，并永久赋予全体{getResidentClassAuraLabel(selectedResident.classId)}。
                  </div>
                  {nextDef ? (
                    <div className="row">
                      <span className="small muted">
                        {lockedByCh
                          ? `需先开启第 ${nextDef.reqChapter} 章`
                          : `耗 ${formatResourceCost(nextDef.cost)}`}
                      </span>
                      <button
                        className={`btn btn-sm ${canUpgrade ? 'btn-primary' : 'btn-ghost'}`}
                        disabled={!canUpgrade}
                        onClick={() => onUpgradeResident(selectedResident.id)}
                      >
                        {lockedByCh ? `第${nextDef.reqChapter}章开` : `升至 Lv.${nextDef.level}（${nextDef.title}）`}
                      </button>
                    </div>
                  ) : (
                    <div className="small" style={{ color: 'var(--gold)' }}>
                      已达【长明宗师】满阶，营地炉火因之常盛！
                    </div>
                  )}
                </div>
              );
            })()}

            {(() => {
              const unread = getUnreadStoriesForResident(selectedResident.id, state);
              const done = NPC_STORIES.filter(
                (s) =>
                  s.residentId === selectedResident.id &&
                  (state.completedStories ?? []).includes(s.id),
              );
              return (
                <div className="card">
                  <div className="row" style={{ marginBottom: done.length > 0 ? 8 : 0 }}>
                    <strong className="small" style={{ color: 'var(--ember-bright)' }}>
                      炉边往事（已记录 {done.length} 段）
                    </strong>
                    {unread.length > 0 && (
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          setActiveStory(unread[0]);
                          setStoryReply(null);
                        }}
                      >
                        💬 开启闲谈
                      </button>
                    )}
                  </div>
                  {done.length === 0 && unread.length === 0 && (
                    <div className="small muted">随着营地扩建与井下推进，将解锁更多闲谈。</div>
                  )}
                  {done.map((st) => (
                    <div key={st.id} className="small" style={{ marginTop: 6, color: 'var(--text)' }}>
                      <strong>✓ {st.title}</strong>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {st.lines[0]}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Campfire Dialogue Modal */}
      {activeStory && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (storyReply) {
              setActiveStory(null);
              setStoryReply(null);
            }
          }}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-title" style={{ color: 'var(--ember-bright)' }}>
              <span>
                💬 {state.residents.find((r) => r.id === activeStory.residentId)?.name} · {activeStory.title}
              </span>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => {
                  setActiveStory(null);
                  setStoryReply(null);
                }}
              >
                关闭
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
              <Portrait
                idOrCode={activeStory.residentId}
                alt={activeStory.title}
                size={96}
              />
            </div>

            <div className="dialogue-box">
              {activeStory.lines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>

            {!storyReply ? (
              <div>
                {activeStory.choices.map((ch, idx) => (
                  <button
                    key={idx}
                    className="btn btn-primary btn-block"
                    style={{
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      textAlign: 'left',
                      marginBottom: 8,
                      padding: '10px 12px',
                    }}
                    onClick={() => {
                      const res = onResolveStory(activeStory.id, idx);
                      setStoryReply({
                        reply: res.reply ?? ch.reply,
                        rewardText: res.rewardText ?? ch.rewardText,
                      });
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{ch.label}</span>
                    <span className="small" style={{ color: '#ffe2b8', fontWeight: 400, marginTop: 2 }}>
                      收获：{ch.rewardText}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div>
                <div className="dialogue-box" style={{ borderLeftColor: 'var(--good-bright)' }}>
                  <p>{storyReply.reply}</p>
                </div>
                <div className="card card-warm small" style={{ color: 'var(--good-bright)', textAlign: 'center' }}>
                  ✓ 获得：{storyReply.rewardText}
                </div>
                <button
                  className="btn btn-primary btn-block"
                  onClick={() => {
                    setActiveStory(null);
                    setStoryReply(null);
                  }}
                >
                  记下这段话
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
