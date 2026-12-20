import {
  CAMP_MODS_LIST,
  CHAPTER_MAP,
  CHAPTER_RESOURCES,
  CONSUMABLE_LIST,
  EQUIPMENT_LIST,
  EVENTS_LIST,
  EVENTS_MAP,
  EXP_TABLE,
  getActiveTeamSynergies,
  getAdventurerStats,
  getChapterResourceByNum,
  getChapterResourceForChapterId,
  getFireTier,
  getHearthRuneBonuses,
  getRationTier,
  getResidentInfirmaryBonus,
  getSellPrice,
  RECRUITABLE_RESIDENTS,
  rollEquipmentAffix,
  SEALS_LIST,
} from './data';
import { createCombat } from './combat';
import { generateDungeonFloor, getTile, revealAroundPlayer } from './dungeon';
import {
  computeReviveCost,
  recordBountyProgress,
  recordCodexEquipment,
  rotateWeather,
  spawnVisitingMerchant,
  syncAchievements,
} from './engine';
import { sound } from './sound';
import type { CaravanOffer, ExpeditionState, GameState, ResultHeroExp, ResultLootItem } from './types';

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function rollSealChoices(state: GameState, count = 3): string[] {
  const exp = state.expedition;
  if (!exp) return [];
  const partyClasses = new Set(
    exp.partyIds.map((id) => state.adventurers.find((a) => a.id === id)?.classId).filter(Boolean),
  );
  const owned = new Set(exp.seals);
  const pool = SEALS_LIST.filter(
    (s) => !owned.has(s.id) && (s.classReq === null || partyClasses.has(s.classReq)),
  );
  const classSeals = shuffle(pool.filter((s) => s.classReq !== null));
  const genericSeals = shuffle(pool.filter((s) => s.classReq === null));
  const picked: string[] = [];
  if (classSeals.length > 0) picked.push(classSeals.shift()!.id);
  const rest = shuffle([...classSeals, ...genericSeals]);
  for (const s of rest) {
    if (picked.length >= count) break;
    if (!picked.includes(s.id)) picked.push(s.id);
  }
  return picked;
}

export function getExpeditionRationCost(
  chapterId: string,
  mode: 'story' | 'explore',
  contractId: string | null,
): number {
  const ch = CHAPTER_MAP[chapterId];
  const base = ch ? ch.rationCost + (mode === 'story' ? 3 : 0) : 35;
  return contractId === 'hunger' ? base * 2 : base;
}

export function getStepTorchCost(state: GameState, targetLayer: 1 | 2 | 3, alreadyVisited: boolean): number {
  if (alreadyVisited) return 1;
  const exp = state.expedition!;
  let cost = targetLayer === 1 ? 2.5 : targetLayer === 2 ? 3 : 3.5;
  if (exp.chapterId === 'ch2') cost *= 1.15;
  if (exp.chapterId === 'ch3') cost *= 0.5;
  if (exp.contractId === 'mist') cost *= 1.25;
  if (exp.seals.includes('S16')) cost -= 0.7;
  const hasWindLamp = exp.partyIds.some((aid) => {
    const a = state.adventurers.find((x) => x.id === aid);
    return a ? getAdventurerStats(a, state.equipment, state.classBlessings, undefined, state.campaign).specials.includes('torch_save_1') : false;
  });
  if (hasWindLamp) cost -= 0.5;
  return Math.max(0.5, Math.round(cost * 10) / 10);
}

export function startExpedition(
  state: GameState,
  chapterId: string,
  mode: 'story' | 'explore',
  contractId: string | null,
  carriedConsumables: Record<string, number>,
  endlessDepth = 1,
): { state: GameState; error?: string } {
  const now = Date.now();
  if (state.partyIds.length !== 3) {
    return { state, error: '需先在酒馆雇佣并编满 3 名冒险家才能下井。' };
  }
  const injured = state.partyIds
    .map((id) => state.adventurers.find((a) => a.id === id)!)
    .filter((a) => a && a.injuredUntil > now);
  if (injured.length > 0) {
    return { state, error: `${injured.map((a) => a.name).join('、')} 仍在休养中，无法出征。` };
  }
  const rationCost = getExpeditionRationCost(chapterId, mode, contractId);
  if (state.resources.ration < rationCost) {
    return { state, error: `口粮不足（需要 ${rationCost}，当前 ${Math.floor(state.resources.ration)}）。` };
  }

  state.resources.ration -= rationCost;

  const carried: Record<string, number> = {};
  for (const [cid, qty] of Object.entries(carriedConsumables)) {
    const have = state.consumables[cid] ?? 0;
    const take = Math.min(have, Math.max(0, qty));
    if (take > 0) {
      state.consumables[cid] = have - take;
      carried[cid] = take;
    }
  }

  const partyHp: Record<string, number> = {};
  const fireTier = getFireTier(state);
  const rationTier = getRationTier(state);
  const runeB = getHearthRuneBonuses(state.hearthRunes);
  const partyAdvs = state.partyIds
    .map((id) => state.adventurers.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));
  const synTorchBonus = getActiveTeamSynergies(partyAdvs).reduce((s, syn) => s + (syn.bonus.torchCap ?? 0), 0);
  const v3StatsArg = {
    runes: state.hearthRunes,
    achClaimed: state.achievements?.claimed?.length ?? 0,
    partyAdvs,
  };
  let maxTorch = 100 + fireTier.startTorchBonus + runeB.torchBonus + synTorchBonus;
  for (const aid of state.partyIds) {
    const adv = state.adventurers.find((a) => a.id === aid)!;
    const stats = getAdventurerStats(adv, state.equipment, state.classBlessings, undefined, state.campaign, v3StatsArg);
    partyHp[aid] = Math.round(stats.maxHp * rationTier.hpMult);
    maxTorch += stats.torchCapBonus;
  }
  state.visitingMerchant = null;

  const ch = CHAPTER_MAP[chapterId];
  const hasKey = !ch || state.campaign.keyItems.includes(ch.keyItem.id);
  const floor = generateDungeonFloor(1, contractId, maxTorch, state.buildings.wellhead, chapterId, hasKey, 'light');

  const expedition: ExpeditionState = {
    chapterId,
    endlessDepth: chapterId === 'endless' ? Math.max(1, endlessDepth) : 0,
    mode,
    contractId,
    partyIds: [...state.partyIds],
    partyHp,
    torch: maxTorch,
    maxTorch,
    darkSteps: 0,
    heat: 0,
    spore: 0,
    sundialMode: 'light',
    ember: 0,
    seals: [],
    campMods: [],
    emptyBoxUsed: false,
    emergencySaved: false,
    desperateTriggered: false,
    tempAtkBonus: 0,
    consumables: carried,
    unbanked: {
      silver: 0,
      wood: 0,
      iron: 0,
      crystal: 0,
      ration: 0,
      copper: 0,
      steel: 0,
      amber: 0,
      obsidian: 0,
      starshard: 0,
      items: [],
    },
    bankedSummary: {
      silver: 0,
      wood: 0,
      iron: 0,
      crystal: 0,
      copper: 0,
      steel: 0,
      amber: 0,
      obsidian: 0,
      starshard: 0,
      itemsCount: 0,
    },
    currentLayer: 1,
    floor,
    stepBanner: ch ? `进入第 ${ch.num} 章 · ${ch.name}（${ch.mechanicName}）` : `潜入无尽井深 · 深度 ${endlessDepth}`,
    pendingSealChoices: null,
    activeCombat: null,
    activeChest: null,
    activeCaravan: null,
    savedCaravan: null,
    activeCampNode: false,
    activeBrazierNode: false,
    activeGatherNode: false,
    gatherDone: false,
    brazierBanked: false,
    campActionDone: false,
    expEarned: 0,
    roomsCleared: 0,
    resultBanner: null,
  };

  state.expedition = expedition;
  expedition.pendingSealChoices = rollSealChoices(state, 3);

  // Trigger chapter intro story once!
  const enterStoryId = `${chapterId}_enter`;
  if (ch && !state.campaign.seenStories.includes(enterStoryId)) {
    state.campaign.pendingStoryId = enterStoryId;
  }

  sound.flame();
  return { state: { ...state } };
}

