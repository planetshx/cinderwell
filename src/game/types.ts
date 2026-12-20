export type ChapterResourceKey = 'copper' | 'steel' | 'amber' | 'obsidian' | 'starshard';
export type ResourceKey = 'ration' | 'wood' | 'iron' | 'crystal' | 'silver' | ChapterResourceKey;

export interface Resources {
  ration: number;
  wood: number;
  iron: number;
  crystal: number;
  silver: number;
  copper: number;
  steel: number;
  amber: number;
  obsidian: number;
  starshard: number;
}

export type ResourceCost = Partial<Record<ResourceKey, number>>;

export type BuildingId =
  | 'furnace'
  | 'workshop'
  | 'wellhead'
  | 'kitchen'
  | 'lumber'
  | 'smelter'
  | 'market'
  | 'infirmary'
  | 'archive';

export type ClassId = 'shield' | 'crossbow' | 'lantern' | 'pyro';
export type EquipmentSlot = 'weapon' | 'armor' | 'trinket';
export type Rarity = 'common' | 'fine' | 'rare';

export interface EquipmentInstance {
  uid: string;
  itemId: string;
  enhance: number;
  locked: boolean;
  equippedBy: string | null; // Adventurer ID
  affixId?: string | null;
  reforgeCount?: number;
}

export interface StatBonus {
  hp?: number;
  atk?: number;
  arm?: number;
  spd?: number;
  crit?: number;
  startTorch?: number;
  burnChance?: number;
  healBonus?: number;
  silverBonus?: number;
}

/** 栖火城固定 NPC：负责营地生产与炉边剧情，不参与下井战斗 */
export interface Resident {
  id: string;
  name: string;
  level: number;
  classId: ClassId;
  specialty: BuildingId;
  specialtyLabel: string;
  trait: string;
  workBuilding: BuildingId | null;
}

/** 雇佣冒险家：专门用于下井探险、配装、升级与升星（★1~★5） */
export interface Adventurer {
  id: string;
  code: string;
  name: string;
  classId: ClassId;
  star: number;
  level: number;
  exp: number;
  trait: string;
  bonus: StatBonus;
  lv5Choice: string | null;
  advanced: boolean;
  advancedId?: string | null;
  injuredUntil: number; // timestamp ms; 0 = healthy
}

export interface FallenAdventurer {
  adventurer: Adventurer;
  diedAt: number;
  chapterName: string;
  cause: string;
  reviveCost: ResourceCost;
}
export interface TavernCandidate {
  uid: string;
  code: string;
  name: string;
  classId: ClassId;
  trait: string;
  bonus: StatBonus;
}

export interface BuybackEntry {
  item: EquipmentInstance;
  sellPrice: number;
}

export interface ComputedStats {
  maxHp: number;
  atk: number;
  arm: number;
  spd: number;
  crit: number;
  maxCharge: number;
  skillMult: number;
  starBonusCharge: number;
  torchCapBonus: number;
  burnBonus: number;
  specials: string[];
}

export type TileKind =
  | 'wall'
  | 'floor'
  | 'entrance'
  | 'stairs'
  | 'enemy'
  | 'elite'
  | 'boss'
  | 'secret'
  | 'key'
  | 'chest'
  | 'mine'
  | 'brazier'
  | 'camp'
  | 'caravan'
  | 'trap'
  | 'oil'
  | 'event'
  | 'shrine';

export interface DungeonTile {
  x: number;
  y: number;
  kind: TileKind;
  explored: boolean;
  cleared: boolean;
  enemyIds?: string[];
  /** Optional quick preview label */
  tag?: string;
}

export interface DungeonFloor {
  layer: 1 | 2 | 3;
  width: number;
  height: number;
  tiles: DungeonTile[]; // length width * height, idx = y * width + x
  playerX: number;
  playerY: number;
  exitX: number;
  exitY: number;
}

export interface VisualFxEvent {
  id: number;
  kind: 'hit' | 'crit' | 'burn' | 'heal' | 'shield' | 'arrow' | 'fire' | 'warn';
  attackerId?: string;
  targetId?: string;
  text: string;
}

export interface UnbankedLoot {
  silver: number;
  wood: number;
  iron: number;
  crystal: number;
  ration: number;
  copper: number;
  steel: number;
  amber: number;
  obsidian: number;
  starshard: number;
  items: EquipmentInstance[];
}

export interface CaravanOffer {
  id: string;
  kind: 'equipment' | 'consumable' | 'buff';
  refId: string;
  name: string;
  desc: string;
  price: number;
  bought: boolean;
}

export interface CaravanState {
  offers: CaravanOffer[];
  lampRefilled: boolean;
}

export interface CombatHero {
  adventurerId: string;
  code: string;
  name: string;
  classId: ClassId;
  star: number;
  isFront: boolean;
  hp: number;
  maxHp: number;
  atk: number;
  arm: number;
  spd: number;
  crit: number;
  skillMult: number;
  charge: number;
  maxCharge: number;
  shield: number;
  shieldTurns: number;
  tauntTurns: number;
  sunderTurns: number;
  storedShieldDmg: number;
  firstHitTaken: boolean;
  firstAttackDone: boolean;
  lanternHealedTorch: boolean;
  pyroStokeCount: number;
  lv5Choice: string | null;
  advanced: boolean;
  advancedId?: string | null;
  burnBonus: number;
  specials: string[];
}

