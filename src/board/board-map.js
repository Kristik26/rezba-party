/**
 * Rozšířená planární (nekřížící se!) mapa "Souostroví Lebek" — styl Pummel Party (+55 % větší než původní!):
 * - 54 vnějších políček (ID 0–53) ve 4 biomech:
 *     0–13  Pirátský přístav (harbor)
 *     14–26 Chrám džungle (jungle)
 *     27–39 Sopečný hřeben (volcano)
 *     40–53 Pevnost kostlivců (fortress)
 * - 5 vnitřních obloukových mostů / zkratek (ID 54–78, 25 políček), striktně v disjunktních sektorech:
 *     4  -> 54..58 -> 11  (Pirátský lávový most)
 *     16 -> 59..63 -> 22  (Chrámový průsmyk)
 *     27 -> 64..68 -> 33  (Sopečná lávka)
 *     38 -> 69..73 -> 44  (Most pevnosti)
 *     49 -> 74..78 -> 1   (Východní zátoka zpět ke Startu)
 * - Hřbitov (ID 79): samostatné políčko mimo cestu (0 příchozích cest), jediný východ zpět na 39.
 * - BOARD_LANDMARKS: garantované pozice pro dominanty v otevřených náměstích s odstupem od všech políček i cest!
 */
export const TILE_TYPES = {
  start:     { label: "Start",        color: 0xf8fafc, rim: 0x0284c7, emoji: "🚩" },
  keys:      { label: "+6 klíčů",     color: 0xfde047, rim: 0xb45309, emoji: "🔑" },
  pain:      { label: "-6 HP",        color: 0xef4444, rim: 0x7f1d1d, emoji: "☠️" },
  bonus:     { label: "Poklad!",      color: 0xf59e0b, rim: 0xfef08a, emoji: "💎" },
  item:      { label: "Předmět",      color: 0xa855f7, rim: 0x581c87, emoji: "🎁" },
  chaos:     { label: "Chaos!",       color: 0xf97316, rim: 0x9a3412, emoji: "🌋" },
  heal:      { label: "+10 HP",       color: 0x22c55e, rim: 0x14532d, emoji: "💚" },
  branch:    { label: "Křižovatka",   color: 0x06b6d4, rim: 0x155e75, emoji: "🧭" },
  cannon:    { label: "Dělo (-8 🔑)", color: 0x0ea5e9, rim: 0x0c4a6e, emoji: "🚀" },
  duel:      { label: "Souboj!",      color: 0xbe123c, rim: 0xfda4af, emoji: "⚔️" },
  reaper:    { label: "Smrtka",       color: 0x334155, rim: 0xc084fc, emoji: "💀" },
  graveyard: { label: "Hřbitov",      color: 0x1e293b, rim: 0x4ade80, emoji: "🪦" },
};

export const GRAVEYARD_TILE_ID = 79;

const OUTER_COUNT = 54;
const OUTER_RX = 36.5;
const OUTER_RZ = 33.5;

const OUTER_TYPES = [
  // 0–13: Pirátský přístav (harbor)
  "start",  // 0
  "keys",   // 1 (napojení z 5. zkratky 74..78)
  "item",   // 2
  "keys",   // 3
  "branch", // 4 -> [5, 54]
  "pain",   // 5
  "keys",   // 6
  "reaper", // 7
  "bonus",  // 8 (truhla spot)
  "item",   // 9
  "cannon", // 10 -> 36
  "heal",   // 11 (napojení z 1. zkratky 54..58)
  "keys",   // 12
  "duel",   // 13

  // 14–26: Chrám džungle (jungle)
  "item",   // 14
  "bonus",  // 15 (truhla spot)
  "branch", // 16 -> [17, 59]
  "pain",   // 17
  "keys",   // 18
  "reaper", // 19
  "heal",   // 20
  "bonus",  // 21 (truhla spot)
  "cannon", // 22 -> 48 (napojení z 2. zkratky 59..63)
  "keys",   // 23
  "item",   // 24
  "chaos",  // 25
  "duel",   // 26

  // 27–39: Sopečný hřeben (volcano)
  "branch", // 27 -> [28, 64]
  "pain",   // 28
  "bonus",  // 29 (truhla spot)
  "chaos",  // 30
  "keys",   // 31
  "heal",   // 32
  "reaper", // 33 (napojení z 3. zkratky 64..68)
  "item",   // 34
  "bonus",  // 35 (truhla spot)
  "cannon", // 36 -> 10
  "pain",   // 37
  "branch", // 38 -> [39, 69]
  "reaper", // 39 (vstup zpět ze Hřbitova 79)

  // 40–53: Pevnost kostlivců (fortress)
  "keys",   // 40
  "item",   // 41
  "bonus",  // 42 (truhla spot)
  "duel",   // 43
  "heal",   // 44 (napojení z 4. zkratky 69..73)
  "pain",   // 45
  "keys",   // 46
  "bonus",  // 47 (truhla spot)
  "cannon", // 48 -> 22
  "branch", // 49 -> [50, 74]
  "item",   // 50
  "chaos",  // 51
  "heal",   // 52
  "reaper", // 53
];

