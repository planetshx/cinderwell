import {
  CH1_BOSS,
  CHAPTER_MAP,
  CLASSES,
  ENEMY_BY_ID,
  EQUIPMENT_LIST,
  getActiveTeamSynergies,
  getAdventurerStats,
  getChapterResourceForChapterId,
  getHearthRuneBonuses,
  getRationTier,
  getRelicBonuses,
  getResidentArchiveExpBonus,
  rollEquipmentAffix,
} from './data';
import { recordBountyProgress, recordCodexEnemy, recordCodexEquipment, syncAchievements } from './engine';
import { sound } from './sound';
import type {
  CombatEnemy,
  CombatHero,
  CombatLogEntry,
  CombatState,
  EquipmentInstance,
  GameState,
  VisualFxEvent,
} from './types';

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function addLog(
  combat: CombatState,
  text: string,
  tone: CombatLogEntry['tone'] = 'normal',
) {
  combat.lastBanner = text;
  combat.logs.unshift({
    id: combat.nextLogId++,
    round: combat.round,
    text,
    tone,
  });
  if (combat.logs.length > 24) {
    combat.logs.length = 24;
  }
}

function pushFx(
  combat: CombatState,
  kind: VisualFxEvent['kind'],
  text: string,
  attackerId?: string,
  targetId?: string,
) {
  combat.recentFx.push({
    id: combat.nextLogId++,
    kind,
    attackerId,
    targetId,
    text,
  });
}

function hasSeal(state: GameState, sealId: string): boolean {
  return Boolean(state.expedition?.seals.includes(sealId));
}

function hasMod(state: GameState, modId: string): boolean {
  return Boolean(state.expedition?.campMods.includes(modId));
}

function getEffectiveArm(arm: number, sunderTurns: number): number {
  if (sunderTurns > 0) {
    return Math.max(0, Math.floor(arm * 0.5) - 1);
  }
  return arm;
}

function makeEnemyUnit(
  enemyId: string,
  idx: number,
  isElite: boolean,
  isBoss: boolean,
  scaleMult = 1.0,
): CombatEnemy {
  const def = ENEMY_BY_ID[enemyId] ?? CH1_BOSS;
  // Hand-tuned chapter/secret bosses (B02..B06, SB01..SB05, MB02..MB05) only scale in Endless mode!
  const isCustomBoss = /^(B0[2-6]|SB0[1-5]|MB0[2-5])$/.test(def.id);
  const mult = isCustomBoss ? (scaleMult > 2.9 ? scaleMult / 2.2 : 1.0) : scaleMult;
  const hp = Math.round(def.stats.hp * mult);
  const atk = Math.round(def.stats.atk * (1 + (mult - 1) * 0.72));
  const arm = Math.round(def.stats.arm + (mult - 1) * 2);

  return {
    uid: `en_${enemyId}_${idx}_${Math.floor(Math.random() * 9999)}`,
    enemyId: def.id,
    name: def.name,
    isElite,
    isBoss,
    hp,
    maxHp: hp,
    atk,
    arm,
    spd: def.stats.spd,
    shield: 0,
    shieldTurns: 0,
    burn: 0,
    sunderTurns: 0,
    markedTurns: 0,
    stunTurns: 0,
    stunImmuneTurns: 0,
    stealthTurns: 0,
    tauntTurns: 0,
    lanternRotApplied: false,
    charging: false,
    enragedTurns: 0,
    halfHpTriggered: false,
    deathBurst: def.deathBurst,
    intentIndex: 0,
    intents: def.intents,
    firstBurned: false,
  };
}

export function createCombat(
  state: GameState,
  tileKey: string,
  enemyIds: string[],
  isElite: boolean,
  isBoss: boolean,
  isSecretBoss = false,
): CombatState {
  const exp = state.expedition!;
  const ch = CHAPTER_MAP[exp.chapterId];
  const scaleMult =
    exp.chapterId === 'endless'
      ? 1.4 + exp.endlessDepth * 0.35
      : ch?.scaleMult ?? 1.0;

  const rationTier = getRationTier(state);
  const partyAdvs = exp.partyIds
    .map((id) => state.adventurers.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));
  const v3StatsArg = {
    runes: state.hearthRunes,
    achClaimed: state.achievements?.claimed?.length ?? 0,
    partyAdvs,
  };
  for (const eid of enemyIds) {
    recordCodexEnemy(state, eid);
  }
  const heroes: CombatHero[] = exp.partyIds.map((aid, idx) => {
    const adv = state.adventurers.find((a) => a.id === aid)!;
    const stats = getAdventurerStats(adv, state.equipment, state.classBlessings, undefined, state.campaign, v3StatsArg);
    const effMaxHp = Math.round(stats.maxHp * rationTier.hpMult);
    const savedHp = exp.partyHp[aid] ?? effMaxHp;
    const hp = clamp(savedHp, 1, effMaxHp);
    let charge = stats.starBonusCharge;
    if (stats.specials.includes('start_charge_1')) charge += 1;
    if (adv.classId === 'pyro' && hasSeal(state, 'S11')) charge += 2;
    let shield = rationTier.startShield;
    let shieldTurns = shield > 0 ? 2 : 0;
    if (stats.specials.includes('start_shield_18')) {
      shield += 18;
      shieldTurns = 2;
    }
    if (hasSeal(state, 'S23')) {
      const bonusShield = Math.min(24, Math.floor(exp.ember / 10) * 3);
      if (bonusShield > 0) {
        shield += bonusShield;
        shieldTurns = 2;
      }
    }
    // Ch.6 Ally Echoes from previous chapter pacts!
    if (exp.chapterId === 'ch6') {
      if (state.campaign.decisions.ch2_decision === 'ch2_share') {
        shield += 24;
        shieldTurns = 2;
      }
    }
    const ch6ForgeAtk =
      exp.chapterId === 'ch6' && state.campaign.decisions.ch3_decision === 'ch3_preserve' ? 7 : 0;

    return {
      adventurerId: adv.id,
      code: adv.code,
      name: adv.name,
      classId: adv.classId,
      star: adv.star,
      isFront: idx === 0,
      hp,
      maxHp: effMaxHp,
      atk: stats.atk + exp.tempAtkBonus + ch6ForgeAtk,
      arm: stats.arm,
      spd: stats.spd,
      crit: stats.crit,
      skillMult: stats.skillMult,
      charge: Math.min(stats.maxCharge, charge),
      maxCharge: stats.maxCharge,
      shield,
      shieldTurns,
      tauntTurns: 0,
      sunderTurns: 0,
      storedShieldDmg: 0,
      firstHitTaken: false,
      firstAttackDone: false,
      lanternHealedTorch: false,
      pyroStokeCount: 0,
      lv5Choice: adv.lv5Choice,
      advanced: adv.advanced,
      advancedId: adv.advancedId ?? null,
      burnBonus: stats.burnBonus,
      specials: stats.specials,
    };
  });

  if (hasMod(state, 'M05') && heroes.length > 0) {
    const pick = heroes[Math.floor(Math.random() * heroes.length)];
    pick.charge = Math.min(pick.maxCharge, pick.charge + 2);
  }

  const enemies = enemyIds.map((eid, i) => {
    const eliteFlag = (isElite || isSecretBoss) && i === 0;
    const bossFlag = (isBoss || isSecretBoss) && i === 0;
    const en = makeEnemyUnit(eid, i, eliteFlag, bossFlag, scaleMult);
    // Key Item Weakens Chapter Boss! (e.g. Ch.2 Copper Weight reduces Bronze Statue armor)
    if (isBoss && ch && state.campaign.keyItems.includes(ch.keyItem.id)) {
      en.arm = Math.max(1, en.arm - 2);
    }
    return en;
  });

  const combat: CombatState = {
    tileKey,
    isElite,
    isBoss,
    isSecretBoss,
    round: 1,
    heroes,
    enemies,
    focusEnemyUid: enemies[0]?.uid ?? null,
    lanternRotActive: false,
    freeSwapUsed: false,
    lanternInterruptUsed: false,
    lastBanner: isSecretBoss
      ? `🌀 秘境隐藏首领【${enemies[0]?.name}】苏醒！`
      : isBoss
        ? `☠ 章节首领【${enemies[0]?.name}】拦路！`
        : `⚔ 遭遇 ${enemies.map((e) => e.name).join('、')}`,
    fxTick: 0,
    recentFx: [],
    logs: [],
    nextLogId: 1,
    outcome: 'ongoing',
  };

  addLog(
    combat,
    isBoss
      ? '深井尽头的雾气散开——【缺灯者】挡在火脉之前！'
      : `遭遇 ${enemies.map((e) => e.name).join('、')}，第 1 回合开始。`,
    isBoss ? 'danger' : 'system',
  );
  return combat;
}

