import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 29: Pevnost přežití (1:00 zombie hordy + Boss Golemové)
 * - Kruhové hřbitovní nádvoří (R = 13.8) se 4 kamennými barikádami
 * - Každý hráč má 5 HP; ze 4 bran přichází rostoucí vlny zombií
 * - RÁZOVÁ VLNA (action): ničí zombie (+2 b., Boss +10 b. a upustí lékárničku +1 HP) a odstrkuje soupeře
 * - Výhra: poslední přeživší nebo nejvyšší skóre po 1:00
 */
export function createZombieSiege(ctx) {
  const { root, players, isHost, sm, particles, spawnShockwave, spawnPopup, setPromptHtml, myId: initMyId } = ctx;
  sm.setAtmosphere({ bg: 0x172554, fogDensity: 0.0085, hemiSky: 0xdbeafe, hemiGround: 0x334155, sunColor: 0xe2e8f0, sunIntensity: 1.55 });
  root.add(createSkyDome("night"));

  const ARENA_R = 13.8;
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(ARENA_R, ARENA_R + 1.0, 1.4, 32),
    new THREE.MeshStandardMaterial({ map: getTexture("cavern_floor"), color: 0x94a3b8, roughness: 0.82 })
  );
  floor.position.y = -0.7;
  floor.receiveShadow = true;
  root.add(floor);
  root.add(createArenaRim({ shape: "circle", radius: ARENA_R, color: 0x22c55e, skirtColor: 0x1e293b, y: 0.05 }));

  // 4 kamenné barikády
  const barMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0xd6d3d1, roughness: 0.72 });
  const barCapMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.3 });
  const barricades = [
    { x: -5.4, z: -5.4, r: 1.25 },
    { x: 5.4, z: -5.4, r: 1.25 },
    { x: -5.4, z: 5.4, r: 1.25 },
    { x: 5.4, z: 5.4, r: 1.25 },
  ];
  for (const b of barricades) {
    const bm = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.35, 2.0), barMat);
    bm.position.set(b.x, 0.67, b.z);
    bm.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.16, 2.14), barCapMat);
    cap.position.set(b.x, 1.4, b.z);
    root.add(bm, cap);
  }

  // 4 temné brány hřbitova (místa spawnu)
  const spawnGates = [
    { x: 0, z: -ARENA_R + 0.6 },
    { x: 0, z: ARENA_R - 0.6 },
    { x: -ARENA_R + 0.6, z: 0 },
    { x: ARENA_R - 0.6, z: 0 },
  ];
  const gateMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.55 });
  for (const sg of spawnGates) {
    const portal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.14, 14), gateMat);
    portal.position.set(sg.x, 0.06, sg.z);
    root.add(portal);
  }

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  const shockRings = {};
  const ringGeo = new THREE.RingGeometry(0.4, 3.2, 24);

  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 4.2;
    const z = Math.sin(ang) * 4.2;
    pStates[id] = {
      id, x, z, vx: 0, vz: 0, yaw: -ang,
      hp: 5, alive: true, invuln: 0, stun: 0, hitImmune: 0,
      survive: 0, kills: 0, score: 0, cd: 0, shockT: 0, lastSeq: 0,
    };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;

    const sr = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0, side: THREE.DoubleSide })
    );
    sr.rotation.x = -Math.PI / 2;
    sr.position.y = 0.18;
    root.add(sr);
    shockRings[id] = sr;
  });
  sm.setFollowCamera(pStates[initMyId] || { x: 0, z: 0 }, { height: 9.8, back: 11.0, lookY: 0.7, lookAhead: 1.6, xFactor: 0.72, zFactor: 0.72, shadowHalf: 22, instant: true });

  // Pool 24 zombií (0 = zelený pomalý, 1 = fialový rychlý, 2 = rudý Boss Golem 3 HP)
  const MAX_ZOMBIES = 24;
  const zGeo = new THREE.CapsuleGeometry(0.42, 0.55, 6, 10);
  const zombies = [];
  const zMeshes = [];
  for (let i = 0; i < MAX_ZOMBIES; i++) {
    const zm = new THREE.Mesh(
      zGeo,
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x14532d, emissiveIntensity: 0.4, roughness: 0.65 })
    );
    zm.castShadow = true;
    zm.visible = false;
    root.add(zm);
    zombies.push({ active: false, x: 0, z: 0, vx: 0, vz: 0, hp: 1, type: 0 });
    zMeshes.push(zm);
  }

  // Lékárničky (+1 HP z Boss Golema)
  const MAX_MEDS = 6;
  const meds = [];
  const medMeshes = [];
  const medGeo = new THREE.BoxGeometry(0.65, 0.5, 0.65);
  for (let i = 0; i < MAX_MEDS; i++) {
    const mm = new THREE.Mesh(
      medGeo,
      new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.65 })
    );
    mm.visible = false;
    root.add(mm);
    meds.push({ active: false, x: 0, z: 0 });
    medMeshes.push(mm);
  }

  function spawnZombie(wave, forceBoss = false) {
    const slot = zombies.find((z) => !z.active);
    if (!slot) return;
    const g = spawnGates[Math.floor(Math.random() * spawnGates.length)];
    slot.active = true;
    slot.x = g.x + (Math.random() - 0.5) * 1.4;
    slot.z = g.z + (Math.random() - 0.5) * 1.4;
    slot.vx = 0;
    slot.vz = 0;
    if (forceBoss) {
      slot.type = 2;
      slot.hp = 3;
    } else if (Math.random() < Math.min(0.45, 0.12 + wave * 0.06)) {
      slot.type = 1;
      slot.hp = 1;
    } else {
      slot.type = 0;
      slot.hp = 1;
    }
  }

  function spawnMed(x, z) {
    const slot = meds.find((m) => !m.active);
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.z = z;
  }

  function botInput(ps) {
    let dx = -ps.x * 0.12, dz = -ps.z * 0.12, action = false;
    // Seber lékárničku pokud chybí HP
    if (ps.hp < 5) {
      const m = meds.find((x) => x.active);
      if (m) { dx = m.x - ps.x; dz = m.z - ps.z; }
    }
    let closeZ = 0;
    for (const z of zombies) {
      if (!z.active) continue;
      const d = Math.hypot(ps.x - z.x, ps.z - z.z);
      if (d < 3.0) closeZ += 1;
      if (d < 5.0 && d > 0.01) {
        dx += ((ps.x - z.x) / d) * (5.0 - d) * 1.6;
        dz += ((ps.z - z.z) / d) * (5.0 - d) * 1.6;
      }
    }
    if (closeZ > 0 && ps.cd <= 0) action = true;
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action };
  }

  let elapsed = 0;
  let spawnTimer = 0.6;
  let nextBossAt = 18;

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      gateMat.opacity = 0.4 + Math.sin(elapsed * 5) * 0.2;
      const wave = 1 + Math.floor(elapsed / 15);

      if (isHost) {
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnZombie(wave, false);
          spawnTimer = Math.max(0.65, 1.95 - wave * 0.25);
        }
        if (elapsed >= nextBossAt) {
          spawnZombie(wave, true);
          nextBossAt += 20;
          particles.spawnBurst({ x: 0, y: 2.5, z: -ARENA_R + 1 }, [0xef4444, 0xfacc15], 20, 8, 1.1);
          spawnShockwave?.({ x: 0, y: 0.15, z: -ARENA_R + 1.2 }, { color: 0xef4444, maxR: 5.0, duration: 0.48 });
          spawnPopup?.({ x: 0, y: 2.8, z: -ARENA_R + 1.2 }, "👹 BOSS GOLEM!", "#fca5a5", 1.3);
          sfx.playExplosion();
        }

        let aliveList = Object.values(pStates).filter((p) => p.alive);
        for (const ps of aliveList) {
          ps.survive = elapsed;
          ps.cd = Math.max(0, ps.cd - dt);
          ps.invuln = Math.max(0, ps.invuln - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          ps.shockT = Math.max(0, ps.shockT - dt);

          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
          const speed = ps.stun > 0 ? 1.5 : 7.6;
          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 4 : 10));
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 4 : 10));
          if (ps.stun <= 0 && Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const trig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (trig && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.1;
            ps.shockT = 0.28;
            particles.spawnBurst({ x: ps.x, y: 0.6, z: ps.z }, [0xfacc15, 0xfef08a], 14, 8, 0.8);
            spawnShockwave?.({ x: ps.x, y: 0.15, z: ps.z }, { color: 0xfacc15, maxR: 3.6, duration: 0.3 });
            sm.triggerShake(0.18, 0.1);
            sfx.playHit();
            // Zranění zombií
            for (const z of zombies) {
              if (!z.active) continue;
              const dx = z.x - ps.x, dz = z.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 3.35) {
                z.hp -= 1;
                const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0;
                z.vx += nx * 13; z.vz += nz * 13;
                if (z.hp <= 0) {
                  z.active = false;
                  ps.kills += 1;
                  ps.score += z.type === 2 ? 10 : 2;
                  particles.spawnSparks({ x: z.x, y: 0.9, z: z.z }, z.type === 2 ? 18 : 10);
                  if (z.type === 2) {
                    particles.spawnExplosion({ x: z.x, y: 1.0, z: z.z }, 1.0);
                    spawnShockwave?.({ x: z.x, y: 0.12, z: z.z }, { color: 0xef4444, maxR: 4.5, duration: 0.42 });
                    spawnPopup?.({ x: z.x, y: 2.5, z: z.z }, "+10 💀 BOSS!", "#fde047", 1.25);
                    spawnMed(z.x, z.z);
                  } else {
                    spawnPopup?.({ x: z.x, y: 2.0, z: z.z }, "+2 🧟", "#86efac", 0.9);
                  }
                }
              }
            }
            // Šťouch do soupeřů (anti-spam)
            for (const o of aliveList) {
              if (o.id === ps.id || o.hitImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.55 && d > 0.01) {
                o.vx += (dx / d) * 14;
                o.vz += (dz / d) * 14;
                o.stun = 0.5;
                o.hitImmune = 1.6;
                flashCharacterHit(meshes[o.id], 0.28);
              }
            }
          }

          ps.x += ps.vx * dt;
          ps.z += ps.vz * dt;
          const dr = Math.hypot(ps.x, ps.z);
          if (dr > ARENA_R - 0.6) {
            ps.x = (ps.x / dr) * (ARENA_R - 0.6);
            ps.z = (ps.z / dr) * (ARENA_R - 0.6);
          }
          for (const b of barricades) {
            const dx = ps.x - b.x, dz = ps.z - b.z;
            const d = Math.hypot(dx, dz);
            const minD = b.r + 0.45;
            if (d < minD && d > 0.01) {
              ps.x = b.x + (dx / d) * minD;
              ps.z = b.z + (dz / d) * minD;
            }
          }
          // Lékárnička
          for (const m of meds) {
            if (m.active && Math.hypot(ps.x - m.x, ps.z - m.z) < 1.15 && ps.hp < 5) {
              m.active = false;
              ps.hp = Math.min(5, ps.hp + 1);
              if (ps.id === myId) sfx.playHeal();
              particles.spawnSparkle({ x: m.x, y: 0.9, z: m.z }, 0x4ade80, 14);
              spawnPopup?.({ x: ps.x, y: 2.3, z: ps.z }, "+1 ❤️", "#86efac", 1.1);
            }
          }
        }

        // Pohyb zombií a útok na hráče
        aliveList = Object.values(pStates).filter((p) => p.alive);
        for (const z of zombies) {
          if (!z.active) continue;
          let target = null, nd = 999;
          for (const p of aliveList) {
            const d = Math.hypot(p.x - z.x, p.z - z.z);
            if (d < nd) { nd = d; target = p; }
          }
          if (target) {
            const zSpd = z.type === 1 ? 4.8 : z.type === 2 ? 2.75 : 3.1;
            const dx = target.x - z.x, dz = target.z - z.z;
            const d = Math.hypot(dx, dz) || 1;
            z.vx += ((dx / d) * zSpd - z.vx) * Math.min(1, dt * 6);
            z.vz += ((dz / d) * zSpd - z.vz) * Math.min(1, dt * 6);
          }
          z.x += z.vx * dt;
          z.z += z.vz * dt;
          const zr = Math.hypot(z.x, z.z);
          if (zr > ARENA_R - 0.5) {
            z.x = (z.x / zr) * (ARENA_R - 0.5);
            z.z = (z.z / zr) * (ARENA_R - 0.5);
          }

          const hitR = z.type === 2 ? 1.35 : 0.96;
          for (const ps of aliveList) {
            if (!ps.alive || ps.invuln > 0) continue;
            if (Math.hypot(ps.x - z.x, ps.z - z.z) < hitR) {
              ps.hp -= 1;
              ps.invuln = 1.4;
              const dx = ps.x - z.x, dz = ps.z - z.z;
              const d = Math.hypot(dx, dz) || 1;
              ps.vx += (dx / d) * 12;
              ps.vz += (dz / d) * 12;
              flashCharacterHit(meshes[ps.id], 0.35);
              particles.spawnBurst({ x: ps.x, y: 1.0, z: ps.z }, 0xef4444, 14, 7, 0.9);
              spawnShockwave?.({ x: ps.x, y: 0.12, z: ps.z }, { color: 0xef4444, maxR: 2.8, duration: 0.28 });
              spawnPopup?.({ x: ps.x, y: 2.3, z: ps.z }, ps.hp <= 0 ? "💀 K.O.!" : "-1 ❤️", "#fca5a5", 1.1);
              sm.triggerShake(0.4, 0.22);
              sfx.playHit();
              if (ps.hp <= 0) ps.alive = false;
            }
          }
        }

        const aliveCount = Object.values(pStates).filter((p) => p.alive).length;
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.1 : 0);
        if (aliveCount <= 1 && ids.length > 1) return { finished: true };
      }

      // Vizuály zombií, lékárniček a rázových vln
      for (let i = 0; i < MAX_ZOMBIES; i++) {
        const z = zombies[i];
        const zm = zMeshes[i];
        zm.visible = z.active;
        if (z.active) {
          const sc = z.type === 2 ? 1.65 : z.type === 1 ? 0.92 : 1.05;
          zm.scale.setScalar(sc);
          zm.position.set(z.x, 0.72 * sc + Math.abs(Math.sin(elapsed * (z.type === 1 ? 10 : 6) + i)) * 0.14, z.z);
          zm.material.color.setHex(z.type === 2 ? 0xdc2626 : z.type === 1 ? 0xa855f7 : 0x22c55e);
          zm.material.emissive.setHex(z.type === 2 ? 0x7f1d1d : z.type === 1 ? 0x581c87 : 0x14532d);
        }
      }
      for (let i = 0; i < MAX_MEDS; i++) {
        medMeshes[i].visible = meds[i].active;
        if (meds[i].active) {
          medMeshes[i].position.set(meds[i].x, 0.55 + Math.sin(elapsed * 4 + i) * 0.14, meds[i].z);
          medMeshes[i].rotation.y += dt * 2.0;
        }
      }

      const me = pStates[myId];
      if (me?.alive) {
        sm.setFollowCamera(me, { height: 9.8, back: 11.0, lookY: 0.7, lookAhead: 1.6, xFactor: 0.72, zFactor: 0.72, lerp: 5.0, shadowHalf: 22 });
      } else {
        sm.setArenaCamera(22.5, 21.0, 0, false);
      }

      setPromptHtml(`
        <div class="mg-prompt-card" style="border-color:#22c55e;">
          <div class="mg-prompt-q" style="margin:0;color:#86efac;font-size:13px;">
            🧟 Vlna ${wave} • Rázová vlna ničí zombie (+2 b.) i Bossy (+10 b., 🩹)!
          </div>
        </div>
      `);

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.visible = ps.alive;
        if (ps.alive) {
          m.position.set(ps.x, 0, ps.z);
          m.rotation.y = ps.yaw;
          animateCharacterMesh(m, dt, elapsed, {
            speed: Math.hypot(ps.vx || 0, ps.vz || 0),
            stunned: (ps.stun || 0) > 0,
            invuln: ps.invuln > 0,
            active: id === myId,
          });
        }
        const sr = shockRings[id];
        if (ps.shockT > 0 && ps.alive) {
          sr.visible = true;
          sr.position.set(ps.x, 0.18, ps.z);
          const k = 1 - ps.shockT / 0.28;
          sr.scale.setScalar(0.35 + k * 0.85);
          sr.material.opacity = (1 - k) * 0.85;
        } else {
          sr.visible = false;
        }
      }

      return {
        finished: false,
        scores: ids.map((id) => ({
          id,
          score: pStates[id].alive ? `${"❤️".repeat(pStates[id].hp)} ${pStates[id].score}b` : "KO",
          alive: pStates[id].alive,
        })),
      };
    },

    getSnapshot() {
      return {
        el: Number(elapsed.toFixed(2)),
        zb: zombies.map((z) => (z.active ? [Number(z.x.toFixed(1)), Number(z.z.toFixed(1)), z.type] : null)),
        md: meds.map((m) => (m.active ? [Number(m.x.toFixed(1)), Number(m.z.toFixed(1))] : null)),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            {
              x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), y: Number(p.yaw.toFixed(2)),
              h: p.hp, a: p.alive ? 1 : 0, s: p.score, i: Number(p.invuln.toFixed(2)),
              st: p.stun > 0 ? 1 : 0, sk: Number(p.shockT.toFixed(2)), cd: Number(p.cd.toFixed(2)),
            },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.el !== undefined) elapsed = snap.el;
      if (Array.isArray(snap.zb)) {
        snap.zb.forEach((sz, i) => {
          if (!zombies[i]) return;
          if (!sz) zombies[i].active = false;
          else { zombies[i].active = true; zombies[i].x = sz[0]; zombies[i].z = sz[1]; zombies[i].type = sz[2]; }
        });
      }
      if (Array.isArray(snap.md)) {
        snap.md.forEach((smArr, i) => {
          if (!meds[i]) return;
          if (!smArr) meds[i].active = false;
          else { meds[i].active = true; meds[i].x = smArr[0]; meds[i].z = smArr[1]; }
        });
      }
      if (snap.players) {
        for (const [id, sp] of Object.entries(snap.players)) {
          const ps = pStates[id];
          if (!ps) continue;
          ps.vx = (sp.x - ps.x) * 8;
          ps.vz = (sp.z - ps.z) * 8;
          ps.x += (sp.x - ps.x) * 0.45;
          ps.z += (sp.z - ps.z) * 0.45;
          ps.yaw = sp.y;
          ps.hp = sp.h;
          ps.alive = Boolean(sp.a);
          ps.score = sp.s;
          ps.invuln = sp.i || 0;
          ps.stun = sp.st ? 0.25 : 0;
          ps.shockT = sp.sk || 0;
          ps.cd = sp.cd || 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.1 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => {
          const ps = pStates[id];
          const total = Math.round(ps.survive * 2) + ps.score + (ps.alive ? 500 : 0);
          return {
            playerId: id,
            score: total,
            label: ps.alive ? `${ps.hp} HP · ${ps.kills} KO` : `${ps.survive.toFixed(1)}s · ${ps.kills} KO`,
          };
        })
        .sort((a, b) => b.score - a.score);
    },

    dispose() {
      zGeo.dispose();
      medGeo.dispose();
      ringGeo.dispose();
    },
  };
}
