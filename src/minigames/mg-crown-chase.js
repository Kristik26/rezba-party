import * as THREE from "three";
import { createCharacterMesh, createCrownMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 3: Hon na korunu
 * Uzavřené nádvoří s odrážecími sloupky a zlatou korunou. Kdo ji drží, nabírá body (+10/s).
 */
export function createCrownChase(ctx) {
  const { root, players, isHost, sm, particles } = ctx;
  sm.setAtmosphere({ bg: 0x0f766e, fogDensity: 0.012, hemiSky: 0xecfdf5, hemiGround: 0x134e4a, sunColor: 0xfef08a, sunIntensity: 1.65 });
  sm.setArenaCamera(18, 16.5, 0, true);

  root.add(createSkyDome("temple"));

  const ARENA = 8.4;
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(ARENA * 2 + 1, 0.8, ARENA * 2 + 1),
    new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x5eead4, roughness: 0.58 })
  );
  floor.position.y = -0.4;
  floor.receiveShadow = true;
  root.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x334155, roughness: 0.72 });
  for (const [x, z, w, d] of [
    [0, -ARENA - 0.5, ARENA * 2 + 2, 1],
    [0, ARENA + 0.5, ARENA * 2 + 2, 1],
    [-ARENA - 0.5, 0, 1, ARENA * 2 + 2],
    [ARENA + 0.5, 0, 1, ARENA * 2 + 2],
  ]) {
    const wMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 1.3, d), wallMat);
    wMesh.position.set(x, 0.6, z);
    wMesh.castShadow = true;
    root.add(wMesh);
  }

  // Odrážecí bumpery
  const bumpers = [
    { x: -3.6, z: -3.6, r: 1.05 },
    { x: 3.6, z: -3.6, r: 1.05 },
    { x: -3.6, z: 3.6, r: 1.05 },
    { x: 3.6, z: 3.6, r: 1.05 },
  ];
  for (const bp of bumpers) {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(bp.r, bp.r, 1.2, 14),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.25, roughness: 0.35 })
    );
    m.position.set(bp.x, 0.6, bp.z);
    m.castShadow = true;
    root.add(m);
  }

  const looseCrown = createCrownMesh();
  looseCrown.scale.setScalar(1.6);
  looseCrown.position.set(0, 1.2, 0);
  root.add(looseCrown);

  let crownHolder = null;
  let crownX = 0, crownZ = 0;
  let crownImmune = 0;
  let elapsed = 0;

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 5.6;
    const z = Math.sin(ang) * 5.6;
    pStates[id] = { id, x, z, vx: 0, vz: 0, yaw: -ang, score: 0, cd: 0, lastSeq: 0, stun: 0 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });

  function botInput(ps) {
    let dx = 0, dz = 0, action = false;
    if (!crownHolder) {
      dx = crownX - ps.x;
      dz = crownZ - ps.z;
    } else if (crownHolder === ps.id) {
      // Utíkej od nejbližšího soupeře
      let near = null, nd = 99;
      for (const o of Object.values(pStates)) {
        if (o.id === ps.id) continue;
        const d = Math.hypot(o.x - ps.x, o.z - ps.z);
        if (d < nd) { nd = d; near = o; }
      }
      if (near) {
        dx = ps.x - near.x;
        dz = ps.z - near.z;
        if (Math.abs(ps.x) > ARENA * 0.72) dx -= ps.x * 0.6;
        if (Math.abs(ps.z) > ARENA * 0.72) dz -= ps.z * 0.6;
        if (nd < 3.6 && ps.cd <= 0) action = true;
      }
    } else {
      const target = pStates[crownHolder];
      if (target) {
        dx = target.x - ps.x;
        dz = target.z - ps.z;
        if (Math.hypot(dx, dz) < 3.2 && ps.cd <= 0) action = true;
      }
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action };
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      if (isHost) {
        crownImmune = Math.max(0, crownImmune - dt);
        if (crownHolder && pStates[crownHolder]) {
          pStates[crownHolder].score += dt * 10;
        }

        for (const ps of Object.values(pStates)) {
          ps.cd = Math.max(0, ps.cd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
          const speed = ps.id === crownHolder ? 6.6 : 7.4;

          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 3 : 8));
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 3 : 8));
          if (Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const triggerAction = isBot ? inp.action : (inp.actionSeq > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (triggerAction && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.35;
            ps.vx = Math.sin(ps.yaw) * 15.5;
            ps.vz = Math.cos(ps.yaw) * 15.5;
            particles.spawnBurst({ x: ps.x, y: 0.7, z: ps.z }, 0xfef08a, 8, 5, 0.7);
          }

          ps.x = clamp(ps.x + ps.vx * dt, -ARENA + 0.55, ARENA - 0.55);
          ps.z = clamp(ps.z + ps.vz * dt, -ARENA + 0.55, ARENA - 0.55);

          // Odraz od bumperů
          for (const bp of bumpers) {
            const dx = ps.x - bp.x, dz = ps.z - bp.z;
            const d = Math.hypot(dx, dz);
            const minD = bp.r + 0.55;
            if (d < minD && d > 0.01) {
              const nx = dx / d, nz = dz / d;
              ps.x = bp.x + nx * minD;
              ps.z = bp.z + nz * minD;
              ps.vx = nx * 11;
              ps.vz = nz * 11;
            }
          }

          // Sebrání volné koruny
          if (!crownHolder && Math.hypot(ps.x - crownX, ps.z - crownZ) < 1.35) {
            crownHolder = ps.id;
            crownImmune = 1.1;
            sfx.playGoblet();
            particles.spawnBurst({ x: ps.x, y: 1.8, z: ps.z }, [0xfacc15, 0xfef08a], 18, 7, 1.0);
          }
        }

        // Krádež koruny srážkou
        for (let i = 0; i < ids.length; i++) {
          for (let j = i + 1; j < ids.length; j++) {
            const a = pStates[ids[i]], b = pStates[ids[j]];
            const dx = b.x - a.x, dz = b.z - a.z;
            const d = Math.hypot(dx, dz);
            if (d < 1.2 && d > 0.01) {
              const nx = dx / d, nz = dz / d;
              if (crownImmune <= 0 && crownHolder === a.id) {
                crownHolder = b.id;
                crownImmune = 1.25;
                a.vx -= nx * 11; a.vz -= nz * 11; a.stun = 0.35;
                flashCharacterHit(meshes[a.id], 0.25);
                sfx.playHit();
                particles.spawnBurst({ x: b.x, y: 1.9, z: b.z }, 0xfacc15, 16, 7, 1.0);
              } else if (crownImmune <= 0 && crownHolder === b.id) {
                crownHolder = a.id;
                crownImmune = 1.25;
                b.vx += nx * 11; b.vz += nz * 11; b.stun = 0.35;
                flashCharacterHit(meshes[b.id], 0.25);
                sfx.playHit();
                particles.spawnBurst({ x: a.x, y: 1.9, z: a.z }, 0xfacc15, 16, 7, 1.0);
              }
            }
          }
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.35 : 0);
      }

      // Volná koruna
      looseCrown.visible = !crownHolder;
      if (!crownHolder) {
        looseCrown.position.set(crownX, 1.15 + Math.sin(elapsed * 4) * 0.22, crownZ);
        looseCrown.rotation.y += dt * 2.5;
      }

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.position.set(ps.x, 0, ps.z);
        m.rotation.y = ps.yaw;
        animateCharacterMesh(m, dt, elapsed, {
          speed: Math.hypot(ps.vx || 0, ps.vz || 0),
          stunned: (ps.stun || 0) > 0,
          active: id === myId,
          hasCrown: id === crownHolder,
        });
      }

      return {
        finished: false,
        scores: ids.map((id) => ({ id, score: Math.round(pStates[id].score), alive: true })),
      };
    },

    getSnapshot() {
      return {
        ch: crownHolder || "",
        cx: Number(crownX.toFixed(2)),
        cz: Number(crownZ.toFixed(2)),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), yaw: Number(p.yaw.toFixed(2)), s: Math.round(p.score), cd: Number(p.cd.toFixed(2)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      crownHolder = snap.ch || null;
      if (snap.cx !== undefined) crownX = snap.cx;
      if (snap.cz !== undefined) crownZ = snap.cz;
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
          ps.cd = sp.cd || 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.35 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => ({
          playerId: id,
          score: Math.round(pStates[id].score),
          label: `${Math.round(pStates[id].score)} b.`,
        }))
        .sort((a, b) => b.score - a.score);
    },
  };
}
