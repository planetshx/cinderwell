import {
  ACHIEVEMENT_MAP,
  ADVENTURER_TEMPLATES,
  AFFIX_MAP,
  BOUNTY_POOL,
  BUILDINGS_DATA,
  CAMPAIGN_ENDINGS,
  CAMPAIGN_STORIES,
  CHAPTER_RESOURCE_BY_KEY,
  CHAPTER_RESOURCES,
  CLASSES,
  CONSUMABLE_MAP,
  ENHANCE_CURVE,
  EQUIPMENT_LIST,
  EQUIPMENT_MAP,
  EXP_TABLE,
  formatResourceCost,
  GATHER_TOOLS,
  getActiveSetsForItems,
  getBuildingLevelDef,
  getBuyPrice,
  getChapterResourceByNum,
  getCurrentWeather,
  getFireTier,
  getGatherToolLevelDef,
  getMaxAdventurers,
  getProductionRatesPerMin,
  getRationTier,
  getReforgeCost,
  getResidentClassAuraLabel,
  getResidentLevelDef,
  getResourceCaps,
  getSellPrice,
  getStarDef,
  getWoodTier,
  getWorkshopResidentMetalBonus,
  hasResourceCost,
  HEARTH_RUNE_MAP,
  INITIAL_RESIDENTS,
  NPC_STORIES,
  PATROL_ROUTE_MAP,
  RECRUIT_COSTS,
  RESIDENT_LEVEL_CURVE,
  RESIDENT_MAX_LEVEL,
  rollEquipmentAffix,
  SPECIAL_ADVENTURER_TEMPLATES,
  spendResourceCost,
  WEATHER_LIST,
} from './data';
import { sound } from './sound';
import type {
  ActiveBounty,
  Adventurer,
  BountyMetric,
  BuildingId,
  CampaignState,
  ChapterResourceKey,
  ClassId,
  FallenAdventurer,
  GameState,
  GatherActionId,
  GatherToolId,
  HearthRuneId,
  OfflineReport,
  Resident,
  ResourceCost,
  TavernCandidate,
  VisitingMerchant,
  WeatherId,
} from './types';

const STORAGE_KEY = 'cinderwell_save_v3';

export const FIRE_LIGHT_WOOD_COST = 18;

export const GATHER_CONFIG: Record<
  GatherActionId,
  { name: string; icon: string; cooldownMs: number; baseYield: number; reqChapter?: number }
> = {
  wood: { name: '拾取木料', icon: '🪵', cooldownMs: 1200, baseYield: 2 },
  ration: { name: '搜集口粮', icon: '🍞', cooldownMs: 1500, baseYield: 2 },
  iron: { name: '撬取废铁', icon: '⛏', cooldownMs: 4000, baseYield: 2, reqChapter: 1 },
  stoke: { name: '鼓风旺火', icon: '🔥', cooldownMs: 15000, baseYield: 1 },
  copper: { name: '打捞沉铜', icon: '🟠', cooldownMs: 8000, baseYield: 3, reqChapter: 2 },
  steel: { name: '淬炼秘钢', icon: '🔵', cooldownMs: 13000, baseYield: 4, reqChapter: 3 },
  amber: { name: '凝萃莹魄', icon: '🟢', cooldownMs: 18000, baseYield: 4, reqChapter: 4 },
  obsidian: { name: '凿取曜石', icon: '🟣', cooldownMs: 24000, baseYield: 5, reqChapter: 5 },
  starshard: { name: '收集星屑', icon: '💠', cooldownMs: 30000, baseYield: 6, reqChapter: 6 },
};

function makeNpcFromTemplate(templateId: string, workBuilding: BuildingId | null = null): Resident {
  const r = INITIAL_RESIDENTS.find((x) => x.id === templateId)!;
  return {
    id: r.id,
    name: r.name,
    level: 1,
    classId: r.classId as ClassId,
    specialty: r.specialty as BuildingId,
    specialtyLabel: r.specialtyLabel,
    trait: r.trait,
    workBuilding,
  };
}

export function createDefaultCampaign(): CampaignState {
  return {
    highestChapterUnlocked: 1,
    clearedChapters: [],
    keyItems: [],
    relics: [],
    decisions: {},
    seenStories: [],
    endingsUnlocked: [],
    worldScale: 0,
    factions: { surface: 1, sunken: 0, forge: 0, mycelium: 0 },
    unlockedSpecialAdvs: [],
    bestEndlessDepth: 0,
    pendingStoryId: null,
    pendingEndingChoice: false,
    activeEndingId: null,
  };
}

export function rollBounties(uidStart: number): { list: ActiveBounty[]; nextUid: number } {
  let uid = uidStart;
  const copy = [...BOUNTY_POOL];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  const list: ActiveBounty[] = copy.slice(0, 3).map((tpl) => ({
    uid: `bnt_${uid++}`,
    id: tpl.id,
    title: tpl.title,
    desc: tpl.desc,
    metric: tpl.metric,
    progress: 0,
    target: tpl.target,
    reward: { ...tpl.reward },
    claimed: false,
  }));
  return { list, nextUid: uid };
}

export function generateTavernCandidates(
  uidStart: number,
  unlockedSpecials: string[] = [],
): { list: TavernCandidate[]; nextUid: number } {
  let uid = uidStart;
  const classes: ClassId[] = ['shield', 'crossbow', 'lantern', 'pyro'];
  const allPool = [
    ...ADVENTURER_TEMPLATES,
    ...SPECIAL_ADVENTURER_TEMPLATES.filter((t) => unlockedSpecials.includes(t.code)),
  ];
  const list: TavernCandidate[] = classes.map((cid) => {
    const pool = allPool.filter((t) => t.classId === cid);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    return {
      uid: `cand_${uid++}`,
      code: pick.code,
      name: pick.name,
      classId: pick.classId,
      trait: pick.trait,
      bonus: { ...pick.bonus },
    };
  });
  return { list, nextUid: uid };
}

export function pushCampLog(state: GameState, text: string) {
  state.campLogs.unshift({ id: state.uidCounter++, text });
  if (state.campLogs.length > 8) state.campLogs.length = 8;
}

export function createInitialState(): GameState {
  const now = Date.now();
  const { list, nextUid } = generateTavernCandidates(100);
  const { list: bounties, nextUid: nextUid2 } = rollBounties(nextUid);
  return {
    version: 3,
    started: true,
    stage: 0,
    unlocks: {
      fireLit: false,
      ration: false,
      iron: false,
      silver: false,
      crystal: false,
      roster: false,
      wellhead: false,
      market: false,
      workshop: false,
    },
    gatherCooldowns: {
      wood: 0,
      ration: 0,
      iron: 0,
      stoke: 0,
      copper: 0,
      steel: 0,
      amber: 0,
      obsidian: 0,
      starshard: 0,
    },
    pendingGathers: {},
    tools: { axe: 0, basket: 0, pickaxe: 0 },
    weather: { id: 'warm_vein', nextChangeAt: now + 20 * 60 * 1000 },
    visitingMerchant: null,
    hearthRunes: { rune_lamp: 0, rune_wealth: 0, rune_vital: 0, rune_might: 0 },
    patrols: [],
    codex: { enemies: [], equipment: ['W01', 'A01'] },
    achievements: {
      unlocked: [],
      claimed: [],
      stats: { eventsDone: 0, patrolsDone: 0, darkSaves: 0, diceJackpots: 0 },
    },
    dicePity: 0,
    campLogs: [{ id: 1, text: '长夜冰冷，旧炉台边只剩几根断柴。' }],
    completedStories: [],
    classBlessings: {
      shield: {},
      crossbow: {},
      lantern: {},
      pyro: {},
    },
    campaign: createDefaultCampaign(),
    bounties,
    lastTickAt: now,
    stokeReadyAt: now,
    stokeBuffUntil: 0,
    resources: {
      ration: 0,
      wood: 0,
      iron: 0,
      crystal: 0,
      silver: 0,
      copper: 0,
      steel: 0,
      amber: 0,
      obsidian: 0,
      starshard: 0,
    },
    buildings: {
      furnace: 1,
      workshop: 0,
      wellhead: 0,
      kitchen: 0,
      lumber: 0,
      smelter: 0,
      market: 1,
      infirmary: 0,
      archive: 0,
    },
    residents: [],
    adventurers: [],
    fallenAdventurers: [],
    tavernCandidates: list,
    partyIds: [],
    equipment: [
      { uid: 'eq_init_1', itemId: 'W01', enhance: 0, locked: false, equippedBy: null },
      { uid: 'eq_init_2', itemId: 'A01', enhance: 0, locked: false, equippedBy: null },
    ],
    consumables: {
      C01: 1,
      C02: 1,
    },
    buyback: [],
    marketUnlocked: false,
    ch1Cleared: false,
    runsCompleted: 0,
    expedition: null,
    settings: {
      soundEnabled: true,
      hapticEnabled: true,
      combatSpeed: 1,
      autoCombat: false,
    },
    lastOfflineReport: null,
    uidCounter: nextUid2,
  };
}

export function getCurrentObjective(state: GameState): string {
  if (!state.unlocks.fireLit) {
    const need = Math.max(0, FIRE_LIGHT_WOOD_COST - Math.floor(state.resources.wood));
    return need > 0
      ? `点击「拾取木料」，凑齐 ${FIRE_LIGHT_WOOD_COST} 木点燃长明炉（还差 ${need}）`
      : '木料齐了！点击「添柴生火」点亮长明炉';
  }
  if (state.buildings.kitchen === 0 || state.buildings.lumber === 0) {
    return '收集木料，在「建造」搭起灶房与木料架，派居民自动挂机生产';
  }
  if (!state.unlocks.wellhead) {
    return '积攒木、铁与口粮，在「建造」修复旧井台（顺手建熔铁炉）';
  }
  if (state.adventurers.length < 3) {
    return `进入「深井 → 雇佣酒馆」，雇满 3 名冒险家组队（当前 ${state.adventurers.length}/3）`;
  }
  if (state.runsCompleted === 0) {
    return '冒险家小队已集结！在「深井」出发完成首次井下探索';
  }
  if (!state.ch1Cleared) {
    return '给冒险家升星、配装，深入第一章【枯井】击败首领【缺灯者】';
  }
  const highest = state.campaign?.highestChapterUnlocked ?? 1;
  if (highest <= 6 && !(state.campaign?.clearedChapters ?? []).includes('ch6')) {
    return `主线推进至第 ${highest} 章 · 前往「深井」攻略新区域与秘境首领`;
  }
  return '六章主线已通 · 可挑战「无尽井深」、收集全遗物与四大结局';
}