function getHeroDamageMult(state: GameState, combat: CombatState, hero: CombatHero, target: CombatEnemy): number {
  const exp = state.expedition!;
  let mult = 1.0;
  if (target.markedTurns > 0) mult += 0.25;
  if (hasSeal(state, 'S14') && exp.torch <= 35) mult += 0.3;
  if (hasSeal(state, 'S17')) {
    if (combat.round <= 2) mult += 0.18;
    else if (combat.round >= 4) mult -= 0.1;
  }
  if (hasSeal(state, 'S19') && target.burn > 0) mult += 0.15;
  if (hero.specials.includes('dark_bonus_15') && exp.torch < 50) mult += 0.15;
  if (exp.torch >= 70 && combat.heroes.some((h) => h.hp > 0 && h.lv5Choice === 'lantern_radiance')) {
    mult += 0.1;
  }
  if (exp.chapterId === 'ch3' && exp.heat >= 60) mult += 0.2;
  if (exp.chapterId === 'ch5' && exp.sundialMode === 'light') mult += 0.15;
  return mult;
}

function getMerchantAtkBonus(state: GameState): number {
  if (!hasSeal(state, 'S21') || !state.expedition) return 0;
  return Math.min(8, Math.floor(state.expedition.unbanked.silver / 30) * 2);
}

function applyShieldToHero(state: GameState, combat: CombatState, hero: CombatHero, amount: number, fromShieldClass = false) {
  const boosted = hero.specials.includes('shield_boost_25') ? Math.round(amount * 1.25) : amount;
  const cap = Math.floor(hero.maxHp * 0.6);
  hero.shield = Math.min(cap, hero.shield + boosted);
  hero.shieldTurns = 2;
  pushFx(combat, 'shield', `🛡+${boosted}`, hero.adventurerId, hero.adventurerId);
  if (fromShieldClass && hero.classId === 'shield' && hasSeal(state, 'S01')) {
    const others = combat.heroes.filter((h) => h.hp > 0 && h.adventurerId !== hero.adventurerId);
    if (others.length > 0) {
      others.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
      const ally = others[0];
      const half = Math.max(1, Math.floor(amount * 0.5));
      ally.shield = Math.min(Math.floor(ally.maxHp * 0.6), ally.shield + half);
      ally.shieldTurns = 2;
      pushFx(combat, 'shield', `🛡+${half}`, hero.adventurerId, ally.adventurerId);
      addLog(combat, `【挡线】${ally.name} 同步获 ${half} 护盾`, 'good');
    }
  }
}

function applyBurnToEnemy(state: GameState, combat: CombatState, target: CombatEnemy, stacks: number) {
  if (target.hp <= 0 || stacks <= 0) return;
  const wasZero = target.burn === 0;
  target.burn = Math.min(8, target.burn + stacks);
  if (wasZero && !target.firstBurned && hasSeal(state, 'S10')) {
    target.firstBurned = true;
    const neighbor = combat.enemies.find((e) => e.hp > 0 && e.uid !== target.uid);
    if (neighbor) {
      neighbor.burn = Math.min(8, neighbor.burn + 2);
      addLog(combat, `【回燃】火势扩散，${neighbor.name} 额外获得 2 层灼烧！`, 'good');
    }
  }
}

function checkEnemyDeath(state: GameState, combat: CombatState, target: CombatEnemy, killer?: CombatHero) {
  if (target.hp > 0) return;
  target.hp = 0;
  addLog(combat, `${target.name} 倒下了。`, 'good');

  // Lantern rot clears when caster dies
  if (target.lanternRotApplied) {
    combat.lanternRotActive = combat.enemies.some((e) => e.hp > 0 && e.lanternRotApplied);
  }

  // S12 灰烬回收
  if (target.burn > 0 && hasSeal(state, 'S12') && state.expedition) {
    if (!hasSeal(state, 'S16')) {
      state.expedition.torch = clamp(state.expedition.torch + 4, 0, state.expedition.maxTorch);
    }
    const pyro = combat.heroes.find((h) => h.hp > 0 && h.classId === 'pyro');
    if (pyro) pyro.charge = Math.min(pyro.maxCharge, pyro.charge + 2);
    addLog(combat, '【灰烬回收】余火反哺，灯火 +4%，引火师充能 +2。', 'good');
  }

  // Crossbow Lv.5 追猎
  if (killer && killer.hp > 0 && killer.lv5Choice === 'xbow_hunt') {
    killer.charge = Math.min(killer.maxCharge, killer.charge + 2);
    addLog(combat, `【追猎】${killer.name} 获得 2 点充能。`, 'good');
  }

  // M02 连环定弦
  if (target.markedTurns > 0 && hasMod(state, 'M02')) {
    const nextTarget = combat.enemies
      .filter((e) => e.hp > 0)
      .sort((a, b) => a.hp - b.hp)[0];
    if (nextTarget) {
      nextTarget.markedTurns = 2;
      addLog(combat, `【连环定弦】标记自动转移至 ${nextTarget.name}！`, 'good');
    }
  }

  // E10 霉菌行者自爆
  if (target.deathBurst) {
    addLog(combat, `${target.name} 临死炸裂，孢子扑向全队！`, 'warn');
    for (const h of combat.heroes) {
      if (h.hp > 0) {
        dealDamageToHero(state, combat, h, target.deathBurst, true);
      }
    }
  }
}

