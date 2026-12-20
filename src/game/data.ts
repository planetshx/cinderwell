import classesRaw from '../data/classes.json';
import buildingsRaw from '../data/buildings.json';
import enemiesRaw from '../data/enemies.json';
import itemsRaw from '../data/items.json';
import sealsRaw from '../data/seals.json';
import eventsRaw from '../data/events.json';
import npcStoriesRaw from '../data/npcStories.json';
import adventurersRaw from '../data/adventurers.json';
import campaignRaw from '../data/campaign.json';
import v3Raw from '../data/v3.json';
import type {
  Adventurer,
  BountyMetric,
  BuildingId,
  CampaignState,
  ChapterResourceKey,
  ClassId,
  ComputedStats,
  EnemyIntent,
  EquipmentInstance,
  EquipmentSlot,
  GameState,
  GatherToolId,
  HearthRuneId,
  Rarity,
  ResourceCost,
  ResourceKey,
  Resources,
  StatBonus,
  WeatherId,
} from './types';

export interface ChapterResourceMeta {
  key: ChapterResourceKey;
  chapter: number;
  name: string;
  short: string;
  icon: string;
  gatherName: string;
  gatherYield: number;
  cooldownMs: number;
  desc: string;
  color: string;
}

export const CHAPTER_RESOURCES: ChapterResourceMeta[] = [
  {
    key: 'copper',
    chapter: 2,
    name: '沉铜',
    short: '铜',
    icon: '🟠',
    gatherName: '打捞沉铜',
    gatherYield: 3,
    cooldownMs: 8000,
    desc: '第2章沉市金属资源，用于白银打造、+3强化与高阶扩建',
    color: '#b55d1d',
  },
  {
    key: 'steel',
    chapter: 3,
    name: '秘钢',
    short: '钢',
    icon: '🔵',
    gatherName: '淬炼秘钢',
    gatherYield: 4,
    cooldownMs: 13000,
    desc: '第3章铸渊金属资源，用于赤金打造、+4强化与4星突破',
    color: '#2465a3',
  },
  {
    key: 'amber',
    chapter: 4,
    name: '莹魄',
    short: '魄',
    icon: '🟢',
    gatherName: '凝萃莹魄',
    gatherYield: 4,
    cooldownMs: 18000,
    desc: '第4章菌海基础资源，用于菌珀装打造、+5强化与高阶疗愈',
    color: '#1e8255',
  },
  {
    key: 'obsidian',
    chapter: 5,
    name: '曜石',
    short: '曜',
    icon: '🟣',
    gatherName: '凿取曜石',
    gatherYield: 5,
    cooldownMs: 24000,
    desc: '第5章无昼庭金属资源，用于黑曜神装、+6强化与5星传奇',
    color: '#7438bd',
  },
  {
    key: 'starshard',
    chapter: 6,
    name: '星屑',
    short: '星',
    icon: '💠',
    gatherName: '收集星屑',
    gatherYield: 6,
    cooldownMs: 30000,
    desc: '第6章地日之心终阶资源，用于星火神装、+7满锻与恒火终阶',
    color: '#0c7c9e',
  },
];

export interface MetalResourceMeta {
  key: 'iron' | ChapterResourceKey;
  chapter: number;
  name: string;
  short: string;
  icon: string;
  gatherName: string;
  gatherYield: number;
  cooldownMs: number;
  color: string;
}

export const METAL_RESOURCES: MetalResourceMeta[] = [
  {
    key: 'iron',
    chapter: 1,
    name: '废铁',
    short: '铁',
    icon: '⛏',
    gatherName: '撬取废铁',
    gatherYield: 2,
    cooldownMs: 4000,
    color: '#4f5c68',
  },
  ...CHAPTER_RESOURCES.map((r) => ({
    key: r.key,
    chapter: r.chapter,
    name: r.name,
    short: r.short,
    icon: r.icon,
    gatherName: r.gatherName,
    gatherYield: r.gatherYield,
    cooldownMs: r.cooldownMs,
    color: r.color,
  })),
];

export interface GatherToolLevelDef {
  level: number;
  name: string;
  reqChapter: number;
  reqWorkshop: number;
  yieldBonus: number;
  cdReducePct: number; // e.g. 0.1 = -10%
  critChance: number; // e.g. 0.15 = 15% double harvest
  metalHasteMs: number; // axe/basket synergy: reduces active metal gather remaining ms
  cost: ResourceCost | null;
}

export interface GatherToolDef {
  id: GatherToolId;
  title: string;
  icon: string;
  targetLabel: string;
  levels: GatherToolLevelDef[];
}

