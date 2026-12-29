import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 6: Král kopečku (Zónová bitka, 50 s)
 * - Bodovací kruh se každých 10 s přesune a postupně zmenšuje
 * - Posledních 15 s platí DVOJNÁSOBEK bodů (2×)!
 */
export function createKingHill(ctx) {
  const { root, players, isHost, sm, particles, spawnShockwave, spawnPopup, setPromptHtml } = ctx;
  sm.setAtmosphere({ bg: 0x0c4a6e, fogDensity: 0.011, hemiSky: 0xdbeafe, hemiGround: 0x166534, sunColor: 0xfef9c3, sunIntensity: 1.65 });
  sm.setArenaCamera(18.5, 17, 0, true);

  root.add(createSkyDome("tropical"));

  const R = 9.0;
  const hill = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R + 1.8, 1.8, 28),
    new THREE.MeshStandardMaterial({ map: getTexture("grass"), color: 0x5fd170, roughness: 0.85 })
  );
  hill.position.y = -0.9;
  hill.receiveShadow = true;
  root.add(hill);
  root.add(createArenaRim({ shape: "circle", radius: R + 0.16, color: 0x22c55e, skirtColor: 0x8b6b3e, y: 0.03 }));

  const beachSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(R + 1.25, R + 2.6, 0.85, 28),
    new THREE.MeshStandardMaterial({ map: getTexture("sand"), color: 0xf3daa0, roughness: 0.9 })
  );
  beachSkirt.position.y = -1.6;
  root.add(beachSkirt);

  // Bodovací kruh + rotující zlatý maják
  const zoneGroup = new THREE.Group();
  const zoneDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1, 32),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })
  );
  zoneDisc.rotation.x = -Math.PI / 2;
  zoneDisc.position.y = 0.05;
  const zoneWall = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 2.2, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
  );
  zoneWall.position.y = 1.1;
  const zoneBeacon = new THREE.Mesh(
    new THREE.TorusGeometry(1.02, 0.08, 6, 32),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.85 })
  );
  zoneBeacon.rotation.x = Math.PI / 2;
  zoneBeacon.position.y = 0.12;
  zoneGroup.add(zoneDisc, zoneWall, zoneBeacon);
  root.add(zoneGroup);

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 5.2;
    const z = Math.sin(ang) * 5.2;
    pStates[id] = { id, x, z, vx: 0, vz: 0, yaw: -ang, score: 0, cd: 0, stun: 0, hitImmune: 0, lastSeq: 0 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });

  const ZONE_SIZES = [3.8, 3.3, 2.8, 2.4, 2.1];
  let zoneIdx = 0;
  let zx = 0, zz = 0, zr = ZONE_SIZES[0];
  let nextMoveAt = 10.0;
  let elapsed = 0;
  const DURATION = 50;

  function moveZone() {
    zoneIdx = Math.min(ZONE_SIZES.length - 1, zoneIdx + 1);
    zr = ZONE_SIZES[zoneIdx];
    const a = Math.random() * Math.PI * 2;
    const dist = 2.0 + Math.random() * Math.max(1.2, R - zr - 2.6);
    zx = Math.cos(a) * dist;
    zz = Math.sin(a) * dist;
    particles.spawnSparkle({ x: zx, y: 0.8, z: zz }, { count: 10, spread: zr * 0.7, rise: 3.0 });
    spawnShockwave?.({ x: zx, y: 0, z: zz }, { color: 0xfacc15, maxR: zr + 2.2, duration: 0.42 });
    spawnPopup?.(zx, 2.2, zz, "⛰️ NOVÁ ZÓNA!", { color: "#fef08a" });
    sfx.playGoblet();
  }

  function botInput(ps) {
    let dx = zx - ps.x;
    let dz = zz - ps.z;
    const dZone = Math.hypot(dx, dz);
    let action = false;
    if (dZone < zr * 0.75) {
      // Uvnitř kruhu: šťouchej soupeře ven
      for (const o of Object.values(pStates)) {
        if (o.id === ps.id) continue;
        const d = Math.hypot(o.x - ps.x, o.z - ps.z);
        if (d < 2.25 && ps.cd <= 0) {
          dx = o.x - ps.x; dz = o.z - ps.z; action = true; break;
        }
      }
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action };
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      const isDouble = (DURATION - elapsed) <= 15;

      if (isHost) {
        if (elapsed >= nextMoveAt) {
          nextMoveAt += 10.0;
          moveZone();
        }

        for (const ps of Object.values(pStates)) {
          ps.cd = Math.max(0, ps.cd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
          const speed = ps.stun > 0 ? 1.5 : 7.5;

          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 3 : 9));
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 3 : 9));
          ps.x += ps.vx * dt;
          ps.z += ps.vz * dt;
          const dC = Math.hypot(ps.x, ps.z);
          if (dC > R - 0.55) {
            ps.x = (ps.x / dC) * (R - 0.55);
            ps.z = (ps.z / dC) * (R - 0.55);
          }
          if (Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const atkTrig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (atkTrig && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.2;
            sfx.playHit();
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || o.hitImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.3 && d > 0.01) {
                o.vx += (dx / d) * 16;
                o.vz += (dz / d) * 16;
                o.stun = 0.4;
                o.hitImmune = 1.25;
                flashCharacterHit(meshes[o.id], 0.25);
                spawnShockwave?.({ x: o.x, y: 0, z: o.z }, { color: 0xfacc15, maxR: 2.6, duration: 0.28 });
                spawnPopup?.(o.x, 2.1, o.z, "💥 AU!", { color: "#fca5a5" });
              }
            }
          }

          if (Math.hypot(ps.x - zx, ps.z - zz) <= zr) {
            ps.score += dt * (isDouble ? 20 : 10);
          }
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.2 : 0);
      }

      zoneGroup.position.set(zx, 0, zz);
      zoneDisc.scale.set(zr, zr, 1);
      zoneWall.scale.set(zr, 1, zr);
      const zCol = isDouble ? 0xf97316 : 0xfacc15;
      zoneDisc.material.color.setHex(zCol);
      zoneWall.material.color.setHex(zCol);
      zoneBeacon.scale.setScalar(zr * (1 + Math.sin(elapsed * (isDouble ? 12 : 5)) * 0.04));
      zoneBeacon.material.color.setHex(isDouble ? 0xfb7185 : 0xfef08a);
      zoneBeacon.position.y = 0.14 + Math.sin(elapsed * 4) * 0.06;
      if (Math.random() < dt * (isDouble ? 5.5 : 2.5)) {
        particles.spawnSparkle({ x: zx, y: 0.3, z: zz }, { colors: isDouble ? [0xf97316, 0xfef08a, 0xfb7185] : [0xfacc15, 0xfef08a], count: 1, spread: zr * 0.8, rise: 2.0 });
      }

      setPromptHtml(`
        <div class="mg-prompt-card" style="border-color:${isDouble ? "#f97316" : "#facc15"};">
          <div class="mg-prompt-q" style="margin:0;color:${isDouble ? "#fdba74" : "#fef08a"};">
            ${isDouble ? "🔥 POSLEDNÍCH 15s: 2× BODY!" : "⛰️ Stůj v zářícím kruhu (+10 b./s)"}
          </div>
        </div>
      `);

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.position.set(ps.x, 0, ps.z);
        m.rotation.y = ps.yaw;
        animateCharacterMesh(m, dt, elapsed, {
          speed: Math.hypot(ps.vx || 0, ps.vz || 0),
          stunned: (ps.stun || 0) > 0,
          active: id === myId,
        });
      }

      return {
        finished: false,
        scores: ids.map((id) => ({ id, score: Math.round(pStates[id].score), alive: true })),
      };
    },

    getSnapshot() {
      return {
        zx: Number(zx.toFixed(1)), zz: Number(zz.toFixed(1)), zr: Number(zr.toFixed(2)),
        el: Number(elapsed.toFixed(2)),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), yaw: Number(p.yaw.toFixed(2)), s: Math.round(p.score), st: p.stun > 0 ? 1 : 0, cd: Number(p.cd.toFixed(2)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.zx !== undefined) zx = snap.zx;
      if (snap.zz !== undefined) zz = snap.zz;
      if (snap.zr !== undefined) zr = snap.zr;
      if (snap.el !== undefined) elapsed = snap.el;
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
          ps.cd = sp.cd || 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.2 : 0);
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