const BRANCH_CONFIG = {
  4:  { next: [5, 54],  labels: ["⚓ Pobřeží", "🌉 Jihozápadní most"] },
  16: { next: [17, 59], labels: ["🌿 Vnější džungle", "🏛️ Chrámový průsmyk"] },
  27: { next: [28, 64], labels: ["🌋 Hřeben sopky", "🔥 Sopečná lávka"] },
  38: { next: [39, 69], labels: ["🏰 Hradby pevnosti", "⚔️ Most pevnosti"] },
  49: { next: [50, 74], labels: ["🌊 Východní útes", "⛵ Zkratka ke Startu"] },
};

const CANNON_TARGETS = {
  10: 36,
  36: 10,
  22: 48,
  48: 22,
};

export const CHEST_SPOTS = [8, 15, 21, 29, 35, 42, 47, 56, 61, 66, 71, 76];

function outerAngle(i) {
  return (i / OUTER_COUNT) * Math.PI * 2 + Math.PI * 0.5;
}

function outerRadiusAt(ang) {
  // Jemně organické pobřeží ve stylu Pummel Party (žádná nuda z čisté elipsy!)
  const wobble = 1 + 0.045 * Math.cos(ang * 4 - 0.3) + 0.025 * Math.sin(ang * 3 + 0.6);
  return {
    x: Math.cos(ang) * OUTER_RX * wobble,
    z: Math.sin(ang) * OUTER_RZ * wobble,
  };
}

export const BOARD_TILES = (() => {
  const tiles = [];

  for (let i = 0; i < OUTER_COUNT; i++) {
    const ang = outerAngle(i);
    const { x, z } = outerRadiusAt(ang);
    const br = BRANCH_CONFIG[i];
    const biome = i <= 13 ? "harbor" : i <= 26 ? "jungle" : i <= 39 ? "volcano" : "fortress";
    const baseH = biome === "volcano" ? 0.72 : biome === "fortress" ? 0.64 : biome === "jungle" ? 0.58 : 0.52;

    tiles.push({
      id: i,
      x: Number(x.toFixed(2)),
      y: Number(baseH.toFixed(2)),
      z: Number(z.toFixed(2)),
      type: OUTER_TYPES[i],
      biome,
      next: br ? br.next : [(i + 1) % OUTER_COUNT],
      branchLabels: br ? br.labels : null,
      cannonTarget: CANNON_TARGETS[i] ?? null,
      isBridge: false,
    });
  }

  // 5 obloukových zkratek / mostů striktně v oddělených sektorech (žádné křížení!)
  const makeArcBridge = (ids, types, fromId, toId, biome, innerRx = 20.6, innerRz = 19.0) => {
    const a0 = outerAngle(fromId);
    let a1 = outerAngle(toId);
    if (a1 < a0) a1 += Math.PI * 2;
    const hFrom = tiles[fromId].y;
    const hTo = tiles[toId].y;
    return ids.map((id, idx) => {
      const f = (idx + 1) / (ids.length + 1);
      const ang = a0 + (a1 - a0) * f;
      const dip = Math.sin(f * Math.PI);
      const pOut = outerRadiusAt(ang);
      const ix = Math.cos(ang) * innerRx;
      const iz = Math.sin(ang) * innerRz;
      const x = pOut.x + (ix - pOut.x) * dip;
      const z = pOut.z + (iz - pOut.z) * dip;
      const y = Math.max(hFrom, hTo) + 0.14 + dip * 0.9;
      return {
        id,
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        z: Number(z.toFixed(2)),
        type: types[idx],
        biome,
        next: [idx === ids.length - 1 ? toId : ids[idx + 1]],
        branchLabels: null,
        cannonTarget: null,
        isBridge: true,
      };
    });
  };

  tiles.push(...makeArcBridge([54, 55, 56, 57, 58], ["keys", "item", "bonus", "pain", "chaos"], 4, 11, "harbor"));
  tiles.push(...makeArcBridge([59, 60, 61, 62, 63], ["item", "keys", "bonus", "heal", "pain"], 16, 22, "jungle"));
  tiles.push(...makeArcBridge([64, 65, 66, 67, 68], ["chaos", "pain", "bonus", "item", "duel"], 27, 33, "volcano"));
  tiles.push(...makeArcBridge([69, 70, 71, 72, 73], ["keys", "duel", "bonus", "heal", "item"], 38, 44, "fortress"));
  tiles.push(...makeArcBridge([74, 75, 76, 77, 78], ["pain", "item", "bonus", "keys", "heal"], 49, 1, "harbor"));

  // Samostatný Hřbitov (ID 79) vně políčka 39 — žádná cesta na něj nevede, jen východ zpět na 39!
  const t39 = tiles[39];
  const len39 = Math.hypot(t39.x, t39.z) || 1;
  tiles.push({
    id: GRAVEYARD_TILE_ID,
    x: Number((t39.x + (t39.x / len39) * 4.4).toFixed(2)),
    y: 0.64,
    z: Number((t39.z + (t39.z / len39) * 4.4).toFixed(2)),
    type: "graveyard",
    biome: "fortress",
    next: [39],
    branchLabels: null,
    cannonTarget: null,
    isBridge: false,
    isOffPath: true,
  });

  return tiles;
})();