export function ensureCampaignFields(state: GameState): GameState {
  if (!state.campaign) {
    state.campaign = createDefaultCampaign();
    if (state.ch1Cleared) {
      state.campaign.clearedChapters = ['ch1'];
      state.campaign.highestChapterUnlocked = 2;
    }
  }
  // Ensure new V2.1 chapter resources & workshop building exist on migrated saves
  for (const r of CHAPTER_RESOURCES) {
    if (typeof state.resources[r.key] !== 'number') {
      state.resources[r.key] = 0;
    }
    if (typeof state.gatherCooldowns[r.key] !== 'number') {
      state.gatherCooldowns[r.key] = 0;
    }
  }
  if (typeof state.buildings.workshop !== 'number') {
    state.buildings.workshop = state.buildings.smelter >= 1 || state.unlocks.workshop ? 1 : 0;
  }
  if (!state.pendingGathers || typeof state.pendingGathers !== 'object') {
    state.pendingGathers = {};
  }
  if (!state.tools || typeof state.tools !== 'object') {
    state.tools = { axe: 0, basket: 0, pickaxe: 0 };
  } else {
    state.tools.axe = state.tools.axe ?? 0;
    state.tools.basket = state.tools.basket ?? 0;
    state.tools.pickaxe = state.tools.pickaxe ?? 0;
  }
  if (Array.isArray(state.residents)) {
    for (const r of state.residents) {
      if (typeof r.level !== 'number' || r.level < 1) {
        r.level = 1;
      }
    }
  }
  if (!Array.isArray(state.fallenAdventurers)) {
    state.fallenAdventurers = [];
  }
  if (state.expedition && typeof state.expedition.darkSteps !== 'number') {
    state.expedition.darkSteps = 0;
  }
  if (!state.weather) {
    state.weather = { id: 'warm_vein', nextChangeAt: Date.now() + 20 * 60 * 1000 };
  }
  if (state.visitingMerchant === undefined) {
    state.visitingMerchant = null;
  }
  if (!state.hearthRunes) {
    state.hearthRunes = { rune_lamp: 0, rune_wealth: 0, rune_vital: 0, rune_might: 0 };
  }
  if (!Array.isArray(state.patrols)) {
    state.patrols = [];
  }
  if (!state.codex) {
    state.codex = {
      enemies: [],
      equipment: Array.from(new Set((state.equipment ?? []).map((e) => e.itemId))),
    };
  }
  if (!state.achievements) {
    state.achievements = {
      unlocked: [],
      claimed: [],
      stats: { eventsDone: 0, patrolsDone: 0, darkSaves: 0, diceJackpots: 0 },
    };
  }
  if (typeof state.dicePity !== 'number') {
    state.dicePity = 0;
  }
  syncAchievements(state);
  if (!Array.isArray(state.bounties) || state.bounties.length === 0) {
    const { list, nextUid } = rollBounties(state.uidCounter ?? 200);
    state.bounties = list;
    state.uidCounter = nextUid;
  }
  if (state.expedition) {
    if (!state.expedition.chapterId) {
      state.expedition.chapterId = 'ch1';
      state.expedition.endlessDepth = 0;
      state.expedition.heat = 0;
      state.expedition.spore = 0;
      state.expedition.sundialMode = 'light';
    }
    for (const r of CHAPTER_RESOURCES) {
      if (typeof state.expedition.unbanked[r.key] !== 'number') {
        state.expedition.unbanked[r.key] = 0;
      }
    }
  }
  return state;
}

export function loadState(): GameState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || parsed.version !== 3 || !parsed.unlocks) {
      return createInitialState();
    }
    if (parsed.expedition && !parsed.expedition.floor) {
      parsed.expedition = null;
    }
    ensureCampaignFields(parsed);
    const { state } = applyElapsedTime(parsed, Date.now(), true);
    return state;
  } catch {
    return createInitialState();
  }
}