function dealDamageToEnemy(
  state: GameState,
  combat: CombatState,
  hero: CombatHero | null,
  target: CombatEnemy,
  rawDamage: number,
  ignoreArmor: boolean,
  canCrit = true,
  label = '攻击',
): { dmg: number; crit: boolean } {
  if (target.hp <= 0) return { dmg: 0, crit: false };
  const exp = state.expedition!;
  let effArm = ignoreArmor ? 0 : getEffectiveArm(target.arm, target.sunderTurns);
  if (hero?.advanced && hero.classId === 'crossbow' && label === '贯弦') {
    effArm = Math.floor(effArm * 0.5);
  }

  let crit = false;
  if (hero && canCrit) {
    let critRate = hero.crit;
    if (hero.classId === 'crossbow' && target.hp / target.maxHp > 0.7) critRate += 0.15;
    if (hasSeal(state, 'S18') && hero.hp / hero.maxHp < 0.4) critRate += 0.25;
    if (exp.chapterId === 'ch5' && exp.sundialMode === 'shadow') critRate += 0.15;
    if (hero.classId === 'crossbow' && !hero.firstAttackDone && hasSeal(state, 'S06')) {
      crit = true;
    } else {
      crit = Math.random() < critRate;
    }
  }

  let mult = hero ? getHeroDamageMult(state, combat, hero, target) : 1;
  if (target.isBoss && exp.torch >= 70 && (ignoreArmor || label !== '普攻')) {
    mult += 0.15;
  }

  const critMult = crit ? (hero?.specials.includes('crit_dmg_25') ? 1.75 : 1.5) : 1.0;
  let dmg = Math.max(1, Math.floor((rawDamage - effArm) * critMult * mult));
  if (hero && hero.specials.includes('mark_bonus_4') && target.markedTurns > 0) {
    dmg += 4;
  }
  if (hero && hero.storedShieldDmg > 0) {
    dmg += hero.storedShieldDmg;
    hero.storedShieldDmg = 0;
  }

  let remaining = dmg;
  if (target.shield > 0) {
    const abs = Math.min(target.shield, remaining);
    target.shield -= abs;
    remaining -= abs;
  }
  target.hp = Math.max(0, target.hp - remaining);

  if (hero) {
    pushFx(
      combat,
      crit ? 'crit' : hero.classId === 'crossbow' ? 'arrow' : hero.classId === 'pyro' ? 'fire' : 'hit',
      crit ? `💥-${dmg}` : `-${dmg}`,
      hero.adventurerId,
      target.uid,
    );
    addLog(
      combat,
      `${hero.name}【${label}】命中 ${target.name} ${dmg}${crit ? ' 暴击!' : ''}`,
      crit ? 'good' : 'normal',
    );
  }

  // Boss half-HP phase shift
  if (target.isBoss && target.hp > 0 && !target.halfHpTriggered && target.hp <= target.maxHp * 0.5) {
    target.halfHpTriggered = true;
    target.enragedTurns = 2;
    exp.torch = clamp(exp.torch - 12, 0, exp.maxTorch);
    addLog(combat, '⚠【缺灯者】发出刺耳尖啸，灯火骤降 12%，进入 2 回合狂躁！', 'danger');
    sound.warn();
  }

  checkEnemyDeath(state, combat, target, hero ?? undefined);
  return { dmg, crit };
}

function dealDamageToHero(
  state: GameState,
  combat: CombatState,
  hero: CombatHero,
  rawDamage: number,
  isSkillOrAoe: boolean,
  attacker?: CombatEnemy,
): number {
  if (hero.hp <= 0) return 0;
  const exp = state.expedition!;
  let effArm = getEffectiveArm(hero.arm, hero.sunderTurns);
  let dmg = Math.max(1, Math.floor(rawDamage - effArm));

  if (!isSkillOrAoe && hero.isFront && hero.classId === 'shield') {
    dmg = Math.max(1, dmg - 2);
  }
  if (isSkillOrAoe && hero.specials.includes('skill_resist_20')) {
    dmg = Math.max(1, Math.floor(dmg * 0.8));
  }
  if (exp.torch <= 0) {
    dmg = Math.ceil(dmg * 1.15);
  }
  if (exp.chapterId === 'ch3' && exp.heat >= 60) {
    dmg = Math.ceil(dmg * 1.15);
  }
  if (exp.chapterId === 'ch4' && exp.spore >= 60) {
    dmg = Math.ceil(dmg * 1.12);
  }
  if (!hero.firstHitTaken && hasSeal(state, 'S13') && exp.torch >= 70) {
    dmg = Math.max(1, Math.floor(dmg * 0.55));
    addLog(combat, `【灯下无影】为 ${hero.name} 减免了 45% 首次伤害。`, 'good');
  }
  hero.firstHitTaken = true;

  let absorbed = 0;
  let hpLoss = dmg;
  if (hero.shield > 0) {
    absorbed = Math.min(hero.shield, hpLoss);
    hero.shield -= absorbed;
    hpLoss -= absorbed;
    if (absorbed > 0 && hero.classId === 'shield' && hasSeal(state, 'S02')) {
      hero.storedShieldDmg = Math.min(25, hero.storedShieldDmg + Math.floor(absorbed * 0.4));
    }
  }

  if (hero.hp - hpLoss <= 0 && hasSeal(state, 'S22') && !exp.emergencySaved) {
    exp.emergencySaved = true;
    hero.hp = 1;
    applyShieldToHero(state, combat, hero, 25, false);
    addLog(combat, `【应急护符】保住了 ${hero.name} 一命，并展开 25 点护盾！`, 'good');
    hpLoss = 0;
  } else {
    hero.hp = Math.max(0, hero.hp - hpLoss);
    if (hpLoss > 0) {
      pushFx(combat, 'hit', `-${hpLoss}`, attacker?.uid, hero.adventurerId);
    } else if (absorbed > 0) {
      pushFx(combat, 'shield', `挡${absorbed}`, attacker?.uid, hero.adventurerId);
    }
  }

  // 受击充能（黑行 0% 灯火时降低充能）
  if (hero.hp > 0 && (exp.torch > 0 || absorbed > 0)) {
    hero.charge = Math.min(hero.maxCharge, hero.charge + 1);
  }

  // S03 不动如门
  if (hero.hp > 0 && hero.tauntTurns > 0 && hero.classId === 'shield' && hasSeal(state, 'S03')) {
    hero.hp = Math.min(hero.maxHp, hero.hp + 5);
  }

  // Lv.5 重盾反震 & 荆棘护甲反伤
  if (hero.hp > 0 && attacker && attacker.hp > 0 && hero.lv5Choice === 'shield_reflect' && hero.shield > 0) {
    attacker.hp = Math.max(0, attacker.hp - 6);
    addLog(combat, `【重盾反震】对 ${attacker.name} 反伤 6 点。`, 'good');
    checkEnemyDeath(state, combat, attacker, hero);
  }
  if (hero.hp > 0 && attacker && attacker.hp > 0 && hero.specials.includes('thorns_5')) {
    attacker.hp = Math.max(0, attacker.hp - 5);
    pushFx(combat, 'hit', '-5刺', hero.adventurerId, attacker.uid);
    checkEnemyDeath(state, combat, attacker, hero);
  }

  if (hero.hp <= 0) {
    addLog(combat, `${hero.name} 倒地失去了意识！`, 'danger');
    sound.warn();
  }
  return hpLoss;
}