export const GATHER_TOOLS: Record<GatherToolId, GatherToolDef> = {
  axe: {
    id: 'axe',
    title: '伐木斧',
    icon: '🪓',
    targetLabel: '木料手采（Lv.3起连携加速金属读条）',
    levels: [
      { level: 0, name: '徒手拾柴', reqChapter: 1, reqWorkshop: 0, yieldBonus: 0, cdReducePct: 0, critChance: 0, metalHasteMs: 0, cost: null },
      { level: 1, name: '粗铁手斧', reqChapter: 1, reqWorkshop: 1, yieldBonus: 1, cdReducePct: 0.1, critChance: 0, metalHasteMs: 0, cost: { wood: 35, iron: 20, silver: 25 } },
      { level: 2, name: '沉铜宽斧', reqChapter: 2, reqWorkshop: 2, yieldBonus: 2, cdReducePct: 0.18, critChance: 0.08, metalHasteMs: 0, cost: { wood: 90, iron: 45, copper: 14, silver: 65 } },
      { level: 3, name: '秘钢裂木斧', reqChapter: 3, reqWorkshop: 3, yieldBonus: 4, cdReducePct: 0.26, critChance: 0.14, metalHasteMs: 800, cost: { wood: 180, iron: 90, steel: 16, silver: 130 } },
      { level: 4, name: '莹魄轻锋斧', reqChapter: 4, reqWorkshop: 4, yieldBonus: 6, cdReducePct: 0.34, critChance: 0.2, metalHasteMs: 1200, cost: { wood: 320, iron: 150, amber: 18, crystal: 1, silver: 220 } },
      { level: 5, name: '曜石重伐斧', reqChapter: 5, reqWorkshop: 5, yieldBonus: 9, cdReducePct: 0.4, critChance: 0.26, metalHasteMs: 1600, cost: { wood: 520, iron: 240, obsidian: 18, crystal: 2, silver: 340 } },
      { level: 6, name: '星火断脉斧', reqChapter: 6, reqWorkshop: 6, yieldBonus: 12, cdReducePct: 0.45, critChance: 0.32, metalHasteMs: 2000, cost: { wood: 820, iron: 360, starshard: 20, crystal: 4, silver: 520 } },
    ],
  },
  basket: {
    id: 'basket',
    title: '猎炊具',
    icon: '🧺',
    targetLabel: '口粮手采（Lv.3起连携加速金属读条）',
    levels: [
      { level: 0, name: '粗布提篮', reqChapter: 1, reqWorkshop: 0, yieldBonus: 0, cdReducePct: 0, critChance: 0, metalHasteMs: 0, cost: null },
      { level: 1, name: '铁钩采篮', reqChapter: 1, reqWorkshop: 1, yieldBonus: 1, cdReducePct: 0.1, critChance: 0, metalHasteMs: 0, cost: { wood: 35, iron: 20, silver: 25 } },
      { level: 2, name: '沉铜熏釜', reqChapter: 2, reqWorkshop: 2, yieldBonus: 2, cdReducePct: 0.18, critChance: 0.08, metalHasteMs: 0, cost: { wood: 90, iron: 45, copper: 14, silver: 65 } },
      { level: 3, name: '秘钢猎叉', reqChapter: 3, reqWorkshop: 3, yieldBonus: 4, cdReducePct: 0.26, critChance: 0.14, metalHasteMs: 800, cost: { wood: 180, iron: 90, steel: 16, silver: 130 } },
      { level: 4, name: '莹魄菌篓', reqChapter: 4, reqWorkshop: 4, yieldBonus: 6, cdReducePct: 0.34, critChance: 0.2, metalHasteMs: 1200, cost: { wood: 320, iron: 150, amber: 18, crystal: 1, silver: 220 } },
      { level: 5, name: '曜石温炊壶', reqChapter: 5, reqWorkshop: 5, yieldBonus: 9, cdReducePct: 0.4, critChance: 0.26, metalHasteMs: 1600, cost: { wood: 520, iron: 240, obsidian: 18, crystal: 2, silver: 340 } },
      { level: 6, name: '星火丰膳器', reqChapter: 6, reqWorkshop: 6, yieldBonus: 12, cdReducePct: 0.45, critChance: 0.32, metalHasteMs: 2000, cost: { wood: 820, iron: 360, starshard: 20, crystal: 4, silver: 520 } },
    ],
  },
  pickaxe: {
    id: 'pickaxe',
    title: '渊底矿镐',
    icon: '⛏',
    targetLabel: '全部 6 种金属手采（加产量 + 减冷却 + 暴击）',
    levels: [
      { level: 0, name: '旧铁短撬', reqChapter: 1, reqWorkshop: 0, yieldBonus: 0, cdReducePct: 0, critChance: 0, metalHasteMs: 0, cost: null },
      { level: 1, name: '淬火矿镐', reqChapter: 1, reqWorkshop: 1, yieldBonus: 1, cdReducePct: 0.08, critChance: 0, metalHasteMs: 0, cost: { wood: 45, iron: 28, silver: 35 } },
      { level: 2, name: '沉铜破岩镐', reqChapter: 2, reqWorkshop: 2, yieldBonus: 2, cdReducePct: 0.16, critChance: 0.1, metalHasteMs: 0, cost: { wood: 110, iron: 60, copper: 18, silver: 80 } },
      { level: 3, name: '秘钢重矿镐', reqChapter: 3, reqWorkshop: 3, yieldBonus: 3, cdReducePct: 0.24, critChance: 0.16, metalHasteMs: 0, cost: { wood: 210, iron: 110, steel: 20, crystal: 1, silver: 155 } },
      { level: 4, name: '莹魄勘脉镐', reqChapter: 4, reqWorkshop: 4, yieldBonus: 4, cdReducePct: 0.3, critChance: 0.22, metalHasteMs: 0, cost: { wood: 360, iron: 180, amber: 22, crystal: 2, silver: 260 } },
      { level: 5, name: '曜石裂渊镐', reqChapter: 5, reqWorkshop: 5, yieldBonus: 6, cdReducePct: 0.36, critChance: 0.28, metalHasteMs: 0, cost: { wood: 580, iron: 280, obsidian: 22, crystal: 3, silver: 390 } },
      { level: 6, name: '星火天工镐', reqChapter: 6, reqWorkshop: 6, yieldBonus: 8, cdReducePct: 0.42, critChance: 0.35, metalHasteMs: 0, cost: { wood: 900, iron: 420, starshard: 24, crystal: 5, silver: 580 } },
    ],
  },
};

export const GATHER_TOOL_LIST: GatherToolDef[] = [GATHER_TOOLS.axe, GATHER_TOOLS.basket, GATHER_TOOLS.pickaxe];

export function getGatherToolLevelDef(id: GatherToolId, level: number): GatherToolLevelDef {
  const list = GATHER_TOOLS[id].levels;
  return list[Math.max(0, Math.min(list.length - 1, level))];
}

export const CHAPTER_RESOURCE_BY_KEY: Record<ChapterResourceKey, ChapterResourceMeta> = Object.fromEntries(
  CHAPTER_RESOURCES.map((r) => [r.key, r]),
) as Record<ChapterResourceKey, ChapterResourceMeta>;

export function getChapterResourceByNum(chapterNum: number): ChapterResourceMeta | null {
  return CHAPTER_RESOURCES.find((r) => r.chapter === chapterNum) ?? null;
}

export function getChapterResourceForChapterId(chapterId: string, endlessDepth = 1): ChapterResourceMeta | null {
  if (chapterId === 'endless') {
    // Rotate through higher chapter resources in Endless Abyss (favoring obsidian/starshard at depth >= 3)
    const idx = endlessDepth >= 3 ? (endlessDepth % 2 === 0 ? 4 : 3) : Math.min(4, 1 + (endlessDepth % 4));
    return CHAPTER_RESOURCES[idx];
  }
  const num = Number(chapterId.replace('ch', ''));
  return getChapterResourceByNum(num);
}

export const RESOURCE_SHORT_LABEL: Record<ResourceKey, string> = {
  wood: '木',
  iron: '铁',
  ration: '粮',
  crystal: '晶',
  silver: '币',
  copper: '铜',
  steel: '钢',
  amber: '魄',
  obsidian: '曜',
  starshard: '星',
};

export const RESOURCE_FULL_LABEL: Record<ResourceKey, string> = {
  wood: '木料',
  iron: '铁料',
  ration: '口粮',
  crystal: '炉晶',
  silver: '库银',
  copper: '沉铜',
  steel: '秘钢',
  amber: '莹魄',
  obsidian: '曜石',
  starshard: '星屑',
};

const COST_DISPLAY_ORDER: ResourceKey[] = [
  'wood',
  'iron',
  'ration',
  'copper',
  'steel',
  'amber',
  'obsidian',
  'starshard',
  'crystal',
  'silver',
];