export function toggleSundialMode(state: GameState): GameState {
  const exp = state.expedition;
  if (!exp || exp.chapterId !== 'ch5') return state;
  exp.sundialMode = exp.sundialMode === 'light' ? 'shadow' : 'light';
  revealAroundPlayer(exp.floor, exp.torch, state.buildings.wellhead, exp.sundialMode);
  exp.stepBanner =
    exp.sundialMode === 'light'
      ? '☀ 拨动日晷至【炽光态】：攻击+15%，视野扩大'
      : '🌑 拨动日晷至【暗影态】：暴击+15%，掉银+25%';
  sound.tap();
  return { ...state };
}

function generateCaravan(state: GameState): CaravanOffer[] {
  const exp = state.expedition!;
  let priceMult = exp.torch < 30 ? 1.2 : 1.0;
  if (exp.contractId === 'mist') priceMult *= 0.9;

  const offers: CaravanOffer[] = [];
  const cheapCons = pickRandom(CONSUMABLE_LIST.slice(0, 4));
  offers.push({
    id: `off_c1`,
    kind: 'consumable',
    refId: cheapCons.id,
    name: cheapCons.name,
    desc: cheapCons.desc,
    price: Math.max(5, Math.round(cheapCons.price * priceMult)),
    bought: false,
  });

  offers.push({
    id: `off_buff`,
    kind: 'buff',
    refId: 'temp_whetstone',
    name: '临时磨刃油（本局限定）',
    desc: '本局全队攻击 +4',
    price: Math.max(8, Math.round(16 * priceMult)),
    bought: false,
  });

  const eqPool = shuffle(EQUIPMENT_LIST.filter((e) => e.shopTier >= 1 && e.shopTier <= 2));
  for (let i = 0; i < 2; i++) {
    const eq = eqPool[i];
    if (!eq) continue;
    offers.push({
      id: `off_eq_${i}`,
      kind: 'equipment',
      refId: eq.id,
      name: eq.name,
      desc: eq.effectText,
      price: Math.max(15, Math.round(eq.price * priceMult)),
      bought: false,
    });
  }
  return offers;
}

