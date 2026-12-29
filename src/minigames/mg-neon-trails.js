import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { getAvatar } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 11: Neonové stopy (Survival / Tron aréna)
 * - Hráči se stále pohybují vpřed (ovládají směr zatáčení) a nechávají za sebou pevnou svítící stopu
 * - Náraz do vlastní stopy, cizí stopy nebo stěny = okamžité vyřazení
 * - Rychlost roste každých 10 s; akční tlačítko = krátký speed boost s cooldownem
 */
export function createNeonTrails(ctx) {
  const { root, players, isHost, sm, particles, trails, spawnShockwave, spawnPopup } = ctx;
  sm.setAtmosphere({ bg: 0x030712, fogDensity: 0.009, hemiSky: 0x38bdf8, hemiGround: 0x0f172a, hemiIntensity: 0.55, sunColor: 0x67e8f9, sunIntensity: 0.9 });
  sm.setArenaCamera(23.5, 17, 0, true);

  root.add(createSkyDome("night"));

  const HALF = 10.5;
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(HALF * 2, 0.8, HALF * 2),
    new THREE.MeshStandardMaterial({ map: getTexture("cyber_metal"), color: 0x334155, roughness: 0.42, metalness: 0.45 })
  );
  floor.position.y = -0.4;
  floor.receiveShadow = true;
  root.add(floor);
  root.add(createArenaRim({ shape: "box", halfW: HALF + 0.12, halfD: HALF + 0.12, color: 0x06b6d4, skirtColor: 0x020617, y: 0.06 }));

  const grid = new THREE.GridHelper(HALF * 2, 21, 0x06b6d4, 0x164e63);
  grid.position.y = 0.02;
  root.add(grid);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.8, roughness: 0.2 });
  for (const [x, z, w, d] of [
    [0, -HALF - 0.28, HALF * 2 + 1.1, 0.56],
    [0, HALF + 0.28, HALF * 2 + 1.1, 0.56],
    [-HALF - 0.28, 0, 0.56, HALF * 2 + 1.1],
    [HALF + 0.28, 0, 0.56, HALF * 2 + 1.1],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.0, d), wallMat);
    wall.position.set(x, 0.5, z);
    root.add(wall);
  }

  // Sdílená geometrie neonových bloků stopy (výborný výkon)
  const MAX_SEG_PER_PLAYER = 180;
  const segGeo = new THREE.BoxGeometry(0.46, 0.72, 0.46);

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  const trailMeshes = {};
  const trailMats = {};

  ids.forEach((id, i) => {
    const av = getAvatar(players[id].avatar);
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 6.8;
    const z = Math.sin(ang) * 6.8;
    const yaw = Math.atan2(-x, -z) + 0.88;
    pStates[id] = {
      id,
      x,
      z,
      yaw,
      alive: true,
      survive: 0,
      cd: 0,
      boost: 0,
      lastSeq: 0,
      lastTrailX: x,
      lastTrailZ: z,
      trail: [], // [{x, z}]
    };
    const m = createCharacterMesh(players[id].avatar);
    m.scale.setScalar(0.88);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;

    trailMeshes[id] = [];
    trailMats[id] = new THREE.MeshStandardMaterial({
      color: av.color,
      emissive: av.color,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
  });

  function addTrailVisual(id, x, z) {
    const arr = trailMeshes[id];
    const seg = new THREE.Mesh(segGeo, trailMats[id]);
    seg.position.set(x, 0.36, z);
    root.add(seg);
    arr.push(seg);
    if (arr.length > MAX_SEG_PER_PLAYER) {
      const old = arr.shift();
      root.remove(old);
    }
  }

  function isHazard(px, pz, ownerId) {
    if (Math.abs(px) >= HALF - 0.38 || Math.abs(pz) >= HALF - 0.38) return true;
    for (const oid of ids) {
      const tr = pStates[oid].trail;
      const limit = oid === ownerId ? Math.max(0, tr.length - 6) : tr.length;
      for (let k = 0; k < limit; k++) {
        if (Math.hypot(px - tr[k].x, pz - tr[k].z) < 0.56) return true;
      }
    }
    return false;
  }

  function botInput(ps) {
    const look = (angOffset, dist) => {
      const a = ps.yaw + angOffset;
      return isHazard(ps.x + Math.sin(a) * dist, ps.z + Math.cos(a) * dist, ps.id);
    };
    const dangerF = look(0, 1.9) || look(0, 3.0);
    const dangerL = look(0.68, 2.2);
    const dangerR = look(-0.68, 2.2);
    let steerYaw = ps.yaw;
    if (dangerF) {
      if (!dangerL && dangerR) steerYaw += 1.25;
      else if (!dangerR && dangerL) steerYaw -= 1.25;
      else steerYaw += (Math.sin(ps.x * 1.7 + ps.z) >= 0 ? 1.25 : -1.25);
    } else if (dangerL && !dangerR) {
      steerYaw -= 0.7;
    } else if (dangerR && !dangerL) {
      steerYaw += 0.7;
    } else {
      // Mírné stáčení ke středu arény
      const toCenter = Math.atan2(-ps.x, -ps.z);
      let diff = toCenter - ps.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.hypot(ps.x, ps.z) > 6.5) steerYaw += Math.sign(diff) * 0.45;
    }
    const boost = !dangerF && ps.cd <= 0 && Math.random() < 0.012;
    return { dx: Math.sin(steerYaw), dy: Math.cos(steerYaw), action: boost };
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  let elapsed = 0;
  let trailAcc = 0;

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      trailAcc += dt;
      const emitTrail = trailAcc >= 0.03;
      if (emitTrail) trailAcc = 0;
      const baseSpeed = 5.4 + Math.floor(elapsed / 10) * 0.85;

      if (isHost) {
        let aliveCount = 0;
        for (const ps of Object.values(pStates)) {
          if (!ps.alive) continue;
          aliveCount += 1;
          ps.survive = elapsed;
          ps.cd = Math.max(0, ps.cd - dt);
          ps.boost = Math.max(0, ps.boost - dt);

          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
          if (Math.hypot(inp.dx, inp.dy) > 0.18) {
            const desired = Math.atan2(inp.dx, inp.dy);
            const diff = normalizeAngle(desired - ps.yaw);
            const maxTurn = dt * 5.2;
            ps.yaw = normalizeAngle(ps.yaw + Math.max(-maxTurn, Math.min(maxTurn, diff)));
          }

          const trig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (trig && ps.cd <= 0) {
            ps.cd = 3.2;
            ps.boost = 0.55;
            if (ps.id === myId) sfx.playHop();
            particles.spawnBurst({ x: ps.x, y: 0.6, z: ps.z }, getAvatar(players[ps.id].avatar).color, 8, 5, 0.7);
            spawnShockwave?.({ x: ps.x, y: 0.1, z: ps.z }, { color: 0x22d3ee, maxR: 2.8, duration: 0.3 });
            spawnPopup?.({ x: ps.x, y: 2.1, z: ps.z }, "⚡ BOOST!", "#38bdf8", 0.9);
          }

          const spd = baseSpeed * (ps.boost > 0 ? 1.6 : 1.0);
          ps.x += Math.sin(ps.yaw) * spd * dt;
          ps.z += Math.cos(ps.yaw) * spd * dt;

          if (isHazard(ps.x, ps.z, ps.id)) {
            ps.alive = false;
            aliveCount -= 1;
            particles.spawnExplosion({ x: ps.x, y: 0.85, z: ps.z }, 1.15);
            spawnShockwave?.({ x: ps.x, y: 0.1, z: ps.z }, { color: 0xef4444, maxR: 4.4, duration: 0.42 });
            spawnPopup?.({ x: ps.x, y: 2.2, z: ps.z }, "💥 CRASH!", "#fca5a5", 1.15);
            sm.triggerShake(0.45, 0.25);
            sfx.playExplosion();
            continue;
          }

          if (Math.hypot(ps.x - ps.lastTrailX, ps.z - ps.lastTrailZ) >= 0.45) {
            ps.lastTrailX = ps.x;
            ps.lastTrailZ = ps.z;
            ps.trail.push({ x: ps.x, z: ps.z });
            if (ps.trail.length > MAX_SEG_PER_PLAYER) ps.trail.shift();
            addTrailVisual(ps.id, ps.x, ps.z);
          }
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 3.2 : 0);
        if (aliveCount <= 1 && ids.length > 1) {
          return { finished: true };
        }
      }

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.visible = ps.alive;
        if (ps.alive) {
          m.position.set(ps.x, 0, ps.z);
          m.rotation.y = ps.yaw;
          animateCharacterMesh(m, dt, elapsed, { speed: 7, active: id === myId, dashing: ps.boost > 0 });
          if (emitTrail && ps.boost > 0) {
            trails?.emit({ x: ps.x, y: 0.55, z: ps.z }, getAvatar(players[ps.id].avatar).color, 0.34, 0.24);
          }
        }
      }

      return {
        finished: false,
        scores: ids.map((id) => ({
          id,
          score: pStates[id].alive ? "ŽIJE" : "KO",
          alive: pStates[id].alive,
        })),
      };
    },

    getSnapshot() {
      return {
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            {
              x: Number(p.x.toFixed(2)),
              z: Number(p.z.toFixed(2)),
              y: Number(p.yaw.toFixed(2)),
              a: p.alive ? 1 : 0,
              cd: Number(p.cd.toFixed(2)),
              tc: p.trail.length,
              lx: Number(p.lastTrailX.toFixed(2)),
              lz: Number(p.lastTrailZ.toFixed(2)),
            },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap?.players) return;
      for (const [id, sp] of Object.entries(snap.players)) {
        const ps = pStates[id];
        if (!ps) continue;
        ps.x = sp.x;
        ps.z = sp.z;
        ps.yaw = sp.y;
        ps.alive = Boolean(sp.a);
        ps.cd = sp.cd || 0;
        if (sp.lx !== undefined && Math.hypot(sp.lx - ps.lastTrailX, sp.lz - ps.lastTrailZ) >= 0.42) {
          ps.lastTrailX = sp.lx;
          ps.lastTrailZ = sp.lz;
          ps.trail.push({ x: sp.lx, z: sp.lz });
          if (ps.trail.length > MAX_SEG_PER_PLAYER) ps.trail.shift();
          addTrailVisual(id, sp.lx, sp.lz);
        }
      }
      ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 3.2 : 0);
    },

    getResults() {
      return ids
        .map((id) => ({
          playerId: id,
          score: pStates[id].alive ? 9999 : pStates[id].survive,
          label: pStates[id].alive ? "Přežil!" : `${pStates[id].survive.toFixed(1)}s`,
        }))
        .sort((a, b) => b.score - a.score);
    },

    dispose() {
      segGeo.dispose();
      for (const id of ids) trailMats[id]?.dispose?.();
    },
  };
}
