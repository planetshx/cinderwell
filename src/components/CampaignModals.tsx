import React, { useState } from 'react';
import {
  ACHIEVEMENT_LIST,
  ALL_BOSSES,
  CAMPAIGN_CHAPTERS,
  CAMPAIGN_ENDINGS,
  CAMPAIGN_STORIES,
  ELITE_ENEMIES,
  EQUIPMENT_LIST,
  formatResourceCost,
  getEquipGrade,
  NORMAL_ENEMIES,
} from '../game/data';
import type { GameState } from '../game/types';
import { Portrait } from './Portrait';

interface StoryModalProps {
  state: GameState;
  onDismissStory: () => void;
  onChooseDecision: (storyId: string, choiceId: string) => void;
  onChooseEnding: (endingId: string) => void;
  onCloseEnding: () => void;
}

export const CampaignStoryOverlay: React.FC<StoryModalProps> = ({
  state,
  onDismissStory,
  onChooseDecision,
  onChooseEnding,
  onCloseEnding,
}) => {
  const camp = state.campaign;

  // 1. Active Ending Scroll Modal
  if (camp.activeEndingId && CAMPAIGN_ENDINGS[camp.activeEndingId]) {
    const end = CAMPAIGN_ENDINGS[camp.activeEndingId];
    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ borderColor: 'var(--gold)' }}>
          <div style={{ textAlign: 'center', marginBottom: 10 }}>
            <div className="pill pill-gold" style={{ marginBottom: 6 }}>
              ✦ 终章结局达成
            </div>
            <div className="section-title" style={{ justifyContent: 'center', fontSize: 21, color: '#ffd778' }}>
              {end.title}
            </div>
            <div className="small muted">{end.subtitle}</div>
          </div>
          <div className="dialogue-box">
            {end.lines.map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </div>
          <div className="card card-warm small" style={{ textAlign: 'center', color: 'var(--good-bright)' }}>
            ★ 已解锁【无尽井深】与星火级终极打造！可继续探索收集全部四大结局。
          </div>
          <button className="btn btn-primary btn-block" onClick={onCloseEnding}>
            合上账簿 · 返回栖火城
          </button>
        </div>
      </div>
    );
  }

  // 2. Final 4-Ending Choice Modal (after defeating 初代地日)
  if (camp.pendingEndingChoice) {
    const pacts = [
      camp.decisions.ch2_decision === 'ch2_share' || camp.decisions.ch2_decision === 'ch2_trade',
      camp.decisions.ch3_decision === 'ch3_preserve',
      camp.decisions.ch4_decision === 'ch4_pact',
    ].filter(Boolean).length;
    const canTrueEnding = pacts >= 2;
    const canSecretEnding = camp.relics.includes('rel_ch5') || camp.relics.length >= 3;

    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ borderColor: 'var(--gold)' }}>
          <div className="section-title" style={{ color: '#ffd778' }}>
            ✦ 地日之心 · 最终裁决
          </div>
          <div className="dialogue-box" style={{ fontSize: 14 }}>
            <p>裂心太阳缓缓平息，垂死的最初火种悬浮在掌炉人面前。</p>
            <p>七十二年长夜的终点就在眼前——你决定让这簇火焰为谁燃烧？</p>
          </div>

          <button
            className="btn btn-primary btn-block"
            style={{ flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left', marginBottom: 8 }}
            onClick={() => onChooseEnding('sun_return')}
          >
            <strong>结局 A · 烈日归天（返还天火脉）</strong>
            <span className="small" style={{ color: '#ffe2b8', fontWeight: 400 }}>
              拆毁七座地日，让白昼重临地表（地下归于寒冬）
            </span>
          </button>

          <button
            className={`btn btn-block ${canTrueEnding ? 'btn-good' : 'btn-ghost'}`}
            disabled={!canTrueEnding}
            style={{ flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left', marginBottom: 8 }}
            onClick={() => onChooseEnding('shared_twilight')}
          >
            <strong>真结局 B · 微光共昼（重铸双脉微光枢）</strong>
            <span className="small muted" style={{ fontWeight: 400 }}>
              {canTrueEnding
                ? '已集齐地下盟约！平分晨昏微光，地表与深渊共存'
                : `需在沉市/铸渊/菌海至少缔结 2 处盟约（当前 ${pacts}/2）`}
            </span>
          </button>

          <button
            className="btn btn-danger btn-block"
            style={{ flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left', marginBottom: 8 }}
            onClick={() => onChooseEnding('new_furnace_king')}
          >
            <strong>结局 C · 新炉之王（吞噬地日核心）</strong>
            <span className="small" style={{ color: '#ffcfc9', fontWeight: 400 }}>
              以栖火城取代旧王庭，成为统御深渊的新炉都
            </span>
          </button>

          <button
            className={`btn btn-block ${canSecretEnding ? 'btn-primary' : 'btn-ghost'}`}
            disabled={!canSecretEnding}
            style={{ flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left' }}
            onClick={() => onChooseEnding('lantern_keepers')}
          >
            <strong>隐藏结局 D · 长夜守灯（熄灭地日，自携底火）</strong>
            <span className="small muted" style={{ fontWeight: 400 }}>
              {canSecretEnding
                ? '已看透地日真相！以凡间底火领众人走向新纪元'
                : '需击败第五章隐藏首领或集齐至少 3 件档案室遗物'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  // 3. Pending Main Story / Major Decision Modal
  if (camp.pendingStoryId && CAMPAIGN_STORIES[camp.pendingStoryId]) {
    const story = CAMPAIGN_STORIES[camp.pendingStoryId];
    const hasChoices = Array.isArray(story.choices) && story.choices.length > 0;
    return (
      <div className="modal-backdrop">
        <div className="modal-card">
          <div className="section-title" style={{ color: 'var(--ember-bright)' }}>
            <span>📜 {story.title}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
            <Portrait idOrCode={story.speakerId} alt={story.title} size={86} />
          </div>
          <div className="dialogue-box">
            {story.lines.map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </div>

          {hasChoices ? (
            <div>
              {story.choices!.map((ch) => (
                <button
                  key={ch.id}
                  className="btn btn-primary btn-block"
                  style={{
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    textAlign: 'left',
                    marginBottom: 8,
                    padding: '10px 12px',
                  }}
                  onClick={() => onChooseDecision(story.id, ch.id)}
                >
                  <strong>{ch.label}</strong>
                  <span className="small" style={{ color: '#ffe2b8', fontWeight: 400, marginTop: 2 }}>
                    {ch.hint}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <button className="btn btn-primary btn-block" onClick={onDismissStory}>
              记入栖火城纪事
            </button>
          )}
        </div>
      </div>
    );
  }

  return null;
};

export const ArchiveModal: React.FC<{
  state: GameState;
  onClose: () => void;
  onClaimAchievement: (achId: string) => void;
}> = ({ state, onClose, onClaimAchievement }) => {
  const [tab, setTab] = useState<'campaign' | 'achievements' | 'codex'>('campaign');
  const camp = state.campaign;
  const scalePct = ((camp.worldScale + 6) / 12) * 100;
  const scaleLabel =
    camp.worldScale >= 2 ? '偏向地表' : camp.worldScale <= -2 ? '偏向地下盟约' : '两界平衡';

  const ach = state.achievements ?? { unlocked: [], claimed: [], stats: { eventsDone: 0, patrolsDone: 0, darkSaves: 0, diceJackpots: 0 } };
  const claimableAch = ach.unlocked.filter((id) => !ach.claimed.includes(id)).length;
  const allEnemies = [...NORMAL_ENEMIES, ...ELITE_ENEMIES, ...ALL_BOSSES];
  const seenEnemies = new Set(state.codex?.enemies ?? []);
  const seenEquip = new Set(state.codex?.equipment ?? []);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="section-title">
          <span>📜 栖火城档案室</span>
          <button className="btn btn-sm btn-ghost" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="subtabs">
          <button className={`subtab ${tab === 'campaign' ? 'active' : ''}`} onClick={() => setTab('campaign')}>
            📜 战役
          </button>
          <button className={`subtab ${tab === 'achievements' ? 'active' : ''}`} onClick={() => setTab('achievements')}>
            🏆 成就({ach.claimed.length}/{ACHIEVEMENT_LIST.length})
            {claimableAch > 0 && <span className="tab-dot" />}
          </button>
          <button className={`subtab ${tab === 'codex' ? 'active' : ''}`} onClick={() => setTab('codex')}>
            📖 图鉴
          </button>
        </div>

        {tab === 'campaign' && (
          <>
            {/* Two-World Scale & Factions */}
            <div className="card card-warm">
              <div className="row" style={{ marginBottom: 4 }}>
                <strong className="small">两界天平</strong>
                <span className="pill pill-ember">{scaleLabel}</span>
              </div>
              <div className="row muted" style={{ fontSize: 11, marginBottom: 3 }}>
                <span>地下遗民</span>
                <span>地表栖火城</span>
              </div>
              <div className="bar-track" style={{ marginBottom: 10 }}>
                <div className="bar-fill bar-torch-high" style={{ width: `${scalePct}%` }} />
              </div>
              <div className="row-wrap">
                <span className="pill">栖火城 {camp.factions.surface}</span>
                <span className="pill">沉市 {camp.factions.sunken}</span>
                <span className="pill">铸渊 {camp.factions.forge}</span>
                <span className="pill">菌海 {camp.factions.mycelium}</span>
              </div>
            </div>

            {/* 6 Hidden Boss Relics */}
            <div className="section-title" style={{ fontSize: 15, marginTop: 10 }}>
              <span>秘境遗物陈列架（{camp.relics.length}/6）</span>
            </div>
            {CAMPAIGN_CHAPTERS.map((ch) => {
              const owned = camp.relics.includes(ch.relic.id);
              return (
                <div key={ch.relic.id} className={`card ${owned ? 'card-warm' : ''}`} style={{ padding: 9 }}>
                  <div className="row">
                    <div>
                      <strong className="small" style={{ color: owned ? 'var(--gold)' : 'var(--text-muted)' }}>
                        {owned ? `✦ ${ch.relic.name}` : `？ 第 ${ch.num} 章秘境遗物`}
                      </strong>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {owned ? ch.relic.desc : `击败第 ${ch.num} 章【${ch.name}】第 2 层秘境首领获得`}
                      </div>
                    </div>
                    {owned && <span className="pill pill-good">已生效</span>}
                  </div>
                </div>
              );
            })}

            {/* Unlocked Endings */}
            <div className="section-title" style={{ fontSize: 15, marginTop: 10 }}>
              <span>已达成结局（{camp.endingsUnlocked.length}/4）</span>
            </div>
            <div className="row-wrap" style={{ marginBottom: 8 }}>
              {Object.values(CAMPAIGN_ENDINGS).map((end) => {
                const got = camp.endingsUnlocked.includes(end.id);
                return (
                  <span key={end.id} className={`pill ${got ? 'pill-gold' : ''}`}>
                    {got ? `✦ ${end.title}` : '？ 未解锁结局'}
                  </span>
                );
              })}
            </div>

            {/* Recorded Story Chapters */}
            <div className="section-title" style={{ fontSize: 15, marginTop: 10 }}>
              <span>已收录主线纪事（{camp.seenStories.length}）</span>
            </div>
            {camp.seenStories.length === 0 ? (
              <div className="muted small">踏入枯井后将自动收录主线纪事。</div>
            ) : (
              camp.seenStories.map((sid) => {
                const st = CAMPAIGN_STORIES[sid];
                return st ? (
                  <div key={sid} className="card" style={{ padding: 8 }}>
                    <strong className="small" style={{ color: 'var(--text-bright)' }}>
                      {st.title}
                    </strong>
                    <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                      {st.lines[0]}
                    </div>
                  </div>
                ) : null;
              })
            )}
          </>
        )}

        {tab === 'achievements' && (
          <div>
            <div className="card card-warm small" style={{ padding: '8px 10px' }}>
              🏆 已领成就 <strong>{ach.claimed.length}</strong> 项 · 永久城邦光环：全体冒险家 生命 +
              {ach.claimed.length * 2}、攻击 +{Math.floor(ach.claimed.length * 0.5)}
            </div>
            {ACHIEVEMENT_LIST.map((item) => {
              const unlocked = ach.unlocked.includes(item.id);
              const claimed = ach.claimed.includes(item.id);
              return (
                <div key={item.id} className={`card ${unlocked && !claimed ? 'card-warm' : ''}`} style={{ padding: 9 }}>
                  <div className="row">
                    <div style={{ flex: 1 }}>
                      <strong className="small" style={{ color: unlocked ? 'var(--text-bright)' : 'var(--text-muted)' }}>
                        {claimed ? '✓ ' : unlocked ? '★ ' : '🔒 '}
                        {item.title}
                      </strong>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {item.desc}
                      </div>
                      <div className="small" style={{ color: 'var(--gold)', marginTop: 2 }}>
                        奖励：{formatResourceCost(item.reward, ' · ')}
                      </div>
                    </div>
                    <button
                      className={`btn btn-sm ${unlocked && !claimed ? 'btn-primary' : 'btn-ghost'}`}
                      disabled={!unlocked || claimed}
                      onClick={() => onClaimAchievement(item.id)}
                    >
                      {claimed ? '已领' : unlocked ? '领取' : '未达成'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'codex' && (
          <div>
            <div className="section-title" style={{ fontSize: 14 }}>
              <span>👾 魔物与首领图鉴（{seenEnemies.size}/{allEnemies.length}）</span>
            </div>
            <div className="row-wrap" style={{ marginBottom: 12 }}>
              {allEnemies.map((en) => {
                const seen = seenEnemies.has(en.id);
                return (
                  <span key={en.id} className={`pill ${seen ? 'pill-ember' : ''}`}>
                    {seen ? en.name : '？？？'}
                  </span>
                );
              })}
            </div>
            <div className="section-title" style={{ fontSize: 14 }}>
              <span>⚔ 装备收藏图鉴（{seenEquip.size}/{EQUIPMENT_LIST.length}）</span>
            </div>
            <div className="row-wrap">
              {EQUIPMENT_LIST.map((eq) => {
                const seen = seenEquip.has(eq.id);
                const g = getEquipGrade(eq);
                return (
                  <span key={eq.id} className={seen ? `grade-badge grade-${g.key}` : 'pill'}>
                    {seen ? `${g.symbol}${eq.name}` : '？'}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
