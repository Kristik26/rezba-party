import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 4: Zloději mincí (Sbírání / PvP, 60 s)
 * - Náhodně se objevují mince (+1) a bonusové pytle (+5)
 * - Útok omráčí soupeře na 1 s a vypadne z něj 30 % jeho mincí, které se rozkutálí!
 */
export function createCoinThieves(ctx) {
  const { root, players, isHost, sm, particles, spawnShockwave, spawnPopup, myId: initMyId } = ctx;
  sm.setAtmosphere({ bg: 0x064e3b, fogDensity: 0.011, hemiSky: 0xd1fae5, hemiGround: 0x064e3b, sunColor: 0xfef08a, sunIntensity: 1.65 });
  sm.setArenaCamera(18, 17, 0, true);

  root.add(createSkyDome("temple"));

  const HALF = 8.4;
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(HALF * 2 + 1, 1.0, HALF * 2 + 1),
    new THREE.MeshStandardMaterial({ map: getTexture("arena_stone"), color: 0xe9d8b4, roughness: 0.78 })
  );
  floor.position.y = -0.5;
  floor.receiveShadow = true;
  root.add(floor);
  root.add(createArenaRim({ shape: "box", halfW: HALF + 0.55, halfD: HALF + 0.55, color: 0xfacc15, skirtColor: 0x064e3b, y: 0.04 }));

  const wallMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x475569, roughness: 0.8 });
  for (const [x, z, w, d] of [
    [0, -HALF - 0.5, HALF * 2 + 2, 1],
    [0, HALF + 0.5, HALF * 2 + 2, 1],
    [-HALF - 0.5, 0, 1, HALF * 2 + 2],
    [HALF + 0.5, 0, 1, HALF * 2 + 2],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, d), wallMat);
    wall.position.set(x, 0.6, z);
    root.add(wall);
  }

  // Chrámový sluneční kruh uprostřed nádvoří + rohové totemy
  const sunRing = new THREE.Mesh(
    new THREE.RingGeometry(2.4, 2.75, 24),
    new THREE.MeshBasicMaterial({ color: 0xd97706, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
  );
  sunRing.rotation.x = -Math.PI / 2;
  sunRing.position.y = 0.025;
  root.add(sunRing);
  for (const sx of [-HALF - 0.55, HALF + 0.55]) {
    for (const sz of [-HALF - 0.55, HALF + 0.55]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, 1.1), wallMat);
      col.position.set(sx, 1.2, sz);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), new THREE.MeshBasicMaterial({ color: 0x10b981 }));
      gem.position.set(sx, 2.65, sz);
      root.add(col, gem);
    }
  }

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 4.5;
    const z = Math.sin(ang) * 4.5;
    pStates[id] = { id, x, z, vx: 0, vz: 0, yaw: -ang, score: 5, cd: 0, stun: 0, hitImmune: 0, lastSeq: 0 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });
  sm.setFollowCamera(pStates[initMyId] || { x: 0, z: 0 }, { height: 13.4, back: 13.4, lookY: 0.4, lookAhead: 0.8, xFactor: 0.36, zFactor: 0.36, shadowHalf: 18, instant: true });

  let coins = []; // { id, x, z, vx, vz, val, kind: 'coin'|'bag', ignoreId, ignoreT }
  const coinMeshes = new Map();
  let seq = 1;
  let spawnT = 0.2;
  let elapsed = 0;

  function syncCoins() {
    const keep = new Set(coins.map((c) => c.id));
    for (const [id, m] of coinMeshes.entries()) {
      if (!keep.has(id)) { root.remove(m); coinMeshes.delete(id); }
    }
    for (const c of coins) {
      let m = coinMeshes.get(c.id);
      if (!m) {
        const isBag = c.kind === "bag";
        m = new THREE.Mesh(
          isBag ? new THREE.DodecahedronGeometry(0.56, 0) : new THREE.CylinderGeometry(0.42, 0.42, 0.14, 12),
          new THREE.MeshStandardMaterial({
            color: isBag ? 0x10b981 : 0xfacc15,
            emissive: isBag ? 0x047857 : 0xb45309,
            emissiveIntensity: 0.45,
            metalness: isBag ? 0.25 : 0.72,
            roughness: 0.25,
          })
        );
        if (!isBag) m.rotation.x = Math.PI / 2;
        root.add(m);
        coinMeshes.set(c.id, m);
      }
      m.position.set(c.x, 0.7 + Math.sin(elapsed * 5 + c.id) * 0.14, c.z);
      m.rotation.z += 0.05;
      m.rotation.y += 0.04;
    }
  }

  function botInput(ps) {
    let dx = 0, dz = 0, action = false;
    // Útok na bohatého soupeře nablízko
    for (const o of Object.values(pStates)) {
      if (o.id === ps.id || o.stun > 0 || o.hitImmune > 0 || o.score <= 2) continue;
      const d = Math.hypot(o.x - ps.x, o.z - ps.z);
      if (d < 2.25 && ps.cd <= 0) {
        return { dx: (o.x - ps.x) / (d || 1), dy: (o.z - ps.z) / (d || 1), action: true };
      }
    }
    let best = null, bs = -999;
    for (const c of coins) {
      if (c.ignoreId === ps.id && c.ignoreT > 0) continue;
      const d = Math.hypot(c.x - ps.x, c.z - ps.z);
      const val = c.val * 2.2 - d * 0.7;
      if (val > bs) { bs = val; best = c; }
    }
    if (best) { dx = best.x - ps.x; dz = best.z - ps.z; }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action };
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;

      if (isHost) {
        spawnT -= dt;
        if (spawnT <= 0 && coins.length < 18) {
          const isBag = Math.random() < 0.22;
          coins.push({
            id: seq++,
            x: (Math.random() - 0.5) * (HALF * 1.65),
            z: (Math.random() - 0.5) * (HALF * 1.65),
            vx: 0, vz: 0,
            val: isBag ? 5 : 1,
            kind: isBag ? "bag" : "coin",
            ignoreId: null, ignoreT: 0,
          });
          spawnT = 0.75;
        }

        // Rozkutálené mince zpomalují
        for (const c of coins) {
          if (c.ignoreT > 0) c.ignoreT -= dt;
          if (Math.hypot(c.vx, c.vz) > 0.1) {
            c.x = clamp(c.x + c.vx * dt, -HALF + 0.6, HALF - 0.6);
            c.z = clamp(c.z + c.vz * dt, -HALF + 0.6, HALF - 0.6);
            c.vx *= Math.exp(-3.5 * dt);
            c.vz *= Math.exp(-3.5 * dt);
          }
        }

        for (const ps of Object.values(pStates)) {
          ps.cd = Math.max(0, ps.cd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
          const speed = ps.stun > 0 ? 0 : 7.5;

          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * 10);
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * 10);
          ps.x = clamp(ps.x + ps.vx * dt, -HALF + 0.55, HALF - 0.55);
          ps.z = clamp(ps.z + ps.vz * dt, -HALF + 0.55, HALF - 0.55);
          if (Math.hypot(inp.dx, inp.dy) > 0.15 && ps.stun <= 0) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const atkTrig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (atkTrig && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.15;
            sfx.playHit();
            particles.spawnBurst({ x: ps.x + Math.sin(ps.yaw) * 0.9, y: 0.9, z: ps.z + Math.cos(ps.yaw) * 0.9 }, 0xfef08a, 8, 5, 0.7);
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || o.stun > 0 || o.hitImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.35 && d > 0.01) {
                o.stun = 1.0; // Přesně 1 s omráčení!
                o.hitImmune = 2.2; // Anti-spam: 1,0 s stun + 1,2 s imunita
                o.vx = (dx / d) * 10;
                o.vz = (dz / d) * 10;
                flashCharacterHit(meshes[o.id], 0.35);
                spawnShockwave?.({ x: o.x, y: 0, z: o.z }, { color: 0xfacc15, maxR: 3.1, duration: 0.3 });
                spawnPopup?.(o.x, 2.2, o.z, "💫 STUN!", { color: "#fde047" });

                // Vypadne 30 % mincí a rozkutálí se po zemi!
                const dropTotal = o.score > 0 ? Math.max(1, Math.round(o.score * 0.3)) : 0;
                o.score = Math.max(0, o.score - dropTotal);
                if (dropTotal > 0) {
                  const pieces = Math.min(8, dropTotal);
                  let rem = dropTotal;
                  for (let k = 0; k < pieces; k++) {
                    const v = k === pieces - 1 ? rem : Math.max(1, Math.floor(dropTotal / pieces));
                    rem -= v;
                    if (v <= 0) continue;
                    const a = Math.random() * Math.PI * 2;
                    coins.push({
                      id: seq++,
                      x: o.x, z: o.z,
                      vx: Math.cos(a) * (4 + Math.random() * 5),
                      vz: Math.sin(a) * (4 + Math.random() * 5),
                      val: v,
                      kind: v >= 3 ? "bag" : "coin",
                      ignoreId: o.id,
                      ignoreT: 0.55,
                    });
                  }
                  particles.spawnBurst({ x: o.x, y: 1.2, z: o.z }, [0xfacc15, 0xfef08a], 14, 7, 0.9);
                }
              }
            }
          }

          // Sběr mincí
          for (let i = coins.length - 1; i >= 0; i--) {
            const c = coins[i];
            if (c.ignoreId === ps.id && c.ignoreT > 0) continue;
            if (Math.hypot(ps.x - c.x, ps.z - c.z) < 1.15 && ps.stun <= 0) {
              ps.score += c.val;
              sfx.playCoin();
              particles.spawnSparkle({ x: c.x, y: 0.85, z: c.z }, { colors: c.kind === "bag" ? [0x34d399, 0xfef08a] : [0xfacc15, 0xffffff], count: c.kind === "bag" ? 6 : 3, spread: 0.6 });
              spawnPopup?.(c.x, 1.5, c.z, c.kind === "bag" ? `+${c.val} 💰` : `+${c.val} 🪙`, { color: c.kind === "bag" ? "#86efac" : "#fef08a", scale: c.kind === "bag" ? 1.15 : 0.92 });
              coins.splice(i, 1);
            }
          }
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.15 : 0);
      }

      syncCoins();
      const meCam = pStates[myId];
      if (meCam) {
        sm.setFollowCamera(meCam, { height: 13.4, back: 13.4, lookY: 0.4, lookAhead: 0.8, xFactor: 0.36, zFactor: 0.36, lerp: 4.5, shadowHalf: 18 });
      }
      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.visible = true;
        m.position.set(ps.x, 0, ps.z);
        m.rotation.y = ps.yaw;
        animateCharacterMesh(m, dt, elapsed, {
          speed: Math.hypot(ps.vx || 0, ps.vz || 0),
          stunned: (ps.stun || 0) > 0,
          invuln: ps.hitImmune > 0 && ps.stun <= 0,
          active: id === myId,
        });
      }

      return {
        finished: false,
        scores: ids.map((id) => ({ id, score: pStates[id].score, alive: true })),
      };
    },

    getSnapshot() {
      return {
        c: coins.map((x) => ({ id: x.id, x: Number(x.x.toFixed(1)), z: Number(x.z.toFixed(1)), k: x.kind, v: x.val })),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), yaw: Number(p.yaw.toFixed(2)), s: p.score, st: p.stun > 0 ? 1 : 0, hi: p.hitImmune > 0 ? 1 : 0, cd: Number(p.cd.toFixed(2)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (Array.isArray(snap.c)) coins = snap.c.map((x) => ({ id: x.id, x: x.x, z: x.z, kind: x.k, val: x.v, vx: 0, vz: 0 }));
      if (snap.players) {
        for (const [id, sp] of Object.entries(snap.players)) {
          const ps = pStates[id];
          if (!ps) continue;
          ps.vx = (sp.x - ps.x) * 8;
          ps.vz = (sp.z - ps.z) * 8;
          ps.x += (sp.x - ps.x) * 0.45;
          ps.z += (sp.z - ps.z) * 0.45;
          ps.yaw = sp.yaw;
          ps.score = sp.s;
          ps.stun = sp.st ? 0.25 : 0;
          ps.hitImmune = sp.hi ? 0.25 : 0;
          ps.cd = sp.cd || 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.15 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => ({
          playerId: id,
          score: pStates[id].score,
          label: `${pStates[id].score} mincí`,
        }))
        .sort((a, b) => b.score - a.score);
    },
  };
}
