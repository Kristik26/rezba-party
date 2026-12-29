import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createDangerZone, updateDangerZone, createArenaRim } from "../engine/arena-fx.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 4: Zlatý déšť
 * Sbírej klíče (+1) a rubíny (+3) a uhýbej meteoritům. Náraz od soupeře nebo meteoritu shodí lup!
 */
export function createMeteorCoins(ctx) {
  const { root, players, isHost, sm, particles, trails, spawnShockwave, spawnPopup } = ctx;
  sm.setAtmosphere({ bg: 0x312e81, fogDensity: 0.012, hemiSky: 0xfde68a, hemiGround: 0x1e1b4b, sunColor: 0xfed7aa, sunIntensity: 1.55 });
  sm.setArenaCamera(17.5, 16.5, 0, true);

  root.add(createSkyDome("sunset"));

  const R = 8.8;
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R + 0.8, 1.0, 28),
    new THREE.MeshStandardMaterial({ map: getTexture("arena_stone"), color: 0x94a3b8, roughness: 0.74 })
  );
  floor.position.y = -0.5;
  floor.receiveShadow = true;
  root.add(floor);

  // Okolní ruiny
  const colMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x64748b, roughness: 0.85 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const h = 4 + (i % 2) * 3.5;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, h, 8), colMat);
    p.position.set(Math.cos(a) * 14.5, -1.5 + h * 0.5, Math.sin(a) * 14.5);
    root.add(p);
  }

  const rim = createArenaRim({ shape: "circle", radius: R, color: 0xfacc15, skirtColor: 0x1e1b4b, y: 0.05 });
  root.add(rim);

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 4.5;
    const z = Math.sin(ang) * 4.5;
    pStates[id] = { id, x, z, vx: 0, vz: 0, yaw: -ang, score: 0, cd: 0, lastSeq: 0, stun: 0, hitImmune: 0 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });

  let pickups = []; // { id, x, z, kind: 'coin'|'gem' }
  let meteors = []; // { id, x, y, z, t, dur }
  const pickupMeshes = new Map();
  const meteorMeshes = new Map();
  let seq = 1;
  let spawnCoinT = 0.2;
  let spawnMetT = 1.0;
  let elapsed = 0;
  let trailAcc = 0;

  function syncPickups() {
    const keep = new Set(pickups.map((p) => p.id));
    for (const [id, m] of pickupMeshes.entries()) {
      if (!keep.has(id)) { root.remove(m); pickupMeshes.delete(id); }
    }
    for (const p of pickups) {
      let m = pickupMeshes.get(p.id);
      if (!m) {
        const isGem = p.kind === "gem";
        m = new THREE.Mesh(
          isGem ? new THREE.OctahedronGeometry(0.55) : new THREE.CylinderGeometry(0.45, 0.45, 0.14, 12),
          new THREE.MeshStandardMaterial({
            color: isGem ? 0xf43f5e : 0xfacc15,
            emissive: isGem ? 0x9f1239 : 0xb45309,
            emissiveIntensity: 0.45,
            metalness: 0.65,
            roughness: 0.2,
          })
        );
        if (!isGem) m.rotation.x = Math.PI / 2;
        root.add(m);
        pickupMeshes.set(p.id, m);
      }
      m.position.set(p.x, 0.75 + Math.sin(elapsed * 4 + p.id) * 0.18, p.z);
      m.rotation.z += 0.04;
      m.rotation.y += 0.05;
    }
  }

  function syncMeteors(emitTrail) {
    const keep = new Set(meteors.map((x) => x.id));
    for (const [id, m] of meteorMeshes.entries()) {
      if (!keep.has(id)) { root.remove(m); meteorMeshes.delete(id); }
    }
    for (const mt of meteors) {
      let g = meteorMeshes.get(mt.id);
      if (!g) {
        g = new THREE.Group();
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.75, 0),
          new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.7, roughness: 0.6 })
        );
        const dz = createDangerZone(2.0, { color: 0xef4444, fillColor: 0xf97316 });
        g.add(rock, dz);
        g.userData = { rock, dz };
        root.add(g);
        meteorMeshes.set(mt.id, g);
      }
      const p = clamp(mt.t / mt.dur, 0, 1);
      g.position.set(mt.x, 0, mt.z);
      g.userData.rock.position.y = (1 - p) * 14 + 0.6;
      g.userData.rock.rotation.x += 0.08;
      updateDangerZone(g.userData.dz, p, elapsed);
      if (emitTrail) {
        trails?.emit({ x: mt.x, y: g.userData.rock.position.y + 0.35, z: mt.z }, 0xf97316, 0.28, 0.22);
      }
    }
  }

  function botInput(ps) {
    let dx = 0, dz = 0, action = false;
    // Priorita: uhnout meteoritům
    for (const mt of meteors) {
      const mx = ps.x - mt.x, mz = ps.z - mt.z;
      const d = Math.hypot(mx, mz);
      if (d < 2.8 && d > 0.01) {
        dx += (mx / d) * 4;
        dz += (mz / d) * 4;
      }
    }
    // Jít za nejhodnotnější mincí / rubínem
    let best = null, bs = -999;
    for (const pk of pickups) {
      const d = Math.hypot(pk.x - ps.x, pk.z - ps.z);
      const val = (pk.kind === "gem" ? 7 : 2.5) - d * 0.5;
      if (val > bs) { bs = val; best = pk; }
    }
    if (best) { dx += (best.x - ps.x) * 0.8; dz += (best.z - ps.z) * 0.8; }
    for (const o of Object.values(pStates)) {
      if (o.id === ps.id || o.stun > 0 || o.hitImmune > 0 || o.score <= 0) continue;
      if (Math.hypot(o.x - ps.x, o.z - ps.z) < 2.0 && ps.cd <= 0) action = true;
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action };
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      trailAcc += dt;
      const emitTrail = trailAcc >= 0.035;
      if (emitTrail) trailAcc = 0;
      if (isHost) {
        spawnCoinT -= dt;
        if (spawnCoinT <= 0 && pickups.length < 12) {
          const r = Math.random() * (R - 1.3);
          const a = Math.random() * Math.PI * 2;
          pickups.push({ id: seq++, x: Math.cos(a) * r, z: Math.sin(a) * r, kind: Math.random() < 0.24 ? "gem" : "coin" });
          spawnCoinT = 0.72;
        }
        spawnMetT -= dt;
        if (spawnMetT <= 0) {
          const r = Math.random() * (R - 1.4);
          const a = Math.random() * Math.PI * 2;
          meteors.push({ id: seq++, x: Math.cos(a) * r, z: Math.sin(a) * r, t: 0, dur: 1.5 });
          spawnMetT = Math.max(0.55, 1.35 - elapsed * 0.02);
        }

        for (let i = meteors.length - 1; i >= 0; i--) {
          const mt = meteors[i];
          mt.t += dt;
          if (mt.t >= mt.dur) {
            particles.spawnExplosion({ x: mt.x, y: 0.65, z: mt.z }, 1.0);
            spawnShockwave?.({ x: mt.x, y: 0.1, z: mt.z }, { color: 0xf97316, maxR: 3.4, duration: 0.35 });
            sm.triggerShake(0.32, 0.2);
            sfx.playExplosion();
            for (const ps of Object.values(pStates)) {
              const d = Math.hypot(ps.x - mt.x, ps.z - mt.z);
              if (d < 2.2 && ps.hitImmune <= 0) {
                ps.stun = 0.9;
                ps.hitImmune = 1.8;
                ps.score = Math.max(0, ps.score - 2);
                flashCharacterHit(meshes[ps.id], 0.35);
                spawnPopup?.({ x: ps.x, y: 2.2, z: ps.z }, "-2 💫", "#fca5a5", 1.05);
              }
            }
            meteors.splice(i, 1);
          }
        }

        for (const ps of Object.values(pStates)) {
          ps.cd = Math.max(0, ps.cd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
          const speed = ps.stun > 0 ? 0 : 7.6;

          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * 9);
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * 9);
          ps.x += ps.vx * dt;
          ps.z += ps.vz * dt;
          const dC = Math.hypot(ps.x, ps.z);
          if (dC > R - 0.6) {
            ps.x = (ps.x / dC) * (R - 0.6);
            ps.z = (ps.z / dC) * (R - 0.6);
          }
          if (Math.hypot(inp.dx, inp.dy) > 0.15 && ps.stun <= 0) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const trigger = isBot ? inp.action : (inp.actionSeq > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (trigger && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.25;
            ps.vx = Math.sin(ps.yaw) * 14;
            ps.vz = Math.cos(ps.yaw) * 14;
            particles.spawnDust({ x: ps.x, y: 0.15, z: ps.z }, 7);
            trails?.emitDashTrail(
              { x: ps.x, y: 0.7, z: ps.z },
              { x: ps.x - Math.sin(ps.yaw) * 1.4, y: 0.7, z: ps.z - Math.cos(ps.yaw) * 1.4 },
              0xfef08a
            );
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || o.stun > 0 || o.hitImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.2 && d > 0.01) {
                o.stun = 0.7;
                o.hitImmune = 1.9;
                o.vx = (dx / d) * 11;
                o.vz = (dz / d) * 11;
                const steal = Math.min(2, o.score);
                o.score -= steal;
                ps.score += steal;
                flashCharacterHit(meshes[o.id], 0.25);
                particles.spawnSparks({ x: o.x, y: 1.0, z: o.z }, 12);
                spawnShockwave?.({ x: o.x, y: 0.1, z: o.z }, { color: 0xfacc15, maxR: 2.6, duration: 0.26 });
                spawnPopup?.({ x: ps.x, y: 2.3, z: ps.z }, steal > 0 ? `+${steal} 🪙` : "STUN!", "#fde047", 1.0);
                sfx.playHit();
              }
            }
          }

          for (let i = pickups.length - 1; i >= 0; i--) {
            const pk = pickups[i];
            if (Math.hypot(ps.x - pk.x, ps.z - pk.z) < 1.15) {
              ps.score += pk.kind === "gem" ? 3 : 1;
              sfx.playCoin();
              particles.spawnSparkle({ x: pk.x, y: 0.9, z: pk.z }, pk.kind === "gem" ? 0xf43f5e : 0xfacc15, pk.kind === "gem" ? 12 : 8);
              spawnPopup?.({ x: pk.x, y: 2.1, z: pk.z }, pk.kind === "gem" ? "+3 💎" : "+1 🪙", pk.kind === "gem" ? "#fda4af" : "#fde047", pk.kind === "gem" ? 1.1 : 0.95);
              pickups.splice(i, 1);
            }
          }
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.25 : 0);
      }

      syncPickups();
      syncMeteors(emitTrail);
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
        pickups: pickups.map((p) => ({ id: p.id, x: Number(p.x.toFixed(1)), z: Number(p.z.toFixed(1)), kind: p.kind })),
        meteors: meteors.map((m) => ({ id: m.id, x: Number(m.x.toFixed(1)), z: Number(m.z.toFixed(1)), t: Number(m.t.toFixed(2)), dur: m.dur })),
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
      if (Array.isArray(snap.pickups)) pickups = snap.pickups;
      if (Array.isArray(snap.meteors)) meteors = snap.meteors;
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
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.25 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => ({
          playerId: id,
          score: pStates[id].score,
          label: `${pStates[id].score} lupu`,
        }))
        .sort((a, b) => b.score - a.score);
    },
  };
}
