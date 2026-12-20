import { CHAPTER_MAP, ELITE_ENEMIES, NORMAL_ENEMIES } from './data';
import type { DungeonFloor, DungeonTile, TileKind } from './types';

export const DUNGEON_W = 7;
export const DUNGEON_H = 7;

export function tileIdx(x: number, y: number, w = DUNGEON_W): number {
  return y * w + x;
}

export function getTile(floor: DungeonFloor, x: number, y: number): DungeonTile | undefined {
  if (x < 0 || y < 0 || x >= floor.width || y >= floor.height) return undefined;
  return floor.tiles[tileIdx(x, y, floor.width)];
}

export function getVisionRadius(torch: number, wellheadLv = 1, sundialMode?: 'light' | 'shadow'): number {
  const bonus = (wellheadLv >= 3 ? 0.35 : 0) + (sundialMode === 'light' ? 0.45 : 0);
  if (torch >= 65) return 2.55 + bonus;
  if (torch >= 30) return 1.85 + bonus;
  if (torch > 0) return 1.25;
  return 1.05;
}

export function distToPlayer(floor: DungeonFloor, x: number, y: number): number {
  return Math.hypot(x - floor.playerX, y - floor.playerY);
}

export function revealAroundPlayer(
  floor: DungeonFloor,
  torch: number,
  wellheadLv = 1,
  sundialMode?: 'light' | 'shadow',
): void {
  const r = getVisionRadius(torch, wellheadLv, sundialMode);
  for (const t of floor.tiles) {
    if (distToPlayer(floor, t.x, t.y) <= r) {
      t.explored = true;
    }
  }
}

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

function pickEnemyGroup(chapterId: string, layer: 1 | 2 | 3, isElite: boolean): string[] {
  const ch = CHAPTER_MAP[chapterId];
  if (isElite) {
    if (ch && ch.elitePool.length > 0) {
      const pick = pickRandom(ch.elitePool);
      return [pick];
    }
    const elites = ELITE_ENEMIES.filter((e) => e.layers?.includes(layer));
    const elite = pickRandom(elites.length > 0 ? elites : ELITE_ENEMIES);
    return [elite.id];
  }
  const pool =
    ch && ch.normalPool.length > 0
      ? ch.normalPool
      : NORMAL_ENEMIES.filter((e) => e.layers?.includes(layer)).map((e) => e.id);
  const count = layer === 1 ? 2 : Math.random() < 0.55 ? 2 : 3;
  const res: string[] = [];
  for (let i = 0; i < count; i++) res.push(pickRandom(pool));
  return res;
}

function isReachable(tiles: DungeonTile[], sx: number, sy: number, tx: number, ty: number): boolean {
  const visited = new Set<number>();
  const q: [number, number][] = [[sx, sy]];
  visited.add(tileIdx(sx, sy));
  while (q.length > 0) {
    const [x, y] = q.shift()!;
    if (x === tx && y === ty) return true;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= DUNGEON_W || ny >= DUNGEON_H) continue;
      const idx = tileIdx(nx, ny);
      if (visited.has(idx) || tiles[idx].kind === 'wall') continue;
      visited.add(idx);
      q.push([nx, ny]);
    }
  }
  return false;
}

function countConnectedFloor(tiles: DungeonTile[], sx: number, sy: number): Set<number> {
  const visited = new Set<number>();
  const q: [number, number][] = [[sx, sy]];
  visited.add(tileIdx(sx, sy));
  while (q.length > 0) {
    const [x, y] = q.shift()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= DUNGEON_W || ny >= DUNGEON_H) continue;
      const idx = tileIdx(nx, ny);
      if (visited.has(idx) || tiles[idx].kind === 'wall') continue;
      visited.add(idx);
      q.push([nx, ny]);
    }
  }
  return visited;
}

