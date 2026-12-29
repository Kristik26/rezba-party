import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createDangerZone, updateDangerZone, createArenaRim } from "../engine/arena-fx.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 16: Meteorický déšť (Survival / Uhýbání)
 * - Na otevřené kruhové aréně se objevují červené kruhy (1,2 s výstraha → dopad meteoritu)
 * - Přímý zásah = -1 HP (každý má 3 HP); tlaková vlna v okolí odhodí hráče
 * - Frekvence meteoritů roste; akční tlačítko = šťouch do soupeře
 */
export function createMeteorRain(ctx) {
  const { root, players, isHost, sm, particles, trails, spawnShockwave, spawnPopup } = ctx;
  sm.setAtmosphere({ bg: 0x1c0a0a, fogDensity: 0.011, hemiSky: 0xfdba74, hemiGround: 0x450a0a, sunColor: 0xfde68a, sunIntensity: 1.55 });
  sm.setArenaCamera(20, 16.5, 0, true);
  root.add(createSkyDome("volcano"));

  const ARENA_R = 9.6;
  const lava = new THREE.Mesh(
    new THREE.PlaneGeometry(150, 150),
    new THREE.MeshBasicMaterial({ map: getTexture("lava_sea") })
  );
  lava.rotation.x = -Math.PI / 2;
  lava.position.y = -1.5;
  root.add(lava);

  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(ARENA_R, ARENA_R + 0.6, 1.4, 32),
    new THREE.MeshStandardMaterial({ map: getTexture("arena_stone"), color: 0x78716c, roughness: 0.8 })
  );
  floor.position.y = -0.7;
  floor.receiveShadow = true;
  root.add(floor);

  const rim = createArenaRim({ shape: "circle", radius: ARENA_R, color: 0xf59e0b, skirtColor: 0x292524, y: 0.05 });
  const centerMark = new THREE.Mesh(
    new THREE.RingGeometry(3.1, 3.35, 28),
    new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
  );
  centerMark.rotation.x = -Math.PI / 2;
  centerMark.position.y = 0.025;
  root.add(rim, centerMark);

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 4.8;
    const z = Math.sin(ang) * 4.8;
    pStates[id] = { id, x, z, vx: 0, vz: 0, yaw: -ang, hp: 3, alive: true, invuln: 0, survive: 0, cd: 0, stun: 0, hitImmune: 0, lastSeq: 0 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });

  // Pool 12 meteoritů + výstražných kruhů
  const MAX_METEORS = 12;
  const meteors = [];
  const rockGeo = new THREE.DodecahedronGeometry(0.95, 0);

  for (let i = 0; i < MAX_METEORS; i++) {
    const group = new THREE.Group();
    const dz = createDangerZone(1.0, { color: 0xef4444, fillColor: 0xf97316 });
    const rock = new THREE.Mesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x451a03, emissive: 0xf97316, emissiveIntensity: 0.9, roughness: 0.6 }));
    rock.position.y = 14;
    group.add(dz, rock);
    group.visible = false;
    root.add(group);
    meteors.push({ x: 0, z: 0, r: 2.0, t: 0, dur: 1.2, active: false, group, dz, rock });
  }

  function spawnMeteor() {
    const slot = meteors.find((m) => !m.active);
    if (!slot) return;
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.sqrt(Math.random()) * (ARENA_R - 1.2);
    slot.x = Math.cos(ang) * dist;
    slot.z = Math.sin(ang) * dist;
    slot.r = 1.8 + Math.random() * 0.65;
    slot.t = 0;
    slot.dur = 1.2;
    slot.active = true;
  }

  function botInput(ps) {
    let dx = -ps.x * 0.15, dz = -ps.z * 0.15, action = false;
    for (const m of meteors) {
      if (!m.active) continue;
      const d = Math.hypot(ps.x - m.x, ps.z - m.z);
      if (d < m.r + 1.4 && d > 0.01) {
        dx += ((ps.x - m.x) / d) * 3.2;
        dz += ((ps.z - m.z) / d) * 3.2;
      }
    }
    if (ps.cd <= 0) {
      for (const o of Object.values(pStates)) {
        if (o.id !== ps.id && o.alive && Math.hypot(o.x - ps.x, o.z - ps.z) < 1.9) { action = true; break; }
      }
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action };
  }

  let elapsed = 0;
  let spawnTimer = 0.7;
  let trailAcc = 0;

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      trailAcc += dt;
      const emitTrail = trailAcc >= 0.035;
      if (emitTrail) trailAcc = 0;
      if (isHost) {
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnMeteor();
          if (elapsed > 14) spawnMeteor();
          if (elapsed > 28) spawnMeteor();
          spawnTimer = Math.max(0.45, 1.35 - elapsed * 0.02);
        }

        let aliveCount = 0;
        for (const ps of Object.values(pStates)) {
          if (!ps.alive) continue;
          aliveCount += 1;
          ps.survive = elapsed;
          ps.cd = Math.max(0, ps.cd - dt);
          ps.invuln = Math.max(0, ps.invuln - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);

          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
          const speed = ps.stun > 0 ? 1.5 : 7.4;
          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 4 : 10));
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 4 : 10));
          if (Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const trig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (trig && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.5;
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || !o.alive || o.hitImmune > 0 || o.invuln > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.0 && d > 0.01) {
                o.vx += (dx / d) * 14;
                o.vz += (dz / d) * 14;
                o.stun = 0.35;
                o.hitImmune = 1.35;
                flashCharacterHit(meshes[o.id], 0.25);
                particles.spawnSparks({ x: o.x, y: 1.0, z: o.z }, 12);
                spawnShockwave?.({ x: o.x, y: 0.1, z: o.z }, { color: 0xfef08a, maxR: 2.5, duration: 0.26 });
                spawnPopup?.({ x: o.x, y: 2.2, z: o.z }, "ŠŤOUCH!", "#fde047", 0.95);
                sfx.playHit();
              }
            }
          }

          ps.x += ps.vx * dt;
          ps.z += ps.vz * dt;
          const dr = Math.hypot(ps.x, ps.z);
          if (dr > ARENA_R - 0.55) {
            ps.x = (ps.x / dr) * (ARENA_R - 0.55);
            ps.z = (ps.z / dr) * (ARENA_R - 0.55);
          }
        }

        // Aktualizace meteoritů a dopadů
        for (const m of meteors) {
          if (!m.active) continue;
          m.t += dt;
          if (m.t >= m.dur) {
            m.active = false;
            particles.spawnExplosion({ x: m.x, y: 0.7, z: m.z }, 1.05);
            spawnShockwave?.({ x: m.x, y: 0.1, z: m.z }, { color: 0xf97316, maxR: m.r + 2.2, duration: 0.38 });
            sm.triggerShake(0.45, 0.24);
            sfx.playExplosion();

            for (const ps of Object.values(pStates)) {
              if (!ps.alive) continue;
              const dx = ps.x - m.x, dz = ps.z - m.z;
              const d = Math.hypot(dx, dz);
              if (d <= m.r) {
                if (ps.invuln <= 0) {
                  ps.hp -= 1;
                  ps.invuln = 1.0;
                  flashCharacterHit(meshes[ps.id], 0.35);
                  spawnPopup?.({ x: ps.x, y: 2.3, z: ps.z }, ps.hp <= 0 ? "💀 K.O.!" : "-1 ❤️", "#fca5a5", 1.15);
                  if (ps.hp <= 0) { ps.alive = false; aliveCount -= 1; }
                }
                const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0;
                ps.vx += nx * 13; ps.vz += nz * 13;
              } else if (d <= m.r + 2.3) {
                const nx = dx / d, nz = dz / d;
                ps.vx += nx * 9.5; ps.vz += nz * 9.5;
              }
            }
          }
        }

        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.5 : 0);
        if (aliveCount <= 1 && ids.length > 1) return { finished: true };
      }

      for (const m of meteors) {
        m.group.visible = m.active;
        if (!m.active) continue;
        const p = Math.min(1, m.t / m.dur);
        m.group.position.set(m.x, 0, m.z);
        m.dz.scale.set(m.r, 1, m.r);
        updateDangerZone(m.dz, p, elapsed);
        m.rock.position.y = (1 - p) * 16 + 0.5;
        m.rock.rotation.x += dt * 6;
        m.rock.rotation.y += dt * 8;
        m.rock.scale.setScalar(m.r * 0.45);
        if (emitTrail) {
          trails?.emit({ x: m.x, y: m.rock.position.y + 0.4, z: m.z }, 0xf97316, Math.max(0.2, 0.34 * m.r * 0.45), 0.24);
        }
      }

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.visible = ps.alive;
        if (ps.alive) {
          m.position.set(ps.x, 0, ps.z);
          m.rotation.y = ps.yaw;
          animateCharacterMesh(m, dt, elapsed, { speed: Math.hypot(ps.vx || 0, ps.vz || 0), stunned: (ps.stun || 0) > 0, active: id === myId, invuln: ps.invuln > 0 });
        }
      }

      return {
        finished: false,
        scores: ids.map((id) => ({
          id,
          score: pStates[id].alive ? `${"❤️".repeat(pStates[id].hp)}` : "KO",
          alive: pStates[id].alive,
        })),
      };
    },

    getSnapshot() {
      return {
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), y: Number(p.yaw.toFixed(2)), h: p.hp, a: p.alive ? 1 : 0, i: Number(p.invuln.toFixed(2)), st: p.stun > 0 ? 1 : 0, cd: Number(p.cd.toFixed(2)) },
          ])
        ),
        meteors: meteors.map((m) => (m.active ? [Number(m.x.toFixed(1)), Number(m.z.toFixed(1)), Number(m.r.toFixed(1)), Number(m.t.toFixed(2))] : null)),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.players) {
        for (const [id, sp] of Object.entries(snap.players)) {
          const ps = pStates[id];
          if (!ps) continue;
          ps.x += (sp.x - ps.x) * 0.5;
          ps.z += (sp.z - ps.z) * 0.5;
          ps.yaw = sp.y;
          ps.hp = sp.h;
          ps.alive = Boolean(sp.a);
          ps.invuln = sp.i || 0;
          ps.stun = sp.st ? 0.25 : 0;
          ps.cd = sp.cd || 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.5 : 0);
      }
      if (snap.meteors) {
        snap.meteors.forEach((smArr, i) => {
          if (!meteors[i]) return;
          if (!smArr) meteors[i].active = false;
          else { meteors[i].active = true; meteors[i].x = smArr[0]; meteors[i].z = smArr[1]; meteors[i].r = smArr[2]; meteors[i].t = smArr[3]; }
        });
      }
    },

    getResults() {
      return ids
        .map((id) => ({
          playerId: id,
          score: pStates[id].alive ? 1000 + pStates[id].hp * 10 : pStates[id].survive,
          label: pStates[id].alive ? `${pStates[id].hp} HP` : `${pStates[id].survive.toFixed(1)}s`,
        }))
        .sort((a, b) => b.score - a.score);
    },

    dispose() {
      rockGeo.dispose();
    },
  };
}