/** 玩家点击格子移动一步（支持点击相邻格，或点视野内更远格自动朝其迈出一步） */
export function stepToTile(state: GameState, targetX: number, targetY: number): GameState {
  const exp = state.expedition;
  if (!exp) return state;
  if (
    exp.pendingSealChoices ||
    exp.activeCombat ||
    exp.activeChest ||
    exp.activeCaravan ||
    exp.activeEventId ||
    exp.activeShrine ||
    exp.activeCampNode ||
    exp.activeBrazierNode ||
    exp.activeGatherNode ||
    exp.resultBanner
  ) {
    return state;
  }

  const floor = exp.floor;
  const dx = targetX - floor.playerX;
  const dy = targetY - floor.playerY;
  const manhattan = Math.abs(dx) + Math.abs(dy);
  if (manhattan === 0) return state;

  // Determine the single adjacent step
  let nx = floor.playerX;
  let ny = floor.playerY;
  if (manhattan === 1) {
    nx = targetX;
    ny = targetY;
  } else {
    // Take 1 smart step toward clicked tile along dominant axis
    const candidates: [number, number][] = [];
    if (Math.abs(dx) >= Math.abs(dy)) {
      if (dx !== 0) candidates.push([floor.playerX + Math.sign(dx), floor.playerY]);
      if (dy !== 0) candidates.push([floor.playerX, floor.playerY + Math.sign(dy)]);
    } else {
      if (dy !== 0) candidates.push([floor.playerX, floor.playerY + Math.sign(dy)]);
      if (dx !== 0) candidates.push([floor.playerX + Math.sign(dx), floor.playerY]);
    }
    const valid = candidates.find(([cx, cy]) => {
      const t = getTile(floor, cx, cy);
      return t && t.kind !== 'wall';
    });
    if (!valid) return state;
    [nx, ny] = valid;
  }

  const tile = getTile(floor, nx, ny);
  if (!tile || tile.kind === 'wall') return state;

  // Consume torch + 3-step dark death rule + chapter environment step mechanics
  const wasZeroTorch = exp.torch <= 0;
  const cost = getStepTorchCost(state, floor.layer, tile.cleared && tile.kind === 'floor');
  exp.torch = Math.max(0, Math.round((exp.torch - cost) * 10) / 10);
  recordBountyProgress(state, 'stepsTaken', 1);

  if (wasZeroTorch) {
    exp.darkSteps = (exp.darkSteps ?? 0) + 1;
  } else if (exp.torch > 0) {
    exp.darkSteps = 0;
  }

  // Last-second save: stepping onto unlit Oil or unlit Brazier lets the party relight even on the 3rd blind step!
  const canRelightOnTile = (tile.kind === 'oil' && !tile.cleared) || (tile.kind === 'brazier' && !tile.cleared);

  if (exp.torch <= 0 && (exp.darkSteps ?? 0) >= 3 && !canRelightOnTile) {
    sound.warn();
    return finishExpedition(state, 'dark_death');
  }

  if (exp.chapterId === 'ch3') {
    exp.heat = Math.min(100, exp.heat + 8);
  }
  if (exp.chapterId === 'ch4' && exp.torch < 55) {
    exp.spore = Math.min(100, exp.spore + 8);
  }

  // Move player onto tile (if enemy/boss/secret, engage first and occupy on victory!)
  if ((tile.kind === 'enemy' || tile.kind === 'elite' || tile.kind === 'boss' || tile.kind === 'secret') && !tile.cleared) {
    sound.warn();
    exp.stepBanner =
      tile.kind === 'secret'
        ? '🌀 踏入秘境，迎战隐藏首领！'
        : tile.kind === 'boss'
          ? '☠ 直面章节首领！'
          : '⚔ 遭遇井下魔物！';
    exp.activeCombat = createCombat(
      state,
      `${tile.x},${tile.y}`,
      tile.enemyIds ?? ['E01', 'E01'],
      tile.kind === 'elite',
      tile.kind === 'boss',
      tile.kind === 'secret',
    );
    return { ...state };
  }

  floor.playerX = nx;
  floor.playerY = ny;
  revealAroundPlayer(floor, exp.torch, state.buildings.wellhead, exp.chapterId === 'ch5' ? exp.sundialMode : undefined);
  sound.tap();

  // S20 省粮诀 on safe new floor
  if (exp.seals.includes('S20') && !tile.cleared) {
    const rationTier = getRationTier(state);
    for (const aid of exp.partyIds) {
      const adv = state.adventurers.find((a) => a.id === aid)!;
      const maxHp = Math.round(getAdventurerStats(adv, state.equipment, state.classBlessings).maxHp * rationTier.hpMult);
      exp.partyHp[aid] = Math.min(maxHp, (exp.partyHp[aid] ?? maxHp) + Math.floor(maxHp * 0.04));
    }
  }

  if (tile.cleared) {
    if (tile.kind === 'caravan') {
      if (exp.savedCaravan) {
        exp.activeCaravan = exp.savedCaravan;
        exp.stepBanner = '🔔 回到铜铃商车旁（货架保持原样）';
      } else {
        exp.stepBanner = '🔔 商车早已收摊，沿着旧道继续前行';
      }
      return { ...state };
    }
    if (exp.torch <= 0) {
      const rem = Math.max(0, 3 - (exp.darkSteps ?? 0));
      exp.stepBanner =
        rem === 3
          ? '🌑 提灯已熄！黑暗中最多再盲行 3 步，三步未复燃全队将消失！'
          : rem === 1
            ? '☠ 漆黑盲行（2/3步）！最后 1 步，再无火光小队将彻底消失！'
            : `🌑 漆黑盲行（${exp.darkSteps}/3步）！还剩 ${rem} 步，速寻灯油或撤离！`;
      sound.warn();
    } else {
      exp.stepBanner = '沿着已探明石道前行';
    }
    return { ...state };
  }

  // Trigger tile entity!
  if (tile.kind === 'floor') {
    tile.cleared = true;
    if (exp.torch <= 0) {
      const rem = Math.max(0, 3 - (exp.darkSteps ?? 0));
      exp.stepBanner =
        rem === 3
          ? '🌑 提灯已熄！黑暗中最多再盲行 3 步，三步未复燃全队将消失！'
          : rem === 1
            ? '☠ 漆黑盲行（2/3步）！最后 1 步，再无火光小队将彻底消失！'
            : `🌑 漆黑盲行（${exp.darkSteps}/3步）！还剩 ${rem} 步，速寻灯油或撤离！`;
      sound.warn();
    } else {
      exp.stepBanner = exp.torch < 30 ? '⚠ 提灯光圈正在收缩，小心暗处！' : '推开一片迷雾……';
    }
  } else if (tile.kind === 'oil') {
    const wasZero = exp.torch <= 0;
    tile.cleared = true;
    exp.torch = Math.min(exp.maxTorch, exp.torch + 14);
    exp.darkSteps = 0;
    if (wasZero && state.achievements) {
      state.achievements.stats.darkSaves += 1;
      syncAchievements(state);
    }
    exp.heat = Math.max(0, exp.heat - 35);
    exp.spore = Math.max(0, exp.spore - 30);
    revealAroundPlayer(floor, exp.torch, state.buildings.wellhead, exp.chapterId === 'ch5' ? exp.sundialMode : undefined);
    exp.stepBanner =
      exp.chapterId === 'ch3'
        ? '💧 踩中冷却池：燥热 -35，灯火 +14%！'
        : exp.chapterId === 'ch4'
          ? '🍵 拾得醒神露：幻觉 -30，灯火 +14%！'
          : '🕯 拾得废弃灯油，灯火 +14%，视野扩大！';
    sound.flame();
  } else if (tile.kind === 'key') {
    tile.cleared = true;
    const ch = CHAPTER_MAP[exp.chapterId];
    if (ch && !state.campaign.keyItems.includes(ch.keyItem.id)) {
      state.campaign.keyItems.push(ch.keyItem.id);
      exp.stepBanner = `🗝 取得本章关键遗物【${ch.keyItem.name}】！（可削弱本章首领护甲）`;
    } else {
      exp.ember += 20;
      exp.stepBanner = '🗝 拾得旧日残件，余温 +20';
    }
    sound.victory();
  } else if (tile.kind === 'trap') {
    tile.cleared = true;
    if (exp.torch >= 60) {
      exp.unbanked.iron += 4;
      exp.stepBanner = '⚙ 灯火明亮提前识破暗刺，拆得 铁料 +4！';
      sound.coin();
    } else {
      const fid = exp.partyIds[0];
      exp.partyHp[fid] = Math.max(1, (exp.partyHp[fid] ?? 40) - 12);
      exp.stepBanner = '⚠ 摸黑踩中暗刺陷阱！前排受损 12 生命';
      sound.warn();
    }
  } else if (tile.kind === 'chest') {
    exp.activeChest = {
      x: tile.x,
      y: tile.y,
      opened: false,
      resultText: '',
      trapped: Math.random() < 0.25,
    };
  } else if (tile.kind === 'mine') {
    exp.activeGatherNode = true;
    exp.gatherDone = false;
  } else if (tile.kind === 'brazier') {
    exp.activeBrazierNode = true;
    exp.brazierBanked = false;
  } else if (tile.kind === 'camp') {
    exp.activeCampNode = true;
    exp.campActionDone = false;
  } else if (tile.kind === 'caravan') {
    const caravan = {
      offers: generateCaravan(state),
      lampRefilled: false,
    };
    exp.activeCaravan = caravan;
    exp.savedCaravan = caravan;
  } else if (tile.kind === 'event') {
    const chNum = CHAPTER_MAP[exp.chapterId]?.num ?? 1;
    const chEvents = EVENTS_LIST.filter((e) => e.chapter === chNum);
    const baseEvents = EVENTS_LIST.filter((e) => !e.chapter);
    const pool = chEvents.length > 0 && Math.random() < 0.7 ? chEvents : baseEvents;
    const picked = pickRandom(pool);
    exp.activeEventId = picked.id;
    exp.eventResolvedText = null;
    exp.stepBanner = `❓ 遭遇奇遇：【${picked.title}】`;
    sound.tap();
  } else if (tile.kind === 'shrine') {
    exp.activeShrine = true;
    exp.shrineDone = false;
    exp.stepBanner = '⛲ 发现古老的【祈火古坛】';
    sound.flame();
  } else if (tile.kind === 'stairs') {
    const nextLayer = (floor.layer + 1) as 2 | 3;
    const ch = CHAPTER_MAP[exp.chapterId];
    exp.currentLayer = nextLayer;
    exp.savedCaravan = null;
    exp.floor = generateDungeonFloor(
      nextLayer,
      exp.contractId,
      exp.torch,
      state.buildings.wellhead,
      exp.chapterId,
      !ch || state.campaign.keyItems.includes(ch.keyItem.id),
      exp.chapterId === 'ch5' ? exp.sundialMode : undefined,
    );
    exp.stepBanner =
      nextLayer === 2
        ? `⬇ 潜入第 2 层（含中层守关与秘境入口）`
        : `⬇ 潜入第 3 层（章节首领就在尽头！）`;
    sound.victory();
  }

  return { ...state };
}

