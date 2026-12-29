import {
  BOARD_ISLANDS,
  BOARD_LANDMARKS,
  BOARD_TILES,
  GRAVEYARD_TILE_ID,
  getTile,
} from "./board-map.js";

export const BEJR_CONFIG = {
  minSpawnDistance: 25,
  maxSpawnAttempts: 30,
  minSpawnRound: 3,
  maxSpawnRound: 6,
  minRoll: 2,
  maxRoll: 5,
  stepUnit: 3.2,      // roll 2..5 -> 6.4..16.0 jednotek pohybu za kolo
  attackRange: 2.5,   // dosah zásahu palicí
  stopOffset: 1.65,   // zastaví těsně před cílem kvůli švihu
  damage: 14,         // HP při úderu
  runSpeed: 5.2,      // pomalejší, těžkopádnější běh po terénu (jednotek/s)
  gridCell: 1.5,
};

const WALKABLE_ISLANDS = BOARD_ISLANDS.filter((isl) => isl.id !== "grave");

// Překážky včetně sopky/lávového příkopu, jezírka, dominant a ostrova Hřbitova
const OBSTACLES = [
  { id: "moat",     x: BOARD_LANDMARKS.moat.x,     z: BOARD_LANDMARKS.moat.z,     r: BOARD_LANDMARKS.moat.radius + 0.65 },
  { id: "lagoon",   x: BOARD_LANDMARKS.lagoon.x,   z: BOARD_LANDMARKS.lagoon.z,   r: BOARD_LANDMARKS.lagoon.radius + 0.7 },
  { id: "tavern",   x: BOARD_LANDMARKS.tavern.x,   z: BOARD_LANDMARKS.tavern.z,   r: BOARD_LANDMARKS.tavern.radius + 0.75 },
  { id: "fortress", x: BOARD_LANDMARKS.fortress.x, z: BOARD_LANDMARKS.fortress.z, r: BOARD_LANDMARKS.fortress.radius + 0.85 },
  { id: "pyramid",  x: BOARD_LANDMARKS.pyramid.x,  z: BOARD_LANDMARKS.pyramid.z,  r: BOARD_LANDMARKS.pyramid.radius + 0.85 },
  { id: "grave",    x: 23.2,                       z: -18.0,                      r: 6.2 },
];

const ALL_SEGMENTS = [];
const BRIDGE_SEGMENTS = [];
const NON_GRAVE_TILES = BOARD_TILES.filter((t) => t.id !== GRAVEYARD_TILE_ID);

for (const t of NON_GRAVE_TILES) {
  for (const nid of t.next || []) {
    if (nid === GRAVEYARD_TILE_ID) continue;
    const nt = getTile(nid);
    const seg = { a: t, b: nt, isBridge: Boolean(t.isBridge || nt.isBridge) };
    ALL_SEGMENTS.push(seg);
    if (seg.isBridge) BRIDGE_SEGMENTS.push(seg);
  }
}

function projectPointToSeg2D(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const l2 = vx * vx + vz * vz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2)) : 0;
  const cx = ax + t * vx;
  const cz = az + t * vz;
  return { t, dist: Math.hypot(px - cx, pz - cz), cx, cz };
}

export function isInsideWalkableIsland(x, z, margin = 0.9) {
  for (const isl of WALKABLE_ISLANDS) {
    const rx = isl.rx * margin;
    const rz = isl.rz * margin;
    const nx = (x - isl.x) / rx;
    const nz = (z - isl.z) / rz;
    if (nx * nx + nz * nz <= 1) return true;
  }
  return false;
}

export function isOnBridgeCorridor(x, z, halfWidth = 1.75) {
  for (const seg of ALL_SEGMENTS) {
    const pr = projectPointToSeg2D(x, z, seg.a.x, seg.a.z, seg.b.x, seg.b.z);
    if (pr.dist <= halfWidth) return true;
  }
  return false;
}