function pickHeroTarget(combat: CombatState): CombatEnemy | null {
  const alive = combat.enemies.filter((e) => e.hp > 0);
  if (alive.length === 0) return null;
  const taunter = alive.find((e) => e.tauntTurns > 0 && e.stealthTurns <= 0);
  if (taunter) return taunter;
  if (combat.focusEnemyUid) {
    const focused = alive.find((e) => e.uid === combat.focusEnemyUid && e.stealthTurns <= 0);
    if (focused) return focused;
  }
  const marked = alive.find((e) => e.markedTurns > 0 && e.stealthTurns <= 0);
  if (marked) return marked;
  const visible = alive.filter((e) => e.stealthTurns <= 0);
  const pool = visible.length > 0 ? visible : alive;
  return pool[0];
}

export function setFocusEnemy(state: GameState, enemyUid: string): GameState {
  const combat = state.expedition?.activeCombat;
  if (!combat || combat.outcome !== 'ongoing') return state;
  const target = combat.enemies.find((e) => e.uid === enemyUid && e.hp > 0);
  if (target) {
    combat.focusEnemyUid = target.uid;
    sound.tap();
  }
  return { ...state };
}

function pickEnemyTarget(combat: CombatState, pref?: string): CombatHero | null {
  const alive = combat.heroes.filter((h) => h.hp > 0);
  if (alive.length === 0) return null;
  const taunter = alive.find((h) => h.tauntTurns > 0);
  if (taunter) return taunter;
  if (pref === 'front') {
    return alive.find((h) => h.isFront) ?? alive[0];
  }
  if (pref === 'back') {
    const backs = alive.filter((h) => !h.isFront);
    if (backs.length > 0) return backs[Math.floor(Math.random() * backs.length)];
  }
  if (pref === 'lowest') {
    return [...alive].sort((a, b) => a.hp - b.hp)[0];
  }
  // Weighted: front 60%, back 20% each
  const front = alive.find((h) => h.isFront);
  const backs = alive.filter((h) => !h.isFront);
  if (front && backs.length > 0) {
    if (Math.random() < 0.6) return front;
    return backs[Math.floor(Math.random() * backs.length)];
  }
  return alive[0];
}

function finalizeCombatIfEnded(state: GameState, combat: CombatState) {
  if (combat.outcome !== 'ongoing') return;
  const exp = state.expedition!;
  const aliveEnemies = combat.enemies.filter((e) => e.hp > 0);
  const aliveHeroes = combat.heroes.filter((h) => h.hp > 0);

  if (aliveEnemies.length === 0) {
    combat.outcome = 'victory';
    sound.victory();
    // Sync HP back
    for (const h of combat.heroes) {
      exp.partyHp[h.adventurerId] = Math.max(1, h.hp); // downed heroes revive at 1 HP after win
    }

    const layer = exp.currentLayer;
    const ch = CHAPTER_MAP[exp.chapterId];
    const chScale = exp.chapterId === 'endless' ? 1.5 + exp.endlessDepth * 0.3 : ch?.scaleMult ?? 1.0;
    const relicB = getRelicBonuses(state.campaign);

    let ember = combat.isBoss || combat.isSecretBoss ? 65 : combat.isElite ? 35 : layer === 1 ? 15 : 20;
    let silver = Math.round(
      (combat.isBoss || combat.isSecretBoss ? 58 : combat.isElite ? 28 : layer === 1 ? 11 : 16) * chScale,
    );
    let iron = Math.round((combat.isBoss ? 14 : combat.isElite ? 7 : layer === 1 ? 3 : 5) * chScale);
    let wood = Math.round((combat.isBoss ? 10 : combat.isElite ? 4 : layer === 1 ? 3 : 3) * chScale);
    let crystal =
      combat.isBoss || combat.isSecretBoss
        ? (exp.contractId === 'hunger' ? 2 : 1) + (ch && ch.num >= 3 ? 1 : 0)
        : combat.isElite && (layer >= 2 || Math.random() < 0.5)
          ? 1
          : 0;
    let baseExp = Math.round((combat.isBoss || combat.isSecretBoss ? 70 : combat.isElite ? 42 : layer === 1 ? 20 : 28) * chScale);

    // Multipliers (including Hearth Rune, Weather, Team Synergy!)
    const runeB = getHearthRuneBonuses(state.hearthRunes);
    const partyAdvs = exp.partyIds
      .map((id) => state.adventurers.find((a) => a.id === id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a));
    const synSilverPct = getActiveTeamSynergies(partyAdvs).reduce((s, syn) => s + (syn.bonus.silverPct ?? 0), 0);
    let silverMult = 1.0 + relicB.silverPct + runeB.silverPct + synSilverPct;
    if (state.weather?.id === 'black_tide') silverMult += 0.15;
    if (exp.torch <= 0) silverMult += 0.25;
    else if (exp.torch < 30) silverMult += 0.2;
    if (exp.chapterId === 'ch2') silverMult += 0.25;
    if (exp.chapterId === 'ch4' && exp.spore >= 60) silverMult += 0.35;
    if (exp.chapterId === 'ch5' && exp.sundialMode === 'shadow') silverMult += 0.25;
    if (exp.contractId === 'mist') silverMult += 0.2;
    if (exp.contractId === 'hunter' && combat.isElite) silverMult += 1.0;
    if (combat.heroes.some((h) => h.specials.includes('silver_plus_15'))) silverMult += 0.15;
    if (state.residents.some((r) => r.id === 'res_qiliang')) silverMult += 0.08;

    silver = Math.round(silver * silverMult);
    const archiveBonus =
      (state.buildings.archive >= 3 ? 0.5 : state.buildings.archive === 2 ? 0.3 : state.buildings.archive === 1 ? 0.15 : 0) +
      getResidentArchiveExpBonus(state) +
      relicB.expPct;
    const totalExp = Math.round(baseExp * (1 + archiveBonus));

    // Chapter basic resource drop (Ch.2~Ch.6 & Endless)
    const chResMeta = getChapterResourceForChapterId(exp.chapterId, exp.endlessDepth);
    let chapterRes: { key: NonNullable<typeof chResMeta>['key']; amount: number } | undefined;
    if (chResMeta) {
      const amt = combat.isBoss || combat.isSecretBoss ? 12 : combat.isElite ? 6 : layer === 1 ? 2 : 4;
      exp.unbanked[chResMeta.key] = (exp.unbanked[chResMeta.key] ?? 0) + amt;
      chapterRes = { key: chResMeta.key, amount: amt };
    }

    // Boss / Secret Boss equipment drops (scale up to Obsidian & Starfire!)
    let dropEquip: EquipmentInstance | undefined;
    if (combat.isBoss || combat.isSecretBoss) {
      const targetTier =
        exp.chapterId === 'endless' || (ch && ch.num >= 6)
          ? 6
          : ch && ch.num === 5
            ? 5
            : ch && ch.num === 4
              ? 4
              : ch && ch.num === 3
                ? 3
                : 2;
      const minTier = Math.max(2, targetTier - 1);
      const pool = EQUIPMENT_LIST.filter((e) => e.shopTier >= minTier && e.shopTier <= targetTier);
      const pick = pool[Math.floor(Math.random() * pool.length)] ?? EQUIPMENT_LIST[0];
      const af = rollEquipmentAffix(combat.isBoss || Boolean(combat.isSecretBoss));
      dropEquip = {
        uid: `eq_${state.uidCounter++}`,
        itemId: pick.id,
        enhance: 0,
        locked: false,
        equippedBy: null,
        affixId: af.id,
        reforgeCount: 0,
      };
      recordCodexEquipment(state, pick.id);
    } else if (!combat.isElite && Math.random() < 0.2) {
      const maxDropTier = ch && ch.num >= 4 ? 3 : ch && ch.num >= 2 ? 2 : 1;
      const common = EQUIPMENT_LIST.filter((e) => e.shopTier <= maxDropTier);
      const pick = common[Math.floor(Math.random() * common.length)];
      const af = rollEquipmentAffix(false);
      dropEquip = {
        uid: `eq_${state.uidCounter++}`,
        itemId: pick.id,
        enhance: 0,
        locked: false,
        equippedBy: null,
        affixId: af.id,
        reforgeCount: 0,
      };
      recordCodexEquipment(state, pick.id);
    }
    syncAchievements(state);

    // Bounty progress tracking!
    recordBountyProgress(state, 'battlesWon', 1);
    if (combat.isElite) recordBountyProgress(state, 'elitesWon', 1);
    if (combat.isSecretBoss) recordBountyProgress(state, 'secretsWon', 1);
    if (exp.torch < 45) recordBountyProgress(state, 'darkWins', 1);

    // Secret Boss permanently unlocks Chapter Archive Relic!
    if (combat.isSecretBoss && ch && !state.campaign.relics.includes(ch.relic.id)) {
      state.campaign.relics.push(ch.relic.id);
      addLog(combat, `✦ 秘境遗物【${ch.relic.name}】已收入档案室（${ch.relic.desc}）！`, 'good');
    }

    exp.ember += ember;
    exp.unbanked.silver += silver;
    exp.unbanked.iron += iron;
    exp.unbanked.wood += wood;
    exp.unbanked.crystal += crystal;
    if (dropEquip) exp.unbanked.items.push(dropEquip);
    exp.expEarned += totalExp;
    exp.roomsCleared += 1;

    combat.rewardSummary = {
      ember,
      silver,
      iron,
      wood,
      crystal,
      chapterRes,
      exp: totalExp,
      dropSeal: combat.isElite || Boolean(combat.isSecretBoss),
      dropEquip,
    };
    addLog(
      combat,
      `战斗胜利！获得 ${silver} 行银、${ember} 余温、${iron} 铁料${chapterRes && chResMeta ? `、${chResMeta.icon}${chResMeta.name} +${chapterRes.amount}` : ''}。`,
      'good',
    );
  } else if (aliveHeroes.length === 0) {
    combat.outcome = 'defeat';
    sound.warn();
    addLog(combat, '全队失去战斗力，提灯在黑暗中熄灭……', 'danger');
  }
}