export interface EnemyIntent {
  type: string;
  label: string;
  mult?: number;
  target?: string;
  shield?: number;
  torchDrain?: number;
  warning?: string;
  taunt?: boolean;
  summonId?: string;
  desc?: string;
}

export interface CombatEnemy {
  uid: string;
  enemyId: string;
  name: string;
  isElite: boolean;
  isBoss: boolean;
  hp: number;
  maxHp: number;
  atk: number;
  arm: number;
  spd: number;
  shield: number;
  shieldTurns: number;
  burn: number;
  sunderTurns: number;
  markedTurns: number;
  stunTurns: number;
  stunImmuneTurns: number;
  stealthTurns: number;
  tauntTurns: number;
  lanternRotApplied: boolean;
  charging: boolean;
  enragedTurns: number;
  halfHpTriggered: boolean;
  deathBurst?: number;
  intentIndex: number;
  intents: EnemyIntent[];
  firstBurned: boolean;
}

export interface CombatLogEntry {
  id: number;
  round: number;
  text: string;
  tone: 'normal' | 'good' | 'warn' | 'danger' | 'system';
}

export interface CombatState {
  tileKey: string;
  isElite: boolean;
  isBoss: boolean;
  isSecretBoss?: boolean;
  round: number;
  heroes: CombatHero[];
  enemies: CombatEnemy[];
  focusEnemyUid: string | null;
  lanternRotActive: boolean;
  freeSwapUsed: boolean;
  lanternInterruptUsed: boolean;
  lastBanner: string;
  fxTick: number;
  recentFx: VisualFxEvent[];
  logs: CombatLogEntry[];
  nextLogId: number;
  outcome: 'ongoing' | 'victory' | 'defeat';
  rewardSummary?: {
    ember: number;
    silver: number;
    iron: number;
    wood: number;
    crystal: number;
    chapterRes?: { key: ChapterResourceKey; amount: number };
    exp: number;
    dropSeal: boolean;
    dropEquip?: EquipmentInstance;
  };
}

export interface ResultHeroExp {
  id: string;
  code: string;
  name: string;
  star: number;
  levelBefore: number;
  levelAfter: number;
  expBefore: number;
  expAfter: number;
  expGained: number;
  injuredMin?: number;
  fallen?: boolean;
}

export interface ResultLootItem {
  key: string;
  icon: string;
  label: string;
  amount: number;
  color?: string;
}

export interface ExpeditionResultBanner {
  status: 'victory' | 'retreat_safe' | 'retreat_forced' | 'defeat' | 'dark_death';
  title: string;
  subtitle?: string;
  lines: string[];
  heroes?: ResultHeroExp[];
  loot?: ResultLootItem[];
  lostLoot?: ResultLootItem[];
  equipDrops?: { uid: string; itemId: string; affixId?: string | null }[];
}
export interface ChestModalState {
  x: number;
  y: number;
  opened: boolean;
  resultText: string;
  trapped: boolean;
}

export interface ExpeditionState {
  chapterId: string; // 'ch1'..'ch6' or 'endless'
  endlessDepth: number; // >=1 when chapterId === 'endless'
  mode: 'story' | 'explore';
  contractId: string | null;
  partyIds: string[]; // Adventurer IDs, index 0 = front
  partyHp: Record<string, number>;
  torch: number;
  maxTorch: number;
  darkSteps: number; // 0..3 steps taken at 0% torch before vanishing into darkness
  heat: number; // Ch.3 furnace heat (0..100)
  spore: number; // Ch.4 spore hallucination (0..100)
  sundialMode: 'light' | 'shadow'; // Ch.5 bronze sundial
  ember: number;
  seals: string[];
  campMods: string[];
  emptyBoxUsed: boolean;
  emergencySaved: boolean;
  desperateTriggered: boolean;
  tempAtkBonus: number;
  consumables: Record<string, number>;
  unbanked: UnbankedLoot;
  bankedSummary: {
    silver: number;
    wood: number;
    iron: number;
    crystal: number;
    copper?: number;
    steel?: number;
    amber?: number;
    obsidian?: number;
    starshard?: number;
    itemsCount: number;
  };
  currentLayer: 1 | 2 | 3;
  floor: DungeonFloor;
  stepBanner: string;
  pendingSealChoices: string[] | null;
  sealRerolled?: boolean;
  activeCombat: CombatState | null;
  activeChest: ChestModalState | null;
  activeCaravan: CaravanState | null;
  savedCaravan?: CaravanState | null;
  activeEventId?: string | null;
  eventResolvedText?: string | null;
  activeShrine?: boolean;
  shrineDone?: boolean;
  activeCampNode: boolean;
  activeBrazierNode: boolean;
  activeGatherNode: boolean;
  gatherDone: boolean;
  brazierBanked: boolean;
  campActionDone: boolean;
  expEarned: number;
  roomsCleared: number;
  resultBanner: null | ExpeditionResultBanner;
}

