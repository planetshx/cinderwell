import React, { useState } from 'react';
import {
  AFFIX_MAP,
  BUILDINGS_DATA,
  CONSUMABLE_LIST,
  ENHANCE_CURVE,
  EQUIPMENT_LIST,
  EQUIPMENT_MAP,
  formatResourceCost,
  GATHER_TOOL_LIST,
  getBuildingLevelDef,
  getEquipGrade,
  getGatherToolLevelDef,
  getItemSetDef,
  getReforgeCost,
  getSlotName,
  hasResourceCost,
} from '../game/data';
import type { BuildingId, GameState, GatherToolId, ResourceCost } from '../game/types';

interface Props {
  state: GameState;
  onEnhance: (uid: string) => void;
  onReforge: (uid: string) => void;
  onCraft: (itemId: string) => void;
  onCraftConsumable: (cid: string) => void;
  onToggleLock: (uid: string) => void;
  onUpgradeBuilding: (bid: BuildingId) => void;
  onUpgradeTool: (toolId: GatherToolId) => void;
}

const WORKSHOP_TIER_LABEL: Record<number, string> = {
  1: '一阶 · 黑铁/初阶青铜',
  2: '二阶 · 白银精良（需沉铜）',
  3: '三阶 · 赤金稀有（需秘钢）',
  4: '四阶 · 菌珀特化（需莹魄）',
  5: '五阶 · 黑曜传说（需曜石）',
  6: '六阶 · 星火终极（需星屑）',
};