export function hasResourceCost(resources: Resources, cost?: ResourceCost | null): boolean {
  if (!cost) return false;
  for (const key of COST_DISPLAY_ORDER) {
    const need = cost[key] ?? 0;
    if (need > 0 && (resources[key] ?? 0) < need) return false;
  }
  return true;
}

export function spendResourceCost(resources: Resources, cost?: ResourceCost | null): void {
  if (!cost) return;
  for (const key of COST_DISPLAY_ORDER) {
    const need = cost[key] ?? 0;
    if (need > 0) {
      resources[key] = Math.max(0, (resources[key] ?? 0) - need);
    }
  }
}

export function formatResourceCost(cost?: ResourceCost | null, sep = ' '): string {
  if (!cost) return '';
  const parts: string[] = [];
  for (const key of COST_DISPLAY_ORDER) {
    const val = cost[key] ?? 0;
    if (val > 0) parts.push(`${RESOURCE_SHORT_LABEL[key]}${val}`);
  }
  return parts.join(sep);
}

export interface ClassAdvancementDef {
  id: string;
  name: string;
  bonus: { hp?: number; atk?: number; arm?: number; crit?: number };
  desc: string;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  role: string;
  preferredPos: 'front' | 'back';
  baseStats: { hp: number; atk: number; arm: number; spd: number; crit: number };
  growth: { hp: number; atk: number; arm: number; spd: number };
  maxCharge: number;
  skill: { id: string; name: string; desc: string };
  passive: { name: string; desc: string };
  lv5Choices: { id: string; name: string; desc: string }[];
  advanced?: ClassAdvancementDef;
  advChoices?: ClassAdvancementDef[];
}

export interface EquipmentDef {
  id: string;
  name: string;
  slot: EquipmentSlot;
  rarity: Rarity;
  price: number;
  buyMat?: ResourceCost;
  stats: Partial<Record<'hp' | 'atk' | 'arm' | 'spd' | 'crit' | 'torchCap' | 'burnBonus', number>>;
  special?: string;
  effectText: string;
  shopTier: number;
  workshopLv?: number;
  craft?: ResourceCost;
}

export interface ConsumableDef {
  id: string;
  name: string;
  price: number;
  reqChapter?: number;
  buyMat?: ResourceCost;
  craft?: ResourceCost;
  maxCarry: number;
  usableInCombat: boolean;
  usableInMap: boolean;
  desc: string;
}

export interface EnhanceStepDef {
  level: number;
  reqChapter: number;
  reqWorkshop: number;
  cost: ResourceCost;
  weaponAtk: number;
  armorHp: number;
  armorArm: number;
  trinketHp: number;
  trinketAtk: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  title?: string;
  layers?: number[];
  stats: { hp: number; atk: number; arm: number; spd: number };
  deathBurst?: number;
  intents: EnemyIntent[];
}

export interface SealDef {
  id: string;
  name: string;
  classReq: ClassId | null;
  tag: string;
  desc: string;
}

export interface CampModDef {
  id: string;
  name: string;
  cost: number;
  classReq: ClassId | null;
  desc: string;
}

export interface ContractDef {
  id: string;
  name: string;
  desc: string;
}

export interface EventOptionDef {
  label: string;
  hint: string;
  requireClass?: ClassId;
  requireSilver?: number;
  requireEquip?: string;
  effects: {
    silver?: number;
    wood?: number;
    iron?: number;
    crystal?: number;
    chapterMetal?: number;
    tempAtk?: number;
    ember?: number;
    torch?: number;
    healPct?: number;
    frontDamage?: number;
    consumable?: string;
    consumable2?: string;
    grantSeal?: boolean;
    triggerBattle?: string[];
    chanceBattle?: { chance: number; enemies: string[] };
  };
}

export interface EventDef {
  id: string;
  chapter?: number;
  title: string;
  text: string;
  options: EventOptionDef[];
}

export interface AffixDef {
  id: string;
  name: string;
  tier: 'common' | 'gold';
  desc: string;
  stats: Partial<Record<'hp' | 'atk' | 'arm' | 'spd' | 'crit' | 'torchCap' | 'burnBonus', number>>;
  special?: string;
}

export interface EquipmentSetDef {
  id: string;
  name: string;
  itemIds: string[];
  bonus2: { desc: string; hp?: number; atk?: number; arm?: number; spd?: number; crit?: number; torchCap?: number; burnBonus?: number; special?: string };
  bonus3: { desc: string; hp?: number; atk?: number; arm?: number; spd?: number; crit?: number; torchCap?: number; burnBonus?: number; special?: string };
}

export interface TeamSynergyDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  bonus: { hpPct?: number; atk?: number; arm?: number; spd?: number; crit?: number; torchCap?: number; burnBonus?: number; silverPct?: number };
}

export interface WeatherDef {
  id: WeatherId;
  name: string;
  icon: string;
  desc: string;
  idleMult: number;
  gatherCdMult: number;
  critBonus: number;
  shopDiscount: number;
}

export interface HearthRuneDef {
  id: HearthRuneId;
  name: string;
  icon: string;
  maxLevel: number;
  perLevelDesc: string;
  costs: ResourceCost[];
}

export interface PatrolRouteDef {
  id: string;
  chapter: number;
  name: string;
  durationSec: number;
  metal: 'iron' | ChapterResourceKey;
  metalAmt: number;
  silver: number;
  ration: number;
  exp: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  reward: ResourceCost;
}

export interface NpcStoryChoice {
  label: string;
  reply: string;
  rewardText: string;
  reward: {
    wood?: number;
    iron?: number;
    ration?: number;
    silver?: number;
    crystal?: number;
    consumable?: string;
    stat?: Partial<Record<'hp' | 'atk' | 'arm' | 'crit' | 'startTorch', number>>;
  };
}

export interface NpcStoryDef {
  id: string;
  residentId: string;
  title: string;
  unlock: 'always' | 'wellhead' | 'first_run' | 'workshop' | 'ch1_clear';
  lines: string[];
  choices: NpcStoryChoice[];
}

export interface StarTierDef {
  star: number;
  label: string;
  statMult: number;
  skillMult: number;
  bonusCharge: number;
  upgradeReqLv: number;
  reqChapter: number;
  cost: null | ResourceCost;
}

export interface AdventurerTemplateDef {
  code: string;
  name: string;
  classId: ClassId;
  trait: string;
  bonus: StatBonus;
}

export const CLASSES = classesRaw.classes as Record<ClassId, ClassDef>;
export const EXP_TABLE = classesRaw.expTable as number[];
export const INITIAL_RESIDENTS = classesRaw.initialResidents;
export const RECRUITABLE_RESIDENTS = classesRaw.recruitableResidents;