export function executeHeroSkillInternal(state: GameState, combat: CombatState, hero: CombatHero) {
  const exp = state.expedition!;
  const bonusAtk = getMerchantAtkBonus(state);
  const effAtk = hero.atk + bonusAtk;
  hero.charge = 0;

  if (hero.classId === 'shield') {
    sound.shield();
    const isAdv = hero.advanced;
    const baseShield = Math.floor((22 + hero.maxHp * 0.2) * (isAdv ? 1.25 : 1) * hero.skillMult);
    hero.tauntTurns = 2;
    applyShieldToHero(state, combat, hero, baseShield, true);
    if (isAdv && hero.hp < hero.maxHp * 0.5) {
      const heal = Math.floor(hero.maxHp * 0.15);
      hero.hp = Math.min(hero.maxHp, hero.hp + heal);
      addLog(combat, `【死守】${hero.name} 强撑伤躯，回复 ${heal} 生命！`, 'good');
    }
    const target = pickHeroTarget(combat);
    if (target) {
      const mult = (hasMod(state, 'M01') ? 1.1 : 0.8) * hero.skillMult;
      dealDamageToEnemy(state, combat, hero, target, effAtk * mult, false, true, isAdv ? '死守' : '抵门');
      if (target.hp > 0 && (hasMod(state, 'M01') || hero.lv5Choice === 'shield_break')) {
        target.sunderTurns = 2;
        addLog(combat, `${target.name} 陷入【破甲】2 回合！`, 'good');
      }
    }
    addLog(combat, `${hero.name} 举盾【${isAdv ? '死守' : '抵门'}】，嘲讽全体并获得 ${baseShield} 护盾！`, 'good');
  } else if (hero.classId === 'crossbow') {
    sound.hit();
    const target = pickHeroTarget(combat);
    if (target) {
      const skillName = hero.advanced ? '贯弦' : '定弦';
      const res = dealDamageToEnemy(state, combat, hero, target, effAtk * 1.5 * hero.skillMult, false, true, skillName);
      if (target.hp > 0) {
        target.markedTurns = 2;
        addLog(combat, `${target.name} 被【标记】2 回合，全队集火增伤 +25%！`, 'good');
      }
      if (res.crit && hero.lv5Choice === 'xbow_sunder' && target.hp > 0) {
        target.sunderTurns = 2;
      }
      if (res.crit && hero.advanced) {
        const other = combat.enemies.find((e) => e.hp > 0 && e.uid !== target.uid);
        if (other) {
          dealDamageToEnemy(state, combat, hero, other, res.dmg * 0.5, true, false, '贯弦溅射');
        }
      }
    }
  } else if (hero.classId === 'lantern') {
    sound.heal();
    const advDef = state.adventurers.find((a) => a.id === hero.adventurerId);
    const outBonus = hero.specials.includes('heal_out_25') ? 1.25 : 1.0;
    const isDaybreak = hero.advanced && hero.advancedId === 'daybreak_cleric';
    const isDuskWalker = hero.advanced && hero.advancedId === 'dusk_walker';
    const healMult = (1 + (advDef?.bonus.healBonus ?? 0)) * hero.skillMult * outBonus * (isDaybreak ? 1.3 : 1.0);
    const baseHeal = Math.floor((22 + effAtk * 0.8) * healMult);
    const alive = combat.heroes.filter((h) => h.hp > 0);
    const targets = hasMod(state, 'M03') || isDaybreak
      ? alive
      : [[...alive].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]].filter(Boolean);

    for (const ally of targets) {
      let amount = hasMod(state, 'M03') && !isDaybreak ? Math.floor(baseHeal * 0.65) : baseHeal;
      if (ally.specials.includes('heal_received_20')) amount = Math.floor(amount * 1.2);
      const before = ally.hp;
      ally.hp = Math.min(ally.maxHp, ally.hp + amount);
      const actual = ally.hp - before;
      if (actual > 0) pushFx(combat, 'heal', `+${actual}`, hero.adventurerId, ally.adventurerId);
      const overflow = amount - actual;
      if ((hero.lv5Choice === 'lantern_cleanse' || isDaybreak) && ally.sunderTurns > 0) {
        ally.sunderTurns = 0;
      }
      if (isDuskWalker) {
        applyShieldToHero(state, combat, ally, 14, false);
      }
      if (overflow > 0 && hasSeal(state, 'S07')) {
        applyShieldToHero(state, combat, ally, overflow, false);
        addLog(combat, `【余光续命】${ally.name} 溢出治疗转为 ${overflow} 护盾。`, 'good');
      }
    }

    let torchMsg = '';
    if ((!hero.lanternHealedTorch || isDaybreak) && !hasSeal(state, 'S16')) {
      hero.lanternHealedTorch = true;
      const gain = combat.lanternRotActive ? 3 : 6;
      exp.torch = clamp(exp.torch + gain, 0, exp.maxTorch);
      if (exp.torch > 0) exp.darkSteps = 0;
      torchMsg = `，灯火 +${gain}%`;
    }
    addLog(
      combat,
      `${hero.name} 施放【${getHeroSkillLabel(hero)}】，恢复生命${isDuskWalker ? '并展开护盾' : ''}${torchMsg}。`,
      'good',
    );

    if (hasSeal(state, 'S08')) {
      for (const en of combat.enemies) {
        if (en.hp > 0) applyBurnToEnemy(state, combat, en, 1);
      }
      addLog(combat, '【炙灯】灼伤了敌方全体（+1 层灼烧）。', 'good');
    }
  } else if (hero.classId === 'pyro') {
    sound.flame();
    let skillMult = 0.85 * hero.skillMult;
    if (hasSeal(state, 'S11')) {
      const hpCost = Math.max(1, Math.floor(hero.hp * 0.08));
      hero.hp = Math.max(1, hero.hp - hpCost);
      skillMult += 0.25;
      addLog(combat, `【借火】${hero.name} 消耗 ${hpCost} 血催动烈焰！`, 'warn');
    }
    const isBlast = hero.advanced && hero.advancedId === 'blast_archmage';
    const isAshWarlock = hero.advanced && hero.advancedId === 'ash_warlock';
    const detonateThreshold = hasMod(state, 'M04') ? 2 : 3;
    const alive = combat.enemies.filter((e) => e.hp > 0);
    for (const en of alive) {
      dealDamageToEnemy(state, combat, hero, en, effAtk * skillMult, false, true, getHeroSkillLabel(hero));
      if (en.hp > 0) {
        if (isAshWarlock) en.sunderTurns = Math.max(en.sunderTurns, 2);
        if (en.burn >= detonateThreshold) {
          const perStack = 6 + hero.burnBonus + (isBlast ? 4 : 0);
          const blast = en.burn * perStack;
          if (isAshWarlock) hero.hp = Math.min(hero.maxHp, hero.hp + en.burn * 2);
          en.burn = hasMod(state, 'M04') || isBlast ? 1 : 0;
          dealDamageToEnemy(state, combat, hero, en, blast, true, false, '灼烧引爆');
        } else {
          applyBurnToEnemy(state, combat, en, 2);
        }
      }
    }
  }

  finalizeCombatIfEnded(state, combat);
}