export function openChest(state: GameState, forceOpen: boolean): GameState {
  const exp = state.expedition;
  const ch = exp?.activeChest;
  if (!exp || !ch || ch.opened) return state;

  const tile = getTile(exp.floor, ch.x, ch.y);
  if (tile) tile.cleared = true;

  if (!forceOpen) {
    exp.activeChest = null;
    exp.stepBanner = '谨慎绕过了上锁铁箱';
    return { ...state };
  }

  const hasLanternRelic = state.equipment.some(
    (e) => e.itemId === 'T02' && e.equippedBy && exp.partyIds.includes(e.equippedBy),
  );
  const hungerBoost = exp.contractId === 'hunger' ? 1.4 : 1;
  const silver = Math.round((18 + Math.floor(Math.random() * 14)) * hungerBoost);
  exp.unbanked.silver += silver;
  exp.ember += 12;

  const rewards: string[] = [`行银 +${silver}`, `余温 +12`];
  const chResMeta = getChapterResourceForChapterId(exp.chapterId, exp.endlessDepth);
  if (chResMeta) {
    const amt = Math.round((3 + Math.floor(Math.random() * 4)) * hungerBoost);
    exp.unbanked[chResMeta.key] = (exp.unbanked[chResMeta.key] ?? 0) + amt;
    rewards.push(`${chResMeta.icon}${chResMeta.name} +${amt}`);
  }
  if (Math.random() < 0.45) {
    const cons = pickRandom(CONSUMABLE_LIST.slice(0, 4));
    exp.consumables[cons.id] = (exp.consumables[cons.id] ?? 0) + 1;
    rewards.push(`${cons.name} ×1`);
  }
  if (Math.random() < 0.25) {
    const eq = pickRandom(EQUIPMENT_LIST.filter((e) => e.shopTier <= 2));
    const af = rollEquipmentAffix(false);
    exp.unbanked.items.push({
      uid: `eq_${state.uidCounter++}`,
      itemId: eq.id,
      enhance: 0,
      locked: false,
      equippedBy: null,
      affixId: af.id,
      reforgeCount: 0,
    });
    recordCodexEquipment(state, eq.id);
    rewards.push(`装备【${af.name}·${eq.name}】`);
  }

  if (ch.trapped && !hasLanternRelic && exp.torch < 65) {
    const fid = exp.partyIds[0];
    exp.partyHp[fid] = Math.max(1, (exp.partyHp[fid] ?? 40) - 10);
    rewards.push('触发暗簧（前排 -10血）');
    sound.warn();
  } else {
    sound.coin();
  }

  ch.opened = true;
  ch.resultText = rewards.join(' · ');
  exp.roomsCleared += 1;
  recordBountyProgress(state, 'chestsOpened', 1);
  exp.stepBanner = `🧰 开启铁箱：${ch.resultText}`;
  return { ...state };
}

export function closeChest(state: GameState): GameState {
  if (state.expedition) state.expedition.activeChest = null;
  return { ...state };
}

export function chooseSeal(state: GameState, sealId: string): GameState {
  const exp = state.expedition;
  if (!exp || !exp.pendingSealChoices) return state;
  if (!exp.seals.includes(sealId)) {
    exp.seals.push(sealId);
  }
  exp.pendingSealChoices = null;
  exp.sealRerolled = false;
  sound.flame();
  return { ...state };
}

export function rerollSealChoices(state: GameState): GameState {
  const exp = state.expedition;
  if (!exp || !exp.pendingSealChoices || exp.sealRerolled || exp.ember < 15) return state;
  exp.ember -= 15;
  exp.sealRerolled = true;
  exp.pendingSealChoices = rollSealChoices(state, 3);
  sound.tap();
  return { ...state };
}

export function resolveExpeditionEvent(state: GameState, optionIndex: number): GameState {
  const exp = state.expedition;
  if (!exp || !exp.activeEventId || exp.eventResolvedText) return state;
  const ev = EVENTS_MAP[exp.activeEventId];
  const opt = ev?.options[optionIndex];
  if (!ev || !opt) return state;

  if (opt.requireSilver && exp.unbanked.silver < opt.requireSilver) return state;
  const eff = opt.effects;
  const notes: string[] = [];

  if (eff.silver) {
    exp.unbanked.silver = Math.max(0, exp.unbanked.silver + eff.silver);
    notes.push(`行银 ${eff.silver > 0 ? '+' : ''}${eff.silver}`);
  }
  if (eff.wood) {
    exp.unbanked.wood += eff.wood;
    notes.push(`木 +${eff.wood}`);
  }
  if (eff.iron) {
    exp.unbanked.iron += eff.iron;
    notes.push(`铁 +${eff.iron}`);
  }
  if (eff.crystal) {
    exp.unbanked.crystal += eff.crystal;
    notes.push(`炉晶 +${eff.crystal}`);
  }
  if (eff.chapterMetal) {
    const chRes = getChapterResourceForChapterId(exp.chapterId, exp.endlessDepth);
    if (chRes) {
      exp.unbanked[chRes.key] = (exp.unbanked[chRes.key] ?? 0) + eff.chapterMetal;
      notes.push(`${chRes.icon}${chRes.name} +${eff.chapterMetal}`);
    } else {
      exp.unbanked.iron += eff.chapterMetal;
      notes.push(`铁 +${eff.chapterMetal}`);
    }
  }
  if (eff.tempAtk) {
    exp.tempAtkBonus += eff.tempAtk;
    notes.push(`本局全队攻 +${eff.tempAtk}`);
  }
  if (eff.ember) {
    exp.ember += eff.ember;
    notes.push(`余温 +${eff.ember}`);
  }
  if (eff.torch) {
    const wasZero = exp.torch <= 0;
    exp.torch = Math.max(0, Math.min(exp.maxTorch, exp.torch + eff.torch));
    if (exp.torch > 0) {
      exp.darkSteps = 0;
      if (wasZero && state.achievements) state.achievements.stats.darkSaves += 1;
    }
    revealAroundPlayer(exp.floor, exp.torch, state.buildings.wellhead, exp.chapterId === 'ch5' ? exp.sundialMode : undefined);
    notes.push(`灯火 ${eff.torch > 0 ? '+' : ''}${eff.torch}%`);
  }
  if (eff.healPct) {
    const rationTier = getRationTier(state);
    for (const aid of exp.partyIds) {
      const adv = state.adventurers.find((a) => a.id === aid)!;
      const maxHp = Math.round(getAdventurerStats(adv, state.equipment, state.classBlessings).maxHp * rationTier.hpMult);
      exp.partyHp[aid] = Math.min(maxHp, (exp.partyHp[aid] ?? maxHp) + Math.floor(maxHp * eff.healPct));
    }
    notes.push(`全队回血 ${Math.round(eff.healPct * 100)}%`);
  }
  if (eff.frontDamage) {
    const fid = exp.partyIds[0];
    exp.partyHp[fid] = Math.max(1, (exp.partyHp[fid] ?? 30) - eff.frontDamage);
    notes.push(`前排受损 -${eff.frontDamage}血`);
  }
  if (eff.consumable) {
    exp.consumables[eff.consumable] = (exp.consumables[eff.consumable] ?? 0) + 1;
    const cn = CONSUMABLE_LIST.find((c) => c.id === eff.consumable)?.name ?? eff.consumable;
    notes.push(`${cn} ×1`);
  }
  if (eff.consumable2) {
    exp.consumables[eff.consumable2] = (exp.consumables[eff.consumable2] ?? 0) + 1;
    const cn = CONSUMABLE_LIST.find((c) => c.id === eff.consumable2)?.name ?? eff.consumable2;
    notes.push(`${cn} ×1`);
  }

  const currTile = getTile(exp.floor, exp.floor.playerX, exp.floor.playerY);
  if (currTile) currTile.cleared = true;
  exp.roomsCleared += 1;
  if (state.achievements) {
    state.achievements.stats.eventsDone += 1;
    syncAchievements(state);
  }

  let triggerEnemies: string[] | null = null;
  if (eff.triggerBattle) triggerEnemies = eff.triggerBattle;
  else if (eff.chanceBattle && Math.random() < eff.chanceBattle.chance) triggerEnemies = eff.chanceBattle.enemies;

  if (triggerEnemies) {
    exp.activeEventId = null;
    exp.eventResolvedText = null;
    exp.stepBanner = `⚔ 奇遇惊动魔物！（已得：${notes.join(' · ')}）`;
    exp.activeCombat = createCombat(
      state,
      `${exp.floor.playerX},${exp.floor.playerY}`,
      triggerEnemies,
      false,
      false,
      false,
    );
    sound.warn();
    return { ...state };
  }

  if (eff.grantSeal) {
    const choices = rollSealChoices(state, 3);
    if (choices.length > 0) {
      exp.pendingSealChoices = choices;
      exp.sealRerolled = false;
    }
    notes.push('获火印三选一');
  }

  exp.eventResolvedText = notes.length > 0 ? notes.join(' · ') : '平安无事，继续前行。';
  exp.stepBanner = `❓ 奇遇结算：${exp.eventResolvedText}`;
  sound.coin();
  return { ...state };
}