export function generateDungeonFloor(
  layer: 1 | 2 | 3,
  contractId: string | null,
  torch: number,
  wellheadLv = 1,
  chapterId = 'ch1',
  hasKeyItem = true,
  sundialMode?: 'light' | 'shadow',
): DungeonFloor {
  const ch = CHAPTER_MAP[chapterId];
  const sx = 3;
  const sy = DUNGEON_H - 1;
  const ex = 1 + Math.floor(Math.random() * (DUNGEON_W - 2));
  const ey = 0;

  const tiles: DungeonTile[] = [];
  for (let y = 0; y < DUNGEON_H; y++) {
    for (let x = 0; x < DUNGEON_W; x++) {
      tiles.push({
        x,
        y,
        kind: 'floor',
        explored: false,
        cleared: false,
      });
    }
  }

  const wallCandidates = shuffle(
    tiles.filter(
      (t) =>
        !(t.x === sx && t.y === sy) &&
        !(t.x === ex && t.y === ey) &&
        Math.abs(t.x - sx) + Math.abs(t.y - sy) > 1 &&
        Math.abs(t.x - ex) + Math.abs(t.y - ey) > 1,
    ),
  );

  let wallCount = 0;
  for (const cand of wallCandidates) {
    if (wallCount >= 12) break;
    cand.kind = 'wall';
    const connected = countConnectedFloor(tiles, sx, sy);
    const totalFloors = tiles.filter((t) => t.kind !== 'wall').length;
    if (connected.size === totalFloors && isReachable(tiles, sx, sy, ex, ey)) {
      wallCount++;
    } else {
      cand.kind = 'floor';
    }
  }

  tiles[tileIdx(sx, sy)].kind = 'entrance';
  tiles[tileIdx(sx, sy)].cleared = true;

  if (layer === 3) {
    tiles[tileIdx(ex, ey)].kind = 'boss';
    const endlessBosses = ['B01', 'B02', 'B03', 'B04', 'B05', 'B06'];
    tiles[tileIdx(ex, ey)].enemyIds = [ch ? ch.bossId : pickRandom(endlessBosses)];
  } else {
    tiles[tileIdx(ex, ey)].kind = 'stairs';
  }

  const openPool = shuffle(
    tiles.filter(
      (t) =>
        t.kind === 'floor' &&
        Math.abs(t.x - sx) + Math.abs(t.y - sy) > 1,
    ),
  );

  const place = (kind: TileKind, count: number, customEnemyIds?: string[], preferNearExit = false) => {
    for (let i = 0; i < count; i++) {
      if (openPool.length === 0) break;
      let pickIdx = 0;
      if (preferNearExit) {
        let bestDist = 999;
        for (let k = 0; k < openPool.length; k++) {
          const d = Math.abs(openPool[k].x - ex) + Math.abs(openPool[k].y - ey);
          if (d >= 1 && d < bestDist) {
            bestDist = d;
            pickIdx = k;
          }
        }
      }
      const [tile] = openPool.splice(pickIdx, 1);
      tile.kind = kind;
      if (customEnemyIds) {
        tile.enemyIds = customEnemyIds;
      } else if (kind === 'enemy') {
        tile.enemyIds = pickEnemyGroup(chapterId, layer, false);
      } else if (kind === 'elite') {
        tile.enemyIds = pickEnemyGroup(chapterId, layer, true);
      }
    }
  };

  if (layer === 1) {
    if (!hasKeyItem && ch) {
      place('key', 1);
    }
    place('brazier', 1);
    place('event', 2);
    place('elite', 1);
    place('enemy', 3);
    place('chest', 2);
    place('mine', 2);
    place('oil', 2);
    place('trap', 1);
  } else if (layer === 2) {
    place('brazier', 1);
    place('caravan', 1);
    place('camp', 1);
    place('event', 1);
    place('shrine', 1);
    // Chapter Mid-Boss + Optional Secret Boss Portal!
    if (ch) {
      place('elite', 1, [ch.midBossId], true);
      place('secret', 1, [ch.secretBossId]);
    } else {
      place('elite', 1);
      place('secret', 1, [pickRandom(['SB01', 'SB02', 'SB03', 'SB04', 'SB05'])]);
    }
    if (contractId === 'hunter') place('elite', 1);
    place('enemy', 3);
    place('chest', 2);
    place('mine', 1);
    place('oil', 2);
    place('trap', 2);
  } else {
    place('brazier', 1, undefined, true);
    place('camp', 1);
    place('event', 1);
    place('shrine', 1);
    place('elite', 1);
    place('enemy', 2);
    place('chest', 2);
    place('mine', 1);
    place('oil', 2);
    place('trap', 2);
  }

  const floor: DungeonFloor = {
    layer,
    width: DUNGEON_W,
    height: DUNGEON_H,
    tiles,
    playerX: sx,
    playerY: sy,
    exitX: ex,
    exitY: ey,
  };

  revealAroundPlayer(floor, torch, wellheadLv, sundialMode);
  return floor;
}