export interface ChapterDef {
  id: string;
  num: number;
  name: string;
  subtitle: string;
  theme: string;
  mechanic: 'torch' | 'tide' | 'heat' | 'spore' | 'sundial' | 'core';
  mechanicName: string;
  mechanicDesc: string;
  rationCost: number;
  recLevel: number;
  scaleMult: number;
  keyItem: { id: string; name: string; desc: string };
  midBossId: string;
  secretBossId: string;
  bossId: string;
  relic: {
    id: string;
    name: string;
    desc: string;
    bonus: { silverPct?: number; expPct?: number; atkFlat?: number; hpFlat?: number; startCharge?: number; allPct?: number };
  };
  normalPool: string[];
  elitePool: string[];
}

export interface CampaignStoryChoice {
  id: string;
  label: string;
  hint: string;
  scaleDelta: number;
  faction?: Partial<Record<'surface' | 'sunken' | 'forge' | 'mycelium', number>>;
  unlockAdventurer?: string;
  reward?: Partial<Record<'crystal' | 'silver' | 'iron' | 'ration' | 'wood', number>>;
}

export interface CampaignStoryDef {
  id: string;
  chapter: number;
  speakerId: string;
  title: string;
  lines: string[];
  choices?: CampaignStoryChoice[];
}

export interface EndingDef {
  id: string;
  title: string;
  subtitle: string;
  lines: string[];
}

export interface BountyTemplateDef {
  id: string;
  title: string;
  desc: string;
  metric: BountyMetric;
  target: number;
  reward: { silver?: number; iron?: number; wood?: number; ration?: number; crystal?: number };
}

export const STAR_CONFIG = adventurersRaw.starConfig as StarTierDef[];
export const RECRUIT_COSTS = adventurersRaw.recruitCosts;
export const ADVENTURER_TEMPLATES = adventurersRaw.templates as AdventurerTemplateDef[];
export const SPECIAL_ADVENTURER_TEMPLATES = (adventurersRaw.specialTemplates ?? []) as AdventurerTemplateDef[];

export const CAMPAIGN_CHAPTERS = campaignRaw.chapters as ChapterDef[];
export const CHAPTER_MAP: Record<string, ChapterDef> = Object.fromEntries(
  CAMPAIGN_CHAPTERS.map((c) => [c.id, c]),
);
export const CAMPAIGN_STORIES = campaignRaw.stories as Record<string, CampaignStoryDef>;
export const CAMPAIGN_ENDINGS = campaignRaw.endings as Record<string, EndingDef>;
export const BOUNTY_POOL = campaignRaw.bountyPool as BountyTemplateDef[];

export const BUILDINGS_DATA = buildingsRaw;
export const NORMAL_ENEMIES = enemiesRaw.normal as EnemyDef[];
export const ELITE_ENEMIES = enemiesRaw.elites as EnemyDef[];
export const CH1_BOSS = enemiesRaw.bosses.ch1_boss as EnemyDef;

export const EQUIPMENT_LIST = itemsRaw.equipment as EquipmentDef[];
export const EQUIPMENT_MAP: Record<string, EquipmentDef> = Object.fromEntries(
  EQUIPMENT_LIST.map((e) => [e.id, e]),
);
export const CONSUMABLE_LIST = itemsRaw.consumables as ConsumableDef[];
export const CONSUMABLE_MAP: Record<string, ConsumableDef> = Object.fromEntries(
  CONSUMABLE_LIST.map((c) => [c.id, c]),
);
export const ENHANCE_CURVE = itemsRaw.enhanceCurve as EnhanceStepDef[];

export const SEALS_LIST = sealsRaw.seals as SealDef[];
export const SEALS_MAP: Record<string, SealDef> = Object.fromEntries(
  SEALS_LIST.map((s) => [s.id, s]),
);
export const CAMP_MODS_LIST = sealsRaw.campMods as CampModDef[];
export const CAMP_MODS_MAP: Record<string, CampModDef> = Object.fromEntries(
  CAMP_MODS_LIST.map((m) => [m.id, m]),
);
export const CONTRACTS_LIST = sealsRaw.contracts as ContractDef[];

export const EVENTS_LIST = eventsRaw.events as EventDef[];
export const EVENTS_MAP: Record<string, EventDef> = Object.fromEntries(
  EVENTS_LIST.map((e) => [e.id, e]),
);

export const NPC_BIOS = npcStoriesRaw.bios as Record<string, string>;
export const NPC_STORIES = npcStoriesRaw.stories as NpcStoryDef[];

export const ALL_BOSSES = Object.values(enemiesRaw.bosses) as EnemyDef[];

export const AFFIX_LIST = v3Raw.affixes as AffixDef[];
export const AFFIX_MAP: Record<string, AffixDef> = Object.fromEntries(AFFIX_LIST.map((a) => [a.id, a]));
export const EQUIPMENT_SETS = v3Raw.sets as EquipmentSetDef[];
export const TEAM_SYNERGIES = v3Raw.synergies as TeamSynergyDef[];
export const WEATHER_LIST = v3Raw.weathers as WeatherDef[];
export const WEATHER_MAP: Record<WeatherId, WeatherDef> = Object.fromEntries(
  WEATHER_LIST.map((w) => [w.id, w]),
) as Record<WeatherId, WeatherDef>;
export const HEARTH_RUNES = v3Raw.hearthRunes as HearthRuneDef[];
export const HEARTH_RUNE_MAP: Record<HearthRuneId, HearthRuneDef> = Object.fromEntries(
  HEARTH_RUNES.map((r) => [r.id, r]),
) as Record<HearthRuneId, HearthRuneDef>;
export const PATROL_ROUTES = v3Raw.patrolRoutes as PatrolRouteDef[];
export const PATROL_ROUTE_MAP: Record<string, PatrolRouteDef> = Object.fromEntries(
  PATROL_ROUTES.map((p) => [p.id, p]),
);
export const ACHIEVEMENT_LIST = v3Raw.achievements as AchievementDef[];
export const ACHIEVEMENT_MAP: Record<string, AchievementDef> = Object.fromEntries(
  ACHIEVEMENT_LIST.map((a) => [a.id, a]),
);