export function closeExpeditionEvent(state: GameState): GameState {
  if (state.expedition) {
    const currTile = getTile(state.expedition.floor, state.expedition.floor.playerX, state.expedition.floor.playerY);
    if (currTile) currTile.cleared = true;
    state.expedition.activeEventId = null;
    state.expedition.eventResolvedText = null;
  }
  return { ...state };
}

export function resolveShrineChoice(
  state: GameState,
  choice: 'blood_lamp' | 'silver_seal' | 'smash_elite',
): GameState {
  const exp = state.expedition;
  if (!exp || !exp.activeShrine || exp.shrineDone) return state;

  const currTile = getTile(exp.floor, exp.floor.playerX, exp.floor.playerY);
  if (currTile) currTile.cleared = true;
  exp.roomsCleared += 1;

  if (choice === 'blood_lamp') {
    const wasZero = exp.torch <= 0;
    for (const aid of exp.partyIds) {
      exp.partyHp[aid] = Math.max(1, Math.floor((exp.partyHp[aid] ?? 30) * 0.85));
    }
    exp.torch = exp.maxTorch;
    exp.darkSteps = 0;
    if (wasZero && state.achievements) {
      state.achievements.stats.darkSaves += 1;
      syncAchievements(state);
    }
    exp.ember += 20;
    revealAroundPlayer(exp.floor, exp.torch, state.buildings.wellhead, exp.chapterId === 'ch5' ? exp.sundialMode : undefined);
    exp.shrineDone = true;
    exp.stepBanner = '⛲ 献血祈火成功！全队 -15% 血，提灯瞬间蓄满 100% + 余温 20！';
    sound.flame();
    return { ...state };
  }

  if (choice === 'silver_seal') {
    if (exp.unbanked.silver < 30) return state;
    exp.unbanked.silver -= 30;
    exp.activeShrine = false;
    exp.shrineDone = true;
    const choices = rollSealChoices(state, 3);
    if (choices.length > 0) {
      exp.pendingSealChoices = choices;
      exp.sealRerolled = false;
    }
    exp.stepBanner = '⛲ 祭出 30 行银，古坛赠予一枚珍稀火印！';
    sound.victory();
    return { ...state };
  }

  exp.activeShrine = false;
  exp.shrineDone = true;
  const ch = CHAPTER_MAP[exp.chapterId];
  const eliteId = ch ? pickRandom(ch.elitePool) : 'EL01';
  exp.stepBanner = '⚔ 推倒祈火古坛，惊醒了守坛精英！';
  exp.activeCombat = createCombat(
    state,
    `${exp.floor.playerX},${exp.floor.playerY}`,
    [eliteId],
    true,
    false,
    false,
  );
  sound.warn();
  return { ...state };
}

export function closeShrine(state: GameState): GameState {
  if (state.expedition) {
    const currTile = getTile(state.expedition.floor, state.expedition.floor.playerX, state.expedition.floor.playerY);
    if (currTile) currTile.cleared = true;
    state.expedition.activeShrine = false;
  }
  return { ...state };
}

export function finishCombatVictory(state: GameState): GameState {
  const exp = state.expedition;
  const combat = exp?.activeCombat;
  if (!exp || !combat || combat.outcome !== 'victory') return state;

  // Occupy defeated enemy tile & reveal around it
  const [tx, ty] = combat.tileKey.split(',').map(Number);
  const tile = getTile(exp.floor, tx, ty);
  if (tile) {
    tile.cleared = true;
    exp.floor.playerX = tile.x;
    exp.floor.playerY = tile.y;
    revealAroundPlayer(exp.floor, exp.torch, state.buildings.wellhead);
  }

  const wasBoss = combat.isBoss;
  const dropSeal = Boolean(combat.rewardSummary?.dropSeal);
  exp.activeCombat = null;

  if (wasBoss) {
    return finishExpedition(state, 'victory');
  }
  if (dropSeal) {
    const choices = rollSealChoices(state, 3);
    if (choices.length > 0) exp.pendingSealChoices = choices;
  }
  exp.stepBanner = '⚔ 清理了前方魔物，继续推开迷雾';
  return { ...state };
}

export function finishCombatDefeat(state: GameState): GameState {
  const exp = state.expedition;
  if (!exp) return state;
  exp.activeCombat = null;
  return finishExpedition(state, 'defeat');
}

export function useBrazierRestAndBank(state: GameState): GameState {
  const exp = state.expedition;
  if (!exp || !exp.activeBrazierNode || exp.brazierBanked) return state;

  const currTile = getTile(exp.floor, exp.floor.playerX, exp.floor.playerY);
  if (currTile?.cleared) {
    exp.activeBrazierNode = false;
    return { ...state };
  }

  const wasZero = exp.torch <= 0;
  const rationTier = getRationTier(state);
  for (const aid of exp.partyIds) {
    const adv = state.adventurers.find((a) => a.id === aid)!;
    const maxHp = Math.round(getAdventurerStats(adv, state.equipment, state.classBlessings).maxHp * rationTier.hpMult);
    exp.partyHp[aid] = Math.min(maxHp, (exp.partyHp[aid] ?? maxHp) + Math.floor(maxHp * 0.3));
  }
  exp.torch = Math.min(exp.maxTorch, exp.torch + 25);
  exp.darkSteps = 0;
  if (wasZero && state.achievements) {
    state.achievements.stats.darkSaves += 1;
    syncAchievements(state);
  }
  exp.heat = Math.max(0, exp.heat - 45);
  exp.spore = Math.max(0, exp.spore - 45);
  revealAroundPlayer(exp.floor, exp.torch, state.buildings.wellhead, exp.chapterId === 'ch5' ? exp.sundialMode : undefined);

  if (exp.campMods.includes('M06')) {
    exp.unbanked.silver += 15;
    exp.unbanked.iron += 4;
  }

  state.resources.silver += exp.unbanked.silver;
  state.resources.wood += exp.unbanked.wood;
  state.resources.iron += exp.unbanked.iron;
  state.resources.crystal += exp.unbanked.crystal;
  state.resources.ration += exp.unbanked.ration;
  for (const r of CHAPTER_RESOURCES) {
    const amt = exp.unbanked[r.key] ?? 0;
    if (amt > 0) {
      state.resources[r.key] = (state.resources[r.key] ?? 0) + amt;
      exp.bankedSummary[r.key] = (exp.bankedSummary[r.key] ?? 0) + amt;
    }
  }
  state.equipment.push(...exp.unbanked.items);

  exp.bankedSummary.silver += exp.unbanked.silver;
  exp.bankedSummary.wood += exp.unbanked.wood;
  exp.bankedSummary.iron += exp.unbanked.iron;
  exp.bankedSummary.crystal += exp.unbanked.crystal;
  exp.bankedSummary.itemsCount += exp.unbanked.items.length;

  exp.unbanked = {
    silver: 0,
    wood: 0,
    iron: 0,
    crystal: 0,
    ration: 0,
    copper: 0,
    steel: 0,
    amber: 0,
    obsidian: 0,
    starshard: 0,
    items: [],
  };
  exp.brazierBanked = true;
  exp.roomsCleared += 1;

  if (currTile) currTile.cleared = true;
  exp.stepBanner = '🔥 火盆重燃！灯火大亮，战利品已安全入库（本火盆不可重复使用）';
  sound.flame();
  return { ...state };
}