export function castHeroSkill(state: GameState, adventurerId: string): GameState {
  const combat = state.expedition?.activeCombat;
  if (!combat || combat.outcome !== 'ongoing') return state;
  const hero = combat.heroes.find((h) => h.adventurerId === adventurerId);
  if (!hero || hero.hp <= 0 || hero.charge < hero.maxCharge) return state;

  combat.recentFx = [];
  combat.fxTick += 1;
  executeHeroSkillInternal(state, combat, hero);
  return { ...state };
}

export function swapFrontHero(state: GameState, adventurerId: string): GameState {
  const combat = state.expedition?.activeCombat;
  if (!combat || combat.outcome !== 'ongoing') return state;
  const target = combat.heroes.find((h) => h.adventurerId === adventurerId && h.hp > 0);
  if (!target || target.isFront) return state;

  const hasWhistle = combat.heroes.some((h) => h.hp > 0 && h.specials.includes('free_swap'));
  for (const h of combat.heroes) {
    h.isFront = h.adventurerId === adventurerId;
  }
  if (hasWhistle && !combat.freeSwapUsed) {
    combat.freeSwapUsed = true;
    addLog(combat, `【铜哨】${target.name} 迅速切至前排（免费换位）。`, 'system');
  } else {
    target.charge = Math.max(0, target.charge - 1);
    addLog(combat, `${target.name} 切至前排承伤（消耗 1 充能）。`, 'system');
  }
  sound.tap();
  return { ...state };
}

export function useCombatConsumable(state: GameState, consumableId: string): GameState {
  const exp = state.expedition;
  const combat = exp?.activeCombat;
  if (!exp || !combat || combat.outcome !== 'ongoing') return state;
  const count = exp.consumables[consumableId] ?? 0;
  if (count <= 0) return state;

  exp.consumables[consumableId] = count - 1;
  if (consumableId === 'C01') {
    const alive = combat.heroes.filter((h) => h.hp > 0).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    if (alive[0]) {
      const gain = alive[0].specials.includes('heal_received_20') ? 42 : 35;
      alive[0].hp = Math.min(alive[0].maxHp, alive[0].hp + gain);
      addLog(combat, `使用【止血膏】，${alive[0].name} 恢复 ${gain} 生命。`, 'good');
      sound.heal();
    }
  } else if (consumableId === 'C02') {
    exp.torch = clamp(exp.torch + 20, 0, exp.maxTorch);
    exp.darkSteps = 0;
    addLog(combat, '使用【粗油灯芯】，灯火立即恢复 20%！', 'good');
    sound.flame();
  } else if (consumableId === 'C04') {
    for (const en of combat.enemies) {
      if (en.hp > 0) applyBurnToEnemy(state, combat, en, 2);
    }
    addLog(combat, '掷出【火油瓶】，敌方全体附加 2 层灼烧！', 'good');
    sound.flame();
  } else if (consumableId === 'C05') {
    for (const h of combat.heroes) {
      if (h.hp > 0) applyShieldToHero(state, combat, h, 24, false);
    }
    addLog(combat, '掷出【烟雾弹】，全队展开 24 点护盾！', 'good');
    sound.shield();
  } else if (consumableId === 'C07') {
    for (const h of combat.heroes) {
      if (h.hp > 0) {
        applyShieldToHero(state, combat, h, 40, false);
        h.charge = Math.min(h.maxCharge, h.charge + 1);
      }
    }
    addLog(combat, '祭出【曜石护灵符】，全队获得 40 点护盾且充能 +1！', 'good');
    sound.shield();
  }

  return { ...state };
}

