import * as THREE from "three";
import { createCharacterMesh, createCrownMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 15: Krádež koruny (Honěná / Keep-away)
 * - Uprostřed arény s 6 překážkami leží zlatá koruna
 * - Držitel získává +1 b./s, je o 10 % pomalejší a viditelně září
 * - Dotykem ji ukradneš (nový držitel má 1 s imunitu); tlačítko = výpad/dash
 */
export function createCrownSteal(ctx) {
  const { root, players, isHost, sm, particles, trails, spawnShockwave, spawnPopup, myId: initMyId } = ctx;
  sm.setAtmosphere({ bg: 0x0f766e, fogDensity: 0.011, hemiSky: 0xecfdf5, hemiGround: 0x134e4a, sunColor: 0xfef08a, sunIntensity: 1.65 });
  sm.setArenaCamera(19, 16.5, 0, true);
  root.add(createSkyDome("temple"));

  const HALF = 9.0;
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(HALF * 2 + 1, 0.8, HALF * 2 + 1),
    new THREE.MeshStandardMaterial({ map: getTexture("arena_stone"), color: 0x5eead4, roughness: 0.56 })
  );
  floor.position.y = -0.4;
  floor.receiveShadow = true;
  root.add(floor);
  root.add(createArenaRim({ shape: "box", halfW: HALF + 0.45, halfD: HALF + 0.45, color: 0xfacc15, skirtColor: 0x134e4a, y: 0.06 }));

  const wallMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x334155, roughness: 0.72 });
  for (const [x, z, w, d] of [
    [0, -HALF - 0.4, HALF * 2 + 1.6, 0.8],
    [0, HALF + 0.4, HALF * 2 + 1.6, 0.8],
    [-HALF - 0.4, 0, 0.8, HALF * 2 + 1.6],
    [HALF + 0.4, 0, 0.8, HALF * 2 + 1.6],
  ]) {
    const wm = new THREE.Mesh(new THREE.BoxGeometry(w, 1.35, d), wallMat);
    wm.position.set(x, 0.65, z);
    wm.castShadow = true;
    root.add(wm);
  }

  // Královský zlatý medailon pod korunou
  const throneRing = new THREE.Mesh(
    new THREE.RingGeometry(1.35, 1.75, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
  );
  throneRing.rotation.x = -Math.PI / 2;
  throneRing.position.y = 0.025;
  root.add(throneRing);

  // 6 kamenných překážek
  const pillars = [
    { x: -4.2, z: -3.5, r: 1.0 },
    { x: 4.2, z: -3.5, r: 1.0 },
    { x: -4.2, z: 3.5, r: 1.0 },
    { x: 4.2, z: 3.5, r: 1.0 },
    { x: 0, z: -5.4, r: 0.9 },
    { x: 0, z: 5.4, r: 0.9 },
  ];
  const pillarCapMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x92400e, emissiveIntensity: 0.25, metalness: 0.65, roughness: 0.3 });
  for (const pl of pillars) {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(pl.r, pl.r * 1.05, 1.45, 12),
      new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x475569, roughness: 0.65 })
    );
    m.position.set(pl.x, 0.72, pl.z);
    m.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(pl.r * 1.08, pl.r * 1.08, 0.16, 12), pillarCapMat);
    cap.position.set(pl.x, 1.48, pl.z);
    root.add(m, cap);
  }

  const looseCrown = createCrownMesh();
  looseCrown.scale.setScalar(1.65);
  looseCrown.position.set(0, 1.2, 0);
  root.add(looseCrown);

  const auraLight = new THREE.PointLight(0xfacc15, 4.5, 9);
  auraLight.visible = false;
  root.add(auraLight);

  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.28, 22),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.visible = false;
  root.add(auraRing);

  let crownHolder = null;
  let crownImmune = 0;
  let elapsed = 0;
  let sparkleAcc = 0;

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 6.4;
    const z = Math.sin(ang) * 6.4;
    pStates[id] = { id, x, z, vx: 0, vz: 0, yaw: -ang, score: 0, cd: 0, lastSeq: 0, stun: 0, meleeCd: 0, lastAltSeq: 0, hitImmune: 0 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });
  sm.setFollowCamera(pStates[initMyId] || { x: 0, z: 0 }, { height: 13.4, back: 13.4, lookY: 0.4, lookAhead: 0.8, xFactor: 0.36, zFactor: 0.36, shadowHalf: 18, instant: true });

  function botInput(ps) {
    let dx = 0, dz = 0, action = false;
    if (!crownHolder) {
      dx = -ps.x; dz = -ps.z;
    } else if (crownHolder === ps.id) {
      let near = null, nd = 99;
      for (const o of Object.values(pStates)) {
        if (o.id === ps.id) continue;
        const d = Math.hypot(o.x - ps.x, o.z - ps.z);
        if (d < nd) { nd = d; near = o; }
      }
      if (near) {
        dx = ps.x - near.x; dz = ps.z - near.z;
        if (Math.abs(ps.x) > HALF * 0.72) dx -= ps.x * 0.8;
        if (Math.abs(ps.z) > HALF * 0.72) dz -= ps.z * 0.8;
        if (nd < 3.4 && ps.cd <= 0) action = true;
      }
    } else {
      const target = pStates[crownHolder];
      if (target) {
        dx = target.x - ps.x; dz = target.z - ps.z;
        if (Math.hypot(dx, dz) < 3.5 && ps.cd <= 0) action = true;
      }
    }
    let alt = false;
    if (ps.meleeCd <= 0 && ps.stun <= 0) {
      for (const o of Object.values(pStates)) {
        if (o.id !== ps.id && Math.hypot(o.x - ps.x, o.z - ps.z) < 2.15) { alt = true; break; }
      }
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action, alt };
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      sparkleAcc += dt;
      const emitSparkle = sparkleAcc >= 0.18;
      if (emitSparkle) sparkleAcc = 0;
      if (isHost) {
        crownImmune = Math.max(0, crownImmune - dt);
        if (crownHolder && pStates[crownHolder]) {
          pStates[crownHolder].score += dt * 1.0; // +1 bod / s
        }

        for (const ps of Object.values(pStates)) {
          ps.cd = Math.max(0, ps.cd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.meleeCd = Math.max(0, ps.meleeCd - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0, altSeq: 0 });
          const speed = ps.stun > 0 ? 0 : (ps.id === crownHolder ? 6.66 : 7.4); // o 10 % pomalejší držitel!

          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 4 : 9));
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 4 : 9));
          if (ps.stun <= 0 && Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const trig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (trig && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.5;
            ps.vx = Math.sin(ps.yaw) * 16.0;
            ps.vz = Math.cos(ps.yaw) * 16.0;
            particles.spawnDust({ x: ps.x, y: 0.15, z: ps.z }, 8);
            trails?.emitDashTrail(
              { x: ps.x, y: 0.7, z: ps.z },
              { x: ps.x - Math.sin(ps.yaw) * 1.5, y: 0.7, z: ps.z - Math.cos(ps.yaw) * 1.5 },
              0xfef08a
            );
          }

          const meleeTrig = isBot ? inp.alt : ((inp.altSeq || 0) > ps.lastAltSeq);
          if (!isBot) ps.lastAltSeq = inp.altSeq || ps.lastAltSeq;
          if (meleeTrig && ps.meleeCd <= 0 && ps.stun <= 0) {
            ps.meleeCd = 1.4;
            particles.spawnBurst({ x: ps.x + Math.sin(ps.yaw) * 0.9, y: 0.9, z: ps.z + Math.cos(ps.yaw) * 0.9 }, [0xfbbf24, 0xf97316], 10, 6, 0.55);
            let landedHit = false;
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || o.hitImmune > 0) continue;
              if (o.id === crownHolder && crownImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.4 && d > 0.01) {
                o.vx = (dx / d) * 11.5;
                o.vz = (dz / d) * 11.5;
                o.stun = Math.max(o.stun, 0.45);
                o.hitImmune = 0.95;
                flashCharacterHit(meshes[o.id], 0.3);
                particles.spawnSparks({ x: o.x, y: 1.0, z: o.z }, 12);
                spawnShockwave?.({ x: o.x, y: 0.1, z: o.z }, { color: 0xfbbf24, maxR: 2.6, duration: 0.28 });
                spawnPopup?.({ x: o.x, y: 2.2, z: o.z }, "STUN!", "#fde047", 0.95);
                landedHit = true;
              }
            }
            if (landedHit) { sfx.playHit(); sm.triggerShake(0.2, 0.12); }
          }

          ps.x = clamp(ps.x + ps.vx * dt, -HALF + 0.55, HALF - 0.55);
          ps.z = clamp(ps.z + ps.vz * dt, -HALF + 0.55, HALF - 0.55);

          for (const pl of pillars) {
            const dx = ps.x - pl.x, dz = ps.z - pl.z;
            const d = Math.hypot(dx, dz);
            const minD = pl.r + 0.55;
            if (d < minD && d > 0.01) {
              ps.x = pl.x + (dx / d) * minD;
              ps.z = pl.z + (dz / d) * minD;
            }
          }

          if (!crownHolder && Math.hypot(ps.x, ps.z) < 1.35) {
            crownHolder = ps.id;
            crownImmune = 1.0;
            sfx.playGoblet();
            particles.spawnSparkle({ x: ps.x, y: 1.8, z: ps.z }, 0xfacc15, 16);
            spawnShockwave?.({ x: ps.x, y: 0.12, z: ps.z }, { color: 0xfacc15, maxR: 4.0, duration: 0.36 });
            spawnPopup?.({ x: ps.x, y: 2.5, z: ps.z }, "👑 KORUNA!", "#fde047", 1.15);
            sm.triggerShake(0.28, 0.16);
          }
        }

        for (let i = 0; i < ids.length; i++) {
          for (let j = i + 1; j < ids.length; j++) {
            const a = pStates[ids[i]], b = pStates[ids[j]];
            const dx = b.x - a.x, dz = b.z - a.z;
            const d = Math.hypot(dx, dz);
            if (d < 1.25 && d > 0.01) {
              const nx = dx / d, nz = dz / d;
              if (crownImmune <= 0 && crownHolder === a.id) {
                crownHolder = b.id; crownImmune = 1.35;
                a.vx = -nx * 11; a.vz = -nz * 11; a.stun = 0.85;
                b.vx = nx * 5.5; b.vz = nz * 5.5;
                flashCharacterHit(meshes[a.id], 0.35);
                sfx.playHit();
                particles.spawnSparkle({ x: b.x, y: 1.8, z: b.z }, 0xfacc15, 16);
                spawnShockwave?.({ x: b.x, y: 0.12, z: b.z }, { color: 0xfacc15, maxR: 4.0, duration: 0.36 });
                spawnPopup?.({ x: b.x, y: 2.5, z: b.z }, "👑 KORUNA!", "#fde047", 1.15);
                sm.triggerShake(0.28, 0.16);
              } else if (crownImmune <= 0 && crownHolder === b.id) {
                crownHolder = a.id; crownImmune = 1.35;
                b.vx = nx * 11; b.vz = nz * 11; b.stun = 0.85;
                a.vx = -nx * 5.5; a.vz = -nz * 5.5;
                flashCharacterHit(meshes[b.id], 0.35);
                sfx.playHit();
                particles.spawnSparkle({ x: a.x, y: 1.8, z: a.z }, 0xfacc15, 16);
                spawnShockwave?.({ x: a.x, y: 0.12, z: a.z }, { color: 0xfacc15, maxR: 4.0, duration: 0.36 });
                spawnPopup?.({ x: a.x, y: 2.5, z: a.z }, "👑 KORUNA!", "#fde047", 1.15);
                sm.triggerShake(0.28, 0.16);
              }
            }
          }
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.5 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.4 : 0);
      }

      looseCrown.visible = !crownHolder;
      if (!crownHolder) {
        looseCrown.position.set(0, 1.15 + Math.sin(elapsed * 4) * 0.22, 0);
        looseCrown.rotation.y += dt * 2.5;
        auraLight.visible = false;
        auraRing.visible = false;
      } else if (pStates[crownHolder]) {
        const hp = pStates[crownHolder];
        auraLight.visible = true;
        auraLight.position.set(hp.x, 2.5, hp.z);
        auraRing.visible = true;
        auraRing.position.set(hp.x, 0.08, hp.z);
        const s = 1 + Math.sin(elapsed * 7) * 0.12;
        auraRing.scale.set(s, s, 1);
        if (emitSparkle) {
          particles.spawnSparkle({ x: hp.x + (Math.random() - 0.5) * 0.7, y: 1.4, z: hp.z + (Math.random() - 0.5) * 0.7 }, 0xfef08a, 2);
        }
      }

      const meCam = pStates[myId];
      if (meCam) {
        sm.setFollowCamera(meCam, { height: 13.4, back: 13.4, lookY: 0.4, lookAhead: 0.8, xFactor: 0.36, zFactor: 0.36, lerp: 4.5, shadowHalf: 18 });
      }

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.position.set(ps.x, 0, ps.z);
        m.rotation.y = ps.yaw;
        animateCharacterMesh(m, dt, elapsed, {
          speed: Math.hypot(ps.vx || 0, ps.vz || 0),
          stunned: ps.stun > 0,
          active: id === myId,
          hasCrown: id === crownHolder,
          invuln: crownImmune > 0 && id === crownHolder,
        });
      }

      return {
        finished: false,
        scores: ids.map((id) => ({ id, score: Math.floor(pStates[id].score), alive: true })),
      };
    },

    getSnapshot() {
      return {
        ch: crownHolder || "",
        ci: Number(crownImmune.toFixed(2)),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), y: Number(p.yaw.toFixed(2)), s: Number(p.score.toFixed(1)), cd: Number(p.cd.toFixed(2)), st: p.stun > 0 ? 1 : 0, mcd: Number(p.meleeCd.toFixed(2)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      crownHolder = snap.ch || null;
      crownImmune = snap.ci || 0;
      if (snap.players) {
        for (const [id, sp] of Object.entries(snap.players)) {
          const ps = pStates[id];
          if (!ps) continue;
          ps.x += (sp.x - ps.x) * 0.5;
          ps.z += (sp.z - ps.z) * 0.5;
          ps.yaw = sp.y;
          ps.score = sp.s;
          ps.cd = sp.cd || 0;
          ps.stun = sp.st ? 0.25 : 0;
          ps.meleeCd = sp.mcd || 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.5 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.4 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => ({
          playerId: id,
          score: Math.floor(pStates[id].score),
          label: `${Math.floor(pStates[id].score)} b.`,
        }))
        .sort((a, b) => b.score - a.score);
    },
  };
}
