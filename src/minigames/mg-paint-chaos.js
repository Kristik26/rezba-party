import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { getAvatar, clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 17: Malířský chaos (Zónová bitka / Barvení 12×12)
 * - Kudy hráč projde, tam přebarví dlaždice na svou barvu (včetně cizích)
 * - Akční tlačítko: barevná bomba (cooldown 5 s) — přebarví oblast 3×3 a lehce odhodí soupeře
 */
export function createPaintChaos(ctx) {
  const { root, players, isHost, sm, particles, spawnShockwave, spawnPopup } = ctx;
  sm.setAtmosphere({ bg: 0x0f172a, fogDensity: 0.009, hemiSky: 0xf8fafc, hemiGround: 0x334155, sunColor: 0xffffff, sunIntensity: 1.55 });
  sm.setArenaCamera(22.5, 16.5, 0, true);
  root.add(createSkyDome("tropical"));

  const N = 12;
  const TILE = 1.4;
  const HALF = (N * TILE) / 2;

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(N * TILE + 1.2, 0.8, N * TILE + 1.2),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 })
  );
  base.position.y = -0.55;
  base.receiveShadow = true;
  root.add(base);
  root.add(createArenaRim({ shape: "box", halfW: HALF + 0.3, halfD: HALF + 0.3, color: 0x38bdf8, skirtColor: 0x0f172a, y: 0.06 }));

  const ids = Object.keys(players);
  const owner = new Array(N * N).fill(-1); // -1 = neutral, else index into ids
  const prevOwner = new Array(N * N).fill(-1);
  const tilePop = new Float32Array(N * N);
  const tileMeshes = [];
  const tileGeo = new THREE.BoxGeometry(TILE - 0.08, 0.22, TILE - 0.08);
  const neutralColor = 0xe2e8f0;
  const playerColors = ids.map((id) => getAvatar(players[id].avatar).color);
  const gridTex = getTexture("arena_grid");

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const m = new THREE.Mesh(
        tileGeo,
        new THREE.MeshStandardMaterial({ map: gridTex, color: neutralColor, roughness: 0.42 })
      );
      m.position.set(-HALF + TILE * (c + 0.5), -0.06, -HALF + TILE * (r + 0.5));
      m.receiveShadow = true;
      root.add(m);
      tileMeshes.push(m);
    }
  }

  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 5.2;
    const z = Math.sin(ang) * 5.2;
    pStates[id] = { id, idx: i, x, z, vx: 0, vz: 0, yaw: -ang, score: 0, cd: 0, lastSeq: 0, meleeCd: 0, lastAltSeq: 0, stun: 0, hitImmune: 0 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });

  function worldToCell(x, z) {
    const c = clamp(Math.floor((x + HALF) / TILE), 0, N - 1);
    const r = clamp(Math.floor((z + HALF) / TILE), 0, N - 1);
    return { r, c };
  }

  function paintCell(r, c, pIdx) {
    if (r < 0 || r >= N || c < 0 || c >= N) return;
    const k = r * N + c;
    owner[k] = pIdx;
  }

  function recountScores() {
    for (const ps of Object.values(pStates)) ps.score = 0;
    for (let i = 0; i < N * N; i++) {
      if (owner[i] >= 0 && ids[owner[i]]) {
        pStates[ids[owner[i]]].score += 1;
      }
    }
  }

  function botInput(ps) {
    const { r, c } = worldToCell(ps.x, ps.z);
    // Najdi nejbližší cizí/neutrální políčko
    let bestX = 0, bestZ = 0, bd = 999;
    let unownedNear = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < N && cc >= 0 && cc < N && owner[rr * N + cc] !== ps.idx) unownedNear += 1;
      }
    }
    for (let i = 0; i < 16; i++) {
      const rr = Math.floor(Math.random() * N);
      const cc = Math.floor(Math.random() * N);
      if (owner[rr * N + cc] !== ps.idx) {
        const wx = -HALF + TILE * (cc + 0.5);
        const wz = -HALF + TILE * (rr + 0.5);
        const d = Math.hypot(wx - ps.x, wz - ps.z);
        if (d < bd) { bd = d; bestX = wx; bestZ = wz; }
      }
    }
    let alt = false;
    if (ps.meleeCd <= 0 && ps.stun <= 0) {
      for (const o of Object.values(pStates)) {
        if (o.id !== ps.id && Math.hypot(o.x - ps.x, o.z - ps.z) < 2.1) { alt = true; break; }
      }
    }
    const dx = bestX - ps.x, dz = bestZ - ps.z;
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action: ps.cd <= 0 && unownedNear >= 4, alt };
  }

  let elapsed = 0;

  return {
    update(dt, inputs, myId) {
      elapsed += dt;

      if (isHost) {
        for (const ps of Object.values(pStates)) {
          ps.cd = Math.max(0, ps.cd - dt);
          ps.meleeCd = Math.max(0, ps.meleeCd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0, altSeq: 0 });
          const speed = ps.stun > 0 ? 1.8 : 7.8;
          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 3 : 11));
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 3 : 11));
          if (ps.stun <= 0 && Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const trig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          const cell = worldToCell(ps.x, ps.z);

          if (trig && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 5.0;
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                paintCell(cell.r + dr, cell.c + dc, ps.idx);
              }
            }
            particles.spawnBurst({ x: ps.x, y: 0.7, z: ps.z }, playerColors[ps.idx], 26, 9, 1.0);
            spawnShockwave?.({ x: ps.x, y: 0.14, z: ps.z }, { color: playerColors[ps.idx], maxR: 4.0, duration: 0.36 });
            spawnPopup?.({ x: ps.x, y: 2.3, z: ps.z }, "🎨 BOMBA!", getAvatar(players[ps.id].avatar).hex, 1.15);
            sm.triggerShake(0.32, 0.2);
            sfx.playExplosion();
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 3.0 && d > 0.01) {
                o.vx += (dx / d) * 11;
                o.vz += (dz / d) * 11;
                flashCharacterHit(meshes[o.id], 0.22);
              }
            }
          }

          const meleeTrig = isBot ? inp.alt : ((inp.altSeq || 0) > ps.lastAltSeq);
          if (!isBot) ps.lastAltSeq = inp.altSeq || ps.lastAltSeq;
          if (meleeTrig && ps.meleeCd <= 0 && ps.stun <= 0) {
            ps.meleeCd = 1.3;
            particles.spawnBurst({ x: ps.x + Math.sin(ps.yaw) * 0.9, y: 0.9, z: ps.z + Math.cos(ps.yaw) * 0.9 }, [0xfbbf24, 0xf97316], 10, 6, 0.55);
            let landedHit = false;
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || o.hitImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.35 && d > 0.01) {
                o.vx = (dx / d) * 11.0;
                o.vz = (dz / d) * 11.0;
                o.stun = 0.5;
                o.hitImmune = 0.9;
                flashCharacterHit(meshes[o.id], 0.3);
                particles.spawnSparks({ x: o.x, y: 1.0, z: o.z }, 12);
                spawnShockwave?.({ x: o.x, y: 0.14, z: o.z }, { color: 0xfbbf24, maxR: 2.6, duration: 0.26 });
                spawnPopup?.({ x: o.x, y: 2.2, z: o.z }, "STUN!", "#fde047", 0.95);
                landedHit = true;
              }
            }
            if (landedHit) { sfx.playHit(); sm.triggerShake(0.2, 0.12); }
          }

          ps.x = clamp(ps.x + ps.vx * dt, -HALF + 0.45, HALF - 0.45);
          ps.z = clamp(ps.z + ps.vz * dt, -HALF + 0.45, HALF - 0.45);
          const nc = worldToCell(ps.x, ps.z);
          paintCell(nc.r, nc.c, ps.idx);
        }
        recountScores();
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 5.0 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.3 : 0);
      }

      // Synchronizuj barvy dlaždic + animace vyskočení při přebarvení
      for (let i = 0; i < N * N; i++) {
        const oid = owner[i];
        if (oid !== prevOwner[i]) {
          prevOwner[i] = oid;
          tilePop[i] = 1.0;
        }
        if (tilePop[i] > 0) {
          tilePop[i] = Math.max(0, tilePop[i] - dt * 5.5);
          tileMeshes[i].position.y = -0.06 + tilePop[i] * 0.14;
        }
        tileMeshes[i].material.color.setHex(oid >= 0 ? playerColors[oid] : neutralColor);
      }

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.position.set(ps.x, 0.08, ps.z);
        m.rotation.y = ps.yaw;
        animateCharacterMesh(m, dt, elapsed, { speed: Math.hypot(ps.vx || 0, ps.vz || 0), stunned: (ps.stun || 0) > 0, active: id === myId });
      }

      return {
        finished: false,
        scores: ids.map((id) => ({ id, score: pStates[id].score, alive: true })),
      };
    },

    getSnapshot() {
      return {
        grid: owner.map((v) => v + 1).join(","),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), y: Number(p.yaw.toFixed(2)), s: p.score, cd: Number(p.cd.toFixed(2)), mcd: Number(p.meleeCd.toFixed(2)), st: p.stun > 0 ? 1 : 0 },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.grid) {
        const parts = snap.grid.split(",");
        for (let i = 0; i < Math.min(owner.length, parts.length); i++) {
          owner[i] = Number(parts[i]) - 1;
        }
      }
      if (snap.players) {
        for (const [id, sp] of Object.entries(snap.players)) {
          const ps = pStates[id];
          if (!ps) continue;
          ps.x += (sp.x - ps.x) * 0.5;
          ps.z += (sp.z - ps.z) * 0.5;
          ps.yaw = sp.y;
          ps.score = sp.s;
          ps.cd = sp.cd || 0;
          ps.meleeCd = sp.mcd || 0;
          ps.stun = sp.st ? 0.25 : 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 5.0 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.3 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => ({
          playerId: id,
          score: pStates[id].score,
          label: `${pStates[id].score} polí`,
        }))
        .sort((a, b) => b.score - a.score);
    },

    dispose() {
      tileGeo.dispose();
    },
  };
}