export function saveState(state: GameState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function getGatherActionMetrics(state: GameState, action: GatherActionId, nowMs: number) {
  const cfg = GATHER_CONFIG[action];
  const isStoked = state.stokeBuffUntil > nowMs;
  const fireTier = getFireTier(state);
  const woodTier = getWoodTier(state);
  const rationTier = getRationTier(state);
  const weather = getCurrentWeather(state);
  const stokeExtra = isStoked ? fireTier.gatherBonus : 0;

  const axeDef = getGatherToolLevelDef('axe', state.tools?.axe ?? 0);
  const basketDef = getGatherToolLevelDef('basket', state.tools?.basket ?? 0);
  const pickDef = getGatherToolLevelDef('pickaxe', state.tools?.pickaxe ?? 0);

  if (action === 'wood') {
    const cooldownMs = Math.max(450, Math.round(cfg.cooldownMs * (1 - axeDef.cdReducePct) * weather.gatherCdMult));
    return {
      cooldownMs,
      amount: woodTier.yield + axeDef.yieldBonus + stokeExtra,
      bonusIron: woodTier.bonusIron,
      critChance: Math.min(0.85, axeDef.critChance + weather.critBonus),
      metalHasteMs: axeDef.metalHasteMs,
    };
  }
  if (action === 'ration') {
    const cooldownMs = Math.max(550, Math.round(cfg.cooldownMs * (1 - basketDef.cdReducePct) * weather.gatherCdMult));
    return {
      cooldownMs,
      amount: rationTier.yield + basketDef.yieldBonus + stokeExtra,
      bonusIron: 0,
      critChance: Math.min(0.85, basketDef.critChance + weather.critBonus),
      metalHasteMs: basketDef.metalHasteMs,
    };
  }
  if (action === 'iron') {
    const baseIron = state.buildings.smelter >= 2 ? 4 : cfg.baseYield;
    const wsBonus = getWorkshopResidentMetalBonus(state);
    const cooldownMs = Math.max(1200, Math.round(cfg.cooldownMs * (1 - pickDef.cdReducePct) * weather.gatherCdMult));
    return {
      cooldownMs,
      amount: baseIron + pickDef.yieldBonus + wsBonus + stokeExtra,
      bonusIron: 0,
      critChance: Math.min(0.85, pickDef.critChance + weather.critBonus),
      metalHasteMs: 0,
    };
  }
  if (action in CHAPTER_RESOURCE_BY_KEY) {
    const meta = CHAPTER_RESOURCE_BY_KEY[action as ChapterResourceKey];
    const wsBonus = getWorkshopResidentMetalBonus(state);
    const cooldownMs = Math.max(2000, Math.round(meta.cooldownMs * (1 - pickDef.cdReducePct) * weather.gatherCdMult));
    return {
      cooldownMs,
      amount: meta.gatherYield + pickDef.yieldBonus + wsBonus + stokeExtra,
      bonusIron: 0,
      critChance: Math.min(0.85, pickDef.critChance + weather.critBonus),
      metalHasteMs: 0,
    };
  }
  return {
    cooldownMs: Math.round(cfg.cooldownMs * woodTier.stokeCdMult),
    amount: 1,
    bonusIron: 0,
    critChance: 0,
    metalHasteMs: 0,
  };
}

export function upgradeGatherTool(
  state: GameState,
  toolId: GatherToolId,
): { state: GameState; error?: string; milestone?: string } {
  if (!state.tools) state.tools = { axe: 0, basket: 0, pickaxe: 0 };
  const def = GATHER_TOOLS[toolId];
  const currLv = state.tools[toolId] ?? 0;
  const nextDef = def.levels.find((l) => l.level === currLv + 1);
  if (!nextDef || !nextDef.cost) return { state, error: '该采具已升至满级。' };

  const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
  const workshopLv = state.buildings.workshop ?? 0;
  if (highestCh < nextDef.reqChapter) {
    return { state, error: `需先开启第 ${nextDef.reqChapter} 章才可锻造【${nextDef.name}】。` };
  }
  if (workshopLv < nextDef.reqWorkshop) {
    return { state, error: `需先将锻造工坊升至 Lv.${nextDef.reqWorkshop} 才可升级该采具。` };
  }
  if (!hasResourceCost(state.resources, nextDef.cost)) {
    return { state, error: `材料不足（需 ${formatResourceCost(nextDef.cost)}）。` };
  }

  spendResourceCost(state.resources, nextDef.cost);
  state.tools[toolId] = nextDef.level;
  const msg = `🔧 锻成 ${def.icon}【${nextDef.name}】Lv.${nextDef.level}！点击产量与冷却大幅优化`;
  pushCampLog(state, msg);
  sound.flame();
  return { state: { ...state }, milestone: msg };
}

export function settlePendingGathers(
  state: GameState,
  nowMs: number,
  playSound = true,
): { state: GameState; changed: boolean; gainedText?: string } {
  const pending = state.pendingGathers;
  if (!pending) return { state, changed: false };
  const keys = Object.keys(pending) as GatherActionId[];
  if (keys.length === 0) return { state, changed: false };

  const caps = getResourceCaps(state.buildings.furnace);
  const gainedTexts: string[] = [];
  let anyMetal = false;
  let anyCrit = false;
  let totalHasteMs = 0;
  let changed = false;

  for (const act of keys) {
    const entry = pending[act];
    if (!entry || entry.readyAt > nowMs) continue;
    changed = true;

    const isCrit = (entry.critChance ?? 0) > 0 && Math.random() < (entry.critChance ?? 0);
    const mult = isCrit ? 2 : 1;
    const finalAmt = entry.amount * mult;
    if (isCrit) anyCrit = true;

    if (act === 'wood') {
      state.resources.wood = Math.min(caps.wood, state.resources.wood + finalAmt);
      if (entry.bonusIron && entry.bonusIron > 0) {
        state.resources.iron = Math.min(caps.iron, state.resources.iron + entry.bonusIron * mult);
      }
    } else if (act === 'ration') {
      state.resources.ration = Math.min(caps.ration, state.resources.ration + finalAmt);
    } else if (act === 'iron') {
      state.resources.iron = Math.min(caps.iron, state.resources.iron + finalAmt);
      anyMetal = true;
    } else if (act in CHAPTER_RESOURCE_BY_KEY) {
      const k = act as ChapterResourceKey;
      state.resources[k] = Math.min(caps[k], (state.resources[k] ?? 0) + finalAmt);
      anyMetal = true;
    }

    if (entry.isMetal) anyMetal = true;
    if (entry.metalHasteMs && entry.metalHasteMs > 0) {
      totalHasteMs += entry.metalHasteMs;
    }

    if (isCrit) {
      const bonusStr = entry.bonusIron && entry.bonusIron > 0 ? ` · 铁+${entry.bonusIron * mult}` : '';
      gainedTexts.push(`✨ 暴击！${entry.icon ?? ''}+${finalAmt} ${entry.unitLabel}${bonusStr}`);
    } else {
      gainedTexts.push(entry.text);
    }
    delete pending[act];
  }

  // Synergy: Wood/Ration completion hastens any currently active metal gathers!
  if (totalHasteMs > 0) {
    let hastenedCount = 0;
    for (const [mKey, mEntry] of Object.entries(pending) as [GatherActionId, NonNullable<GameState['pendingGathers'][GatherActionId]>][]) {
      if (mEntry && mEntry.isMetal && mEntry.readyAt > nowMs) {
        mEntry.readyAt = Math.max(nowMs, mEntry.readyAt - totalHasteMs);
        state.gatherCooldowns[mKey] = mEntry.readyAt;
        hastenedCount += 1;
      }
    }
    if (hastenedCount > 0) {
      gainedTexts.push(`⚡ 金属读条 -${(totalHasteMs / 1000).toFixed(1)}s`);
    }
  }

  if (!changed) return { state, changed: false };
  if (playSound) {
    if (anyCrit) sound.victory();
    else if (anyMetal) sound.hit();
    else sound.tap();
  }
  return {
    state: { ...state },
    changed: true,
    gainedText: gainedTexts.join(' · '),
  };
}

export function applyElapsedTime(
  state: GameState,
  nowMs: number,
  allowOfflineReport = false,
): { state: GameState; report: OfflineReport | null } {
  settlePendingGathers(state, nowMs, false);
  const rawElapsedSec = Math.max(0, (nowMs - state.lastTickAt) / 1000);
  if (rawElapsedSec < 0.5) {
    return { state, report: null };
  }

  if (!state.unlocks.fireLit) {
    state.lastTickAt = nowMs;
    return { state, report: null };
  }

  if (state.weather && nowMs >= state.weather.nextChangeAt) {
    rotateWeather(state, nowMs);
  }

  const furnaceDef = getBuildingLevelDef('furnace', state.buildings.furnace) as {
    offlineHours?: number;
  };
  const maxOfflineSec = (furnaceDef.offlineHours ?? 8) * 3600;
  const effectiveSec = Math.min(rawElapsedSec, maxOfflineSec);
  const minutes = effectiveSec / 60;

  const caps = getResourceCaps(state.buildings.furnace);
  const rates = getProductionRatesPerMin(state, nowMs);

  const beforeRation = state.resources.ration;
  const beforeWood = state.resources.wood;
  const beforeIron = state.resources.iron;
  const beforeCopper = state.resources.copper ?? 0;
  const beforeSteel = state.resources.steel ?? 0;
  const beforeAmber = state.resources.amber ?? 0;
  const beforeObsidian = state.resources.obsidian ?? 0;
  const beforeStarshard = state.resources.starshard ?? 0;

  const rationDelta = rates.rationNet * minutes;
  state.resources.ration = Math.max(0, Math.min(caps.ration, beforeRation + rationDelta));
  state.resources.wood = Math.min(caps.wood, beforeWood + rates.wood * minutes);
  state.resources.iron = Math.min(caps.iron, beforeIron + rates.iron * minutes);
  state.resources.copper = Math.min(caps.copper, beforeCopper + rates.copper * minutes);
  state.resources.steel = Math.min(caps.steel, beforeSteel + rates.steel * minutes);
  state.resources.amber = Math.min(caps.amber, beforeAmber + rates.amber * minutes);
  state.resources.obsidian = Math.min(caps.obsidian, beforeObsidian + rates.obsidian * minutes);
  state.resources.starshard = Math.min(caps.starshard, beforeStarshard + rates.starshard * minutes);

  // Adventurer injury recovery
  const healedNames: string[] = [];
  for (const adv of state.adventurers) {
    if (adv.injuredUntil > 0 && adv.injuredUntil <= nowMs) {
      adv.injuredUntil = 0;
      healedNames.push(adv.name);
    }
  }

  state.lastTickAt = nowMs;

  let report: OfflineReport | null = null;
  if (allowOfflineReport && effectiveSec >= 60 && state.residents.some((r) => r.workBuilding)) {
    report = {
      elapsedMinutes: Math.max(1, Math.floor(effectiveSec / 60)),
      gains: {
        ration: Math.round(state.resources.ration - beforeRation),
        wood: Math.round(state.resources.wood - beforeWood),
        iron: Math.round(state.resources.iron - beforeIron),
        copper: Math.round(state.resources.copper - beforeCopper),
        steel: Math.round(state.resources.steel - beforeSteel),
        amber: Math.round(state.resources.amber - beforeAmber),
        obsidian: Math.round(state.resources.obsidian - beforeObsidian),
        starshard: Math.round(state.resources.starshard - beforeStarshard),
      },
      healedNames,
    };
    state.lastOfflineReport = report;
  }

  return { state: { ...state }, report };
}

export function manualGather(
  state: GameState,
  action: GatherActionId,
): { state: GameState; gainedText?: string; error?: string } {
  const now = Date.now();
  const cfg = GATHER_CONFIG[action];

  if (action === 'stoke' && !state.unlocks.fireLit) {
    if (state.resources.wood < FIRE_LIGHT_WOOD_COST) {
      return { state, error: `至少需要 ${FIRE_LIGHT_WOOD_COST} 木料才能点亮长明炉。` };
    }
    state.resources.wood -= FIRE_LIGHT_WOOD_COST;
    state.unlocks.fireLit = true;
    state.unlocks.ration = true;
    state.unlocks.roster = true;
    state.stage = Math.max(state.stage, 1);
    state.resources.ration += 15;
    state.stokeBuffUntil = now + 25 * 1000;
    state.gatherCooldowns.stoke = now + cfg.cooldownMs;

    if (state.residents.length === 0) {
      state.residents.push(
        makeNpcFromTemplate('res_ali'),
        makeNpcFromTemplate('res_weixian'),
        makeNpcFromTemplate('res_xiaoman'),
      );
    }
    pushCampLog(state, '长明炉亮了起来！阿砾、苇弦与少年小满循火光而来，留在城中照料营地。');
    sound.flame();
    return { state: { ...state }, gainedText: '🔥 长明炉已点亮！3 名栖火城居民到来' };
  }

  if (!state.pendingGathers) state.pendingGathers = {};
  if ((state.gatherCooldowns[action] ?? 0) > now || state.pendingGathers[action]) {
    return { state };
  }

  const caps = getResourceCaps(state.buildings.furnace);
  const fireTier = getFireTier(state);
  const metrics = getGatherActionMetrics(state, action, now);
  const readyAt = now + metrics.cooldownMs;

  if (action === 'wood') {
    state.gatherCooldowns[action] = readyAt;
    state.pendingGathers[action] = {
      startedAt: now,
      readyAt,
      durationMs: metrics.cooldownMs,
      amount: metrics.amount,
      bonusIron: metrics.bonusIron > 0 ? metrics.bonusIron : undefined,
      critChance: metrics.critChance,
      metalHasteMs: metrics.metalHasteMs,
      unitLabel: '木料',
      text: metrics.bonusIron > 0 ? `+${metrics.amount} 木 · +${metrics.bonusIron} 铁` : `+${metrics.amount} 木料`,
    };
    sound.tap();
    return { state: { ...state } };
  }
  if (action === 'ration') {
    state.gatherCooldowns[action] = readyAt;
    state.pendingGathers[action] = {
      startedAt: now,
      readyAt,
      durationMs: metrics.cooldownMs,
      amount: metrics.amount,
      critChance: metrics.critChance,
      metalHasteMs: metrics.metalHasteMs,
      unitLabel: '口粮',
      text: `+${metrics.amount} 口粮`,
    };
    sound.tap();
    return { state: { ...state } };
  }
  if (action === 'iron') {
    state.gatherCooldowns[action] = readyAt;
    state.pendingGathers[action] = {
      startedAt: now,
      readyAt,
      durationMs: metrics.cooldownMs,
      amount: metrics.amount,
      critChance: metrics.critChance,
      unitLabel: '废铁',
      icon: '⛏ ',
      text: `⛏ +${metrics.amount} 废铁`,
      isMetal: true,
    };
    sound.tap();
    return { state: { ...state } };
  }
  if (action in CHAPTER_RESOURCE_BY_KEY) {
    const key = action as ChapterResourceKey;
    const meta = CHAPTER_RESOURCE_BY_KEY[key];
    if ((state.campaign?.highestChapterUnlocked ?? 1) < meta.chapter) {
      return { state, error: `需先开启第 ${meta.chapter} 章才可采集${meta.name}。` };
    }
    state.gatherCooldowns[action] = readyAt;
    state.pendingGathers[action] = {
      startedAt: now,
      readyAt,
      durationMs: metrics.cooldownMs,
      amount: metrics.amount,
      critChance: metrics.critChance,
      unitLabel: meta.name,
      icon: `${meta.icon} `,
      text: `${meta.icon} +${metrics.amount} ${meta.name}`,
      isMetal: true,
    };
    sound.tap();
    return { state: { ...state } };
  }

  // Stoke when lit: instant fire buff + cooldown (Cold Night weather grants +1 crystal!)
  state.gatherCooldowns[action] = readyAt;
  state.stokeBuffUntil = now + fireTier.buffSec * 1000;
  const burst = fireTier.tier;
  state.resources.wood = Math.min(caps.wood, state.resources.wood + burst * 2);
  if (state.unlocks.ration) state.resources.ration = Math.min(caps.ration, state.resources.ration + burst * 2);
  if (state.unlocks.iron) state.resources.iron = Math.min(caps.iron, state.resources.iron + burst);
  let coldCrystalMsg = '';
  if (state.weather?.id === 'cold_night') {
    state.resources.crystal = Math.min(caps.crystal, state.resources.crystal + 1);
    state.unlocks.crystal = true;
    coldCrystalMsg = ' · ❄️寒潮凝晶 +1炉晶！';
  }
  sound.flame();
  return {
    state: { ...state },
    gainedText: `🔥 ${fireTier.name} ${fireTier.buffSec}s（挂机与采集+${Math.round((fireTier.buffMult - 1) * 100)}%）${coldCrystalMsg}`,
  };
}

export function resolveNpcStoryChoice(
  state: GameState,
  storyId: string,
  choiceIndex: number,
): { state: GameState; reply?: string; rewardText?: string } {
  const story = NPC_STORIES.find((s) => s.id === storyId);
  if (!story) return { state };
  if (!state.completedStories) state.completedStories = [];
  if (state.completedStories.includes(storyId)) return { state };

  const choice = story.choices[choiceIndex];
  if (!choice) return { state };

  const rw = choice.reward;
  const caps = getResourceCaps(state.buildings.furnace);
  if (rw.wood) state.resources.wood = Math.min(caps.wood, state.resources.wood + rw.wood);
  if (rw.iron) {
    state.resources.iron = Math.min(caps.iron, state.resources.iron + rw.iron);
    state.unlocks.iron = true;
  }
  if (rw.ration) state.resources.ration = Math.min(caps.ration, state.resources.ration + rw.ration);
  if (rw.silver) {
    state.resources.silver += rw.silver;
    state.unlocks.silver = true;
  }
  if (rw.crystal) {
    state.resources.crystal = Math.min(caps.crystal, state.resources.crystal + rw.crystal);
    state.unlocks.crystal = true;
  }
  if (rw.consumable) {
    state.consumables[rw.consumable] = (state.consumables[rw.consumable] ?? 0) + 1;
  }
  // NPC combat stat teachings permanently bless ALL hired adventurers of that class!
  if (rw.stat) {
    const npc = state.residents.find((r) => r.id === story.residentId);
    if (npc) {
      const target = state.classBlessings[npc.classId] ?? {};
      if (rw.stat.hp) target.hp = (target.hp ?? 0) + rw.stat.hp;
      if (rw.stat.atk) target.atk = (target.atk ?? 0) + rw.stat.atk;
      if (rw.stat.arm) target.arm = (target.arm ?? 0) + rw.stat.arm;
      if (rw.stat.crit) target.crit = (target.crit ?? 0) + rw.stat.crit;
      if (rw.stat.startTorch) target.startTorch = (target.startTorch ?? 0) + rw.stat.startTorch;
      state.classBlessings[npc.classId] = target;
    }
  }

  state.completedStories.push(storyId);
  pushCampLog(state, `炉边闲谈「${story.title}」：${choice.rewardText}`);
  sound.victory();
  return { state: { ...state }, reply: choice.reply, rewardText: choice.rewardText };
}

export function assignResidentWork(
  state: GameState,
  residentId: string,
  buildingId: BuildingId | null,
): { state: GameState; error?: string } {
  const res = state.residents.find((r) => r.id === residentId);
  if (!res) return { state };

  if (buildingId === null) {
    res.workBuilding = null;
    sound.tap();
    return { state: { ...state } };
  }

  const lv = state.buildings[buildingId];
  if (lv <= 0) return { state, error: '该建筑尚未建成。' };
  const lvDef = getBuildingLevelDef(buildingId, lv) as { slots?: number };
  const maxSlots = lvDef.slots ?? 0;
  const currentWorkers = state.residents.filter((r) => r.workBuilding === buildingId && r.id !== residentId);
  if (currentWorkers.length >= maxSlots) {
    return { state, error: `${BUILDINGS_DATA.buildings[buildingId].name} 当前岗位已满（${maxSlots} 人）。` };
  }

  res.workBuilding = buildingId;
  sound.tap();
  return { state: { ...state } };
}

export function upgradeResident(
  state: GameState,
  residentId: string,
): { state: GameState; error?: string; milestone?: string } {
  const res = state.residents.find((r) => r.id === residentId);
  if (!res) return { state };
  const currLv = res.level ?? 1;
  if (currLv >= RESIDENT_MAX_LEVEL) {
    return { state, error: `${res.name} 已达最高等级（Lv.${RESIDENT_MAX_LEVEL}）。` };
  }
  const nextDef = RESIDENT_LEVEL_CURVE.find((l) => l.level === currLv + 1);
  if (!nextDef || !nextDef.cost) return { state, error: '无法升级。' };

  const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
  if (highestCh < nextDef.reqChapter) {
    return { state, error: `需先开启第 ${nextDef.reqChapter} 章才可将 ${res.name} 培养至 Lv.${nextDef.level}。` };
  }
  if (!hasResourceCost(state.resources, nextDef.cost)) {
    return { state, error: `资源不足（需 ${formatResourceCost(nextDef.cost)}）。` };
  }

  spendResourceCost(state.resources, nextDef.cost);
  res.level = nextDef.level;

  // Apply permanent class mastery blessing to all hired adventurers of this resident's class
  const target = state.classBlessings[res.classId] ?? {};
  if (res.classId === 'shield') {
    target.hp = (target.hp ?? 0) + 6;
    if (res.level % 2 === 0) target.arm = (target.arm ?? 0) + 1;
  } else if (res.classId === 'crossbow') {
    target.atk = (target.atk ?? 0) + 2;
    target.crit = (target.crit ?? 0) + 0.01;
  } else if (res.classId === 'lantern') {
    target.hp = (target.hp ?? 0) + 5;
    target.atk = (target.atk ?? 0) + 1;
    target.startTorch = (target.startTorch ?? 0) + 1;
  } else {
    target.atk = (target.atk ?? 0) + 2;
    target.burnChance = (target.burnChance ?? 0) + 0.02;
  }
  state.classBlessings[res.classId] = target;

  const lvInfo = getResidentLevelDef(res.level);
  const msg = `★ 【${res.name}】升至 Lv.${res.level}（${lvInfo.title}）！岗位效率 ${Math.round(lvInfo.workMult * 100)}%，${getResidentClassAuraLabel(res.classId)}`;
  pushCampLog(state, msg);
  sound.victory();
  return { state: { ...state }, milestone: msg };
}

/* ====== Adventurer Tavern, Squad, Star-Up ====== */

export function refreshTavern(state: GameState): { state: GameState; error?: string } {
  if (state.resources.ration < 10) {
    return { state, error: '刷新酒馆人选需要 10 口粮招待。' };
  }
  state.resources.ration -= 10;
  const { list, nextUid } = generateTavernCandidates(
    state.uidCounter,
    state.campaign?.unlockedSpecialAdvs ?? [],
  );
  state.tavernCandidates = list;
  state.uidCounter = nextUid;
  sound.tap();
  return { state: { ...state } };
}

export function recordBountyProgress(state: GameState, metric: BountyMetric, delta = 1) {
  if (!Array.isArray(state.bounties)) return;
  for (const b of state.bounties) {
    if (!b.claimed && b.metric === metric) {
      b.progress = Math.min(b.target, b.progress + delta);
    }
  }
}

export function claimBounty(
  state: GameState,
  uid: string,
): { state: GameState; error?: string; gainedText?: string } {
  const b = state.bounties.find((x) => x.uid === uid);
  if (!b) return { state };
  if (b.claimed || b.progress < b.target) return { state, error: '悬赏尚未达成。' };
  b.claimed = true;
  const caps = getResourceCaps(state.buildings.furnace);
  const parts: string[] = [];
  if (b.reward.silver) {
    state.resources.silver += b.reward.silver;
    state.unlocks.silver = true;
    parts.push(`库银+${b.reward.silver}`);
  }
  if (b.reward.iron) {
    state.resources.iron = Math.min(caps.iron, state.resources.iron + b.reward.iron);
    parts.push(`铁+${b.reward.iron}`);
  }
  if (b.reward.wood) {
    state.resources.wood = Math.min(caps.wood, state.resources.wood + b.reward.wood);
    parts.push(`木+${b.reward.wood}`);
  }
  if (b.reward.ration) {
    state.resources.ration = Math.min(caps.ration, state.resources.ration + b.reward.ration);
    parts.push(`粮+${b.reward.ration}`);
  }
  if (b.reward.crystal) {
    state.resources.crystal = Math.min(caps.crystal, state.resources.crystal + b.reward.crystal);
    state.unlocks.crystal = true;
    parts.push(`炉晶+${b.reward.crystal}`);
  }
  // Chapter progression bonus: bounties also drop current chapter's new basic resource!
  const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
  const chRes = getChapterResourceByNum(highestCh);
  if (chRes) {
    const bonusAmt = 5;
    state.resources[chRes.key] = Math.min(caps[chRes.key], (state.resources[chRes.key] ?? 0) + bonusAmt);
    parts.push(`${chRes.name}+${bonusAmt}`);
  }
  sound.coin();
  return { state: { ...state }, gainedText: `悬赏结算：${parts.join(' · ')}` };
}

export function refreshBounties(state: GameState): { state: GameState; error?: string } {
  if (state.resources.silver < 15 && state.bounties.some((b) => !b.claimed)) {
    return { state, error: '刷新悬赏板需 15 库银（全部领完可免费刷新）。' };
  }
  const allDone = state.bounties.every((b) => b.claimed);
  if (!allDone) state.resources.silver -= 15;
  const { list, nextUid } = rollBounties(state.uidCounter);
  state.bounties = list;
  state.uidCounter = nextUid;
  sound.tap();
  return { state: { ...state } };
}

export function dismissCampaignStory(state: GameState): GameState {
  if (state.campaign.pendingStoryId) {
    if (!state.campaign.seenStories.includes(state.campaign.pendingStoryId)) {
      state.campaign.seenStories.push(state.campaign.pendingStoryId);
    }
    state.campaign.pendingStoryId = null;
  }
  return { ...state };
}

export function resolveCampaignDecision(
  state: GameState,
  storyId: string,
  choiceId: string,
): { state: GameState; milestone?: string } {
  const story = CAMPAIGN_STORIES[storyId];
  const ch = story?.choices?.find((c) => c.id === choiceId);
  if (!story || !ch) return { state };

  state.campaign.decisions[storyId] = choiceId;
  if (!state.campaign.seenStories.includes(storyId)) {
    state.campaign.seenStories.push(storyId);
  }
  state.campaign.worldScale = Math.max(-6, Math.min(6, state.campaign.worldScale + ch.scaleDelta));
  if (ch.faction) {
    for (const [fk, fv] of Object.entries(ch.faction)) {
      const key = fk as keyof CampaignState['factions'];
      state.campaign.factions[key] = (state.campaign.factions[key] ?? 0) + (fv ?? 0);
    }
  }
  const caps = getResourceCaps(state.buildings.furnace);
  if (ch.reward) {
    if (ch.reward.crystal) {
      state.resources.crystal = Math.min(caps.crystal, state.resources.crystal + ch.reward.crystal);
      state.unlocks.crystal = true;
    }
    if (ch.reward.silver) {
      state.resources.silver += ch.reward.silver;
      state.unlocks.silver = true;
    }
    if (ch.reward.iron) state.resources.iron = Math.min(caps.iron, state.resources.iron + ch.reward.iron);
    if (ch.reward.ration) state.resources.ration = Math.min(caps.ration, state.resources.ration + ch.reward.ration);
    if (ch.reward.wood) state.resources.wood = Math.min(caps.wood, state.resources.wood + ch.reward.wood);
  }
  if (ch.unlockAdventurer && !state.campaign.unlockedSpecialAdvs.includes(ch.unlockAdventurer)) {
    state.campaign.unlockedSpecialAdvs.push(ch.unlockAdventurer);
    // Immediately put the new special adventurer into Tavern slot 0!
    const tpl = SPECIAL_ADVENTURER_TEMPLATES.find((t) => t.code === ch.unlockAdventurer);
    if (tpl && state.tavernCandidates.length > 0) {
      state.tavernCandidates[0] = {
        uid: `cand_${state.uidCounter++}`,
        code: tpl.code,
        name: tpl.name,
        classId: tpl.classId,
        trait: tpl.trait,
        bonus: { ...tpl.bonus },
      };
    }
  }

  state.campaign.pendingStoryId = null;
  pushCampLog(state, `重大裁决「${story.title}」：选择了【${ch.label}】`);
  sound.victory();
  return { state: { ...state }, milestone: `裁决已刻入账簿：${ch.label}` };
}

export function chooseFinalEnding(state: GameState, endingId: string): GameState {
  if (!CAMPAIGN_ENDINGS[endingId]) return state;
  if (!state.campaign.endingsUnlocked.includes(endingId)) {
    state.campaign.endingsUnlocked.push(endingId);
  }
  state.campaign.pendingEndingChoice = false;
  state.campaign.activeEndingId = endingId;
  pushCampLog(state, `七十二年长夜终结——达成【${CAMPAIGN_ENDINGS[endingId].title}】！无尽井深已解锁。`);
  sound.victory();
  return { ...state };
}

export function closeEndingModal(state: GameState): GameState {
  state.campaign.activeEndingId = null;
  return { ...state };
}

export function hireAdventurer(
  state: GameState,
  candidateUid: string,
  tier: 'standard' | 'elite',
): { state: GameState; error?: string; hiredName?: string } {
  const maxAdv = getMaxAdventurers(state.buildings.wellhead);
  if (state.adventurers.length >= maxAdv) {
    return { state, error: `冒险家名额已满（${maxAdv} 人），可升级旧井台或遣散闲置冒险家。` };
  }
  const idx = state.tavernCandidates.findIndex((c) => c.uid === candidateUid);
  if (idx < 0) return { state, error: '该冒险家已离开酒馆。' };

  const cost = RECRUIT_COSTS[tier] as ResourceCost & { star: number; reqChapter?: number };
  const reqCh = cost.reqChapter ?? 1;
  if ((state.campaign?.highestChapterUnlocked ?? 1) < reqCh) {
    return { state, error: `需先开启第 ${reqCh} 章才可解锁精锐雇佣。` };
  }
  if (!hasResourceCost(state.resources, cost)) {
    return { state, error: `雇佣材料不足（需 ${formatResourceCost(cost)}）。` };
  }

  const cand = state.tavernCandidates[idx];
  spendResourceCost(state.resources, cost);

  const adv: Adventurer = {
    id: `adv_${state.uidCounter++}`,
    code: cand.code,
    name: cand.name,
    classId: cand.classId,
    star: cost.star,
    level: 1,
    exp: 0,
    trait: cand.trait,
    bonus: { ...cand.bonus },
    lv5Choice: null,
    advanced: false,
    injuredUntil: 0,
  };
  state.adventurers.push(adv);

  // Auto-add to party if < 3 (prefer putting shield in front)
  if (state.partyIds.length < 3) {
    if (adv.classId === 'shield' && state.partyIds.length > 0) {
      state.partyIds.unshift(adv.id);
    } else {
      state.partyIds.push(adv.id);
    }
  }

  // Replace hired slot with a fresh candidate of the same class
  const pool = ADVENTURER_TEMPLATES.filter((t) => t.classId === cand.classId);
  const nextPick = pool[Math.floor(Math.random() * pool.length)];
  state.tavernCandidates[idx] = {
    uid: `cand_${state.uidCounter++}`,
    code: nextPick.code,
    name: nextPick.name,
    classId: nextPick.classId,
    trait: nextPick.trait,
    bonus: { ...nextPick.bonus },
  };

  pushCampLog(state, `雇佣了 ★${adv.star} 冒险家【${adv.name}】加入井台小队。`);
  sound.victory();
  return { state: { ...state }, hiredName: adv.name };
}

export function starUpAdventurer(
  state: GameState,
  advId: string,
): { state: GameState; error?: string; milestone?: string } {
  const adv = state.adventurers.find((a) => a.id === advId);
  if (!adv) return { state };
  if (adv.star >= 5) return { state, error: '已达最高星级（★★★★★）。' };

  const nextDef = getStarDef(adv.star + 1);
  if (!nextDef.cost) return { state, error: '无法继续升星。' };
  const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
  if (highestCh < nextDef.reqChapter) {
    return { state, error: `需先开启第 ${nextDef.reqChapter} 章才可突破至 ★${adv.star + 1}。` };
  }
  if (adv.level < nextDef.upgradeReqLv) {
    return { state, error: `需先将冒险家练至 Lv.${nextDef.upgradeReqLv} 才可升星。` };
  }
  if (!hasResourceCost(state.resources, nextDef.cost)) {
    return { state, error: `升星材料不足（需 ${formatResourceCost(nextDef.cost)}）。` };
  }

  spendResourceCost(state.resources, nextDef.cost);
  adv.star += 1;

  const msg = `★ 【${adv.name}】成功升至 ${nextDef.label}！全属性大幅提升`;
  pushCampLog(state, msg);
  sound.victory();
  return { state: { ...state }, milestone: msg };
}

export function dismissAdventurer(
  state: GameState,
  advId: string,
): { state: GameState; error?: string; gainedText?: string } {
  if (state.expedition) return { state, error: '远征进行中无法遣散。' };
  const idx = state.adventurers.findIndex((a) => a.id === advId);
  if (idx < 0) return { state };
  const adv = state.adventurers[idx];

  // Unequip all gear safely
  for (const eq of state.equipment) {
    if (eq.equippedBy === advId) eq.equippedBy = null;
  }
  state.partyIds = state.partyIds.filter((id) => id !== advId);
  state.adventurers.splice(idx, 1);

  const refundIron = 6 * adv.star;
  const refundSilver = state.unlocks.silver ? 20 * adv.star : 0;
  const caps = getResourceCaps(state.buildings.furnace);
  state.resources.iron = Math.min(caps.iron, state.resources.iron + refundIron);
  state.resources.silver += refundSilver;
  sound.coin();
  return {
    state: { ...state },
    gainedText: `已遣散【${adv.name}】，收回 铁+${refundIron}${refundSilver > 0 ? ` 银+${refundSilver}` : ''}`,
  };
}

export function computeReviveCost(adv: Adventurer, highestCh: number): ResourceCost {
  const cost: ResourceCost = {
    silver: 60 + adv.star * 55 + adv.level * 12,
    crystal: Math.max(1, adv.star),
  };
  if (adv.star <= 1) {
    cost.iron = 35;
  } else if (adv.star === 2) {
    cost.iron = 45;
    if (highestCh >= 2) cost.copper = 10;
  } else if (adv.star === 3) {
    cost.copper = 18;
    if (highestCh >= 3) cost.steel = 10;
  } else if (adv.star === 4) {
    cost.steel = 20;
    if (highestCh >= 4) cost.amber = 14;
  } else {
    cost.amber = 18;
    cost.obsidian = 16;
  }
  return cost;
}

export function reviveFallenAdventurer(
  state: GameState,
  advId: string,
): { state: GameState; error?: string; milestone?: string } {
  if (!Array.isArray(state.fallenAdventurers)) state.fallenAdventurers = [];
  const idx = state.fallenAdventurers.findIndex((f) => f.adventurer.id === advId);
  if (idx < 0) return { state, error: '慰灵碑中未找到该冒险家。' };

  const maxAdv = getMaxAdventurers(state.buildings.wellhead);
  if (state.adventurers.length >= maxAdv) {
    return { state, error: `冒险家名额已满（${maxAdv} 人），请先遣散闲置成员或升级旧井台。` };
  }

  const entry: FallenAdventurer = state.fallenAdventurers[idx];
  if (!hasResourceCost(state.resources, entry.reviveCost)) {
    return { state, error: `唤魂材料不足（需 ${formatResourceCost(entry.reviveCost)}）。` };
  }

  spendResourceCost(state.resources, entry.reviveCost);
  const restored: Adventurer = { ...entry.adventurer, injuredUntil: 0 };
  state.fallenAdventurers.splice(idx, 1);
  state.adventurers.push(restored);
  if (state.partyIds.length < 3) {
    if (restored.classId === 'shield' && state.partyIds.length > 0) {
      state.partyIds.unshift(restored.id);
    } else {
      state.partyIds.push(restored.id);
    }
  }

  const msg = `🔥 炉火唤魂成功！【${restored.name}】连同原装备重返栖火城！`;
  pushCampLog(state, msg);
  sound.flame();
  return { state: { ...state }, milestone: msg };
}

export function buryFallenAdventurer(
  state: GameState,
  advId: string,
): { state: GameState; error?: string; gainedText?: string } {
  if (!Array.isArray(state.fallenAdventurers)) state.fallenAdventurers = [];
  const idx = state.fallenAdventurers.findIndex((f) => f.adventurer.id === advId);
  if (idx < 0) return { state };

  const entry = state.fallenAdventurers[idx];
  const adv = entry.adventurer;
  state.fallenAdventurers.splice(idx, 1);

  let reclaimedGear = 0;
  for (const eq of state.equipment) {
    if (eq.equippedBy === adv.id) {
      eq.equippedBy = null;
      reclaimedGear += 1;
    }
  }

  const caps = getResourceCaps(state.buildings.furnace);
  const refundIron = 12 * adv.star + adv.level * 2;
  const refundSilver = 25 * adv.star + adv.level * 6;
  const refundCrystal = adv.star >= 3 ? 1 : 0;

  state.resources.iron = Math.min(caps.iron, state.resources.iron + refundIron);
  state.resources.silver += refundSilver;
  if (refundCrystal > 0) {
    state.resources.crystal = Math.min(caps.crystal, state.resources.crystal + refundCrystal);
    state.unlocks.crystal = true;
  }

  const msg = `🕯 已安葬【${adv.name}】：收回 ${reclaimedGear} 件遗留装备，遗泽 铁+${refundIron} 币+${refundSilver}${refundCrystal > 0 ? ` 晶+${refundCrystal}` : ''}`;
  pushCampLog(state, msg);
  sound.coin();
  return { state: { ...state }, gainedText: msg };
}

export function togglePartyMember(state: GameState, advId: string): { state: GameState; error?: string } {
  if (state.expedition) return { state, error: '远征途中无法更换队员。' };
  const adv = state.adventurers.find((a) => a.id === advId);
  if (!adv) return { state };

  if (state.partyIds.includes(advId)) {
    state.partyIds = state.partyIds.filter((id) => id !== advId);
    sound.tap();
    return { state: { ...state } };
  }
  if (isAdventurerOnPatrol(state, advId)) {
    return { state, error: `${adv.name} 正在执行浅井巡逻，归来后再编入主力队。` };
  }
  if (state.partyIds.length >= 3) {
    return { state, error: '出征小队最多编入 3 名冒险家，请先移出一名。' };
  }
  state.partyIds.push(advId);
  sound.tap();
  return { state: { ...state } };
}

export function setPartyFront(state: GameState, advId: string): GameState {
  const idx = state.partyIds.indexOf(advId);
  if (idx <= 0) return state;
  const copy = [...state.partyIds];
  const [picked] = copy.splice(idx, 1);
  copy.unshift(picked);
  state.partyIds = copy;
  sound.tap();
  return { ...state };
}

export function upgradeBuilding(state: GameState, bid: BuildingId): { state: GameState; error?: string; milestone?: string } {
  const def = BUILDINGS_DATA.buildings[bid];
  const currLv = state.buildings[bid] ?? 0;
  if (currLv >= def.maxLevel) return { state, error: '已达最高等级。' };

  const nextLvDef = def.levels.find((l) => l.level === currLv + 1) as {
    reqChapter?: number;
    cost?: ResourceCost | null;
  };
  if (!nextLvDef?.cost) return { state, error: '无法升级。' };

  const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
  const reqCh = nextLvDef.reqChapter ?? 1;
  if (highestCh < reqCh) {
    return { state, error: `需先开启第 ${reqCh} 章才可升级${def.name}至 Lv.${currLv + 1}。` };
  }

  if (bid !== 'furnace') {
    const furnaceDef = getBuildingLevelDef('furnace', state.buildings.furnace) as { otherMaxLv?: number };
    const reqFurnace = (def as { requiresFurnace?: number }).requiresFurnace ?? 1;
    if (state.buildings.furnace < reqFurnace) {
      return { state, error: `需先将长明炉升至 Lv.${reqFurnace}。` };
    }
    if (currLv >= (furnaceDef.otherMaxLv ?? 2) && currLv > 0) {
      return { state, error: '需先升级长明炉才能继续扩建。' };
    }
  }

  const c = nextLvDef.cost;
  if (!hasResourceCost(state.resources, c)) {
    return { state, error: `资源不足（需 ${formatResourceCost(c)}）。` };
  }

  spendResourceCost(state.resources, c);
  state.buildings[bid] = currLv + 1;

  let milestone: string | undefined;

  // Auto-assign an idle specialist NPC when Kitchen or Lumber is first built
  if (bid === 'kitchen' && currLv === 0) {
    if (!state.residents.some((r) => r.id === 'res_jingu')) {
      state.residents.push(makeNpcFromTemplate('res_jingu', 'kitchen'));
      milestone = '灶房建成！烬姑前来掌勺，口粮开始每分钟自动增长！';
      pushCampLog(state, milestone);
    }
  }
  if (bid === 'lumber' && currLv === 0) {
    if (!state.residents.some((r) => r.id === 'res_shidun')) {
      state.residents.push(makeNpcFromTemplate('res_shidun', 'lumber'));
      milestone = '木料架建成！石墩自动收集木料，营地迈入挂机产出！';
      pushCampLog(state, milestone);
    }
  }

  // Unlock Iron only after BOTH Kitchen and Lumber are up (better pacing!)
  if (state.buildings.kitchen >= 1 && state.buildings.lumber >= 1 && !state.unlocks.iron) {
    state.unlocks.iron = true;
    state.stage = Math.max(state.stage, 2);
    milestone = '衣食初稳！解锁「撬取废铁」，可建造熔铁炉与修复旧井台！';
    pushCampLog(state, milestone);
  }

  if (bid === 'smelter' && currLv === 0) {
    state.unlocks.workshop = true;
    state.buildings.workshop = Math.max(1, state.buildings.workshop ?? 0);
    // Assign 阿砾 (smelter specialist) automatically if idle
    const ali = state.residents.find((r) => r.id === 'res_ali' && !r.workBuilding);
    if (ali) ali.workBuilding = 'smelter';
    if (!state.residents.some((r) => r.id === 'res_qingmai')) {
      state.residents.push(makeNpcFromTemplate('res_qingmai', null));
    }
    milestone = '熔铁炉建成！锻造工坊 Lv.1 同步开启，阿砾已自动上岗熔铁！';
    pushCampLog(state, milestone);
  }

  if (bid === 'workshop') {
    const newLv = currLv + 1;
    milestone = `⚒ 锻造工坊升至 Lv.${newLv}！解锁新阶装备打造与更高强化上限`;
    pushCampLog(state, milestone);
  }

  if (bid === 'wellhead' && currLv === 0) {
    state.unlocks.wellhead = true;
    state.stage = Math.max(state.stage, 3);
    milestone = '旧井台修复完成！解锁底部「深井」与冒险家酒馆，快去雇佣冒险家！';
    pushCampLog(state, milestone);
  }

  sound.victory();
  return { state: { ...state }, milestone };
}

export function equipItem(state: GameState, advId: string, uid: string): GameState {
  const inst = state.equipment.find((e) => e.uid === uid);
  if (!inst) return state;
  const def = EQUIPMENT_MAP[inst.itemId];
  if (!def) return state;

  for (const eq of state.equipment) {
    if (eq.equippedBy === advId && EQUIPMENT_MAP[eq.itemId]?.slot === def.slot) {
      eq.equippedBy = null;
    }
  }
  inst.equippedBy = advId;
  syncAchievements(state);
  sound.tap();
  return { ...state };
}

export function unequipItem(state: GameState, uid: string): GameState {
  const inst = state.equipment.find((e) => e.uid === uid);
  if (inst) {
    inst.equippedBy = null;
    sound.tap();
  }
  return { ...state };
}

export function toggleLockItem(state: GameState, uid: string): GameState {
  const inst = state.equipment.find((e) => e.uid === uid);
  if (inst) {
    inst.locked = !inst.locked;
    sound.tap();
  }
  return { ...state };
}

export function buyShopEquipment(
  state: GameState,
  itemId: string,
  equipToAdvId?: string,
): { state: GameState; error?: string } {
  const def = EQUIPMENT_MAP[itemId];
  if (!def) return { state, error: '无效商品。' };
  const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
  const reqCh = Math.max(1, def.shopTier);
  if (highestCh < reqCh) {
    return { state, error: `需先开启第 ${reqCh} 章才可购买该阶装备。` };
  }
  if (state.buildings.market < reqCh) {
    return { state, error: `需先将井口集市升至 Lv.${reqCh} 才可购入该商品。` };
  }
  const price = getBuyPrice(def.price, state);
  const fullCost: ResourceCost = { ...(def.buyMat ?? {}), silver: price };
  if (!hasResourceCost(state.resources, fullCost)) {
    return { state, error: `购买资源不足（需 ${formatResourceCost(fullCost)}）。` };
  }

  spendResourceCost(state.resources, fullCost);
  const affix = rollEquipmentAffix(false, false);
  const inst = {
    uid: `eq_${state.uidCounter++}`,
    itemId: def.id,
    enhance: 0,
    locked: false,
    equippedBy: null as string | null,
    affixId: affix.id,
    reforgeCount: 0,
  };
  state.equipment.push(inst);
  recordCodexEquipment(state, def.id);
  if (equipToAdvId) {
    equipItem(state, equipToAdvId, inst.uid);
  }
  syncAchievements(state);
  sound.coin();
  return { state: { ...state } };
}

export function buyShopConsumable(state: GameState, consumableId: string): { state: GameState; error?: string } {
  const def = CONSUMABLE_MAP[consumableId];
  if (!def) return { state, error: '无效补给。' };
  const reqCh = def.reqChapter ?? 1;
  if ((state.campaign?.highestChapterUnlocked ?? 1) < reqCh) {
    return { state, error: `需先开启第 ${reqCh} 章才可购买${def.name}。` };
  }
  const price = getBuyPrice(def.price, state);
  const fullCost: ResourceCost = { ...(def.buyMat ?? {}), silver: price };
  if (!hasResourceCost(state.resources, fullCost)) {
    return { state, error: `购买资源不足（需 ${formatResourceCost(fullCost)}）。` };
  }

  spendResourceCost(state.resources, fullCost);
  state.consumables[consumableId] = (state.consumables[consumableId] ?? 0) + 1;
  sound.coin();
  return { state: { ...state } };
}

export function sellShopEquipment(state: GameState, uid: string): { state: GameState; error?: string } {
  const idx = state.equipment.findIndex((e) => e.uid === uid);
  if (idx < 0) return { state };
  const inst = state.equipment[idx];
  if (inst.equippedBy) return { state, error: '冒险家穿戴中的装备需先卸下才能出售。' };
  if (inst.locked) return { state, error: '已上锁装备无法出售。' };

  const sellPrice = getSellPrice(inst.itemId, state);
  state.equipment.splice(idx, 1);
  state.resources.silver += sellPrice;

  const maxBuyback = state.buildings.market >= 2 ? 8 : 5;
  state.buyback.unshift({ item: inst, sellPrice });
  if (state.buyback.length > maxBuyback) state.buyback.length = maxBuyback;
  sound.coin();
  return { state: { ...state } };
}

export function buybackShopEquipment(state: GameState, index: number): { state: GameState; error?: string } {
  const entry = state.buyback[index];
  if (!entry) return { state };
  if (state.resources.silver < entry.sellPrice) return { state, error: '库银不足，无法回购。' };

  state.resources.silver -= entry.sellPrice;
  state.equipment.push(entry.item);
  state.buyback.splice(index, 1);
  sound.coin();
  return { state: { ...state } };
}

export function craftEquipment(state: GameState, itemId: string): { state: GameState; error?: string; gainedText?: string } {
  const def = EQUIPMENT_MAP[itemId];
  if (!def?.craft) return { state, error: '该装备无法自行打造。' };
  const reqWorkshop = def.workshopLv ?? 1;
  const workshopLv = state.buildings.workshop ?? 0;
  if (workshopLv < reqWorkshop) {
    return { state, error: `需先将锻造工坊升至 Lv.${reqWorkshop} 才可打造此装备。` };
  }
  if (!hasResourceCost(state.resources, def.craft)) {
    return { state, error: `打造材料不足（需 ${formatResourceCost(def.craft)}）。` };
  }
  spendResourceCost(state.resources, def.craft);
  const affix = rollEquipmentAffix(false, state.weather?.id === 'ember_surge');
  state.equipment.push({
    uid: `eq_${state.uidCounter++}`,
    itemId: def.id,
    enhance: 0,
    locked: false,
    equippedBy: null,
    affixId: affix.id,
    reforgeCount: 0,
  });
  recordCodexEquipment(state, def.id);
  syncAchievements(state);
  sound.flame();
  return {
    state: { ...state },
    gainedText: `⚒ 打造完成：【${affix.name}·${def.name}】${affix.tier === 'gold' ? ' ✨稀有金词条！' : ''}`,
  };
}

export function reforgeEquipmentAffix(
  state: GameState,
  uid: string,
): { state: GameState; error?: string; gainedText?: string } {
  if ((state.buildings.workshop ?? 0) < 2) {
    return { state, error: '需先将锻造工坊升至 Lv.2 才可解锁淬火重铸。' };
  }
  const inst = state.equipment.find((e) => e.uid === uid);
  if (!inst) return { state };
  const def = EQUIPMENT_MAP[inst.itemId];
  if (!def) return { state };
  const cost = getReforgeCost(def);
  if (!hasResourceCost(state.resources, cost)) {
    return { state, error: `重铸耗材不足（需 ${formatResourceCost(cost)}）。` };
  }
  spendResourceCost(state.resources, cost);
  const nextCount = (inst.reforgeCount ?? 0) + 1;
  const guaranteeGold = nextCount % 5 === 0;
  const affix = rollEquipmentAffix(guaranteeGold, state.weather?.id === 'ember_surge');
  inst.affixId = affix.id;
  inst.reforgeCount = affix.tier === 'gold' ? 0 : nextCount;
  syncAchievements(state);
  if (affix.tier === 'gold') sound.victory();
  else sound.flame();
  return {
    state: { ...state },
    gainedText:
      affix.tier === 'gold'
        ? `✨ 淬火出金！【${affix.name}·${def.name}】（${affix.desc}）`
        : `🔥 重铸词条：【${affix.name}·${def.name}】（${affix.desc}）`,
  };
}

export function craftConsumable(
  state: GameState,
  consumableId: string,
): { state: GameState; error?: string; gainedText?: string } {
  const def = CONSUMABLE_MAP[consumableId];
  if (!def?.craft) return { state, error: '该补给无法炼制。' };
  const reqCh = def.reqChapter ?? 1;
  if ((state.campaign?.highestChapterUnlocked ?? 1) < reqCh) {
    return { state, error: `需先开启第 ${reqCh} 章才可炼制${def.name}。` };
  }
  if (!hasResourceCost(state.resources, def.craft)) {
    return { state, error: `炼制材料不足（需 ${formatResourceCost(def.craft)}）。` };
  }
  spendResourceCost(state.resources, def.craft);
  state.consumables[consumableId] = (state.consumables[consumableId] ?? 0) + 1;
  sound.flame();
  return { state: { ...state }, gainedText: `🧪 炼制成功：${def.name} ×1` };
}

export function enhanceEquipment(state: GameState, uid: string): { state: GameState; error?: string } {
  const inst = state.equipment.find((e) => e.uid === uid);
  if (!inst) return { state };
  if (inst.enhance >= ENHANCE_CURVE.length) {
    return { state, error: `已达最高强化等级（+${ENHANCE_CURVE.length}）。` };
  }
  const step = ENHANCE_CURVE[inst.enhance];
  if (!step) return { state };

  const highestCh = state.campaign?.highestChapterUnlocked ?? 1;
  const workshopLv = state.buildings.workshop ?? 0;
  if (highestCh < step.reqChapter) {
    return { state, error: `需开启第 ${step.reqChapter} 章才可强化至 +${step.level}。` };
  }
  if (workshopLv < step.reqWorkshop) {
    return { state, error: `需先将锻造工坊升至 Lv.${step.reqWorkshop} 才可强化至 +${step.level}。` };
  }
  if (!hasResourceCost(state.resources, step.cost)) {
    return { state, error: `强化材料不足（需 ${formatResourceCost(step.cost)}）。` };
  }

  spendResourceCost(state.resources, step.cost);
  inst.enhance += 1;
  sound.flame();
  return { state: { ...state } };
}

export function chooseLv5Passive(state: GameState, advId: string, choiceId: string): GameState {
  const adv = state.adventurers.find((a) => a.id === advId);
  if (adv && adv.level >= 5 && !adv.lv5Choice) {
    adv.lv5Choice = choiceId;
    sound.victory();
  }
  return { ...state };
}

export function advanceAdventurerClass(state: GameState, advId: string, branchId?: string): GameState {
  const adv = state.adventurers.find((a) => a.id === advId);
  if (!adv || adv.level < 10 || adv.advanced) return state;
  const cls = CLASSES[adv.classId];
  const choices = cls.advChoices ?? (cls.advanced ? [cls.advanced] : []);
  const picked = (branchId ? choices.find((c) => c.id === branchId) : choices[0]) ?? choices[0];
  if (!picked) return state;
  adv.advanced = true;
  adv.advancedId = picked.id;
  pushCampLog(state, `★ 【${adv.name}】完成 10 级转职，晋升为【${picked.name}】！`);
  sound.victory();
  return { ...state };
}

/* ====== V3.0 Systems: Weather, Visiting Merchant, Hearth Runes, Patrols, Dice, Codex & Achievements ====== */

export function rotateWeather(state: GameState, nowMs = Date.now()): GameState {
  const others = WEATHER_LIST.filter((w) => w.id !== state.weather?.id);
  const pick = others[Math.floor(Math.random() * others.length)] ?? WEATHER_LIST[0];
  state.weather = { id: pick.id as WeatherId, nextChangeAt: nowMs + 20 * 60 * 1000 };
  return state;
}

export function spawnVisitingMerchant(state: GameState): void {
  const highCh = state.campaign?.highestChapterUnlocked ?? 1;
  const gearPool = EQUIPMENT_LIST.filter((e) => e.shopTier >= Math.max(1, highCh - 1) && e.shopTier <= highCh);
  const pickEq = gearPool[Math.floor(Math.random() * gearPool.length)] ?? EQUIPMENT_LIST[1];
  const goldAffix = rollEquipmentAffix(true);
  const chMetal = getChapterResourceByNum(Math.max(2, highCh));

  const offers: VisitingMerchant['offers'] = [
    {
      id: `vm_${state.uidCounter++}`,
      kind: 'gold_equip',
      title: `✨ ${goldAffix.name}·${pickEq.name}`,
      desc: `必带稀有金词条（${goldAffix.desc}）· ${pickEq.effectText}`,
      cost: { silver: Math.max(45, Math.round(pickEq.price * 0.85)) },
      itemId: pickEq.id,
      affixId: goldAffix.id,
      bought: false,
    },
    {
      id: `vm_${state.uidCounter++}`,
      kind: 'mystery_box',
      title: '🎁 井底封蜡盲盒',
      desc: `随机开出第 ${Math.max(1, highCh - 1)}~${highCh} 阶带词条装备 + 1 炉晶`,
      cost: { silver: 55 + highCh * 22 },
      bought: false,
    },
    {
      id: `vm_${state.uidCounter++}`,
      kind: 'metal_trade',
      title: chMetal ? `🔁 余料换${chMetal.icon}${chMetal.name}` : '🔁 余料换炉晶',
      desc: chMetal
        ? `用富余木料与废铁置换 ${chMetal.name} ×10 + 炉晶 ×1`
        : '用富余木料与废铁置换 炉晶 ×2',
      cost: { wood: 90, iron: 60 },
      reward: chMetal ? { [chMetal.key]: 10, crystal: 1 } : { crystal: 2 },
      bought: false,
    },
  ];

  state.visitingMerchant = {
    title: '🐪 游方黑市商队来访',
    subtitle: '仅停驻至下次远征前 · 稀缺金词条与金属置换',
    offers,
  };
  pushCampLog(state, '🐪 一支游方黑市商队停驻栖火城外，带来了金词条装备与金属置换！');
}

export function buyVisitingMerchantOffer(
  state: GameState,
  offerId: string,
): { state: GameState; error?: string; gainedText?: string } {
  const vm = state.visitingMerchant;
  if (!vm) return { state, error: '商队已离开。' };
  const offer = vm.offers.find((o) => o.id === offerId);
  if (!offer || offer.bought) return { state, error: '该货品已售罄。' };
  if (!hasResourceCost(state.resources, offer.cost)) {
    return { state, error: `资源不足（需 ${formatResourceCost(offer.cost)}）。` };
  }

  spendResourceCost(state.resources, offer.cost);
  offer.bought = true;
  let gainedText = '交易完成！';

  if (offer.kind === 'gold_equip' && offer.itemId) {
    state.equipment.push({
      uid: `eq_${state.uidCounter++}`,
      itemId: offer.itemId,
      enhance: 0,
      locked: false,
      equippedBy: null,
      affixId: offer.affixId ?? rollEquipmentAffix(true).id,
      reforgeCount: 0,
    });
    recordCodexEquipment(state, offer.itemId);
    gainedText = `购得金词条神兵：${offer.title}`;
  } else if (offer.kind === 'mystery_box') {
    const highCh = state.campaign?.highestChapterUnlocked ?? 1;
    const pool = EQUIPMENT_LIST.filter((e) => e.shopTier >= Math.max(1, highCh - 1) && e.shopTier <= highCh);
    const pick = pool[Math.floor(Math.random() * pool.length)] ?? EQUIPMENT_LIST[1];
    const af = rollEquipmentAffix(false, true);
    state.equipment.push({
      uid: `eq_${state.uidCounter++}`,
      itemId: pick.id,
      enhance: 0,
      locked: false,
      equippedBy: null,
      affixId: af.id,
      reforgeCount: 0,
    });
    recordCodexEquipment(state, pick.id);
    const caps = getResourceCaps(state.buildings.furnace);
    state.resources.crystal = Math.min(caps.crystal, state.resources.crystal + 1);
    state.unlocks.crystal = true;
    gainedText = `🎁 开出【${af.name}·${pick.name}】+ 炉晶×1！`;
  } else if (offer.kind === 'metal_trade' && offer.reward) {
    const caps = getResourceCaps(state.buildings.furnace);
    for (const [k, v] of Object.entries(offer.reward)) {
      const key = k as keyof typeof state.resources;
      const amt = v ?? 0;
      if (amt <= 0) continue;
      if (key === 'silver') state.resources.silver += amt;
      else {
        state.resources[key] = Math.min(caps[key] ?? 9999, (state.resources[key] ?? 0) + amt);
        if (key === 'crystal') state.unlocks.crystal = true;
      }
    }
    gainedText = `置换成功：获得 ${formatResourceCost(offer.reward)}`;
  }

  syncAchievements(state);
  sound.coin();
  return { state: { ...state }, gainedText };
}

export function dismissVisitingMerchant(state: GameState): GameState {
  state.visitingMerchant = null;
  return { ...state };
}

export function upgradeHearthRune(
  state: GameState,
  runeId: HearthRuneId,
): { state: GameState; error?: string; milestone?: string } {
  if (!state.hearthRunes) {
    state.hearthRunes = { rune_lamp: 0, rune_wealth: 0, rune_vital: 0, rune_might: 0 };
  }
  const def = HEARTH_RUNE_MAP[runeId];
  const currLv = state.hearthRunes[runeId] ?? 0;
  if (!def || currLv >= def.maxLevel) return { state, error: '该火脉符文已达满级。' };
  const cost = def.costs[currLv];
  if (!hasResourceCost(state.resources, cost)) {
    return { state, error: `祝圣材料不足（需 ${formatResourceCost(cost)}）。` };
  }
  spendResourceCost(state.resources, cost);
  state.hearthRunes[runeId] = currLv + 1;
  const msg = `${def.icon} 【${def.name}】点亮至 Lv.${currLv + 1}！全城永久生效`;
  pushCampLog(state, msg);
  sound.flame();
  return { state: { ...state }, milestone: msg };
}

export function isAdventurerOnPatrol(state: GameState, advId: string): boolean {
  return (state.patrols ?? []).some((p) => p.adventurerIds.includes(advId));
}

export function startPatrol(
  state: GameState,
  routeId: string,
  advIds: string[],
): { state: GameState; error?: string; gainedText?: string } {
  const route = PATROL_ROUTE_MAP[routeId];
  if (!route) return { state, error: '无效巡逻路线。' };
  if ((state.campaign?.highestChapterUnlocked ?? 1) < route.chapter) {
    return { state, error: `需先开启第 ${route.chapter} 章才可派遣该路线巡逻。` };
  }
  if (advIds.length === 0 || advIds.length > 3) {
    return { state, error: '请选择 1~3 名闲置冒险家执行巡逻。' };
  }
  const now = Date.now();
  for (const id of advIds) {
    const adv = state.adventurers.find((a) => a.id === id);
    if (!adv) return { state, error: '包含无效冒险家。' };
    if (state.partyIds.includes(id)) return { state, error: `${adv.name} 正在主力队中，请先移出编队或选替补。` };
    if (adv.injuredUntil > now) return { state, error: `${adv.name} 负伤休养中，无法巡逻。` };
    if (isAdventurerOnPatrol(state, id)) return { state, error: `${adv.name} 已在巡逻中。` };
  }
  if (!Array.isArray(state.patrols)) state.patrols = [];
  state.patrols.push({
    id: `pat_${state.uidCounter++}`,
    routeId,
    adventurerIds: [...advIds],
    startedAt: now,
    endsAt: now + route.durationSec * 1000,
  });
  sound.tap();
  return { state: { ...state }, gainedText: `🧭 已派遣 ${advIds.length} 名替补前往【${route.name}】！` };
}

export function claimPatrol(
  state: GameState,
  patrolId: string,
): { state: GameState; error?: string; gainedText?: string } {
  const idx = (state.patrols ?? []).findIndex((p) => p.id === patrolId);
  if (idx < 0) return { state };
  const p = state.patrols[idx];
  const now = Date.now();
  if (p.endsAt > now) {
    return { state, error: `巡逻尚未返回（还剩 ${Math.ceil((p.endsAt - now) / 60000)} 分钟）。` };
  }
  const route = PATROL_ROUTE_MAP[p.routeId];
  state.patrols.splice(idx, 1);
  if (!route) return { state: { ...state } };

  const countMult = 1 + (p.adventurerIds.length - 1) * 0.45;
  const metalGain = Math.round(route.metalAmt * countMult);
  const silverGain = Math.round(route.silver * countMult);
  const rationGain = Math.round(route.ration * countMult);
  const caps = getResourceCaps(state.buildings.furnace);

  state.resources[route.metal] = Math.min(caps[route.metal], (state.resources[route.metal] ?? 0) + metalGain);
  state.resources.silver += silverGain;
  state.resources.ration = Math.min(caps.ration, state.resources.ration + rationGain);

  const ups: string[] = [];
  for (const aid of p.adventurerIds) {
    const adv = state.adventurers.find((a) => a.id === aid);
    if (!adv) continue;
    adv.exp += route.exp;
    while (adv.level < 10 && adv.exp >= EXP_TABLE[adv.level + 1]) {
      adv.level += 1;
      ups.push(`${adv.name} Lv.${adv.level}`);
    }
  }

  state.achievements.stats.patrolsDone += 1;
  syncAchievements(state);
  sound.coin();
  const metalLabel = formatResourceCost({ [route.metal]: metalGain });
  return {
    state: { ...state },
    gainedText: `🧭 巡逻凯旋：${metalLabel} · 币+${silverGain} · 粮+${rationGain} · 经验+${route.exp}${ups.length > 0 ? `（${ups.join('、')}）` : ''}`,
  };
}

export function playDiceGame(
  state: GameState,
  bet: number,
): { state: GameState; error?: string; dice?: boolean[]; resultText?: string; won?: boolean } {
  if (state.resources.silver < bet) {
    return { state, error: `库银不足（需 ${bet} 库银下注）。` };
  }
  state.resources.silver -= bet;
  const pity = (state.dicePity ?? 0) + 1;
  const forceJackpot = pity >= 8;
  const dice: boolean[] = forceJackpot
    ? [true, true, true]
    : [Math.random() < 0.5, Math.random() < 0.5, Math.random() < 0.5];
  const lights = dice.filter(Boolean).length;
  const caps = getResourceCaps(state.buildings.furnace);

  let resultText = '';
  let won = false;
  if (lights === 3) {
    const winSilver = Math.round(bet * 3.2);
    state.resources.silver += winSilver;
    state.resources.crystal = Math.min(caps.crystal, state.resources.crystal + 1);
    state.unlocks.crystal = true;
    state.dicePity = 0;
    state.achievements.stats.diceJackpots += 1;
    won = true;
    resultText = `🎉 三灯同明！大赢库银 +${winSilver} 与 炉晶 +1！`;
    sound.victory();
  } else if (lights === 2) {
    const winSilver = Math.round(bet * 1.45);
    state.resources.silver += winSilver;
    state.dicePity = pity;
    won = true;
    resultText = `🔥 双灯微亮！赢回库银 +${winSilver}`;
    sound.coin();
  } else if (lights === 1) {
    const back = Math.round(bet * 0.55);
    state.resources.silver += back;
    state.dicePity = pity;
    resultText = `🕯 单灯残焰，收回库银 +${back}`;
    sound.tap();
  } else {
    state.resources.iron = Math.min(caps.iron, state.resources.iron + 8);
    state.dicePity = pity;
    resultText = `🌑 三面皆暗……七两安慰塞给你 废铁 +8`;
    sound.warn();
  }

  syncAchievements(state);
  return { state: { ...state }, dice, resultText, won };
}

export function recordCodexEquipment(state: GameState, itemId: string): void {
  if (!state.codex) state.codex = { enemies: [], equipment: [] };
  if (!state.codex.equipment.includes(itemId)) {
    state.codex.equipment.push(itemId);
  }
}

export function recordCodexEnemy(state: GameState, enemyId: string): void {
  if (!state.codex) state.codex = { enemies: [], equipment: [] };
  if (!state.codex.enemies.includes(enemyId)) {
    state.codex.enemies.push(enemyId);
  }
}

export function syncAchievements(state: GameState): void {
  if (!state.achievements) {
    state.achievements = {
      unlocked: [],
      claimed: [],
      stats: { eventsDone: 0, patrolsDone: 0, darkSaves: 0, diceJackpots: 0 },
    };
  }
  const grant = (id: string) => {
    if (!state.achievements.unlocked.includes(id)) {
      state.achievements.unlocked.push(id);
    }
  };
  if (state.runsCompleted >= 1) grant('ach_first_run');
  if (state.ch1Cleared || state.campaign?.clearedChapters?.includes('ch1')) grant('ach_ch1');
  if (state.campaign?.clearedChapters?.includes('ch3')) grant('ach_ch3');
  if (state.campaign?.clearedChapters?.includes('ch6')) grant('ach_ch6');
  if (state.achievements.stats.darkSaves >= 1) grant('ach_dark_save');
  if ((state.buildings.workshop ?? 0) >= 6) grant('ach_workshop_max');
  if (state.residents.some((r) => (r.level ?? 1) >= 6)) grant('ach_resident_master');
  if (state.adventurers.some((a) => a.star >= 5)) grant('ach_star5');
  if (state.equipment.some((e) => e.affixId && AFFIX_MAP[e.affixId]?.tier === 'gold')) grant('ach_gold_affix');
  for (const adv of state.adventurers) {
    const worn = state.equipment.filter((e) => e.equippedBy === adv.id).map((e) => e.itemId);
    if (getActiveSetsForItems(worn).length > 0) {
      grant('ach_set_active');
      break;
    }
  }
  if (state.achievements.stats.eventsDone >= 5) grant('ach_event_5');
  if ((state.campaign?.relics?.length ?? 0) >= 3) grant('ach_relic_3');
  if (state.achievements.stats.patrolsDone >= 3) grant('ach_patrol_3');
  if (state.achievements.stats.diceJackpots >= 1) grant('ach_dice_jackpot');
  const totalCodex = (state.codex?.enemies?.length ?? 0) + (state.codex?.equipment?.length ?? 0);
  if (totalCodex >= 15) grant('ach_codex_15');
  if ((state.campaign?.bestEndlessDepth ?? 0) >= 3) grant('ach_endless_3');
}

export function claimAchievement(
  state: GameState,
  achId: string,
): { state: GameState; error?: string; gainedText?: string } {
  syncAchievements(state);
  const def = ACHIEVEMENT_MAP[achId];
  if (!def) return { state };
  if (!state.achievements.unlocked.includes(achId)) return { state, error: '该成就尚未达成。' };
  if (state.achievements.claimed.includes(achId)) return { state, error: '该成就奖励已领取。' };

  state.achievements.claimed.push(achId);
  const caps = getResourceCaps(state.buildings.furnace);
  for (const [k, v] of Object.entries(def.reward)) {
    const key = k as keyof typeof state.resources;
    const amt = v ?? 0;
    if (amt <= 0) continue;
    if (key === 'silver') {
      state.resources.silver += amt;
      state.unlocks.silver = true;
    } else {
      state.resources[key] = Math.min(caps[key] ?? 9999, (state.resources[key] ?? 0) + amt);
      if (key === 'crystal') state.unlocks.crystal = true;
    }
  }
  sound.victory();
  return {
    state: { ...state },
    gainedText: `🏆 领取【${def.title}】：${formatResourceCost(def.reward)}（永久城邦全队 +2血）`,
  };
}

export function unlockAllForDebug(state: GameState): GameState {
  state.stage = 4;
  state.unlocks = {
    fireLit: true,
    ration: true,
    iron: true,
    silver: true,
    crystal: true,
    roster: true,
    wellhead: true,
    market: true,
    workshop: true,
  };
  state.marketUnlocked = true;
  state.buildings.kitchen = Math.max(1, state.buildings.kitchen);
  state.buildings.lumber = Math.max(1, state.buildings.lumber);
  state.buildings.smelter = Math.max(1, state.buildings.smelter);
  state.buildings.workshop = Math.max(1, state.buildings.workshop ?? 0);
  state.buildings.wellhead = Math.max(1, state.buildings.wellhead);

  for (const tpl of INITIAL_RESIDENTS) {
    if (!state.residents.some((r) => r.id === tpl.id)) {
      const work: BuildingId | null =
        tpl.id === 'res_jingu'
          ? 'kitchen'
          : tpl.id === 'res_shidun'
            ? 'lumber'
            : tpl.id === 'res_ali'
              ? 'smelter'
              : null;
      state.residents.push(makeNpcFromTemplate(tpl.id, work));
    }
  }

  // Hire 3 starter adventurers automatically if none exist
  if (state.adventurers.length < 3) {
    const defaults = ['iron_bulwark', 'night_falcon', 'flame_bearer'];
    for (const code of defaults) {
      if (state.adventurers.length >= 3) break;
      const tpl = ADVENTURER_TEMPLATES.find((t) => t.code === code)!;
      const adv: Adventurer = {
        id: `adv_${state.uidCounter++}`,
        code: tpl.code,
        name: tpl.name,
        classId: tpl.classId,
        star: 1,
        level: 2,
        exp: 60,
        trait: tpl.trait,
        bonus: { ...tpl.bonus },
        lv5Choice: null,
        advanced: false,
        injuredUntil: 0,
      };
      state.adventurers.push(adv);
      state.partyIds.push(adv.id);
    }
  }

  state.resources.ration = Math.max(160, state.resources.ration);
  state.resources.wood = Math.max(160, state.resources.wood);
  state.resources.iron = Math.max(120, state.resources.iron);
  state.resources.silver = Math.max(150, state.resources.silver);
  pushCampLog(state, '【调试】已跳过渐进引导，解锁酒馆并雇佣 3 名初始冒险家。');
  return { ...state };
}
