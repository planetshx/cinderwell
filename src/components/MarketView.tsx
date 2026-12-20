import React, { useState } from 'react';
import {
  CONSUMABLE_LIST,
  EQUIPMENT_LIST,
  EQUIPMENT_MAP,
  formatResourceCost,
  getAdventurerStats,
  getBuyPrice,
  getEquipGrade,
  getSellPrice,
  getSlotName,
  hasResourceCost,
} from '../game/data';
import type { EquipmentInstance, GameState, ResourceCost } from '../game/types';

interface Props {
  state: GameState;
  onBuyEquipment: (itemId: string, equipTo?: string) => void;
  onBuyConsumable: (consumableId: string) => void;
  onSellEquipment: (uid: string) => void;
  onBuyback: (index: number) => void;
  onToggleLock: (uid: string) => void;
  onPlayDice: (bet: number) => { dice?: boolean[]; resultText?: string; won?: boolean };
}

type MarketTab = 'buy_eq' | 'buy_cons' | 'sell' | 'buyback' | 'dice';

function renderDiff(label: string, delta: number) {
  if (delta === 0) return null;
  return (
    <span key={label} className={delta > 0 ? 'stat-pos' : 'stat-neg'} style={{ marginRight: 6 }}>
      {label}
      {delta > 0 ? `+${delta}` : delta}
    </span>
  );
}

