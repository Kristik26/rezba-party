/**
 * Rozšířená planární (nekřížící se!) mapa "Souostroví Lebek" — 52 hlavních políček (0–51) + 1 samostatný Hřbitov mimo cestu (52):
 * - Vnější smyčka: 36 políček (ID 0–35)
 * - 4 vnitřní obloukové mosty / zkratky (ID 36–51), které se NIKDE nekříží:
 *     4  -> 36..39 -> 11  (JV lávový most)
 *     13 -> 40..43 -> 20  (SV chrámový průsmyk)
 *     22 -> 44..47 -> 29  (SZ sopečná lávka)
 *     31 -> 48..51 -> 2   (JZ pirátská zkratka)
 * - Hřbitov (ID 52): leží vedle hlavní cesty, nedá se na něj odbočit (0 příchozích cest), jediný východ vede zpět na políčko 26.
 */
export const TILE_TYPES = {
  start:  { label: "Start",      color: 0xf8fafc, rim: 0x0284c7, emoji: "🚩" },
  keys:   { label: "+6 klíčů",   color: 0xfde047, rim: 0xb45309, emoji: "🔑" },
  pain:   { label: "-6 HP",      color: 0xef4444, rim: 0x7f1d1d, emoji: "☠️" },
  bonus:  { label: "Poklad!",    color: 0xf59e0b, rim: 0xfef08a, emoji: "💎" },
  item:   { label: "Předmět",    color: 0xa855f7, rim: 0x581c87, emoji: "🎁" },
  chaos:  { label: "Chaos!",     color: 0xf97316, rim: 0x9a3412, emoji: "🌋" },
  heal:   { label: "+10 HP",     color: 0x22c55e, rim: 0x14532d, emoji: "💚" },
  branch: { label: "Křižovatka", color: 0x06b6d4, rim: 0x155e75, emoji: "🧭" },
  cannon: { label: "Dělo (-8 🔑)", color: 0x0ea5e9, rim: 0x0c4a6e, emoji: "🚀" },
  duel:      { label: "Souboj!",    color: 0xbe123c, rim: 0xfda4af, emoji: "⚔️" },
  reaper:    { label: "Smrtka",     color: 0x334155, rim: 0xc084fc, emoji: "💀" },
  graveyard: { label: "Hřbitov",    color: 0x1e293b, rim: 0x4ade80, emoji: "🪦" },
};

export const GRAVEYARD_TILE_ID = 52;

const OUTER_TYPES = [
  // Jih: Pirátský přístav (0–8)
  "start",  // 0
  "keys",   // 1
  "keys",   // 2 (napojení z JZ zkratky)
  "item",   // 3
  "branch", // 4 -> [5, 36]
  "keys",   // 5
  "reaper", // 6 (Smrtka)
  "pain",   // 7
  "bonus",  // 8 (truhla spot)

  // Východ: Chrám džungle (9–17)
  "item",   // 9
  "cannon", // 10 -> vystřelí na 28
  "heal",   // 11 (napojení z JV mostu)
  "keys",   // 12
  "branch", // 13 -> [14, 40]
  "pain",   // 14
  "bonus",  // 15 (truhla spot)
  "item",   // 16
  "reaper", // 17 (Smrtka)

  // Sever: Sopečný hřeben (18–26)
  "chaos",  // 18
  "duel",   // 19
  "keys",   // 20 (napojení ze SV průsmyku)
  "bonus",  // 21 (truhla spot)
  "branch", // 22 -> [23, 44]
  "pain",   // 23
  "heal",   // 24
  "bonus",  // 25 (truhla spot)
  "reaper", // 26 (Smrtka)

  // Západ: Pevnost kostlivců (27–35)
  "item",   // 27
  "cannon", // 28 -> vystřelí na 10
  "keys",   // 29 (napojení ze SZ lávky)
  "bonus",  // 30 (truhla spot)
  "branch", // 31 -> [32, 48]
  "item",   // 32
  "duel",   // 33
  "heal",   // 34
  "reaper", // 35 (Smrtka)
];

const BRANCH_CONFIG = {
  4:  { next: [5, 36],  labels: ["⚓ Pobřeží", "🔥 JV lávový most"] },
  13: { next: [14, 40], labels: ["🏛️ Vnější chrám", "🌿 SV průsmyk"] },
  22: { next: [23, 44], labels: ["🌋 Hřeben sopky", "🔥 SZ lávka"] },
  31: { next: [32, 48], labels: ["🏰 Bašta pevnosti", "⚡ JZ zkratka"] },
};