export function isBlockedByObstacle(x, z) {
  for (const ob of OBSTACLES) {
    if (Math.hypot(x - ob.x, z - ob.z) < ob.r) return true;
  }
  return false;
}

export function isWalkable(x, z) {
  if (isBlockedByObstacle(x, z)) return false;
  return isInsideWalkableIsland(x, z, 0.9) || isOnBridgeCorridor(x, z, 1.75);
}

export function getTerrainHeight(x, z) {
  let baseY = null;
  for (const isl of WALKABLE_ISLANDS) {
    const rx = isl.rx * 0.98;
    const rz = isl.rz * 0.98;
    const nx = (x - isl.x) / rx;
    const nz = (z - isl.z) / rz;
    if (nx * nx + nz * nz <= 1) {
      if (baseY === null || isl.topY > baseY) baseY = isl.topY;
    }
  }

  let bestBridgeY = null;
  for (const seg of BRIDGE_SEGMENTS) {
    const pr = projectPointToSeg2D(x, z, seg.a.x, seg.a.z, seg.b.x, seg.b.z);
    if (pr.dist <= 1.85) {
      const by = seg.a.y + (seg.b.y - seg.a.y) * pr.t;
      if (bestBridgeY === null || by > bestBridgeY) bestBridgeY = by;
    }
  }
  if (bestBridgeY !== null) {
    baseY = baseY === null ? bestBridgeY : Math.max(baseY, bestBridgeY);
  }

  // Plynulé stoupání na 3D vyvýšená políčka cesty, aby se boty nezabořovaly
  let h = baseY ?? 0.16;
  for (const tile of NON_GRAVE_TILES) {
    const d = Math.hypot(x - tile.x, z - tile.z);
    if (d <= 1.55) {
      const factor = d <= 1.15 ? 1 : 1 - (d - 1.15) / 0.4;
      const blended = h + (tile.y - h) * factor;
      if (blended > h) h = blended;
    }
  }
  return h;
}

function minDistToPlayers(x, z, playerPositions) {
  if (!playerPositions || playerPositions.length === 0) return Infinity;
  let best = Infinity;
  for (const p of playerPositions) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < best) best = d;
  }
  return best;
}

function isClearOfTiles(x, z, minClear = 2.2) {
  for (const t of NON_GRAVE_TILES) {
    if (Math.hypot(x - t.x, z - t.z) < minClear) return false;
  }
  return true;
}

// ===== 2D NavMesh mřížka (líně inicializovaná) =====
const GRID_MIN_X = -48;
const GRID_MAX_X = 52;
const GRID_MIN_Z = -42;
const GRID_MAX_Z = 46;
const CELL = BEJR_CONFIG.gridCell;
const COLS = Math.floor((GRID_MAX_X - GRID_MIN_X) / CELL) + 1;
const ROWS = Math.floor((GRID_MAX_Z - GRID_MIN_Z) / CELL) + 1;

let _walkGrid = null;
let _walkableCells = null;

function ensureGrid() {
  if (_walkGrid) return;
  _walkGrid = new Uint8Array(COLS * ROWS);
  _walkableCells = [];
  for (let gz = 0; gz < ROWS; gz++) {
    const wz = GRID_MIN_Z + gz * CELL;
    for (let gx = 0; gx < COLS; gx++) {
      const wx = GRID_MIN_X + gx * CELL;
      if (isWalkable(wx, wz)) {
        _walkGrid[gz * COLS + gx] = 1;
        _walkableCells.push({ gx, gz, x: wx, z: wz });
      }
    }
  }
}

function worldToGrid(x, z) {
  const gx = Math.max(0, Math.min(COLS - 1, Math.round((x - GRID_MIN_X) / CELL)));
  const gz = Math.max(0, Math.min(ROWS - 1, Math.round((z - GRID_MIN_Z) / CELL)));
  return { gx, gz };
}