export const WarehouseView: React.FC<Props> = ({
  state,
  onEnhance,
  onReforge,
  onCraft,
  onCraftConsumable,
  onToggleLock,
  onUpgradeBuilding,
  onUpgradeTool,
}) => {
  const [sub, setSub] = useState<'craft' | 'tools' | 'gear' | 'supplies'>('craft');

  const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
  const workshopLv = state.buildings.workshop ?? 0;
  const workshopDef = BUILDINGS_DATA.buildings.workshop;
  const currWorkshopDef = getBuildingLevelDef('workshop', workshopLv) as { note?: string };
  const nextWorkshopDef = workshopDef.levels.find((l) => l.level === workshopLv + 1) as
    | { level: number; reqChapter?: number; cost?: ResourceCost | null; note?: string }
    | undefined;

  const furnaceDef = getBuildingLevelDef('furnace', state.buildings.furnace) as { otherMaxLv?: number };
  const workshopLockedByChapter = nextWorkshopDef ? highestCh < (nextWorkshopDef.reqChapter ?? 1) : false;
  const workshopLockedByFurnace =
    nextWorkshopDef != null && workshopLv > 0 && workshopLv >= (furnaceDef.otherMaxLv ?? 2);
  const canUpgradeWorkshop =
    nextWorkshopDef != null &&
    !workshopLockedByChapter &&
    !workshopLockedByFurnace &&
    hasResourceCost(state.resources, nextWorkshopDef.cost);

  const craftableAll = EQUIPMENT_LIST.filter((e) => Boolean(e.craft));
  const unlockedCraft = craftableAll
    .filter((e) => (e.workshopLv ?? 1) <= workshopLv)
    .sort((a, b) => (b.workshopLv ?? 1) - (a.workshopLv ?? 1));
  const nextTierCraft = craftableAll.filter((e) => (e.workshopLv ?? 1) === workshopLv + 1);

  const canUpgradeAnyTool = GATHER_TOOL_LIST.some((tool) => {
    const lv = state.tools?.[tool.id] ?? 0;
    const next = tool.levels.find((l) => l.level === lv + 1);
    if (!next?.cost) return false;
    return highestCh >= next.reqChapter && workshopLv >= next.reqWorkshop && hasResourceCost(state.resources, next.cost);
  });

  return (
    <div>
      {/* Workshop Level & Direct Upgrade Card */}
      <div className="card card-warm" style={{ padding: 10 }}>
        <div className="row">
          <div style={{ flex: 1 }}>
            <div className="row-wrap" style={{ marginBottom: 2 }}>
              <strong style={{ color: 'var(--text-bright)' }}>⚒ 锻造工坊</strong>
              <span className="pill pill-ember">
                Lv.{workshopLv}/{workshopDef.maxLevel}
              </span>
            </div>
            <div className="small muted">{currWorkshopDef.note ?? workshopDef.desc}</div>
          </div>
          {nextWorkshopDef ? (
            <div style={{ textAlign: 'right', minWidth: 102 }}>
              <button
                className={`btn btn-sm ${canUpgradeWorkshop ? 'btn-primary' : 'btn-ghost'}`}
                disabled={!canUpgradeWorkshop}
                onClick={() => onUpgradeBuilding('workshop')}
              >
                {workshopLockedByChapter
                  ? `第${nextWorkshopDef.reqChapter}章开`
                  : workshopLv === 0
                    ? '建造'
                    : `升Lv.${nextWorkshopDef.level}`}
              </button>
              <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                {workshopLockedByChapter
                  ? `需先开启第${nextWorkshopDef.reqChapter}章`
                  : workshopLockedByFurnace
                    ? `需长明炉 Lv.${state.buildings.furnace + 1}`
                    : formatResourceCost(nextWorkshopDef.cost)}
              </div>
            </div>
          ) : (
            <span className="pill pill-gold">满级天工</span>
          )}
        </div>
      </div>

      <div className="subtabs">
        <button className={`subtab ${sub === 'craft' ? 'active' : ''}`} onClick={() => setSub('craft')}>
          ⚒ 打造({unlockedCraft.length})
        </button>
        <button className={`subtab ${sub === 'tools' ? 'active' : ''}`} onClick={() => setSub('tools')}>
          🔧 采具
          {canUpgradeAnyTool && <span className="tab-dot" />}
        </button>
        <button className={`subtab ${sub === 'gear' ? 'active' : ''}`} onClick={() => setSub('gear')}>
          强化({state.equipment.length})
        </button>
        <button className={`subtab ${sub === 'supplies' ? 'active' : ''}`} onClick={() => setSub('supplies')}>
          补给
        </button>
      </div>

      {sub === 'tools' && (
        <div>
          <div className="muted small" style={{ marginBottom: 8 }}>
            锻造采具可永久提升点击产量、缩短冷却，高阶解锁「丰收双倍暴击」与「采木/粮连携加速金属读条」。
          </div>
          {GATHER_TOOL_LIST.map((tool) => {
            const lv = state.tools?.[tool.id] ?? 0;
            const curr = getGatherToolLevelDef(tool.id, lv);
            const next = tool.levels.find((l) => l.level === lv + 1);
            const lockedByCh = next != null && highestCh < next.reqChapter;
            const lockedByWs = next != null && !lockedByCh && workshopLv < next.reqWorkshop;
            const canUp =
              next?.cost != null && !lockedByCh && !lockedByWs && hasResourceCost(state.resources, next.cost);

            return (
              <div key={tool.id} className={`card ${canUp ? 'card-warm' : ''}`}>
                <div className="row" style={{ alignItems: 'flex-start' }}>
                  <div style={{ flex: 1 }}>
                    <div className="row-wrap" style={{ marginBottom: 3 }}>
                      <strong style={{ color: 'var(--text-bright)', fontSize: 15 }}>
                        {tool.icon} {tool.title} · {curr.name}
                      </strong>
                      <span className="pill pill-ember">Lv.{lv}/6</span>
                    </div>
                    <div className="small muted" style={{ marginBottom: 4 }}>
                      {tool.targetLabel}
                    </div>
                    <div className="row-wrap" style={{ marginBottom: next ? 6 : 0 }}>
                      <span className="pill">产量 +{curr.yieldBonus}</span>
                      <span className="pill">冷却 -{Math.round(curr.cdReducePct * 100)}%</span>
                      {curr.critChance > 0 && (
                        <span className="pill pill-gold">暴击 {Math.round(curr.critChance * 100)}%</span>
                      )}
                      {curr.metalHasteMs > 0 && (
                        <span className="pill pill-good">
                          连携金属 -{(curr.metalHasteMs / 1000).toFixed(1)}s
                        </span>
                      )}
                    </div>
                    {next && (
                      <div className="small" style={{ color: 'var(--good-bright)' }}>
                        下阶【{next.name}】：产+{next.yieldBonus} · 冷却-{Math.round(next.cdReducePct * 100)}%
                        {next.critChance > 0 ? ` · 暴击${Math.round(next.critChance * 100)}%` : ''}
                        {next.metalHasteMs > 0 ? ` · 连携-${(next.metalHasteMs / 1000).toFixed(1)}s` : ''}
                      </div>
                    )}
                  </div>
                  {next ? (
                    <div style={{ textAlign: 'right', minWidth: 96 }}>
                      <button
                        className={`btn btn-sm ${canUp ? 'btn-primary' : 'btn-ghost'}`}
                        disabled={!canUp}
                        onClick={() => onUpgradeTool(tool.id)}
                      >
                        {lockedByCh
                          ? `第${next.reqChapter}章`
                          : lockedByWs
                            ? `工坊Lv.${next.reqWorkshop}`
                            : `升Lv.${next.level}`}
                      </button>
                      <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                        {lockedByCh
                          ? `需先开第${next.reqChapter}章`
                          : lockedByWs
                            ? `需工坊Lv.${next.reqWorkshop}`
                            : formatResourceCost(next.cost)}
                      </div>
                    </div>
                  ) : (
                    <span className="pill pill-gold">满阶天工</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {sub === 'craft' && (
        <div>
          <div className="muted small" style={{ marginBottom: 8 }}>
            随工坊升级逐步解锁高阶图纸；当前已开放至【{WORKSHOP_TIER_LABEL[Math.max(1, workshopLv)]}】。
          </div>

          {unlockedCraft.map((item) => {
            const c = item.craft!;
            const canAfford = hasResourceCost(state.resources, c);
            const grade = getEquipGrade(item);

            const canUpgradeAnyTool = GATHER_TOOL_LIST.some((tool) => {
    const lv = state.tools?.[tool.id] ?? 0;
    const next = tool.levels.find((l) => l.level === lv + 1);
    if (!next?.cost) return false;
    return highestCh >= next.reqChapter && workshopLv >= next.reqWorkshop && hasResourceCost(state.resources, next.cost);
  });

  return (
              <div key={item.id} className={`card card-grade-${grade.key}`}>
                <div className="row">
                  <div style={{ flex: 1 }}>
                    <div className="row-wrap" style={{ marginBottom: 2 }}>
                      <span className={`grade-badge grade-${grade.key}`}>
                        {grade.symbol} {grade.label}
                      </span>
                      <strong style={{ color: 'var(--text-bright)' }}>{item.name}</strong>
                      <span className="pill">{getSlotName(item.slot)}</span>
                      <span className="pill">工坊Lv.{item.workshopLv ?? 1}</span>
                    </div>
                    <div className="small">{item.effectText}</div>
                    <div className="small muted" style={{ marginTop: 2 }}>
                      耗材：{formatResourceCost(c, ' · ')}
                    </div>
                  </div>
                  <button
                    className={`btn btn-sm ${canAfford ? 'btn-primary' : 'btn-ghost'}`}
                    disabled={!canAfford}
                    onClick={() => onCraft(item.id)}
                  >
                    打造
                  </button>
                </div>
              </div>
            );
          })}

          {nextTierCraft.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div className="small muted" style={{ marginBottom: 6 }}>
                🔒 下一阶预告：升至工坊 Lv.{workshopLv + 1} 解锁【{WORKSHOP_TIER_LABEL[workshopLv + 1]}】
              </div>
              {nextTierCraft.slice(0, 4).map((item) => {
                const grade = getEquipGrade(item);
                const canUpgradeAnyTool = GATHER_TOOL_LIST.some((tool) => {
    const lv = state.tools?.[tool.id] ?? 0;
    const next = tool.levels.find((l) => l.level === lv + 1);
    if (!next?.cost) return false;
    return highestCh >= next.reqChapter && workshopLv >= next.reqWorkshop && hasResourceCost(state.resources, next.cost);
  });

  return (
                  <div key={item.id} className={`card card-grade-${grade.key}`} style={{ opacity: 0.58 }}>
                    <div className="row">
                      <div style={{ flex: 1 }}>
                        <div className="row-wrap" style={{ marginBottom: 2 }}>
                          <span className={`grade-badge grade-${grade.key}`}>
                            {grade.symbol} {grade.label}
                          </span>
                          <strong style={{ color: 'var(--text-bright)' }}>{item.name}</strong>
                          <span className="pill">{getSlotName(item.slot)}</span>
                        </div>
                        <div className="small">{item.effectText}</div>
                        <div className="small muted" style={{ marginTop: 2 }}>
                          需材料：{formatResourceCost(item.craft, ' · ')}
                        </div>
                      </div>
                      <span className="pill">工坊Lv.{workshopLv + 1}</span>
                    </div>
                  </div>
                );
              })}
              {nextTierCraft.length > 4 && (
                <div className="muted small" style={{ textAlign: 'center' }}>
                  另有 {nextTierCraft.length - 4} 件同阶图纸将在升级后展开
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {sub === 'gear' &&
        state.equipment.map((inst) => {
          const def = EQUIPMENT_MAP[inst.itemId];
          const owner = inst.equippedBy
            ? state.adventurers.find((a) => a.id === inst.equippedBy)?.name
            : null;
          const fallenOwner =
            !owner && inst.equippedBy
              ? (state.fallenAdventurers ?? []).find((f) => f.adventurer.id === inst.equippedBy)?.adventurer.name
              : null;
          const nextStep = inst.enhance < ENHANCE_CURVE.length ? ENHANCE_CURVE[inst.enhance] : null;
          const lockedByCh = nextStep != null && highestCh < nextStep.reqChapter;
          const lockedByWs = nextStep != null && !lockedByCh && workshopLv < nextStep.reqWorkshop;
          const canEnhance =
            nextStep != null && !lockedByCh && !lockedByWs && hasResourceCost(state.resources, nextStep.cost);

          const gainLabel = nextStep
            ? def.slot === 'weapon'
              ? `攻+${nextStep.weaponAtk}`
              : def.slot === 'armor'
                ? `血+${nextStep.armorHp} 甲+${nextStep.armorArm}`
                : `血+${nextStep.trinketHp} 攻+${nextStep.trinketAtk}`
            : '';

          const grade = getEquipGrade(def);

          const affix = inst.affixId ? AFFIX_MAP[inst.affixId] : null;
          const setDef = getItemSetDef(inst.itemId);
          const reforgeCost = getReforgeCost(def);
          const canReforge = workshopLv >= 2 && hasResourceCost(state.resources, reforgeCost);
          const pityLeft = 5 - ((inst.reforgeCount ?? 0) % 5);

          return (
            <div key={inst.uid} className={`card card-grade-${grade.key}`}>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <div style={{ flex: 1 }}>
                  <div className="row-wrap">
                    <span className={`grade-badge grade-${grade.key}`}>
                      {grade.symbol} {grade.label}
                    </span>
                    <strong style={{ color: 'var(--text-bright)' }}>
                      {affix ? `${affix.name}·` : ''}
                      {def.name}
                      {inst.enhance > 0 ? ` +${inst.enhance}` : ''}
                    </strong>
                    <span className="pill">{getSlotName(def.slot)}</span>
                    {setDef && <span className="pill pill-shield">{setDef.name}</span>}
                    {owner && <span className="pill pill-ember">{owner}穿戴</span>}
                    {fallenOwner && <span className="pill pill-danger">🪦 {fallenOwner}遗物</span>}
                  </div>
                  <div className="small muted" style={{ marginTop: 3 }}>
                    {def.effectText}
                    {affix && (
                      <span
                        style={{
                          marginLeft: 6,
                          color: affix.tier === 'gold' ? 'var(--gold)' : 'var(--good-bright)',
                          fontWeight: 600,
                        }}
                      >
                        {affix.tier === 'gold' ? '✨' : '·'}[{affix.name}] {affix.desc}
                      </span>
                    )}
                  </div>
                  {nextStep && (
                    <div className="small" style={{ marginTop: 4, color: 'var(--good-bright)' }}>
                      强化至 +{nextStep.level}（不碎）：总加成 {gainLabel}
                      <span className="muted"> · 耗 {formatResourceCost(nextStep.cost)}</span>
                    </div>
                  )}
                  {workshopLv >= 2 && (
                    <div className="small muted" style={{ marginTop: 2 }}>
                      🔥 重铸词条：耗 {formatResourceCost(reforgeCost)}（再 {pityLeft} 次保底金词条）
                    </div>
                  )}
                </div>

                <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
                  <button
                    className={`btn btn-sm ${inst.locked ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => onToggleLock(inst.uid)}
                  >
                    {inst.locked ? '🔒' : '🔓'}
                  </button>
                  {workshopLv >= 2 && (
                    <button
                      className={`btn btn-sm ${canReforge ? 'btn-good' : 'btn-ghost'}`}
                      disabled={!canReforge}
                      onClick={() => onReforge(inst.uid)}
                    >
                      🔥重铸
                    </button>
                  )}
                  {nextStep ? (
                    <button
                      className={`btn btn-sm ${canEnhance ? 'btn-primary' : 'btn-ghost'}`}
                      disabled={!canEnhance}
                      onClick={() => onEnhance(inst.uid)}
                    >
                      {lockedByCh
                        ? `第${nextStep.reqChapter}章`
                        : lockedByWs
                          ? `工坊Lv.${nextStep.reqWorkshop}`
                          : '强化'}
                    </button>
                  ) : (
                    <span className="pill pill-gold">+{ENHANCE_CURVE.length}满</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}

      {sub === 'supplies' && (
        <div>
          <div className="muted small" style={{ marginBottom: 8 }}>
            🧪 补给炼制台：直接用营地基础资源与章节金属自制探险补给，比集市直购更省银币。
          </div>
          {CONSUMABLE_LIST.filter((c) => (c.reqChapter ?? 1) <= highestCh || (state.consumables[c.id] ?? 0) > 0).map(
            (c) => {
              const canCraft = c.craft != null && hasResourceCost(state.resources, c.craft);
              return (
                <div key={c.id} className="card">
                  <div className="row">
                    <div style={{ flex: 1 }}>
                      <div className="row-wrap" style={{ marginBottom: 2 }}>
                        <strong style={{ color: 'var(--text-bright)' }}>{c.name}</strong>
                        <span className="pill pill-ember">持有 ×{state.consumables[c.id] ?? 0}</span>
                      </div>
                      <div className="small muted">{c.desc}</div>
                      {c.craft && (
                        <div className="small muted" style={{ marginTop: 2 }}>
                          炼制耗材：{formatResourceCost(c.craft, ' · ')}
                        </div>
                      )}
                    </div>
                    {c.craft && (
                      <button
                        className={`btn btn-sm ${canCraft ? 'btn-primary' : 'btn-ghost'}`}
                        disabled={!canCraft}
                        onClick={() => onCraftConsumable(c.id)}
                      >
                        🧪 炼制
                      </button>
                    )}
                  </div>
                </div>
              );
            },
          )}
        </div>
      )}
    </div>
  );
};
