import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 5: Laserová ruleta (Postřehovka)
 * - 1 -> 2 -> 3 rotující laserové paprsky, postupně zrychlují a mění směr
 * - Pevné kolize mezi hráči (mohou se navzájem blokovat!)
 * - Skok přes laser
 */
export function createLaserSpin(ctx) {
  const { root, players, isHost, sm, particles, trails, spawnShockwave, spawnPopup } = ctx;
  sm.setAtmosphere({ bg: 0x1e1b4b, fogDensity: 0.012, hemiSky: 0xe0e7ff, hemiGround: 0x3b0764, sunColor: 0xfef3c7, sunIntensity: 1.5 });
  sm.setArenaCamera(16.5, 16.5, 0.5, true);

  root.add(createSkyDome("night"));

  const lavaTex = getTexture("lava_sea");
  const lava = new THREE.Mesh(
    new THREE.PlaneGeometry(96, 96),
    new THREE.MeshBasicMaterial({ map: lavaTex })
  );
  lava.rotation.x = -Math.PI / 2;
  lava.position.y = -3.8;
  root.add(lava);

  const R = 8.6;
  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R + 0.6, 1.4, 30),
    new THREE.MeshStandardMaterial({ map: getTexture("cyber_metal"), roughness: 0.45, metalness: 0.35 })
  );
  platform.position.y = -0.7;
  platform.receiveShadow = true;
  root.add(platform);

  root.add(createArenaRim({ shape: "circle", radius: R + 0.15, color: 0xf43f5e, skirtColor: 0x0f172a, y: 0.04 }));

  const colMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x64748b, roughness: 0.85 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 8.5, 8), colMat);
    col.position.set(Math.cos(a) * 13.5, 0.2, Math.sin(a) * 13.5);
    root.add(col);
  }

  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.4, 3.2, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.25 })
  );
  core.position.y = 1.6;
  core.castShadow = true;
  root.add(core);

  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.85),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e })
  );
  crystal.position.y = 3.8;
  root.add(crystal);

  const barMat = new THREE.MeshBasicMaterial({ color: 0xff2255 });
  const coreBeamMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfca5a5, transparent: true, opacity: 0.4, depthWrite: false });
  const makeBar = () => {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, R * 1.95, 8), barMat);
    beam.rotation.z = Math.PI / 2;
    beam.position.y = 0.65;
    const innerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, R * 1.95, 8), coreBeamMat);
    innerCore.rotation.z = Math.PI / 2;
    innerCore.position.y = 0.65;
    const aura = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, R * 1.95, 8), glowMat);
    aura.rotation.z = Math.PI / 2;
    aura.position.y = 0.65;
    g.add(aura, beam, innerCore);
    root.add(g);
    return g;
  };
  const bars = [makeBar(), makeBar(), makeBar()];
  bars[1].visible = false;
  bars[2].visible = false;

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2 + 0.6;
    const x = Math.cos(ang) * 5.2;
    const z = Math.sin(ang) * 5.2;
    pStates[id] = { id, x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw: -ang, alive: true, deathTime: 0, lastSeq: 0, stun: 0, meleeCd: 0, lastAltSeq: 0, hitImmune: 0 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });

  let beamAngle = 0;
  let beamSpeed = 1.55;
  let beamDir = 1;
  let beamCount = 1;
  let nextFlipAt = 8.5;
  let elapsed = 0;

  function activeAngles() {
    const out = [];
    for (let i = 0; i < beamCount; i++) {
      out.push(beamAngle + (i * Math.PI) / beamCount);
    }
    return out;
  }

  function distToBeam(px, pz, angle) {
    const ux = Math.cos(angle);
    const uz = -Math.sin(angle);
    const along = px * ux + pz * uz;
    if (Math.abs(along) > R) return 99;
    return Math.abs(-px * uz + pz * ux);
  }

  function botInput(ps) {
    let action = false, alt = false;
    const angles = activeAngles();
    for (const a of angles) {
      if (distToBeam(ps.x, ps.z, a) < 1.55 && ps.y <= 0.05 && Math.random() < 0.72) {
        action = true;
        break;
      }
    }
    if (ps.meleeCd <= 0 && ps.stun <= 0) {
      for (const o of Object.values(pStates)) {
        if (o.id !== ps.id && o.alive && Math.hypot(o.x - ps.x, o.z - ps.z) < 2.1 && Math.random() < 0.25) {
          alt = true;
          break;
        }
      }
    }
    const distC = Math.hypot(ps.x, ps.z) || 1;
    const tx = (ps.x / distC) * 5.4;
    const tz = (ps.z / distC) * 5.4;
    const dx = tx - ps.x;
    const dz = tz - ps.z;
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action, alt };
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      lavaTex.offset.x += dt * 0.05;
      lavaTex.offset.y += dt * 0.03;
      crystal.rotation.y += dt * 2.5;
      crystal.position.y = 3.8 + Math.sin(elapsed * 3.5) * 0.2;

      if (isHost) {
        if (elapsed >= 11 && beamCount < 2) { beamCount = 2; sfx.playCountdown(true); }
        if (elapsed >= 22 && beamCount < 3) { beamCount = 3; sfx.playCountdown(true); }

        nextFlipAt -= dt;
        if (nextFlipAt <= 0) {
          beamDir *= -1;
          nextFlipAt = 6.5 + Math.random() * 4.0;
          particles.spawnBurst({ x: 0, y: 3.6, z: 0 }, [0xf43f5e, 0xfacc15], 16, 7, 1.0);
        }
        beamSpeed = Math.min(3.1, 1.5 + elapsed * 0.045);
        beamAngle += beamDir * beamSpeed * dt;

        let aliveCount = 0;
        for (const ps of Object.values(pStates)) {
          if (!ps.alive) {
            if (ps.y > -6) ps.y -= dt * 11;
            continue;
          }
          aliveCount += 1;
          ps.stun = Math.max(0, ps.stun - dt);
          ps.meleeCd = Math.max(0, ps.meleeCd - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0, altSeq: 0 });
          const spd = ps.stun > 0 ? 1.5 : 7.0;

          ps.vx += (inp.dx * spd - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 2.5 : 9));
          ps.vz += (inp.dy * spd - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 2.5 : 9));

          const jumpTrig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (jumpTrig && ps.y <= 0.04 && ps.stun <= 0) {
            ps.vy = 11.4;
            sfx.playHop();
          }

          const meleeTrig = isBot ? inp.alt : ((inp.altSeq || 0) > ps.lastAltSeq);
          if (!isBot) ps.lastAltSeq = inp.altSeq || ps.lastAltSeq;
          if (meleeTrig && ps.meleeCd <= 0 && ps.stun <= 0) {
            ps.meleeCd = 1.35;
            particles.spawnBurst({ x: ps.x + Math.sin(ps.yaw) * 0.9, y: ps.y + 0.9, z: ps.z + Math.cos(ps.yaw) * 0.9 }, [0xfbbf24, 0xf97316], 10, 6, 0.55);
            let landedHit = false;
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || !o.alive || o.hitImmune > 0) continue;
              if (Math.abs(o.y - ps.y) > 1.8) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.35 && d > 0.01) {
                o.vx = (dx / d) * 11.5;
                o.vz = (dz / d) * 11.5;
                o.stun = 0.45;
                o.hitImmune = 0.95;
                flashCharacterHit(meshes[o.id], 0.3);
                particles.spawnBurst({ x: o.x, y: o.y + 1.0, z: o.z }, [0xfef08a, 0xef4444], 12, 7, 0.7);
                landedHit = true;
              }
            }
            if (landedHit) { sfx.playHit(); sm.triggerShake(0.2, 0.12); }
          }

          ps.vy -= 28 * dt;
          ps.y += ps.vy * dt;
          if (ps.y < 0 && Math.hypot(ps.x, ps.z) <= R + 0.25) { ps.y = 0; ps.vy = 0; }

          ps.x += ps.vx * dt;
          ps.z += ps.vz * dt;
          const dCenter = Math.hypot(ps.x, ps.z);
          if (dCenter < 1.85 && dCenter > 0.01) {
            ps.x = (ps.x / dCenter) * 1.85;
            ps.z = (ps.z / dCenter) * 1.85;
          }
          if (Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);
        }

        // Pevné kolize mezi hráči (blokování!)
        const aliveList = Object.values(pStates).filter((p) => p.alive);
        for (let i = 0; i < aliveList.length; i++) {
          for (let j = i + 1; j < aliveList.length; j++) {
            const a = aliveList[i], b = aliveList[j];
            if (Math.abs(a.y - b.y) > 1.2) continue;
            const dx = b.x - a.x, dz = b.z - a.z;
            const d = Math.hypot(dx, dz);
            if (d < 1.15 && d > 0.001) {
              const nx = dx / d, nz = dz / d;
              const overlap = (1.15 - d) * 0.5;
              a.x -= nx * overlap; a.z -= nz * overlap;
              b.x += nx * overlap; b.z += nz * overlap;
              a.vx -= nx * 2.2; a.vz -= nz * 2.2;
              b.vx += nx * 2.2; b.vz += nz * 2.2;
            }
          }
        }

        // Kolize s rotujícími lasery + pád do lávy
        const angles = activeAngles();
        for (const ps of aliveList) {
          if (ps.y < 0.78 && ps.stun <= 0) {
            if (angles.some((a) => distToBeam(ps.x, ps.z, a) < 0.56)) {
              const out = Math.hypot(ps.x, ps.z) || 1;
              ps.vx = (ps.x / out) * 15.5;
              ps.vz = (ps.z / out) * 15.5;
              ps.vy = 5.5;
              ps.stun = 0.55;
              flashCharacterHit(meshes[ps.id], 0.35);
              particles.spawnSparks({ x: ps.x, y: 0.9, z: ps.z }, [0xff2255, 0xfacc15], 16, 10);
              spawnShockwave?.({ x: ps.x, y: 0, z: ps.z }, { color: 0xf43f5e, maxR: 3.4, duration: 0.35 });
              spawnPopup?.(ps.x, 2.2, ps.z, "⚡ ZÁSAH!", { color: "#fb7185" });
              sm.triggerShake(0.35, 0.2);
              sfx.playHit();
            }
          }
          if (Math.hypot(ps.x, ps.z) > R + 0.45 || ps.y < -3.0) {
            ps.alive = false;
            ps.deathTime = elapsed;
            sfx.playExplosion();
          }
        }

        ctx.setCooldown(pStates[myId] && pStates[myId].y > 0.05 ? 0.8 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.35 : 0);
        if (aliveCount <= 1 && ids.length > 1) return { finished: true };
      }

      const angles = activeAngles();
      bars.forEach((b, i) => {
        b.visible = i < beamCount;
        if (b.visible) {
          b.rotation.y = angles[i];
          if (trails) {
            const a = angles[i];
            const tx = Math.cos(a) * (R * 0.92);
            const tz = -Math.sin(a) * (R * 0.92);
            trails.emit({ x: tx, y: 0.65, z: tz }, { color: 0xff2255, scale: 0.9, life: 0.2 });
            trails.emit({ x: -tx, y: 0.65, z: -tz }, { color: 0xfb7185, scale: 0.9, life: 0.2 });
          }
        }
      });

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.position.set(ps.x, ps.y, ps.z);
        m.rotation.y = ps.yaw;
        animateCharacterMesh(m, dt, elapsed, {
          speed: Math.hypot(ps.vx || 0, ps.vz || 0),
          stunned: (ps.stun || 0) > 0,
          ko: !ps.alive,
          inAir: ps.alive && ps.y > 0.08,
          active: id === myId,
        });
      }

      return {
        finished: false,
        scores: ids.map((id) => ({
          id,
          score: pStates[id].alive ? Math.round(elapsed * 10) : Math.round((pStates[id].deathTime || 0) * 10),
          alive: pStates[id].alive,
        })),
      };
    },

    getSnapshot() {
      return {
        ba: Number(beamAngle.toFixed(3)),
        bc: beamCount,
        el: Number(elapsed.toFixed(2)),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)), yaw: Number(p.yaw.toFixed(2)), a: p.alive ? 1 : 0, dt: p.deathTime || 0, st: p.stun > 0 ? 1 : 0, mcd: Number(p.meleeCd.toFixed(2)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.ba !== undefined) beamAngle = snap.ba;
      if (snap.bc !== undefined) beamCount = snap.bc;
      if (snap.el !== undefined) elapsed = snap.el;
      if (snap.players) {
        for (const [id, sp] of Object.entries(snap.players)) {
          const ps = pStates[id];
          if (!ps) continue;
          ps.vx = (sp.x - ps.x) * 8;
          ps.vz = (sp.z - ps.z) * 8;
          ps.x += (sp.x - ps.x) * 0.45;
          ps.y += (sp.y - ps.y) * 0.45;
          ps.z += (sp.z - ps.z) * 0.45;
          ps.yaw = sp.yaw;
          ps.alive = Boolean(sp.a);
          ps.deathTime = sp.dt;
          ps.stun = sp.st ? 0.25 : 0;
          ps.meleeCd = sp.mcd || 0;
        }
        ctx.setCooldown(pStates[myId] && pStates[myId].y > 0.05 ? 0.8 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.35 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => {
          const ps = pStates[id];
          return {
            playerId: id,
            score: ps.alive ? elapsed + 5 : (ps.deathTime || 0),
            label: ps.alive ? "Přeskákal! 🏆" : `${(ps.deathTime || 0).toFixed(1)} s`,
          };
        })
        .sort((a, b) => b.score - a.score);
    },
  };
}