export function rollEquipmentAffix(guaranteeGold = false, doubleGoldChance = false): AffixDef {
  const goldPool = AFFIX_LIST.filter((a) => a.tier === 'gold');
  const commonPool = AFFIX_LIST.filter((a) => a.tier === 'common');
  const goldChance = guaranteeGold ? 1.0 : doubleGoldChance ? 0.45 : 0.24;
  const pool = Math.random() < goldChance ? goldPool : commonPool;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function getItemSetDef(itemId: string): EquipmentSetDef | null {
  return EQUIPMENT_SETS.find((s) => s.itemIds.includes(itemId)) ?? null;
}

export function getActiveSetsForItems(itemIds: string[]): { set: EquipmentSetDef; count: number }[] {
  const out: { set: EquipmentSetDef; count: number }[] = [];
  for (const s of EQUIPMENT_SETS) {
    const count = itemIds.filter((id) => s.itemIds.includes(id)).length;
    if (count >= 2) out.push({ set: s, count });
  }
  return out;
}

export function getActiveTeamSynergies(partyAdvs: Adventurer[]): TeamSynergyDef[] {
  if (partyAdvs.length < 2) return [];
  const classes = partyAdvs.map((a) => a.classId);
  const specialCodes = new Set(SPECIAL_ADVENTURER_TEMPLATES.map((t) => t.code));
  const out: TeamSynergyDef[] = [];
  if (classes.includes('shield') && classes.includes('crossbow') && classes.includes('lantern')) {
    out.push(TEAM_SYNERGIES.find((s) => s.id === 'syn_triangle')!);
  }
  if (classes.includes('pyro') && classes.includes('lantern')) {
    out.push(TEAM_SYNERGIES.find((s) => s.id === 'syn_blaze')!);
  }
  if (classes.filter((c) => c === 'crossbow').length >= 2) {
    out.push(TEAM_SYNERGIES.find((s) => s.id === 'syn_twin_bow')!);
  }
  if (classes.filter((c) => c === 'shield').length >= 2) {
    out.push(TEAM_SYNERGIES.find((s) => s.id === 'syn_fortress')!);
  }
  if (partyAdvs.some((a) => specialCodes.has(a.code))) {
    out.push(TEAM_SYNERGIES.find((s) => s.id === 'syn_pact')!);
  }
  return out.filter(Boolean);
}

export function getCurrentWeather(state: GameState): WeatherDef {
  const id = state.weather?.id ?? 'warm_vein';
  return WEATHER_MAP[id] ?? WEATHER_LIST[0];
}

export function getHearthRuneBonuses(runes?: Record<HearthRuneId, number>) {
  return {
    torchBonus: (runes?.rune_lamp ?? 0) * 5,
    silverPct: (runes?.rune_wealth ?? 0) * 0.08,
    hpFlat: (runes?.rune_vital ?? 0) * 14,
    atkFlat: (runes?.rune_might ?? 0) * 4,
  };
}

export function getReforgeCost(def: EquipmentDef): ResourceCost {
  const tier = Math.max(1, def.shopTier);
  const silver = 25 + tier * 20;
  if (tier <= 1) return { iron: 10, silver };
  if (tier === 2) return { copper: 6, silver };
  if (tier === 3) return { steel: 7, silver };
  if (tier === 4) return { amber: 8, silver };
  if (tier === 5) return { obsidian: 8, silver };
  return { starshard: 8, silver };
}

export function getAdvancementDef(adv: Adventurer): ClassAdvancementDef | null {
  if (!adv.advanced) return null;
  const cls = CLASSES[adv.classId];
  if (adv.advancedId && cls.advChoices) {
    const found = cls.advChoices.find((c) => c.id === adv.advancedId);
    if (found) return found;
  }
  return cls.advChoices?.[0] ?? cls.advanced ?? null;
}

export const ENEMY_BY_ID: Record<string, EnemyDef> = Object.fromEntries([
  ...NORMAL_ENEMIES.map((e) => [e.id, e]),
  ...ELITE_ENEMIES.map((e) => [e.id, e]),
  ...ALL_BOSSES.map((e) => [e.id, e]),
]);

export function getStarDef(star: number): StarTierDef {
  return STAR_CONFIG[Math.max(0, Math.min(STAR_CONFIG.length - 1, star - 1))];
}

export function getStarLabel(star: number): string {
  return '★'.repeat(Math.max(1, Math.min(5, star)));
}

export function getMaxAdventurers(wellheadLv: number): number {
  if (wellheadLv >= 4) return 16;
  if (wellheadLv >= 3) return 12;
  if (wellheadLv >= 2) return 8;
  return 6;
}

export function getEquipmentBonusStats(inst: EquipmentInstance) {
  const def = EQUIPMENT_MAP[inst.itemId];
  const stats = {
    hp: def.stats.hp ?? 0,
    atk: def.stats.atk ?? 0,
    arm: def.stats.arm ?? 0,
    spd: def.stats.spd ?? 0,
    crit: def.stats.crit ?? 0,
    torchCap: def.stats.torchCap ?? 0,
    burnBonus: def.stats.burnBonus ?? 0,
  };
  if (inst.enhance > 0) {
    const curve = ENHANCE_CURVE[inst.enhance - 1];
    if (curve) {
      if (def.slot === 'weapon') stats.atk += curve.weaponAtk;
      if (def.slot === 'armor') {
        stats.hp += curve.armorHp;
        stats.arm += curve.armorArm;
      }
      if (def.slot === 'trinket') {
        stats.hp += curve.trinketHp;
        stats.atk += curve.trinketAtk;
      }
    }
  }
  if (inst.affixId && AFFIX_MAP[inst.affixId]) {
    const af = AFFIX_MAP[inst.affixId].stats;
    stats.hp += af.hp ?? 0;
    stats.atk += af.atk ?? 0;
    stats.arm += af.arm ?? 0;
    stats.spd += af.spd ?? 0;
    stats.crit += af.crit ?? 0;
    stats.torchCap += af.torchCap ?? 0;
    stats.burnBonus += af.burnBonus ?? 0;
  }
  return stats;
}

export function getRelicBonuses(campaign?: CampaignState) {
  const relics = new Set(campaign?.relics ?? []);
  let silverPct = 0;
  let expPct = 0;
  let atkFlat = 0;
  let hpFlat = 0;
  let startCharge = 0;
  let allPct = 0;
  for (const ch of CAMPAIGN_CHAPTERS) {
    if (relics.has(ch.relic.id)) {
      silverPct += ch.relic.bonus.silverPct ?? 0;
      expPct += ch.relic.bonus.expPct ?? 0;
      atkFlat += ch.relic.bonus.atkFlat ?? 0;
      hpFlat += ch.relic.bonus.hpFlat ?? 0;
      startCharge += ch.relic.bonus.startCharge ?? 0;
      allPct += ch.relic.bonus.allPct ?? 0;
    }
  }
  return { silverPct, expPct, atkFlat, hpFlat, startCharge, allPct };
}

export function getAdventurerStats(
  adv: Adventurer,
  allEquipment: EquipmentInstance[],
  classBlessings?: Record<ClassId, StatBonus>,
  overrideEquip?: { slot: EquipmentSlot; instance: EquipmentInstance | null },
  campaign?: CampaignState,
  v3?: {
    runes?: Record<HearthRuneId, number>;
    achClaimed?: number;
    partyAdvs?: Adventurer[];
  },
): ComputedStats {
  const cls = CLASSES[adv.classId];
  const starDef = getStarDef(adv.star);
  const bless = classBlessings?.[adv.classId] ?? {};
  const relicB = getRelicBonuses(campaign);
  const runeB = getHearthRuneBonuses(v3?.runes);
  const achCount = v3?.achClaimed ?? 0;
  const lvOffset = Math.max(0, adv.level - 1);

  const rawHp =
    cls.baseStats.hp +
    Math.floor(cls.growth.hp * lvOffset) +
    (adv.bonus.hp ?? 0) +
    (bless.hp ?? 0) +
    relicB.hpFlat +
    runeB.hpFlat +
    achCount * 2;
  const rawAtk =
    cls.baseStats.atk +
    Math.floor(cls.growth.atk * lvOffset) +
    (adv.bonus.atk ?? 0) +
    (bless.atk ?? 0) +
    relicB.atkFlat +
    runeB.atkFlat +
    Math.floor(achCount * 0.5);
  const rawArm = cls.baseStats.arm + Math.floor(cls.growth.arm * lvOffset) + (adv.bonus.arm ?? 0) + (bless.arm ?? 0);

  const allMult = 1 + relicB.allPct;
  let maxHp = Math.round(rawHp * starDef.statMult * allMult);
  let atk = Math.round(rawAtk * starDef.statMult * allMult);
  let arm = Math.round(rawArm * (1 + (starDef.statMult - 1) * 0.6) * allMult);
  let spd = cls.baseStats.spd + Math.floor(cls.growth.spd * lvOffset) + (adv.bonus.spd ?? 0) + (bless.spd ?? 0);
  let crit = cls.baseStats.crit + (adv.bonus.crit ?? 0) + (bless.crit ?? 0);
  let torchCapBonus = (adv.bonus.startTorch ?? 0) + (bless.startTorch ?? 0);
  let burnBonus = 0;
  const specials: string[] = [];

  const advDef = getAdvancementDef(adv);
  if (advDef) {
    maxHp += advDef.bonus.hp ?? 0;
    atk += advDef.bonus.atk ?? 0;
    arm += advDef.bonus.arm ?? 0;
    crit += advDef.bonus.crit ?? 0;
  }

  const equipped = allEquipment.filter((e) => e.equippedBy === adv.id);
  const bySlot: Partial<Record<EquipmentSlot, EquipmentInstance>> = {};
  for (const eq of equipped) {
    const def = EQUIPMENT_MAP[eq.itemId];
    if (def) bySlot[def.slot] = eq;
  }
  if (overrideEquip) {
    if (overrideEquip.instance) {
      bySlot[overrideEquip.slot] = overrideEquip.instance;
    } else {
      delete bySlot[overrideEquip.slot];
    }
  }

  const equippedItemIds: string[] = [];
  for (const inst of Object.values(bySlot)) {
    if (!inst) continue;
    const def = EQUIPMENT_MAP[inst.itemId];
    if (!def) continue;
    equippedItemIds.push(inst.itemId);
    const bonus = getEquipmentBonusStats(inst);
    maxHp += bonus.hp;
    atk += bonus.atk;
    arm += bonus.arm;
    spd += bonus.spd;
    crit += bonus.crit;
    torchCapBonus += bonus.torchCap;
    burnBonus += bonus.burnBonus;
    if (def.special) specials.push(def.special);
    if (inst.affixId && AFFIX_MAP[inst.affixId]?.special) {
      specials.push(AFFIX_MAP[inst.affixId].special!);
    }
  }

  // Equipment Set 2/3-piece resonances
  for (const { set, count } of getActiveSetsForItems(equippedItemIds)) {
    if (count >= 2) {
      maxHp += set.bonus2.hp ?? 0;
      atk += set.bonus2.atk ?? 0;
      arm += set.bonus2.arm ?? 0;
      spd += set.bonus2.spd ?? 0;
      crit += set.bonus2.crit ?? 0;
      torchCapBonus += set.bonus2.torchCap ?? 0;
      burnBonus += set.bonus2.burnBonus ?? 0;
      if (set.bonus2.special) specials.push(set.bonus2.special);
    }
    if (count >= 3) {
      maxHp += set.bonus3.hp ?? 0;
      atk += set.bonus3.atk ?? 0;
      arm += set.bonus3.arm ?? 0;
      spd += set.bonus3.spd ?? 0;
      crit += set.bonus3.crit ?? 0;
      torchCapBonus += set.bonus3.torchCap ?? 0;
      burnBonus += set.bonus3.burnBonus ?? 0;
      if (set.bonus3.special) specials.push(set.bonus3.special);
    }
  }

  // Team Synergy bonuses (when party roster provided)
  if (v3?.partyAdvs && v3.partyAdvs.length >= 2) {
    let hpPctSum = 0;
    for (const syn of getActiveTeamSynergies(v3.partyAdvs)) {
      hpPctSum += syn.bonus.hpPct ?? 0;
      atk += syn.bonus.atk ?? 0;
      arm += syn.bonus.arm ?? 0;
      spd += syn.bonus.spd ?? 0;
      crit += syn.bonus.crit ?? 0;
      burnBonus += syn.bonus.burnBonus ?? 0;
    }
    if (hpPctSum > 0) {
      maxHp = Math.round(maxHp * (1 + hpPctSum));
    }
  }

  return {
    maxHp: Math.max(10, maxHp),
    atk: Math.max(1, atk),
    arm: Math.max(0, arm),
    spd: Math.max(1, spd),
    crit: Math.min(0.85, Math.max(0, crit)),
    maxCharge: cls.maxCharge,
    skillMult: starDef.skillMult,
    starBonusCharge: Math.min(cls.maxCharge, starDef.bonusCharge + relicB.startCharge),
    torchCapBonus,
    burnBonus,
    specials,
  };
}

export function getResourceCaps(furnaceLv: number) {
  const extra = Math.max(0, furnaceLv - 1);
  return {
    ration: BUILDINGS_DATA.baseCaps.ration + extra * BUILDINGS_DATA.capBonusPerFurnaceLv.ration,
    wood: BUILDINGS_DATA.baseCaps.wood + extra * BUILDINGS_DATA.capBonusPerFurnaceLv.wood,
    iron: BUILDINGS_DATA.baseCaps.iron + extra * BUILDINGS_DATA.capBonusPerFurnaceLv.iron,
    crystal: BUILDINGS_DATA.baseCaps.crystal + extra * BUILDINGS_DATA.capBonusPerFurnaceLv.crystal,
    copper: BUILDINGS_DATA.baseCaps.copper + extra * BUILDINGS_DATA.capBonusPerFurnaceLv.copper,
    steel: BUILDINGS_DATA.baseCaps.steel + extra * BUILDINGS_DATA.capBonusPerFurnaceLv.steel,
    amber: BUILDINGS_DATA.baseCaps.amber + extra * BUILDINGS_DATA.capBonusPerFurnaceLv.amber,
    obsidian: BUILDINGS_DATA.baseCaps.obsidian + extra * BUILDINGS_DATA.capBonusPerFurnaceLv.obsidian,
    starshard: BUILDINGS_DATA.baseCaps.starshard + extra * BUILDINGS_DATA.capBonusPerFurnaceLv.starshard,
  };
}

export interface ResidentLevelDef {
  level: number;
  title: string;
  reqChapter: number;
  workMult: number; // 1.0 -> 2.10
  cost: ResourceCost | null;
}

export const RESIDENT_MAX_LEVEL = 6;

export const RESIDENT_LEVEL_CURVE: ResidentLevelDef[] = [
  { level: 1, title: '初来居客', reqChapter: 1, workMult: 1.0, cost: null },
  { level: 2, title: '熟手匠人', reqChapter: 1, workMult: 1.22, cost: { ration: 30, wood: 25, silver: 30 } },
  { level: 3, title: '巧手行家', reqChapter: 2, workMult: 1.44, cost: { ration: 55, copper: 12, silver: 75 } },
  { level: 4, title: '老练执事', reqChapter: 3, workMult: 1.66, cost: { ration: 85, steel: 14, silver: 145 } },
  { level: 5, title: '栖火大匠', reqChapter: 4, workMult: 1.88, cost: { ration: 120, amber: 16, crystal: 1, silver: 240 } },
  { level: 6, title: '长明宗师', reqChapter: 5, workMult: 2.1, cost: { ration: 170, obsidian: 16, crystal: 2, silver: 380 } },
];

export function getResidentLevelDef(level: number): ResidentLevelDef {
  return RESIDENT_LEVEL_CURVE[Math.max(0, Math.min(RESIDENT_LEVEL_CURVE.length - 1, (level || 1) - 1))];
}

export function getResidentClassAuraLabel(classId: ClassId): string {
  if (classId === 'shield') return '盾卫冒险家 血+6（偶数级再+1甲）';
  if (classId === 'crossbow') return '弩手冒险家 攻+2 · 暴击+1%';
  if (classId === 'lantern') return '提灯冒险家 血+5 · 攻+1 · 灯限+1%';
  return '引燃冒险家 攻+2 · 灼烧率+2%';
}

export function getWorkshopResidentMetalBonus(state: GameState): number {
  const workers = state.residents.filter((r) => r.workBuilding === 'workshop');
  if (workers.length === 0) return 0;
  const maxLv = Math.max(...workers.map((w) => w.level ?? 1));
  if (maxLv >= 5) return 2;
  if (maxLv >= 3) return 1;
  return 0;
}

export function getResidentInfirmaryBonus(state: GameState): number {
  const workers = state.residents.filter((r) => r.workBuilding === 'infirmary');
  return workers.reduce((acc, w) => acc + Math.max(0, (w.level ?? 1) - 1) * 0.12, 0);
}

export function getResidentArchiveExpBonus(state: GameState): number {
  const workers = state.residents.filter((r) => r.workBuilding === 'archive');
  return workers.reduce((acc, w) => acc + Math.max(0, (w.level ?? 1) - 1) * 0.05, 0);
}

export function hasMarketManager(state: GameState): boolean {
  return state.residents.some((r) => r.workBuilding === 'market');
}

export function getBuyPrice(basePrice: number, state: GameState): number {
  const marketWorkers = state.residents.filter((r) => r.workBuilding === 'market');
  const extraDiscount = marketWorkers.reduce((acc, w) => acc + Math.max(0, (w.level ?? 1) - 1) * 0.015, 0);
  const weatherDisc = getCurrentWeather(state).shopDiscount;
  let mult = marketWorkers.length > 0 ? Math.max(0.75, 0.95 - extraDiscount) : 1.0;
  if (weatherDisc > 0) mult *= 1 - weatherDisc;
  if (state.campaign?.decisions?.ch2_decision === 'ch2_share') mult *= 0.88;
  if (state.campaign?.relics?.includes('rel_ch2')) mult *= 0.94;
  return Math.max(1, Math.round(basePrice * mult));
}

export function getSellPrice(itemId: string, state: GameState): number {
  const def = EQUIPMENT_MAP[itemId];
  if (!def) return 1;
  const base = Math.floor(def.price * 0.35);
  const marketWorkers = state.residents.filter((r) => r.workBuilding === 'market');
  if (marketWorkers.length === 0) return base;
  const extraBonus = marketWorkers.reduce((acc, w) => acc + Math.max(0, (w.level ?? 1) - 1) * 0.02, 0);
  return Math.ceil(base * (1.05 + extraBonus));
}

export function getBuildingLevelDef(id: BuildingId, level: number) {
  const b = BUILDINGS_DATA.buildings[id];
  return b.levels.find((l) => l.level === level) ?? b.levels[0];
}

export function isStoryUnlocked(story: NpcStoryDef, state: GameState): boolean {
  if (!state.residents.some((r) => r.id === story.residentId)) return false;
  if (story.unlock === 'always') return true;
  if (story.unlock === 'wellhead') return state.unlocks.wellhead;
  if (story.unlock === 'first_run') return state.runsCompleted >= 1;
  if (story.unlock === 'workshop') return state.unlocks.workshop;
  if (story.unlock === 'ch1_clear') return state.ch1Cleared;
  return false;
}

export function getUnreadStoriesForResident(residentId: string, state: GameState): NpcStoryDef[] {
  const done = new Set(state.completedStories ?? []);
  return NPC_STORIES.filter(
    (s) => s.residentId === residentId && !done.has(s.id) && isStoryUnlocked(s, state),
  );
}

export function getTotalUnreadStories(state: GameState): number {
  const done = new Set(state.completedStories ?? []);
  return NPC_STORIES.filter((s) => !done.has(s.id) && isStoryUnlocked(s, state)).length;
}

export function getFireTier(state: GameState) {
  if (state.ch1Cleared || state.buildings.furnace >= 3) {
    return {
      tier: 3,
      name: '地脉熔火',
      buffMult: 1.5,
      buffSec: 45,
      gatherBonus: 2,
      startTorchBonus: 5,
      desc: '引井底火脉入炉 · 旺火+50% · 下井灯火+5%',
    };
  }
  if (state.buildings.furnace >= 2) {
    return {
      tier: 2,
      name: '焦炭炽火',
      buffMult: 1.35,
      buffSec: 30,
      gatherBonus: 1,
      startTorchBonus: 0,
      desc: '金白炽心稳火 · 旺火+35% · 手动采集+1',
    };
  }
  return {
    tier: 1,
    name: '柴薪微火',
    buffMult: 1.25,
    buffSec: 25,
    gatherBonus: 1,
    startTorchBonus: 0,
    desc: '旧木续燃微光 · 旺火+25%',
  };
}

export function getWoodTier(state: GameState) {
  if (state.buildings.lumber >= 3) {
    return {
      tier: 3,
      name: '采掘矿梁',
      icon: '🔩',
      yield: 8,
      bonusIron: 2,
      stokeCdMult: 0.75,
      label: '矿骨硬梁',
    };
  }
  if (state.buildings.lumber >= 2) {
    return {
      tier: 2,
      name: '烧制黑炭',
      icon: '🪨',
      yield: 5,
      bonusIron: 0,
      stokeCdMult: 0.8,
      label: '阴沉黑炭',
    };
  }
  return {
    tier: 1,
    name: '拾取木料',
    icon: '🪵',
    yield: 2,
    bonusIron: 0,
    stokeCdMult: 1.0,
    label: '旧木碎柴',
  };
}

export function getRationTier(state: GameState) {
  if (state.buildings.kitchen >= 3) {
    return {
      tier: 3,
      name: '炼制髓膏',
      icon: '🍯',
      yield: 8,
      hpMult: 1.12,
      startShield: 12,
      label: '温炉髓膏',
      buffText: '下井生命+12% · 开战自带12盾',
    };
  }
  if (state.buildings.kitchen >= 2) {
    return {
      tier: 2,
      name: '熬制菌汤',
      icon: '🍲',
      yield: 5,
      hpMult: 1.1,
      startShield: 0,
      label: '热菌浓汤',
      buffText: '下井全队生命+10%',
    };
  }
  return {
    tier: 1,
    name: '搜集口粮',
    icon: '🍞',
    yield: 2,
    hpMult: 1.0,
    startShield: 0,
    label: '粗面干粮',
    buffText: '',
  };
}

/** 挂机自动产出（每分钟） */
export function getProductionRatesPerMin(state: GameState, nowMs: number) {
  const isStoked = state.stokeBuffUntil > nowMs;
  const fireTier = getFireTier(state);
  const weather = getCurrentWeather(state);
  const stokeMult = (isStoked ? fireTier.buffMult : 1.0) * weather.idleMult;
  const surfaceDecisionMult = state.campaign?.decisions?.ch2_decision === 'ch2_surface' ? 1.15 : 1.0;
  const forgePactIronBonus = state.campaign?.decisions?.ch3_decision === 'ch3_preserve' ? 6 : 0;
  const zeroRationPenalty = state.buildings.kitchen > 0 && state.resources.ration <= 0 ? 0.75 : 1.0;

  const calcBuilding = (bid: 'kitchen' | 'lumber' | 'smelter') => {
    const lv = state.buildings[bid];
    if (lv <= 0) return 0;
    const lvDef = getBuildingLevelDef(bid, lv) as { ratePerMin?: number };
    const base = lvDef.ratePerMin ?? 0;
    const workers = state.residents.filter((r) => r.workBuilding === bid);
    let total = 0;
    for (const w of workers) {
      const specMult = w.specialty === bid ? 1.25 : 1.0;
      const lvMult = getResidentLevelDef(w.level ?? 1).workMult;
      total += base * specMult * lvMult * stokeMult * surfaceDecisionMult * zeroRationPenalty;
    }
    return total;
  };

  const rationGross = calcBuilding('kitchen');
  const rationUpkeep =
    state.buildings.kitchen > 0
      ? state.residents.length * BUILDINGS_DATA.rationConsumePerNpcPerMin
      : 0;

  const unlockedCh = state.campaign?.highestChapterUnlocked ?? 1;
  const workerPower = (bid: BuildingId) =>
    state.residents
      .filter((r) => r.workBuilding === bid)
      .reduce((acc, w) => acc + getResidentLevelDef(w.level ?? 1).workMult, 0);

  const smelterPower = workerPower('smelter');
  const kitchenPower = workerPower('kitchen');
  const archivePower = workerPower('archive');
  const workshopPower = workerPower('workshop');

  const copper =
    unlockedCh >= 2 && state.buildings.smelter >= 2 && smelterPower > 0
      ? (1.5 + (state.buildings.smelter - 2) * 0.8) * smelterPower * stokeMult
      : 0;
  const steel =
    unlockedCh >= 3 && state.buildings.smelter >= 3 && smelterPower > 0
      ? (1.2 + (state.buildings.smelter - 3) * 0.7) * smelterPower * stokeMult
      : 0;
  const amber =
    unlockedCh >= 4 && state.buildings.kitchen >= 4 && kitchenPower > 0
      ? (1.2 + (state.buildings.kitchen - 4) * 0.8) * kitchenPower * stokeMult
      : 0;
  const obsidian =
    unlockedCh >= 5 && (state.buildings.archive >= 3 || (state.buildings.workshop ?? 0) >= 5)
      ? Math.max(1, archivePower + workshopPower) * 1.1 * stokeMult
      : 0;
  const starshard =
    unlockedCh >= 6 && state.buildings.furnace >= 6
      ? 1.4 * stokeMult
      : 0;

  return {
    rationGross,
    rationUpkeep,
    rationNet: rationGross - rationUpkeep,
    wood: calcBuilding('lumber'),
    iron: calcBuilding('smelter') + forgePactIronBonus,
    copper,
    steel,
    amber,
    obsidian,
    starshard,
    isStoked,
  };
}

export function getSlotName(slot: EquipmentSlot): string {
  if (slot === 'weapon') return '武器';
  if (slot === 'armor') return '护甲';
  return '灯具/饰物';
}

export type EquipGradeKey = 'iron' | 'bronze' | 'silver' | 'gold' | 'amber' | 'obsidian' | 'starfire';

export function getEquipGrade(defOrId: EquipmentDef | string): {
  key: EquipGradeKey;
  label: string;
  symbol: string;
} {
  const def = typeof defOrId === 'string' ? EQUIPMENT_MAP[defOrId] : defOrId;
  if (!def || def.shopTier === 0) {
    return { key: 'iron', label: '黑铁', symbol: '◆' };
  }
  if (def.shopTier === 1) {
    return { key: 'bronze', label: '青铜', symbol: '◆' };
  }
  if (def.shopTier === 2) {
    return { key: 'silver', label: '白银', symbol: '❖' };
  }
  if (def.shopTier === 3) {
    return { key: 'gold', label: '赤金', symbol: '✦' };
  }
  if (def.shopTier === 4) {
    return { key: 'amber', label: '菌珀', symbol: '✦' };
  }
  if (def.shopTier === 5) {
    return { key: 'obsidian', label: '黑曜', symbol: '◈' };
  }
  return { key: 'starfire', label: '星火', symbol: '✧' };
}