export function closeBrazier(state: GameState): GameState {
  if (state.expedition) {
    const currTile = getTile(state.expedition.floor, state.expedition.floor.playerX, state.expedition.floor.playerY);
    if (currTile) currTile.cleared = true;
    state.expedition.activeBrazierNode = false;
  }
  return { ...state };
}

export function doGatherNode(state: GameState, deepDig: boolean): GameState {
  const exp = state.expedition;
  if (!exp || !exp.activeGatherNode || exp.gatherDone) return state;
  const mult = deepDig ? 2 : 1;
  if (deepDig) {
    exp.torch = Math.max(0, exp.torch - 6);
  }
  exp.unbanked.wood += 6 * mult;
  exp.unbanked.iron += 6 * mult;
  exp.unbanked.silver += 8 * mult;
  exp.ember += 10 * mult;
  const chResMeta = getChapterResourceForChapterId(exp.chapterId, exp.endlessDepth);
  let chResText = '';
  if (chResMeta) {
    const chAmt = 5 * mult;
    exp.unbanked[chResMeta.key] = (exp.unbanked[chResMeta.key] ?? 0) + chAmt;
    chResText = ` ${chResMeta.name}+${chAmt}`;
  }
  if (deepDig && exp.currentLayer >= 2 && Math.random() < 0.45) {
    exp.unbanked.crystal += 1;
  }
  exp.gatherDone = true;
  exp.roomsCleared += 1;
  const currTile = getTile(exp.floor, exp.floor.playerX, exp.floor.playerY);
  if (currTile) currTile.cleared = true;
  exp.stepBanner = `⛏ 矿脉采掘完毕（铁+${6 * mult} 木+${6 * mult}${chResText}）`;
  sound.coin();
  return { ...state };
}

export function closeGather(state: GameState): GameState {
  if (state.expedition) state.expedition.activeGatherNode = false;
  return { ...state };
}

export function doCampAction(
  state: GameState,
  action: 'heal' | 'mod' | 'seal',
  modId?: string,
): GameState {
  const exp = state.expedition;
  if (!exp || !exp.activeCampNode || exp.campActionDone) return state;

  if (action === 'heal') {
    const rationTier = getRationTier(state);
    for (const aid of exp.partyIds) {
      const adv = state.adventurers.find((a) => a.id === aid)!;
      const maxHp = Math.round(getAdventurerStats(adv, state.equipment, state.classBlessings).maxHp * rationTier.hpMult);
      exp.partyHp[aid] = Math.min(maxHp, (exp.partyHp[aid] ?? maxHp) + Math.floor(maxHp * 0.45));
    }
    sound.heal();
  } else if (action === 'mod' && modId) {
    const mod = CAMP_MODS_LIST.find((m) => m.id === modId);
    if (!mod || exp.ember < mod.cost || exp.campMods.includes(modId)) return state;
    exp.ember -= mod.cost;
    exp.campMods.push(modId);
    sound.flame();
  } else if (action === 'seal') {
    if (exp.ember < 25) return state;
    exp.ember -= 25;
    const choices = rollSealChoices(state, 3);
    if (choices.length > 0) exp.pendingSealChoices = choices;
    sound.flame();
  }

  exp.campActionDone = true;
  exp.roomsCleared += 1;
  const currTile = getTile(exp.floor, exp.floor.playerX, exp.floor.playerY);
  if (currTile) currTile.cleared = true;
  return { ...state };
}

export function closeCampNode(state: GameState): GameState {
  if (state.expedition) {
    const currTile = getTile(state.expedition.floor, state.expedition.floor.playerX, state.expedition.floor.playerY);
    if (currTile) currTile.cleared = true;
    state.expedition.activeCampNode = false;
  }
  return { ...state };
}

export function buyCaravanOffer(state: GameState, offerId: string): GameState {
  const exp = state.expedition;
  const caravan = exp?.activeCaravan;
  if (!exp || !caravan) return state;
  const offer = caravan.offers.find((o) => o.id === offerId);
  if (!offer || offer.bought) return state;

  const isFree = exp.seals.includes('S15') && !exp.emptyBoxUsed;
  const finalPrice = isFree ? 0 : offer.price;

  if (exp.unbanked.silver < finalPrice) return state;
  exp.unbanked.silver -= finalPrice;
  offer.bought = true;
  if (isFree) {
    exp.emptyBoxUsed = true;
    const another = caravan.offers.find((o) => !o.bought);
    if (another) another.bought = true;
  }

  if (offer.kind === 'consumable') {
    exp.consumables[offer.refId] = (exp.consumables[offer.refId] ?? 0) + 1;
  } else if (offer.kind === 'buff') {
    exp.tempAtkBonus += 4;
  } else if (offer.kind === 'equipment') {
    exp.unbanked.items.push({
      uid: `eq_${state.uidCounter++}`,
      itemId: offer.refId,
      enhance: 0,
      locked: false,
      equippedBy: null,
    });
  }
  sound.coin();
  return { ...state };
}

export function caravanRefillLamp(state: GameState): GameState {
  const exp = state.expedition;
  const caravan = exp?.activeCaravan;
  if (!exp || !caravan || caravan.lampRefilled || exp.unbanked.silver < 8) return state;
  exp.unbanked.silver -= 8;
  exp.torch = Math.min(exp.maxTorch, exp.torch + 15);
  exp.darkSteps = 0;
  revealAroundPlayer(exp.floor, exp.torch, state.buildings.wellhead);
  caravan.lampRefilled = true;
  sound.flame();
  return { ...state };
}

export function caravanSellMaterials(state: GameState): GameState {
  const exp = state.expedition;
  if (!exp) return state;
  const bonus = exp.contractId === 'mist' ? 1.1 : 1.0;
  const value = Math.floor((exp.unbanked.wood * 2 + exp.unbanked.iron * 3) * bonus);
  if (value <= 0) return state;
  exp.unbanked.wood = 0;
  exp.unbanked.iron = 0;
  exp.unbanked.silver += value;
  sound.coin();
  return { ...state };
}

export function caravanSellUnbankedEquip(state: GameState, uid: string): GameState {
  const exp = state.expedition;
  if (!exp) return state;
  const idx = exp.unbanked.items.findIndex((i) => i.uid === uid);
  if (idx < 0) return state;
  const item = exp.unbanked.items[idx];
  const val = getSellPrice(item.itemId, state);
  exp.unbanked.items.splice(idx, 1);
  exp.unbanked.silver += val;
  sound.coin();
  return { ...state };
}

export function closeCaravan(state: GameState): GameState {
  const exp = state.expedition;
  if (exp) {
    const currTile = getTile(exp.floor, exp.floor.playerX, exp.floor.playerY);
    if (currTile && !currTile.cleared) {
      currTile.cleared = true;
      exp.roomsCleared += 1;
    }
    exp.savedCaravan = exp.activeCaravan;
    exp.activeCaravan = null;
  }
  return { ...state };
}