export interface OfflineReport {
  elapsedMinutes: number;
  gains: Partial<Resources>;
  healedNames: string[];
}

export interface SettingsState {
  soundEnabled: boolean;
  hapticEnabled: boolean;
  combatSpeed: 1 | 2 | 3;
  autoCombat: boolean;
}

export type GatherActionId = 'wood' | 'ration' | 'iron' | 'stoke' | ChapterResourceKey;

export type GatherToolId = 'axe' | 'basket' | 'pickaxe';

export interface GatherToolLevels {
  axe: number;
  basket: number;
  pickaxe: number;
}

export interface PendingGather {
  startedAt: number;
  readyAt: number;
  durationMs: number;
  amount: number;
  bonusIron?: number;
  critChance?: number;
  metalHasteMs?: number;
  text: string;
  unitLabel: string;
  icon?: string;
  isMetal?: boolean;
}

export interface UnlockFlags {
  fireLit: boolean;
  ration: boolean;
  iron: boolean;
  silver: boolean;
  crystal: boolean;
  roster: boolean;
  wellhead: boolean;
  market: boolean;
  workshop: boolean;
}

export interface CampLogEntry {
  id: number;
  text: string;
}

export type BountyMetric =
  | 'battlesWon'
  | 'elitesWon'
  | 'chestsOpened'
  | 'darkWins'
  | 'secretsWon'
  | 'stepsTaken';

export interface ActiveBounty {
  uid: string;
  id: string;
  title: string;
  desc: string;
  metric: BountyMetric;
  progress: number;
  target: number;
  reward: Partial<Resources>;
  claimed: boolean;
}

export interface CampaignState {
  highestChapterUnlocked: number; // 1..6
  clearedChapters: string[];
  keyItems: string[];
  relics: string[];
  decisions: Record<string, string>;
  seenStories: string[];
  endingsUnlocked: string[];
  worldScale: number; // positive = surface, negative = underground
  factions: {
    surface: number;
    sunken: number;
    forge: number;
    mycelium: number;
  };
  unlockedSpecialAdvs: string[];
  bestEndlessDepth: number;
  pendingStoryId: string | null;
  pendingEndingChoice: boolean;
  activeEndingId: string | null;
}

export type WeatherId = 'warm_vein' | 'ember_surge' | 'black_tide' | 'cold_night';
export type HearthRuneId = 'rune_lamp' | 'rune_wealth' | 'rune_vital' | 'rune_might';

export interface PatrolAssignment {
  id: string;
  routeId: string;
  adventurerIds: string[];
  startedAt: number;
  endsAt: number;
}

export interface VisitingMerchantOffer {
  id: string;
  kind: 'gold_equip' | 'mystery_box' | 'metal_trade';
  title: string;
  desc: string;
  cost: ResourceCost;
  itemId?: string;
  affixId?: string;
  reward?: ResourceCost;
  bought: boolean;
}

export interface VisitingMerchant {
  title: string;
  subtitle: string;
  offers: VisitingMerchantOffer[];
}

export interface CodexState {
  enemies: string[];
  equipment: string[];
}

export interface AchievementState {
  unlocked: string[];
  claimed: string[];
  stats: {
    eventsDone: number;
    patrolsDone: number;
    darkSaves: number;
    diceJackpots: number;
  };
}

export interface GameState {
  version: number;
  started: boolean;
  stage: number;
  unlocks: UnlockFlags;
  gatherCooldowns: Record<GatherActionId, number>;
  pendingGathers: Partial<Record<GatherActionId, PendingGather>>;
  tools: GatherToolLevels;
  weather: { id: WeatherId; nextChangeAt: number };
  visitingMerchant: VisitingMerchant | null;
  hearthRunes: Record<HearthRuneId, number>;
  patrols: PatrolAssignment[];
  codex: CodexState;
  achievements: AchievementState;
  dicePity: number;
  campLogs: CampLogEntry[];
  completedStories: string[];
  classBlessings: Record<ClassId, StatBonus>;
  campaign: CampaignState;
  bounties: ActiveBounty[];
  lastTickAt: number;
  stokeReadyAt: number;
  stokeBuffUntil: number;
  resources: Resources;
  buildings: Record<BuildingId, number>;
  residents: Resident[];
  adventurers: Adventurer[];
  fallenAdventurers: FallenAdventurer[];
  tavernCandidates: TavernCandidate[];
  partyIds: string[]; // Adventurer IDs
  equipment: EquipmentInstance[];
  consumables: Record<string, number>;
  buyback: BuybackEntry[];
  marketUnlocked: boolean;
  ch1Cleared: boolean;
  runsCompleted: number;
  expedition: ExpeditionState | null;
  settings: SettingsState;
  lastOfflineReport: OfflineReport | null;
  uidCounter: number;
}
