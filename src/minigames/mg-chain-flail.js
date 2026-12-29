import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { getAvatar } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 18: Řetězový mlýn (Fyzikální PvP aréna)
 * - Každý hráč za sebou na pružném řetězu táhne těžkou ostnatou kouli
 * - Rychlým kroužením a švihem (boost tlačítko) roztočí kouli a zasahuje soupeře
 * - Zásah cizí koulí = silné odhození a -1 HP (ze 3 HP); pád z kruhové arény = okamžité KO
 */
export function createChainFlail(ctx) {
  const { root, players, isHost, sm, particles } = ctx;
  sm.setAtmosphere({ bg: 0x1c0a0a, fogDensity: 0.011, hemiSky: 0xfdba74, hemiGround: 0x450a0a, sunColor: 0xfef08a, sunIntensity: 1.55 });
  sm.setArenaCamera(19.5, 16.5, 0, true);
  root.add(createSkyDome("volcano"));

  const ARENA_R = 9.0;
  const CHAIN_LEN = 2.6;
  const BALL_R = 0.68;

  const lava = new THREE.Mesh(
    new THREE.PlaneGeometry(150, 150),
    new THREE.MeshBasicMaterial({ map: getTexture("lava_sea") })
  );
  lava.rotation.x = -Math.PI / 2;
  lava.position.y = -1.7;
  root.add(lava);

  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(ARENA_R, ARENA_R + 0.6, 1.4, 32),
    new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x94a3b8, roughness: 0.65 })
  );
  floor.position.y = -0.7;
  floor.receiveShadow = true;
  root.add(floor);

  // Kovová obruba a středový gladiátorský kruh arény
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA_R - 0.12, 0.16, 8, 36),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x92400e, emissiveIntensity: 0.3, metalness: 0.7, roughness: 0.25 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.03;
  const innerCircle = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 2.85, 28),
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  innerCircle.rotation.x = -Math.PI / 2;
  innerCircle.position.y = 0.025;
  root.add(rim, innerCircle);

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  const ballMeshes = {};
  const chainLines = {};
  const ballGeo = new THREE.SphereGeometry(BALL_R, 12, 10);
  const chainGeo = new THREE.CylinderGeometry(0.08, 0.08, 1, 6);

  ids.forEach((id, i) => {
    const av = getAvatar(players[id].avatar);
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 5.0;
    const z = Math.sin(ang) * 5.0;
    const bx = x + Math.cos(ang) * CHAIN_LEN;
    const bz = z + Math.sin(ang) * CHAIN_LEN;
    pStates[id] = {
      id, x, z, vx: 0, vz: 0, yaw: -ang,
      bx, bz, bvx: 0, bvz: 0,
      hp: 3, alive: true, invuln: 0, survive: 0, cd: 0, lastSeq: 0,
    };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;

    const bm = new THREE.Mesh(
      ballGeo,
      new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: av.color, emissiveIntensity: 0.3, metalness: 0.8, roughness: 0.25 })
    );
    bm.position.set(bx, 0.72, bz);
    bm.castShadow = true;
    root.add(bm);
    ballMeshes[id] = bm;

    const cm = new THREE.Mesh(
      chainGeo,
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.2 })
    );
    cm.rotation.x = Math.PI / 2;
    root.add(cm);
    chainLines[id] = cm;
  });

  function botInput(ps) {
    let dx = 0, dz = 0, action = false;
    // Drž se bezpečně dál od okraje
    const r = Math.hypot(ps.x, ps.z);
    if (r > ARENA_R - 2.0) {
      dx = -ps.x; dz = -ps.z;
    } else {
      let near = null, nd = 99;
      for (const o of Object.values(pStates)) {
        if (o.id === ps.id || !o.alive) continue;
        const d = Math.hypot(o.x - ps.x, o.z - ps.z);
        if (d < nd) { nd = d; near = o; }
      }
      if (near) {
        // Krouž kolem soupeře, ať se koule roztočí
        const toX = near.x - ps.x, toZ = near.z - ps.z;
        dx = toX * 0.55 - toZ * 0.8;
        dz = toZ * 0.55 + toX * 0.8;
        if (nd < 4.5 && ps.cd <= 0) action = true;
      }
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action };
  }

  let elapsed = 0;

  return {
    update(dt, inputs, myId) {
      elapsed += dt;

      if (isHost) {
        let aliveCount = 0;
        for (const ps of Object.values(pStates)) {
          if (!ps.alive) continue;
          aliveCount += 1;
          ps.survive = elapsed;
          ps.cd = Math.max(0, ps.cd - dt);
          ps.invuln = Math.max(0, ps.invuln - dt);

          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
          const speed = 7.4;
          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * 8.5);
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * 8.5);
          if (Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const trig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (trig && ps.cd <= 0) {
            ps.cd = 2.4;
            ps.vx += Math.sin(ps.yaw) * 11;
            ps.vz += Math.cos(ps.yaw) * 11;
            // Prudký tečný švih koulí!
            const rdx = ps.bx - ps.x, rdz = ps.bz - ps.z;
            const rd = Math.hypot(rdx, rdz) || 1;
            ps.bvx += (-rdz / rd) * 18;
            ps.bvz += (rdx / rd) * 18;
            particles.spawnBurst({ x: ps.bx, y: 0.9, z: ps.bz }, 0xfef08a, 10, 6, 0.7);
            if (ps.id === myId) sfx.playHop();
          }

          ps.x += ps.vx * dt;
          ps.z += ps.vz * dt;

          // 2D pružná vazba řetězu a setrvačnost koule
          ps.bvx *= Math.pow(0.86, dt * 10);
          ps.bvz *= Math.pow(0.86, dt * 10);
          ps.bx += ps.bvx * dt;
          ps.bz += ps.bvz * dt;
          const rdx = ps.bx - ps.x, rdz = ps.bz - ps.z;
          const rd = Math.hypot(rdx, rdz) || 0.01;
          if (rd > CHAIN_LEN) {
            const nx = rdx / rd, nz = rdz / rd;
            const over = rd - CHAIN_LEN;
            ps.bx = ps.x + nx * CHAIN_LEN;
            ps.bz = ps.z + nz * CHAIN_LEN;
            ps.bvx += -nx * over * 28 + ps.vx * 0.14;
            ps.bvz += -nz * over * 28 + ps.vz * 0.14;
          } else {
            // Lehký tah od hráče při rozběhu
            ps.bvx += ps.vx * dt * 2.2;
            ps.bvz += ps.vz * dt * 2.2;
          }

          if (Math.hypot(ps.x, ps.z) > ARENA_R + 0.35) {
            ps.alive = false;
            aliveCount -= 1;
            particles.spawnBurst({ x: ps.x, y: 0.3, z: ps.z }, [0xf97316, 0xef4444], 20, 9, 1.1);
            sfx.playExplosion();
          }
        }

        // Kolize cizí koule s hráčem
        for (const attacker of Object.values(pStates)) {
          if (!attacker.alive) continue;
          const bSpd = Math.hypot(attacker.bvx, attacker.bvz);
          if (bSpd < 3.4) continue;
          for (const victim of Object.values(pStates)) {
            if (!victim.alive || victim.id === attacker.id || victim.invuln > 0) continue;
            const dx = victim.x - attacker.bx, dz = victim.z - attacker.bz;
            const d = Math.hypot(dx, dz);
            if (d < BALL_R + 0.56) {
              const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0;
              victim.vx += nx * 16;
              victim.vz += nz * 16;
              victim.hp -= 1;
              victim.invuln = 0.9;
              flashCharacterHit(meshes[victim.id], 0.35);
              particles.spawnBurst({ x: victim.x, y: 1.0, z: victim.z }, [0xef4444, 0xfacc15], 20, 10, 1.1);
              sm.triggerShake(0.5, 0.25);
              sfx.playHit();
              if (victim.hp <= 0) {
                victim.alive = false;
                aliveCount -= 1;
              }
            }
          }
        }

        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 2.4 : 0);
        if (aliveCount <= 1 && ids.length > 1) return { finished: true };
      }

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        const bm = ballMeshes[id];
        const cm = chainLines[id];
        m.visible = ps.alive && (ps.invuln <= 0 || Math.sin(elapsed * 26) > 0);
        bm.visible = ps.alive;
        cm.visible = ps.alive;
        if (ps.alive) {
          m.position.set(ps.x, 0, ps.z);
          m.rotation.y = ps.yaw;
          animateCharacterMesh(m, dt, elapsed, { speed: Math.hypot(ps.vx || 0, ps.vz || 0), active: id === myId });
          bm.position.set(ps.bx, 0.72, ps.bz);
          const dx = ps.bx - ps.x, dz = ps.bz - ps.z;
          const dist = Math.hypot(dx, dz) || 0.1;
          cm.position.set((ps.x + ps.bx) / 2, 0.72, (ps.z + ps.bz) / 2);
          cm.scale.set(1, dist, 1);
          cm.lookAt(ps.bx, 0.72, ps.bz);
          cm.rotateX(Math.PI / 2);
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
            {
              x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), y: Number(p.yaw.toFixed(2)),
              bx: Number(p.bx.toFixed(2)), bz: Number(p.bz.toFixed(2)),
              h: p.hp, a: p.alive ? 1 : 0, i: Number(p.invuln.toFixed(2)), cd: Number(p.cd.toFixed(2)),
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
        ps.x += (sp.x - ps.x) * 0.5;
        ps.z += (sp.z - ps.z) * 0.5;
        ps.bx += (sp.bx - ps.bx) * 0.55;
        ps.bz += (sp.bz - ps.bz) * 0.55;
        ps.yaw = sp.y;
        ps.hp = sp.h;
        ps.alive = Boolean(sp.a);
        ps.invuln = sp.i || 0;
        ps.cd = sp.cd || 0;
      }
      ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 2.4 : 0);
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
      ballGeo.dispose();
      chainGeo.dispose();
    },
  };
}