export function useMapConsumable(state: GameState, consumableId: string): GameState {
  const exp = state.expedition;
  if (!exp) return state;
  const qty = exp.consumables[consumableId] ?? 0;
  if (qty <= 0) return state;
  const rationTier = getRationTier(state);
  if (consumableId === 'C01') {
    exp.consumables[consumableId] = qty - 1;
    const lowest = [...exp.partyIds].sort((a, b) => {
      const aa = state.adventurers.find((x) => x.id === a)!;
      const ab = state.adventurers.find((x) => x.id === b)!;
      const maxA = Math.round(getAdventurerStats(aa, state.equipment, state.classBlessings).maxHp * rationTier.hpMult);
      const maxB = Math.round(getAdventurerStats(ab, state.equipment, state.classBlessings).maxHp * rationTier.hpMult);
      return (exp.partyHp[a] ?? 1) / maxA - (exp.partyHp[b] ?? 1) / maxB;
    })[0];
    if (lowest) {
      const adv = state.adventurers.find((x) => x.id === lowest)!;
      const maxHp = Math.round(getAdventurerStats(adv, state.equipment, state.classBlessings).maxHp * rationTier.hpMult);
      exp.partyHp[lowest] = Math.min(maxHp, (exp.partyHp[lowest] ?? maxHp) + 35);
      sound.heal();
    }
  } else if (consumableId === 'C02') {
    exp.consumables[consumableId] = qty - 1;
    exp.torch = Math.min(exp.maxTorch, exp.torch + 20);
    exp.darkSteps = 0;
    revealAroundPlayer(exp.floor, exp.torch, state.buildings.wellhead);
    sound.flame();
  } else if (consumableId === 'C03') {
    exp.consumables[consumableId] = qty - 1;
    for (const aid of exp.partyIds) {
      const adv = state.adventurers.find((x) => x.id === aid)!;
      const maxHp = Math.round(getAdventurerStats(adv, state.equipment, state.classBlessings).maxHp * rationTier.hpMult);
      exp.partyHp[aid] = Math.min(maxHp, (exp.partyHp[aid] ?? maxHp) + 25);
    }
    exp.torch = Math.min(exp.maxTorch, exp.torch + 10);
    exp.darkSteps = 0;
    revealAroundPlayer(exp.floor, exp.torch, state.buildings.wellhead);
    sound.heal();
  } else if (consumableId === 'C06') {
    exp.consumables[consumableId] = qty - 1;
    for (const aid of exp.partyIds) {
      const adv = state.adventurers.find((x) => x.id === aid)!;
      const maxHp = Math.round(getAdventurerStats(adv, state.equipment, state.classBlessings).maxHp * rationTier.hpMult);
      exp.partyHp[aid] = Math.min(maxHp, (exp.partyHp[aid] ?? maxHp) + 50);
    }
    exp.heat = 0;
    exp.spore = 0;
    exp.stepBanner = '🧪 饮下【莹魄清心剂】：全队回血 +50，灼热与孢子致幻已清空！';
    sound.heal();
  }
  return { ...state };
}

function grantPartyExp(state: GameState, partyIds: string[], amount: number): string[] {
  const levelUps: string[] = [];
  for (const aid of partyIds) {
    const adv = state.adventurers.find((a) => a.id === aid);
    if (!adv) continue;
    adv.exp += amount;
    while (adv.level < 10 && adv.exp >= EXP_TABLE[adv.level + 1]) {
      adv.level += 1;
      levelUps.push(`${adv.name} Lv.${adv.level}`);
    }
  }
  return levelUps;
}