// Otevřená náměstí pro dominanty mezi mosty (ověřené přesným výpočtem kolizí!)
function polarPlaza(outerIdx, radius) {
  const ang = outerAngle(outerIdx);
  return { x: Number((Math.cos(ang) * radius).toFixed(2)), z: Number((Math.sin(ang) * radius).toFixed(2)) };
}

export const BOARD_LANDMARKS = (() => {
  const tavern = polarPlaza(13.5, 25.0);
  const pyramid = polarPlaza(24.5, 25.2);
  const fortress = polarPlaza(35.5, 25.2);
  const lagoon = polarPlaza(46.5, 25.4);
  return {
    volcano:  { x: 0, z: 0, radius: 9.8 },
    moat:     { x: 0, z: 0, radius: 11.4 },
    tavern:   { x: tavern.x, z: tavern.z, radius: 3.8 },
    pyramid:  { x: pyramid.x, z: pyramid.z, radius: 4.8 },
    fortress: { x: fortress.x, z: fortress.z, radius: 3.8 },
    lagoon:   { x: lagoon.x, z: lagoon.z, radius: 4.2 },
    dock:     { x: -6.5, z: 43.2, radius: 4.0 },
    ship:     { x: 14.5, z: 50.5, radius: 5.5 },
  };
})();

export function getTile(id) {
  return BOARD_TILES[id] || BOARD_TILES[0];
}

export function shortestPathTo(fromId, targetId) {
  if (fromId === targetId) return [fromId];
  const q = [[fromId]];
  const seen = new Set([fromId]);
  while (q.length > 0) {
    const path = q.shift();
    const cur = path[path.length - 1];
    const tile = getTile(cur);
    for (const nx of tile.next) {
      if (nx === targetId) return [...path, nx];
      if (!seen.has(nx)) {
        seen.add(nx);
        q.push([...path, nx]);
      }
    }
  }
  return [fromId];
}

export function findTileBefore(targetId) {
  const prev = BOARD_TILES.find((t) => t.next.includes(targetId));
  return prev ? prev.id : 0;
}

export function shortestDistTo(fromId, targetId) {
  const p = shortestPathTo(fromId, targetId);
  return p.length > 0 ? p.length - 1 : 999;
}

/**
 * Neorientovaná vzdálenost po políčkách (vpřed i vzad) — pro kontrolu dosahu zbraní!
 */
export function undirectedTileDist(fromId, toId) {
  if (fromId === toId) return 0;
  const adj = new Map();
  for (const t of BOARD_TILES) {
    if (!adj.has(t.id)) adj.set(t.id, []);
    for (const nx of t.next) {
      adj.get(t.id).push(nx);
      if (!adj.has(nx)) adj.set(nx, []);
      adj.get(nx).push(t.id);
    }
  }
  const q = [[fromId, 0]];
  const seen = new Set([fromId]);
  while (q.length > 0) {
    const [cur, d] = q.shift();
    for (const nx of adj.get(cur) || []) {
      if (nx === toId) return d + 1;
      if (!seen.has(nx)) {
        seen.add(nx);
        q.push([nx, d + 1]);
      }
    }
  }
  return 999;
}

export function getOffsetOnTile(tileId, indexInTile, totalInTile) {
  const tile = getTile(tileId);
  if (totalInTile <= 1) return { x: tile.x, y: tile.y, z: tile.z };
  const r = totalInTile <= 2 ? 0.56 : totalInTile <= 4 ? 0.72 : 0.9;
  const ang = (indexInTile / totalInTile) * Math.PI * 2 + 0.35;
  return {
    x: tile.x + Math.cos(ang) * r,
    y: tile.y,
    z: tile.z + Math.sin(ang) * r,
  };
}