function gridToWorld(gx, gz) {
  return { x: GRID_MIN_X + gx * CELL, z: GRID_MIN_Z + gz * CELL };
}

function snapToWalkableCell(gx, gz) {
  ensureGrid();
  if (_walkGrid[gz * COLS + gx]) return { gx, gz };
  let best = null;
  let bestD2 = Infinity;
  const maxR = 14;
  for (let r = 1; r <= maxR; r++) {
    let foundAny = false;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx < 0 || nx >= COLS || nz < 0 || nz >= ROWS) continue;
        if (_walkGrid[nz * COLS + nx]) {
          foundAny = true;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = { gx: nx, gz: nz };
          }
        }
      }
    }
    if (foundAny) return best;
  }
  // Nouzový scan po celé mřížce
  for (const c of _walkableCells) {
    const d2 = (c.gx - gx) ** 2 + (c.gz - gz) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = { gx: c.gx, gz: c.gz };
    }
  }
  return best || { gx: 0, gz: 0 };
}

export function pickBejrSpawn(playerPositions = [], opts = {}) {
  const minDist = opts.minSpawnDistance ?? BEJR_CONFIG.minSpawnDistance;
  const maxAttempts = opts.maxSpawnAttempts ?? BEJR_CONFIG.maxSpawnAttempts;

  const areas = WALKABLE_ISLANDS.map((isl) => Math.PI * isl.rx * isl.rz);
  const totalArea = areas.reduce((s, a) => s + a, 0);

  const sampleIslandPoint = (margin, requireTileClear) => {
    for (let t = 0; t < 24; t++) {
      let r = Math.random() * totalArea;
      let isl = WALKABLE_ISLANDS[0];
      for (let i = 0; i < WALKABLE_ISLANDS.length; i++) {
        r -= areas[i];
        if (r <= 0) {
          isl = WALKABLE_ISLANDS[i];
          break;
        }
      }
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random());
      const x = isl.x + Math.cos(ang) * isl.rx * margin * rad;
      const z = isl.z + Math.sin(ang) * isl.rz * margin * rad;
      if (!isBlockedByObstacle(x, z) && isInsideWalkableIsland(x, z, margin)) {
        if (!requireTileClear || isClearOfTiles(x, z, 2.2)) {
          return { x, z };
        }
      }
    }
    return null;
  };

  let best = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const pt = sampleIslandPoint(0.84, true) || sampleIslandPoint(0.88, false);
    if (!pt) continue;
    const nearest = minDistToPlayers(pt.x, pt.z, playerPositions);
    const cand = {
      x: pt.x,
      y: getTerrainHeight(pt.x, pt.z),
      z: pt.z,
      minPlayerDist: nearest,
    };
    if (nearest >= minDist) return cand;
    if (!best || nearest > best.minPlayerDist) best = cand;
  }

  if (best) return best;

  // Deterministický fallback přes průchozí buňky mřížky
  ensureGrid();
  for (const c of _walkableCells) {
    if (!isInsideWalkableIsland(c.x, c.z, 0.86) || isBlockedByObstacle(c.x, c.z)) continue;
    const nearest = minDistToPlayers(c.x, c.z, playerPositions);
    if (!best || nearest > best.minPlayerDist) {
      best = { x: c.x, y: getTerrainHeight(c.x, c.z), z: c.z, minPlayerDist: nearest };
    }
  }
  return best || { x: -34.0, y: getTerrainHeight(-34.0, 22.0), z: 22.0, minPlayerDist: 0 };
}

export function isSegmentWalkable(ax, az, bx, bz, step = 0.5) {
  const dist = Math.hypot(bx - ax, bz - az);
  if (dist < 0.01) return isWalkable(ax, az);
  const steps = Math.max(1, Math.ceil(dist / step));
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    if (!isWalkable(ax + (bx - ax) * k, az + (bz - az) * k)) return false;
  }
  return true;
}

const DIRS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