export function finishExpedition(
  state: GameState,
  status: 'victory' | 'retreat_safe' | 'retreat_forced' | 'defeat' | 'dark_death',
): GameState {
  const exp = state.expedition;
  if (!exp) return state;

  const lines: string[] = [];
  const loot: ResultLootItem[] = [];
  const lostLoot: ResultLootItem[] = [];
  const equipDrops: { uid: string; itemId: string; affixId?: string | null }[] = [];
  const safeLoot = status === 'victory' || status === 'retreat_safe';

  // Capture party snapshots BEFORE EXP/death changes so settlement animation can animate before -> after!
  const heroSnapshots: ResultHeroExp[] = exp.partyIds
    .map((aid) => state.adventurers.find((a) => a.id === aid))
    .filter((a): a is NonNullable<typeof a> => Boolean(a))
    .map((adv) => ({
      id: adv.id,
      code: adv.code,
      name: adv.name,
      star: adv.star,
      levelBefore: adv.level,
      levelAfter: adv.level,
      expBefore: adv.exp,
      expAfter: adv.exp,
      expGained: 0,
      fallen: status === 'dark_death',
    }));

  if (safeLoot) {
    state.resources.silver += exp.unbanked.silver;
    state.resources.wood += exp.unbanked.wood;
    state.resources.iron += exp.unbanked.iron;
    state.resources.crystal += exp.unbanked.crystal;
    state.resources.ration += exp.unbanked.ration;

    const totSilver = exp.bankedSummary.silver + exp.unbanked.silver;
    const totIron = exp.bankedSummary.iron + exp.unbanked.iron;
    const totWood = exp.bankedSummary.wood + exp.unbanked.wood;
    const totCrystal = exp.bankedSummary.crystal + exp.unbanked.crystal;

    if (totSilver > 0) loot.push({ key: 'silver', icon: '🪙', label: '库银', amount: totSilver, color: 'var(--gold)' });
    if (totIron > 0) loot.push({ key: 'iron', icon: '⛏', label: '废铁', amount: totIron, color: '#4f5c68' });
    if (totWood > 0) loot.push({ key: 'wood', icon: '🪵', label: '木料', amount: totWood });
    if (totCrystal > 0) loot.push({ key: 'crystal', icon: '🔥', label: '炉晶', amount: totCrystal, color: 'var(--ember-bright)' });

    for (const r of CHAPTER_RESOURCES) {
      const unb = exp.unbanked[r.key] ?? 0;
      state.resources[r.key] = (state.resources[r.key] ?? 0) + unb;
      const tot = (exp.bankedSummary[r.key] ?? 0) + unb;
      if (tot > 0) {
        loot.push({ key: r.key, icon: r.icon, label: r.name, amount: tot, color: r.color });
      }
    }

    for (const eq of exp.unbanked.items) {
      equipDrops.push({ uid: eq.uid, itemId: eq.itemId, affixId: eq.affixId });
    }
    state.equipment.push(...exp.unbanked.items);
  } else if (status === 'dark_death') {
    const chName = CHAPTER_MAP[exp.chapterId]?.name ?? `无尽深度 ${exp.endlessDepth}`;
    const fallenNames: string[] = [];
    if (!Array.isArray(state.fallenAdventurers)) state.fallenAdventurers = [];
    const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
    const now = Date.now();

    for (const aid of exp.partyIds) {
      const idx = state.adventurers.findIndex((a) => a.id === aid);
      if (idx >= 0) {
        const [adv] = state.adventurers.splice(idx, 1);
        fallenNames.push(adv.name);
        state.fallenAdventurers.unshift({
          adventurer: adv,
          diedAt: now,
          chapterName: chName,
          cause: `提灯熄灭盲行三步，迷失于【${chName}】黑暗深渊`,
          reviveCost: computeReviveCost(adv, highestCh),
        });
      }
    }
    state.partyIds = state.partyIds.filter((id) => !exp.partyIds.includes(id));

    if (exp.bankedSummary.silver > 0) loot.push({ key: 'silver', icon: '🪙', label: '火盆保底银', amount: exp.bankedSummary.silver, color: 'var(--gold)' });
    if (exp.bankedSummary.iron > 0) loot.push({ key: 'iron', icon: '⛏', label: '火盆保底铁', amount: exp.bankedSummary.iron });
    if (exp.unbanked.silver > 0) lostLoot.push({ key: 'silver', icon: '🪙', label: '遗失行银', amount: exp.unbanked.silver });
    if (exp.unbanked.iron > 0) lostLoot.push({ key: 'iron', icon: '⛏', label: '遗失铁料', amount: exp.unbanked.iron });

    lines.push(`【${fallenNames.join('、')}】在【${chName}】灯尽盲行三步判定阵亡！`);
    lines.push('阵亡冒险家与穿戴装备已移入「深井 → 🪦 慰灵碑」，可选择【炉火唤魂】复活或【安葬收遗】取回装备。');
    state.campLogs.unshift({
      id: state.uidCounter++,
      text: `🪦 【${fallenNames.join('、')}】在【${chName}】灯尽盲行三步阵亡，已记入慰灵碑。`,
    });
    if (state.campLogs.length > 8) state.campLogs.length = 8;
  } else {
    if (exp.bankedSummary.silver > 0) loot.push({ key: 'silver', icon: '🪙', label: '火盆保底银', amount: exp.bankedSummary.silver, color: 'var(--gold)' });
    if (exp.bankedSummary.iron > 0) loot.push({ key: 'iron', icon: '⛏', label: '火盆保底铁', amount: exp.bankedSummary.iron });
    if (exp.unbanked.silver > 0) lostLoot.push({ key: 'silver', icon: '🪙', label: '遗失行银', amount: exp.unbanked.silver });
    if (exp.unbanked.iron > 0) lostLoot.push({ key: 'iron', icon: '⛏', label: '遗失铁料', amount: exp.unbanked.iron });
    lines.push('穿戴中的装备完好无损。');
  }

  for (const [cid, qty] of Object.entries(exp.consumables)) {
    if (qty > 0) state.consumables[cid] = (state.consumables[cid] ?? 0) + qty;
  }

  const finalExp = status === 'dark_death' ? 0 : status === 'defeat' ? Math.floor(exp.expEarned * 0.5) : exp.expEarned;
  if (finalExp > 0) {
    grantPartyExp(state, exp.partyIds, finalExp);
    for (const snap of heroSnapshots) {
      const updated = state.adventurers.find((a) => a.id === snap.id);
      if (updated) {
        snap.levelAfter = updated.level;
        snap.expAfter = updated.exp;
        snap.expGained = finalExp;
      }
    }
  }

  if (status === 'defeat') {
    const now = Date.now();
    const baseMs = 4 * 60 * 1000;
    const speedDiv =
      (state.buildings.infirmary >= 3 ? 2.4 : state.buildings.infirmary === 2 ? 1.8 : state.buildings.infirmary === 1 ? 1.4 : 1) +
      getResidentInfirmaryBonus(state);
    const dur = Math.round(baseMs / speedDiv);
    const min = Math.ceil(dur / 60000);
    for (const aid of exp.partyIds) {
      const adv = state.adventurers.find((a) => a.id === aid);
      if (adv) adv.injuredUntil = now + dur;
    }
    for (const snap of heroSnapshots) {
      snap.injuredMin = min;
    }
  }

  if (!state.marketUnlocked) {
    state.marketUnlocked = true;
    state.unlocks.market = true;
    state.unlocks.silver = true;
    state.stage = Math.max(state.stage, 4);
    state.resources.silver += 60;
    state.campLogs.unshift({
      id: state.uidCounter++,
      text: '首次下井归来！井口集市开张，旧账页兑出 60 库银。',
    });
    if (state.campLogs.length > 8) state.campLogs.length = 8;
    lines.push('【井口集市】开张！旧账页兑出 60 库银。');
  }
  if (state.resources.crystal > 0) state.unlocks.crystal = true;

  state.runsCompleted += 1;

  if (status === 'victory') {
    rotateWeather(state, Date.now());
    if (Math.random() < 0.5) {
      spawnVisitingMerchant(state);
      lines.push('🐪 一支游方黑市商队正停驻栖火城外，回炉火页可限时淘货！');
    }
    const ch = CHAPTER_MAP[exp.chapterId];
    if (exp.chapterId === 'endless') {
      state.campaign.bestEndlessDepth = Math.max(state.campaign.bestEndlessDepth, exp.endlessDepth);
      lines.push(`无尽井深 · 深度 ${exp.endlessDepth} 攻克成功！已解锁更深一层挑战。`);
    } else if (ch) {
      const firstClear = !state.campaign.clearedChapters.includes(ch.id);
      if (firstClear) {
        state.campaign.clearedChapters.push(ch.id);
        if (ch.num < 6) {
          const nextNum = ch.num + 1;
          state.campaign.highestChapterUnlocked = Math.max(state.campaign.highestChapterUnlocked, nextNum);
          const newRes = getChapterResourceByNum(nextNum);
          if (newRes) {
            state.resources[newRes.key] = (state.resources[newRes.key] ?? 0) + 6;
            lines.push(`★ 攻克第 ${ch.num} 章【${ch.name}】！解锁第 ${nextNum} 章与新基础资源【${newRes.icon} ${newRes.name}】(+6)！`);
          } else {
            lines.push(`★ 攻克第 ${ch.num} 章【${ch.name}】！解锁第 ${nextNum} 章新区域！`);
          }
        } else {
          lines.push('★ 击败【初代地日】！准备做出决定长夜命运的最终裁决！');
        }
        // Queue chapter clear story / major decision!
        if (ch.id === 'ch1') {
          state.campaign.pendingStoryId = 'ch1_clear';
        } else if (ch.id === 'ch2') {
          state.campaign.pendingStoryId = 'ch2_decision';
        } else if (ch.id === 'ch3') {
          state.campaign.pendingStoryId = 'ch3_decision';
        } else if (ch.id === 'ch4') {
          state.campaign.pendingStoryId = 'ch4_decision';
        } else if (ch.id === 'ch6') {
          state.campaign.pendingEndingChoice = true;
        }
      } else if (ch.id === 'ch6') {
        state.campaign.pendingEndingChoice = true;
      }

      if (ch.id === 'ch1' && !state.ch1Cleared) {
        state.ch1Cleared = true;
        lines.push('枯井火脉重燃！长明炉升级为【地脉熔火】，解锁难度契约！');
      }
      const qiliangExists = state.residents.some((r) => r.id === 'res_qiliang');
      if (ch.id === 'ch1' && !qiliangExists) {
        const template = RECRUITABLE_RESIDENTS[0];
        state.residents.push({
          id: template.id,
          name: template.name,
          level: 1,
          classId: template.classId as 'crossbow',
          specialty: template.specialty as 'market',
          specialtyLabel: template.specialtyLabel,
          trait: template.trait,
          workBuilding: null,
        });
        lines.push('救回行商学徒【七两】（NPC · 井口集市买卖优惠5%）！');
      }
    }
  }

  const titleMap = {
    victory: '远征凯旋 · 火脉重燃',
    retreat_safe: '安全撤离 · 满载回城',
    retreat_forced: '弃辎强撤 · 保全小队',
    defeat: '灯尽人散 · 负伤回城',
    dark_death: '☠ 灯尽吞没 · 小队阵亡',
  };

  exp.activeCombat = null;
  exp.activeChest = null;
  exp.activeCaravan = null;
  exp.activeEventId = null;
  exp.eventResolvedText = null;
  exp.activeShrine = false;
  exp.activeBrazierNode = false;
  exp.activeCampNode = false;
  exp.activeGatherNode = false;
  exp.pendingSealChoices = null;
  syncAchievements(state);
  const chObj = CHAPTER_MAP[exp.chapterId];
  const subtitle = chObj
    ? `第 ${chObj.num} 章 · ${chObj.name} · 推进至第 ${exp.currentLayer} 层（清点 ${exp.roomsCleared} 处）`
    : `无尽井深 · 深度 ${exp.endlessDepth}（清点 ${exp.roomsCleared} 处）`;

  exp.resultBanner = {
    status,
    title: titleMap[status],
    subtitle,
    lines,
    heroes: heroSnapshots,
    loot,
    lostLoot,
    equipDrops,
  };

  return { ...state };
}

export function dismissExpeditionResult(state: GameState): GameState {
  state.expedition = null;
  return { ...state };
}