const CANNON_TARGETS = {
  10: 28,
  28: 10,
};

export const CHEST_SPOTS = [8, 15, 21, 25, 30, 38, 42, 46];

export const BOARD_TILES = (() => {
  const tiles = [];

  // Vnější smyčka: 36 rovnoměrně rozložených políček (hladká elipsa bez sraženin)
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2 + Math.PI * 0.5;
    const rx = 23.6;
    const rz = 21.6;
    const br = BRANCH_CONFIG[i];
    const biome = i <= 8 ? "harbor" : i <= 17 ? "jungle" : i <= 26 ? "volcano" : "fortress";
    const baseH = biome === "volcano" ? 0.68 : biome === "fortress" ? 0.62 : biome === "jungle" ? 0.56 : 0.5;

    tiles.push({
      id: i,
      x: Number((Math.cos(ang) * rx).toFixed(2)),
      y: Number(baseH.toFixed(2)),
      z: Number((Math.sin(ang) * rz).toFixed(2)),
      type: OUTER_TYPES[i],
      biome,
      next: br ? br.next : [(i + 1) % 36],
      branchLabels: br ? br.labels : null,
      cannonTarget: CANNON_TARGETS[i] ?? null,
      isBridge: false,
    });
  }

  // Vnitřní obloukové zkratky — každá leží čistě ve svém vlastním kvadrantu kolem sopky (r ∈ [11.8, 17.5])!
  const makeArcBridge = (ids, types, fromId, toId, biome, innerRx = 14.2, innerRz = 13.0) => {
    const a0 = (fromId / 36) * Math.PI * 2 + Math.PI * 0.5;
    let a1 = (toId / 36) * Math.PI * 2 + Math.PI * 0.5;
    if (a1 < a0) a1 += Math.PI * 2;
    const hFrom = tiles[fromId].y;
    const hTo = tiles[toId].y;
    return ids.map((id, idx) => {
      const f = (idx + 1) / (ids.length + 1);
      const ang = a0 + (a1 - a0) * f;
      const dip = Math.sin(f * Math.PI);
      const rx = 23.6 - dip * (23.6 - innerRx);
      const rz = 21.6 - dip * (21.6 - innerRz);
      const y = Math.max(hFrom, hTo) + 0.12 + dip * 0.85;
      return {
        id,
        x: Number((Math.cos(ang) * rx).toFixed(2)),
        y: Number(y.toFixed(2)),
        z: Number((Math.sin(ang) * rz).toFixed(2)),
        type: types[idx],
        biome,
        next: [idx === ids.length - 1 ? toId : ids[idx + 1]],
        branchLabels: null,
        cannonTarget: null,
        isBridge: true,
      };
    });
  };

  tiles.push(...makeArcBridge([36, 37, 38, 39], ["pain", "item", "bonus", "chaos"], 4, 11, "volcano", 13.8, 12.6));
  tiles.push(...makeArcBridge([40, 41, 42, 43], ["keys", "heal", "bonus", "pain"], 13, 20, "jungle", 13.8, 12.6));
  tiles.push(...makeArcBridge([44, 45, 46, 47], ["chaos", "item", "bonus", "duel"], 22, 29, "volcano", 13.8, 12.6));
  tiles.push(...makeArcBridge([48, 49, 50, 51], ["keys", "pain", "item", "heal"], 31, 2, "harbor", 13.8, 12.6));

  // Samostatné políčko Hřbitov (ID 52) — mimo hlavní cestu, žádná cesta na něj nevede, jen východ zpět na políčko 26!
  const t26 = tiles[26];
  const len26 = Math.hypot(t26.x, t26.z) || 1;
  const ux = t26.x / len26;
  const uz = t26.z / len26;
  tiles.push({
    id: GRAVEYARD_TILE_ID,
    x: Number((t26.x + ux * 3.7).toFixed(2)),
    y: 0.62,
    z: Number((t26.z + uz * 3.7).toFixed(2)),
    type: "graveyard",
    biome: "fortress",
    next: [26],
    branchLabels: null,
    cannonTarget: null,
    isBridge: false,
    isOffPath: true,
  });

  return tiles;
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