export function findBejrPath(startX, startZ, goalX, goalZ) {
  ensureGrid();
  const sRaw = worldToGrid(startX, startZ);
  const gRaw = worldToGrid(goalX, goalZ);
  const sCell = snapToWalkableCell(sRaw.gx, sRaw.gz);
  const gCell = snapToWalkableCell(gRaw.gx, gRaw.gz);

  const total = COLS * ROWS;
  const gScore = new Float32Array(total);
  gScore.fill(Infinity);
  const fScore = new Float32Array(total);
  fScore.fill(Infinity);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  const startIdx = sCell.gz * COLS + sCell.gx;
  const goalIdx = gCell.gz * COLS + gCell.gx;
  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(gCell.gx - sCell.gx, gCell.gz - sCell.gz);

  const open = [startIdx];
  inOpen[startIdx] = 1;
  let found = false;

  while (open.length > 0) {
    let bestPos = 0;
    let cur = open[0];
    let bestF = fScore[cur];
    for (let i = 1; i < open.length; i++) {
      const idx = open[i];
      if (fScore[idx] < bestF) {
        bestF = fScore[idx];
        cur = idx;
        bestPos = i;
      }
    }
    if (cur === goalIdx) {
      found = true;
      break;
    }
    open.splice(bestPos, 1);
    inOpen[cur] = 0;
    closed[cur] = 1;

    const cx = cur % COLS;
    const cz = (cur - cx) / COLS;

    for (const [dx, dz, cost] of DIRS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= COLS || nz < 0 || nz >= ROWS) continue;
      const nIdx = nz * COLS + nx;
      if (closed[nIdx] || !_walkGrid[nIdx]) continue;
      // U diagonál kontrolujeme oba sousedy, aby Bejr neřízl rohy vody ani sopky
      if (dx !== 0 && dz !== 0) {
        if (!_walkGrid[cz * COLS + nx] || !_walkGrid[nz * COLS + cx]) continue;
      }
      const tentative = gScore[cur] + cost;
      if (tentative < gScore[nIdx]) {
        cameFrom[nIdx] = cur;
        gScore[nIdx] = tentative;
        fScore[nIdx] = tentative + Math.hypot(gCell.gx - nx, gCell.gz - nz);
        if (!inOpen[nIdx]) {
          open.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  const rawPts = [];
  if (isWalkable(startX, startZ)) {
    rawPts.push({ x: startX, z: startZ });
  } else {
    rawPts.push(gridToWorld(sCell.gx, sCell.gz));
  }

  if (found) {
    const rev = [];
    let cur = goalIdx;
    while (cur !== -1) {
      const gx = cur % COLS;
      const gz = (cur - gx) / COLS;
      rev.push(gridToWorld(gx, gz));
      cur = cameFrom[cur];
    }
    rev.reverse();
    for (let i = 1; i < rev.length - 1; i++) rawPts.push(rev[i]);
  }

  if (isWalkable(goalX, goalZ)) {
    rawPts.push({ x: goalX, z: goalZ });
  } else {
    rawPts.push(gridToWorld(gCell.gx, gCell.gz));
  }

  // String-pulling vyhlazení cesty přes přímou viditelnost na průchozím terénu
  const smooth = [rawPts[0]];
  let i = 0;
  while (i < rawPts.length - 1) {
    let farthest = i + 1;
    for (let j = rawPts.length - 1; j > i + 1; j--) {
      if (isSegmentWalkable(rawPts[i].x, rawPts[i].z, rawPts[j].x, rawPts[j].z, 0.5)) {
        farthest = j;
        break;
      }
    }
    smooth.push(rawPts[farthest]);
    i = farthest;
  }

  return smooth.map((p) => ({
    x: p.x,
    y: getTerrainHeight(p.x, p.z),
    z: p.z,
  }));
}

export function trimPathForBejrTurn(
  waypoints,
  maxDist,
  targetX,
  targetZ,
  attackRange = BEJR_CONFIG.attackRange,
  stopOffset = BEJR_CONFIG.stopOffset
) {
  if (!waypoints || waypoints.length === 0) {
    return {
      path: [],
      totalDist: 0,
      caught: false,
      endX: 0,
      endY: 0.16,
      endZ: 0,
      endYaw: 0,
    };
  }

  const start = waypoints[0];
  const initDistToTarget = Math.hypot(start.x - targetX, start.z - targetZ);
  if (initDistToTarget <= attackRange) {
    return {
      path: [{ x: start.x, y: getTerrainHeight(start.x, start.z), z: start.z }],
      totalDist: 0,
      caught: true,
      endX: start.x,
      endY: getTerrainHeight(start.x, start.z),
      endZ: start.z,
      endYaw: Math.atan2(targetX - start.x, targetZ - start.z),
    };
  }

  const out = [{ x: start.x, y: getTerrainHeight(start.x, start.z), z: start.z }];
  let traveled = 0;
  let caught = false;
  let prev = out[0];
  let endYaw = Math.atan2(targetX - start.x, targetZ - start.z);
  const sampleStep = 0.25;

  outer: for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1];
    const b = waypoints[i];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (segLen < 0.001) continue;
    const steps = Math.max(1, Math.ceil(segLen / sampleStep));
    for (let s = 1; s <= steps; s++) {
      const k = s / steps;
      const px = a.x + (b.x - a.x) * k;
      const pz = a.z + (b.z - a.z) * k;
      const ds = Math.hypot(px - prev.x, pz - prev.z);

      if (traveled + ds > maxDist) {
        const remain = Math.max(0, maxDist - traveled);
        const ratio = ds > 0 ? remain / ds : 0;
        const fx = prev.x + (px - prev.x) * ratio;
        const fz = prev.z + (pz - prev.z) * ratio;
        const fy = getTerrainHeight(fx, fz);
        if (Math.hypot(fx - out[out.length - 1].x, fz - out[out.length - 1].z) > 0.01) {
          endYaw = Math.atan2(fx - prev.x, fz - prev.z);
          out.push({ x: fx, y: fy, z: fz });
        }
        traveled = maxDist;
        if (Math.hypot(fx - targetX, fz - targetZ) <= attackRange) {
          caught = true;
        }
        break outer;
      }

      traveled += ds;
      const dTarget = Math.hypot(px - targetX, pz - targetZ);
      if (dTarget <= attackRange) {
        // Zastavit čistě ve vzdálenosti stopOffset před cílem (nebo v aktuálním bodě, pokud jsme už blíž)
        let stopX = px;
        let stopZ = pz;
        if (dTarget > stopOffset) {
          const dx = targetX - px;
          const dz = targetZ - pz;
          const moveCloser = Math.min(dTarget - stopOffset, Math.max(0, maxDist - traveled));
          const candX = px + (dx / dTarget) * moveCloser;
          const candZ = pz + (dz / dTarget) * moveCloser;
          if (isWalkable(candX, candZ)) {
            stopX = candX;
            stopZ = candZ;
            traveled += moveCloser;
          }
        }
        const stopY = getTerrainHeight(stopX, stopZ);
        if (Math.hypot(stopX - out[out.length - 1].x, stopZ - out[out.length - 1].z) > 0.01) {
          out.push({ x: stopX, y: stopY, z: stopZ });
        }
        endYaw = Math.atan2(targetX - stopX, targetZ - stopZ);
        caught = true;
        break outer;
      }

      endYaw = Math.atan2(px - prev.x, pz - prev.z);
      prev = { x: px, y: getTerrainHeight(px, pz), z: pz };
      if (s === steps) {
        out.push(prev);
      }
    }
  }

  const last = out[out.length - 1];
  return {
    path: out,
    totalDist: traveled,
    caught,
    endX: last.x,
    endY: last.y,
    endZ: last.z,
    endYaw,
  };
}