function executeHeroNormalAttack(state: GameState, combat: CombatState, hero: CombatHero) {
  const target = pickHeroTarget(combat);
  if (!target) return;
  const effAtk = hero.atk + getMerchantAtkBonus(state);
  sound.hit();

  // S09 照破: lantern interrupts charging enemy
  if (hero.classId === 'lantern' && target.charging && !combat.lanternInterruptUsed && hasSeal(state, 'S09')) {
    combat.lanternInterruptUsed = true;
    target.charging = false;
    target.stunTurns = 1;
    addLog(combat, `【照破】${hero.name} 的强光打断了 ${target.name} 的蓄力！`, 'good');
    if (target.enemyId === 'EL01') {
      target.hp = Math.max(0, target.hp - 25);
      addLog(combat, '失控矿灯过载反噬，自损 25 生命！', 'good');
      checkEnemyDeath(state, combat, target, hero);
    }
  }

  const res = dealDamageToEnemy(state, combat, hero, target, effAtk, false, true, '普攻');
  if (hero.advanced && hero.advancedId === 'rapid_ranger' && target.hp > 0 && Math.random() < 0.35) {
    dealDamageToEnemy(state, combat, hero, target, effAtk * 0.65, false, false, '连矢追射');
  }
  const wasFirst = !hero.firstAttackDone;
  hero.firstAttackDone = true;

  if (hero.specials.includes('lifesteal_20') && res.dmg > 0) {
    const leach = Math.max(1, Math.floor(res.dmg * 0.2));
    hero.hp = Math.min(hero.maxHp, hero.hp + leach);
    pushFx(combat, 'heal', `+${leach}`, hero.adventurerId, hero.adventurerId);
  }

  if (target.hp > 0) {
    if (hero.specials.includes('burn_on_hit') && Math.random() < 0.4) {
      applyBurnToEnemy(state, combat, target, 1);
    }
    if (wasFirst && hero.classId === 'crossbow' && hasSeal(state, 'S06')) {
      target.sunderTurns = 2;
      addLog(combat, `【暗箭】附加 ${target.name} 2 回合【破甲】！`, 'good');
    }
    if (res.crit && hero.lv5Choice === 'xbow_sunder') {
      target.sunderTurns = 2;
    }
    if (hero.specials.includes('sunder_on_hit') && Math.random() < 0.35) {
      target.sunderTurns = 2;
      addLog(combat, `【锯齿破甲镐】撕裂了 ${target.name} 的护甲！`, 'good');
    }
    if (hasSeal(state, 'S19') && target.sunderTurns > 0) {
      applyBurnToEnemy(state, combat, target, 1);
    }
    if (hero.classId === 'pyro') {
      const adv = state.adventurers.find((a) => a.id === hero.adventurerId);
      const chance = 0.5 + (adv?.bonus.burnChance ?? 0);
      if (Math.random() < chance) {
        applyBurnToEnemy(state, combat, target, 1);
      }
    }
    // S04 回声弩
    if (res.crit && hero.classId === 'crossbow' && hasSeal(state, 'S04') && target.hp > 0) {
      dealDamageToEnemy(state, combat, hero, target, effAtk * 0.5, false, false, '回声弩');
    }
  }

  hero.charge = Math.min(hero.maxCharge, hero.charge + 1);
  if (hero.classId === 'crossbow' && target.markedTurns > 0 && hasSeal(state, 'S05')) {
    hero.charge = Math.min(hero.maxCharge, hero.charge + 1);
  }
}

function executeEnemyTurn(state: GameState, combat: CombatState, enemy: CombatEnemy) {
  const exp = state.expedition!;
  // Burn tick before enemy acts
  if (enemy.burn > 0) {
    const pyroHotCoal = combat.heroes.some((h) => h.hp > 0 && h.lv5Choice === 'pyro_hotcoal') ? 1 : 0;
    const gearBurn = Math.max(0, ...combat.heroes.filter((h) => h.hp > 0).map((h) => h.burnBonus));
    const burnDmg = enemy.burn * (4 + pyroHotCoal + gearBurn);
    enemy.burn = Math.max(0, enemy.burn - 1);
    enemy.hp = Math.max(0, enemy.hp - burnDmg);
    pushFx(combat, 'burn', `🔥-${burnDmg}`, undefined, enemy.uid);
    addLog(combat, `${enemy.name} 受到 ${burnDmg} 点灼烧`, 'good');
    checkEnemyDeath(state, combat, enemy);
    if (enemy.hp <= 0) return;
  }

  // Decay enemy status durations
  if (enemy.shieldTurns > 0) {
    enemy.shieldTurns -= 1;
    if (enemy.shieldTurns === 0) enemy.shield = 0;
  }
  if (enemy.sunderTurns > 0) enemy.sunderTurns -= 1;
  if (enemy.markedTurns > 0) enemy.markedTurns -= 1;
  if (enemy.tauntTurns > 0) enemy.tauntTurns -= 1;
  if (enemy.stealthTurns > 0) enemy.stealthTurns -= 1;
  if (enemy.stunImmuneTurns > 0) enemy.stunImmuneTurns -= 1;

  if (enemy.stunTurns > 0) {
    enemy.stunTurns -= 1;
    enemy.charging = false;
    if (enemy.isBoss) enemy.stunImmuneTurns = 2;
    addLog(combat, `${enemy.name} 处于眩晕，跳过了本回合行动！`, 'good');
    return;
  }

  const intent = enemy.intents[enemy.intentIndex % enemy.intents.length];
  enemy.intentIndex = (enemy.intentIndex + 1) % enemy.intents.length;

  let atk = enemy.atk;
  if (enemy.isBoss && exp.torch < 30) atk += 4;
  if (enemy.enragedTurns > 0) {
    atk = Math.round(atk * 1.15);
    enemy.enragedTurns -= 1;
  }

  enemy.charging = false;

  if (intent.type === 'charge' || intent.type === 'boss_charge') {
    enemy.charging = true;
    if (intent.shield) {
      enemy.shield += intent.shield;
      enemy.shieldTurns = 2;
    }
    addLog(combat, `⚠ ${enemy.name}【${intent.label}】！${intent.warning ?? '准备重击！'}`, 'warn');
  } else if (intent.type === 'shield') {
    enemy.shield += intent.shield ?? 14;
    enemy.shieldTurns = 2;
    if (intent.taunt) enemy.tauntTurns = 2;
    addLog(combat, `${enemy.name} 施展【${intent.label}】。`, 'normal');
  } else if (intent.type === 'rest') {
    addLog(combat, `${enemy.name} 剧烈喘息，本回合没有攻击。`, 'good');
  } else if (intent.type === 'stealth_torch') {
    const drain = intent.torchDrain ?? 8;
    exp.torch = clamp(exp.torch - drain, 0, exp.maxTorch);
    enemy.stealthTurns = 2;
    addLog(combat, `${enemy.name} 偷走 ${drain}% 灯火并遁入阴影！`, 'warn');
  } else if (intent.type === 'aoe' || intent.type === 'aoe_torch' || intent.type === 'heavy_aoe') {
    const mult = intent.mult ?? 0.7;
    if (intent.torchDrain) {
      exp.torch = clamp(exp.torch - intent.torchDrain, 0, exp.maxTorch);
    }
    addLog(combat, `${enemy.name} 发动群体【${intent.label}】！`, 'warn');
    for (const h of combat.heroes) {
      if (h.hp > 0) dealDamageToHero(state, combat, h, atk * mult, true, enemy);
    }
  } else if (intent.type === 'summon' || intent.type === 'boss_summon') {
    const sid = intent.summonId ?? 'E01';
    if (combat.enemies.filter((e) => e.hp > 0).length < 3) {
      const summoned = makeEnemyUnit(sid, combat.enemies.length, false, false);
      combat.enemies.push(summoned);
      addLog(combat, `${enemy.name} 召唤了 ${summoned.name}！`, 'warn');
    }
    if (intent.mult) {
      for (const h of combat.heroes) {
        if (h.hp > 0) dealDamageToHero(state, combat, h, atk * intent.mult, true, enemy);
      }
    }
  } else if (intent.type === 'sap_charge') {
    const mult = intent.mult ?? 0.7;
    for (const h of combat.heroes) {
      if (h.hp > 0) {
        h.charge = Math.max(0, h.charge - 1);
        dealDamageToHero(state, combat, h, atk * mult, true, enemy);
      }
    }
    addLog(combat, `${enemy.name} 抛掷锈网，全队充能 -1！`, 'warn');
  } else {
    // Single target attacks (attack, heavy, drain_torch, sunder, lifesteal, lantern_rot, boss_smash)
    const target = pickEnemyTarget(combat, intent.target);
    if (target) {
      const mult = intent.mult ?? 1.0;
      const hadShield = target.shield > 0;
      const isHeavy = intent.type === 'heavy' || intent.type === 'boss_smash';
      const lost = dealDamageToHero(state, combat, target, atk * mult, isHeavy, enemy);
      addLog(
        combat,
        `${enemy.name}【${intent.label}】击中 ${target.name}（实损 ${lost} 血）。`,
        isHeavy ? 'danger' : 'normal',
      );
      if (intent.torchDrain) {
        exp.torch = clamp(exp.torch - intent.torchDrain, 0, exp.maxTorch);
      }
      if (intent.type === 'sunder' || (intent.type === 'boss_smash' && !(target.tauntTurns > 0 && hadShield))) {
        target.sunderTurns = 2;
        addLog(combat, `${target.name} 陷入【破甲】2 回合！`, 'warn');
      }
      if (intent.type === 'lifesteal' && lost > 0) {
        enemy.hp = Math.min(enemy.maxHp, enemy.hp + Math.ceil(lost * 0.5));
      }
      if (intent.type === 'lantern_rot') {
        enemy.lanternRotApplied = true;
        combat.lanternRotActive = true;
        addLog(combat, '队伍陷入【灯蚀】：灯火恢复减半，每回合额外流逝 2%！', 'warn');
      }
    }
  }
}