export const MarketView: React.FC<Props> = ({
  state,
  onBuyEquipment,
  onBuyConsumable,
  onSellEquipment,
  onBuyback,
  onToggleLock,
  onPlayDice,
}) => {
  const [tab, setTab] = useState<MarketTab>('buy_eq');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [confirmBigBuy, setConfirmBigBuy] = useState<{ itemId: string; price: number; equipTo?: string } | null>(null);
  const [confirmEnhancedSell, setConfirmEnhancedSell] = useState<EquipmentInstance | null>(null);
  const [diceResult, setDiceResult] = useState<{ dice: boolean[]; text: string; won: boolean } | null>(null);

  if (!state.marketUnlocked) {
    return (
      <div className="card card-warm" style={{ textAlign: 'center', padding: 24 }}>
        <div className="section-title" style={{ justifyContent: 'center' }}>
          井口集市尚未开张
        </div>
        <p className="muted">完成第一次下井远征返回栖火城后，铁砧铺与补给摊便会正式开张。</p>
      </div>
    );
  }

  const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
  const maxTier = Math.min(state.buildings.market, highestCh);
  const shopGear = EQUIPMENT_LIST.filter((e) => e.shopTier >= 1 && e.shopTier <= maxTier).sort(
    (a, b) => b.shopTier - a.shopTier,
  );
  const partyMembers = state.partyIds
    .map((id) => state.adventurers.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  const attemptBuyGear = (itemId: string, equipTo?: string) => {
    const def = EQUIPMENT_MAP[itemId];
    if (!def) return;
    const price = getBuyPrice(def.price, state);
    const fullCost: ResourceCost = { ...(def.buyMat ?? {}), silver: price };
    if (!hasResourceCost(state.resources, fullCost)) return;
    if (price > state.resources.silver / 3) {
      setConfirmBigBuy({ itemId, price, equipTo });
      return;
    }
    onBuyEquipment(itemId, equipTo);
    setSelectedItemId(null);
  };

  return (
    <div>
      <div className="row" style={{ marginBottom: 8 }}>
        <div className="section-title" style={{ margin: 0 }}>
          井口集市 · Lv.{state.buildings.market}/6
        </div>
        <span className="pill pill-gold">库银 {Math.floor(state.resources.silver)}</span>
      </div>

      {highestCh > state.buildings.market && (
        <div className="card card-warm small" style={{ padding: '7px 10px', marginBottom: 8 }}>
          已开启第 {highestCh} 章：前往「炉火 → 营地建造」扩建井口集市至 Lv.{state.buildings.market + 1}，可进货更高阶装备！
        </div>
      )}

      <div className="subtabs">
        <button className={`subtab ${tab === 'buy_eq' ? 'active' : ''}`} onClick={() => setTab('buy_eq')}>
          买装备
        </button>
        <button className={`subtab ${tab === 'buy_cons' ? 'active' : ''}`} onClick={() => setTab('buy_cons')}>
          买补给
        </button>
        <button className={`subtab ${tab === 'sell' ? 'active' : ''}`} onClick={() => setTab('sell')}>
          出售
        </button>
        <button className={`subtab ${tab === 'buyback' ? 'active' : ''}`} onClick={() => setTab('buyback')}>
          回购({state.buyback.length})
        </button>
        <button className={`subtab ${tab === 'dice' ? 'active' : ''}`} onClick={() => setTab('dice')}>
          🎲 骰盅
        </button>
      </div>

      {tab === 'buy_eq' &&
        shopGear.map((item) => {
          const price = getBuyPrice(item.price, state);
          const fullCost: ResourceCost = { ...(item.buyMat ?? {}), silver: price };
          const ownedCount = state.equipment.filter((e) => e.itemId === item.id).length;
          const selected = selectedItemId === item.id;
          const canAfford = hasResourceCost(state.resources, fullCost);
          const matText = item.buyMat ? ` + ${formatResourceCost(item.buyMat)}` : '';

          const previewInst: EquipmentInstance = {
            uid: 'preview',
            itemId: item.id,
            enhance: 0,
            locked: false,
            equippedBy: null,
          };

          const grade = getEquipGrade(item);

          return (
            <div
              key={item.id}
              className={`card card-grade-${grade.key} ${selected ? 'card-warm' : ''}`}
              onClick={() => setSelectedItemId(selected ? null : item.id)}
            >
              <div className="row">
                <div className="row-wrap">
                  <span className={`grade-badge grade-${grade.key}`}>
                    {grade.symbol} {grade.label}
                  </span>
                  <strong style={{ color: 'var(--text-bright)' }}>{item.name}</strong>
                  <span className="pill">{getSlotName(item.slot)}</span>
                  {ownedCount > 0 && <span className="pill pill-good">已有×{ownedCount}</span>}
                </div>
                <span className={`pill ${canAfford ? 'pill-gold' : 'pill-danger'}`}>
                  {price}银{matText}
                </span>
              </div>

              <div className="small" style={{ marginTop: 4, color: 'var(--text)' }}>
                {item.effectText}
              </div>

              {/* Direct +/- comparison for 3 party adventurers */}
              <div style={{ marginTop: 6, fontSize: 12 }} className="muted">
                {partyMembers.map((m) => {
                  const base = getAdventurerStats(m, state.equipment, state.classBlessings);
                  const next = getAdventurerStats(m, state.equipment, state.classBlessings, {
                    slot: item.slot,
                    instance: previewInst,
                  });
                  const diffs = [
                    renderDiff('血', next.maxHp - base.maxHp),
                    renderDiff('攻', next.atk - base.atk),
                    renderDiff('甲', next.arm - base.arm),
                    renderDiff('速', next.spd - base.spd),
                    renderDiff('暴%', Math.round((next.crit - base.crit) * 100)),
                    renderDiff('灯限', next.torchCapBonus - base.torchCapBonus),
                  ].filter(Boolean);
                  return (
                    <div key={m.id}>
                      对比 {m.name}：{diffs.length > 0 ? diffs : <span>数值持平</span>}
                    </div>
                  );
                })}
              </div>

              {selected && (
                <div
                  style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--border)' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="small muted" style={{ marginBottom: 6 }}>
                    购买后余额：{Math.floor(state.resources.silver - price)} 库银
                  </div>
                  <div className="row-wrap">
                    <button
                      className="btn btn-sm btn-primary"
                      disabled={!canAfford}
                      onClick={() => attemptBuyGear(item.id)}
                    >
                      买进仓库
                    </button>
                    {partyMembers.map((m) => (
                      <button
                        key={m.id}
                        className="btn btn-sm btn-ghost"
                        disabled={!canAfford}
                        onClick={() => attemptBuyGear(item.id, m.id)}
                      >
                        买给{m.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}

      {tab === 'buy_cons' && (
        <div>
          {CONSUMABLE_LIST.filter((c) => (c.reqChapter ?? 1) <= highestCh).map((cons) => {
            const price = getBuyPrice(cons.price, state);
            const fullCost: ResourceCost = { ...(cons.buyMat ?? {}), silver: price };
            const have = state.consumables[cons.id] ?? 0;
            const canAfford = hasResourceCost(state.resources, fullCost);
            const matText = cons.buyMat ? `·${formatResourceCost(cons.buyMat)}` : '';
            return (
              <div key={cons.id} className="card">
                <div className="row">
                  <div style={{ flex: 1 }}>
                    <div className="row-wrap">
                      <strong style={{ color: 'var(--text-bright)' }}>{cons.name}</strong>
                      <span className="pill">库存 {have}</span>
                    </div>
                    <div className="small muted" style={{ marginTop: 3 }}>
                      {cons.desc}（单局最多携 {cons.maxCarry}）
                    </div>
                  </div>
                  <button
                    className={`btn btn-sm ${canAfford ? 'btn-primary' : 'btn-ghost'}`}
                    disabled={!canAfford}
                    onClick={() => onBuyConsumable(cons.id)}
                  >
                    {price}币{matText}
                  </button>
                </div>
              </div>
            );
          })}
          {CONSUMABLE_LIST.some((c) => (c.reqChapter ?? 1) > highestCh) && (
            <div className="muted small" style={{ textAlign: 'center', marginTop: 6 }}>
              开启后续章节将陆续解锁火油瓶、烟雾弹、莹魄清心剂与曜石护灵符
            </div>
          )}
        </div>
      )}

      {tab === 'sell' && (
        <div>
          <div className="muted small" style={{ marginBottom: 8 }}>
            已穿戴与已上锁的装备不会误卖；卖出后可在本次集市原价回购最近 5 件。
          </div>
          {state.equipment.filter((e) => !e.equippedBy).length === 0 ? (
            <div className="card muted" style={{ textAlign: 'center' }}>
              仓库里暂无闲置装备可出售。
            </div>
          ) : (
            state.equipment
              .filter((e) => !e.equippedBy)
              .map((inst) => {
                const def = EQUIPMENT_MAP[inst.itemId];
                const grade = getEquipGrade(def);
                const sellVal = getSellPrice(inst.itemId, state);
                return (
                  <div key={inst.uid} className={`card card-grade-${grade.key}`}>
                    <div className="row">
                      <div style={{ flex: 1 }}>
                        <div className="row-wrap" style={{ marginBottom: 2 }}>
                          <span className={`grade-badge grade-${grade.key}`}>
                            {grade.symbol} {grade.label}
                          </span>
                          <strong style={{ color: 'var(--text-bright)' }}>
                            {def.name}
                            {inst.enhance > 0 ? ` +${inst.enhance}` : ''}
                          </strong>
                        </div>
                        <div className="small muted">{def.effectText}</div>
                      </div>
                      <div className="row-wrap">
                        <button
                          className={`btn btn-sm ${inst.locked ? 'btn-primary' : 'btn-ghost'}`}
                          onClick={() => onToggleLock(inst.uid)}
                        >
                          {inst.locked ? '🔒 已锁' : '🔓'}
                        </button>
                        <button
                          className="btn btn-sm btn-danger"
                          disabled={inst.locked}
                          onClick={() => {
                            if (inst.enhance > 0) setConfirmEnhancedSell(inst);
                            else onSellEquipment(inst.uid);
                          }}
                        >
                          卖 +{sellVal}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
          )}
        </div>
      )}

      {tab === 'dice' && (
        <div className="card card-warm" style={{ textAlign: 'center', padding: 16 }}>
          <div className="section-title" style={{ justifyContent: 'center' }}>
            🎲 七两的灯火骰盅
          </div>
          <div className="small muted" style={{ marginBottom: 12 }}>
            摇三枚明暗骰：三灯同明赢 3.2倍库银 + 1炉晶 · 双灯赢 1.45倍 · 单灯回半本 · 保底 8 次必出三灯！
          </div>
          <div className="row" style={{ justifyContent: 'center', gap: 14, marginBottom: 14 }}>
            {(diceResult?.dice ?? [true, true, true]).map((lit, i) => (
              <div
                key={i}
                style={{
                  width: 58,
                  height: 58,
                  borderRadius: 12,
                  border: `2px solid ${lit ? 'var(--ember)' : 'var(--border)'}`,
                  background: lit ? 'rgba(207, 94, 31, 0.14)' : 'var(--surface-2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 28,
                }}
              >
                {lit ? '🕯' : '🌑'}
              </div>
            ))}
          </div>
          {diceResult && (
            <div
              className="small"
              style={{
                marginBottom: 12,
                fontWeight: 700,
                color: diceResult.won ? 'var(--good-bright)' : 'var(--text)',
              }}
            >
              {diceResult.text}
            </div>
          )}
          <div className="small muted" style={{ marginBottom: 10 }}>
            当前保底进度：{state.dicePity ?? 0} / 8（满 8 次必出三灯大奖）
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button
              className="btn btn-primary"
              style={{ flex: 1 }}
              disabled={state.resources.silver < 25}
              onClick={() => {
                const res = onPlayDice(25);
                if (res.dice && res.resultText) {
                  setDiceResult({ dice: res.dice, text: res.resultText, won: Boolean(res.won) });
                }
              }}
            >
              🎲 押 25 银摇骰
            </button>
            <button
              className="btn btn-good"
              style={{ flex: 1 }}
              disabled={state.resources.silver < 60}
              onClick={() => {
                const res = onPlayDice(60);
                if (res.dice && res.resultText) {
                  setDiceResult({ dice: res.dice, text: res.resultText, won: Boolean(res.won) });
                }
              }}
            >
              🔥 押 60 银豪赌
            </button>
          </div>
        </div>
      )}

      {tab === 'buyback' && (
        <div>
          {state.buyback.length === 0 ? (
            <div className="card muted" style={{ textAlign: 'center' }}>
              暂无回购记录。
            </div>
          ) : (
            state.buyback.map((entry, idx) => {
              const def = EQUIPMENT_MAP[entry.item.itemId];
              const grade = getEquipGrade(def);
              return (
                <div key={`${entry.item.uid}_${idx}`} className={`card card-grade-${grade.key}`}>
                  <div className="row">
                    <div>
                      <div className="row-wrap" style={{ marginBottom: 2 }}>
                        <span className={`grade-badge grade-${grade.key}`}>
                          {grade.symbol} {grade.label}
                        </span>
                        <strong style={{ color: 'var(--text-bright)' }}>
                          {def.name}
                          {entry.item.enhance > 0 ? ` +${entry.item.enhance}` : ''}
                        </strong>
                      </div>
                      <div className="small muted">{def.effectText}</div>
                    </div>
                    <button
                      className="btn btn-sm btn-primary"
                      disabled={state.resources.silver < entry.sellPrice}
                      onClick={() => onBuyback(idx)}
                    >
                      原价回购 ({entry.sellPrice})
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* High-value purchase confirmation */}
      {confirmBigBuy && (
        <div className="modal-backdrop" onClick={() => setConfirmBigBuy(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-title">确认大额购置</div>
            <p className="small">
              购买 <strong>{EQUIPMENT_MAP[confirmBigBuy.itemId].name}</strong> 将花费{' '}
              <strong style={{ color: 'var(--gold)' }}>{confirmBigBuy.price} 库银</strong>（超过当前库银三分之一）。
            </p>
            <div className="row" style={{ marginTop: 12 }}>
              <button
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={() => {
                  onBuyEquipment(confirmBigBuy.itemId, confirmBigBuy.equipTo);
                  setConfirmBigBuy(null);
                  setSelectedItemId(null);
                }}
              >
                确认买下
              </button>
              <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setConfirmBigBuy(null)}>
                再想想
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Enhanced sell confirmation */}
      {confirmEnhancedSell && (
        <div className="modal-backdrop" onClick={() => setConfirmEnhancedSell(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-title">出售已强化装备</div>
            <p className="small">
              <strong>
                {EQUIPMENT_MAP[confirmEnhancedSell.itemId].name} +{confirmEnhancedSell.enhance}
              </strong>{' '}
              的强化铁料与薪币投入不会返还，确定出售吗？
            </p>
            <div className="row" style={{ marginTop: 12 }}>
              <button
                className="btn btn-danger"
                style={{ flex: 1 }}
                onClick={() => {
                  onSellEquipment(confirmEnhancedSell.uid);
                  setConfirmEnhancedSell(null);
                }}
              >
                确认出售
              </button>
              <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setConfirmEnhancedSell(null)}>
                取消
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