export function advanceCombatRound(state: GameState, autoCastSkills = false): GameState {
  const exp = state.expedition;
  const combat = exp?.activeCombat;
  if (!exp || !combat || combat.outcome !== 'ongoing') return state;

  combat.recentFx = [];
  combat.fxTick += 1;

  type Actor = { kind: 'hero'; id: string; spd: number } | { kind: 'enemy'; id: string; spd: number };
  const actors: Actor[] = [];

  for (const h of combat.heroes) {
    if (h.hp <= 0) continue;
    let spd = h.spd;
    if (hasSeal(state, 'S17') && combat.round <= 2) spd += 3;
    actors.push({ kind: 'hero', id: h.adventurerId, spd });
  }
  for (const e of combat.enemies) {
    if (e.hp <= 0) continue;
    let spd = e.spd;
    if (combat.round === 1 && exp.torch < 30) spd += 2;
    if (e.enragedTurns > 0) spd += 2;
    actors.push({ kind: 'enemy', id: e.uid, spd });
  }

  actors.sort((a, b) => {
    if (b.spd !== a.spd) return b.spd - a.spd;
    if (a.kind !== b.kind) return a.kind === 'hero' ? -1 : 1;
    return 0;
  });

  for (const actor of actors) {
    if (combat.outcome !== 'ongoing') break;
    if (actor.kind === 'hero') {
      const hero = combat.heroes.find((h) => h.adventurerId === actor.id);
      if (!hero || hero.hp <= 0) continue;
      if (hero.shieldTurns > 0) {
        hero.shieldTurns -= 1;
        if (hero.shieldTurns === 0) hero.shield = 0;
      }
      if (hero.tauntTurns > 0) hero.tauntTurns -= 1;
      if (hero.sunderTurns > 0) hero.sunderTurns -= 1;

      if (autoCastSkills && hero.charge >= hero.maxCharge) {
        executeHeroSkillInternal(state, combat, hero);
      } else {
        executeHeroNormalAttack(state, combat, hero);
      }
      finalizeCombatIfEnded(state, combat);
    } else {
      const enemy = combat.enemies.find((e) => e.uid === actor.id);
      if (!enemy || enemy.hp <= 0) continue;
      executeEnemyTurn(state, combat, enemy);
      finalizeCombatIfEnded(state, combat);
    }
  }

  // End-of-round triggers
  if (combat.outcome === 'ongoing') {
    if (exp.torch >= 50 && combat.heroes.some((h) => h.hp > 0 && h.classId === 'lantern')) {
      for (const h of combat.heroes) {
        if (h.hp > 0) h.hp = Math.min(h.maxHp, h.hp + 2);
      }
    }
    if (hasSeal(state, 'S18')) {
      for (const h of combat.heroes) {
        if (h.hp > 0 && h.hp / h.maxHp < 0.4) {
          h.hp = Math.min(h.maxHp, h.hp + 4);
        }
      }
    }
    const anyBurning = combat.enemies.some((e) => e.hp > 0 && e.burn > 0);
    if (anyBurning) {
      for (const h of combat.heroes) {
        if (h.hp > 0 && h.lv5Choice === 'pyro_stoke' && h.pyroStokeCount < 2) {
          h.pyroStokeCount += 1;
          h.charge = Math.min(h.maxCharge, h.charge + 1);
        }
      }
    }
    if (combat.lanternRotActive) {
      exp.torch = clamp(exp.torch - 2, 0, exp.maxTorch);
    }
    if (exp.torch < 20 && hasSeal(state, 'S24') && !exp.desperateTriggered) {
      exp.desperateTriggered = true;
      for (const h of combat.heroes) {
        if (h.hp > 0) {
          h.charge = h.maxCharge;
          h.hp = Math.min(h.maxHp, h.hp + Math.floor(h.maxHp * 0.2));
        }
      }
      addLog(combat, '【绝境挑灯】灯火危殆，全队瞬间满充能并回复 20% 生命！', 'good');
      sound.flame();
    }
    // Ch.6 Mycelium Pact Echo: steady healing every round!
    if (exp.chapterId === 'ch6' && state.campaign.decisions.ch4_decision === 'ch4_pact') {
      for (const h of combat.heroes) {
        if (h.hp > 0) h.hp = Math.min(h.maxHp, h.hp + 6);
      }
    }
    combat.round += 1;
  }

  return { ...state };
}

export function getHeroSkillLabel(hero: CombatHero): string {
  const cls = CLASSES[hero.classId];
  if (hero.advanced) {
    if (hero.classId === 'shield') return hero.advancedId === 'thorn_bulwark' ? '铁棘' : '死守';
    if (hero.classId === 'crossbow') return hero.advancedId === 'rapid_ranger' ? '连矢' : '贯弦';
    if (hero.classId === 'lantern') return hero.advancedId === 'dusk_walker' ? '暗火' : '司昼';
    if (hero.classId === 'pyro') return hero.advancedId === 'ash_warlock' ? '灰烬' : '爆炎';
  }
  return cls.skill.name;
}
