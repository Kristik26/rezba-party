import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createDangerZone, updateDangerZone, createArenaRim } from "../engine/arena-fx.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 1: Bombová aréna
 * Kruhová plošina nad lávou, která se postupně zmenšuje, prší na ni bomby a hráči se mohou šťouchat.
 */
export function createBombArena(ctx) {
  const { root, players, isHost, sm, particles, spawnShockwave, spawnPopup } = ctx;
  sm.setAtmosphere({ bg: 0x3b0a0a, fogDensity: 0.012, hemiSky: 0xffedd5, hemiGround: 0x450a0a, sunColor: 0xfed7aa, sunIntensity: 1.48 });
  sm.setArenaCamera(18.5, 17.5, 0, true);

  root.add(createSkyDome("volcano"));

  // Animovaná láva dole
  const lavaTex = getTexture("lava_sea");
  const lava = new THREE.Mesh(
    new THREE.PlaneGeometry(96, 96),
    new THREE.MeshBasicMaterial({ map: lavaTex })
  );
  lava.rotation.x = -Math.PI / 2;
  lava.position.y = -3.6;
  root.add(lava);

  // Sopečné sloupy kolem arény
  const pillarMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x44403c, roughness: 0.92, flatShading: true });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const h = 4.5 + (i % 2) * 3.0;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.35, h, 7), pillarMat);
    col.position.set(Math.cos(a) * 14.5, -2 + h * 0.5, Math.sin(a) * 14.5);
    root.add(col);
  }

  // Plošina (škálovatelná podle času)
  const INITIAL_R = 9.5;
  let arenaR = INITIAL_R;
  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(INITIAL_R, INITIAL_R + 0.5, 1.4, 30),
    new THREE.MeshStandardMaterial({ map: getTexture("arena_stone"), color: 0x94a3b8, roughness: 0.72 })
  );
  platform.position.y = -0.7;
  platform.receiveShadow = true;
  root.add(platform);

  const rim = createArenaRim({ shape: "circle", radius: INITIAL_R, color: 0xef4444, skirtColor: 0x292524, y: 0.05 });
  root.add(rim);

  const dangerRing = new THREE.Mesh(
    new THREE.RingGeometry(INITIAL_R - 0.55, INITIAL_R, 32),
    new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
  );
  dangerRing.rotation.x = -Math.PI / 2;
  dangerRing.position.y = 0.03;
  root.add(dangerRing);

  // Hráči
  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 4.5;
    const z = Math.sin(ang) * 4.5;
    pStates[id] = {
      id,
      x,
      y: 0,
      z,
      vx: 0,
      vz: 0,
      yaw: -ang,
      alive: true,
      deathTime: null,
      cd: 0,
      lastSeq: 0,
      stun: 0,
      hitImmune: 0,
    };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });

  // Bomby
  let bombs = [];
  const bombMeshes = new Map();
  let bombSeq = 1;
  let nextBombAt = 1.2;
  let elapsed = 0;

  function makeBombMesh() {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.45 })
    );
    ball.position.y = 0.55;
    ball.castShadow = true;
    const spark = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    spark.position.y = 1.16;
    const dz = createDangerZone(2.5, { color: 0xef4444, fillColor: 0xf97316 });
    g.add(ball, spark, dz);
    g.userData = { ball, spark, dz };
    return g;
  }

  function syncBombMeshes() {
    const activeIds = new Set(bombs.map((b) => b.id));
    for (const [bid, m] of bombMeshes.entries()) {
      if (!activeIds.has(bid)) {
        root.remove(m);
        bombMeshes.delete(bid);
      }
    }
    for (const b of bombs) {
      let m = bombMeshes.get(b.id);
      if (!m) {
        m = makeBombMesh();
        root.add(m);
        bombMeshes.set(b.id, m);
      }
      const p = 1 - Math.max(0, b.fuse / b.maxFuse);
      m.position.set(b.x, 0, b.z);
      m.userData.ball.position.y = b.y + 0.55;
      m.userData.ball.material.emissive.setHex(Math.sin(p * 26) > 0 ? 0xef4444 : 0x000000);
      m.userData.ball.material.emissiveIntensity = p * 1.4;
      m.userData.spark.position.y = b.y + 1.16;
      m.userData.spark.scale.setScalar(0.85 + Math.sin(elapsed * 28 + b.id) * 0.35);
      updateDangerZone(m.userData.dz, p, elapsed);
    }
  }

  function explodeBomb(b) {
    particles.spawnExplosion({ x: b.x, y: 0.7, z: b.z }, 1.1);
    spawnShockwave?.({ x: b.x, y: 0.1, z: b.z }, { color: 0xf97316, maxR: 3.8, duration: 0.36 });
    sm.triggerShake(0.45, 0.25);
    sfx.playExplosion();
    if (!isHost) return;
    for (const ps of Object.values(pStates)) {
      if (!ps.alive) continue;
      const dx = ps.x - b.x;
      const dz = ps.z - b.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 3.1) {
        const inv = dist > 0.05 ? 1 / dist : 1;
        const power = (1 - dist / 3.1) * 14 + 6;
        ps.vx += (dist > 0.05 ? dx * inv : Math.random() - 0.5) * power;
        ps.vz += (dist > 0.05 ? dz * inv : Math.random() - 0.5) * power;
        ps.stun = 0.35;
        flashCharacterHit(meshes[ps.id], 0.28);
      }
    }
  }

  function botInput(ps) {
    let dx = 0, dz = 0, action = false;
    // Běh pryč od bomb
    for (const b of bombs) {
      const bx = ps.x - b.x;
      const bz = ps.z - b.z;
      const d = Math.hypot(bx, bz);
      if (d < 4.2 && d > 0.01) {
        dx += (bx / d) * (4.2 - d) * 1.6;
        dz += (bz / d) * (4.2 - d) * 1.6;
      }
    }
    // Držet se uvnitř zmenšující se arény
    const distC = Math.hypot(ps.x, ps.z);
    if (distC > arenaR * 0.68) {
      dx -= (ps.x / distC) * 2.2;
      dz -= (ps.z / distC) * 2.2;
    }
    // Šťouch do blízkého soupeře
    let nearest = null, nd = 99;
    for (const o of Object.values(pStates)) {
      if (o.id === ps.id || !o.alive) continue;
      const d = Math.hypot(o.x - ps.x, o.z - ps.z);
      if (d < nd) { nd = d; nearest = o; }
    }
    if (nearest && nd < 2.2 && ps.cd <= 0) {
      dx = nearest.x - ps.x;
      dz = nearest.z - ps.z;
      action = true;
    } else if (nearest && distC < arenaR * 0.6 && bombs.length === 0) {
      dx += (nearest.x - ps.x) * 0.35;
      dz += (nearest.z - ps.z) * 0.35;
    }
    const len = Math.hypot(dx, dz);
    if (len > 1) { dx /= len; dz /= len; }
    return { dx, dy: dz, action };
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      lavaTex.offset.x += dt * 0.04;
      lavaTex.offset.y += dt * 0.025;

      if (isHost) {
        arenaR = Math.max(3.8, INITIAL_R - elapsed * 0.14);
        nextBombAt -= dt;
        if (nextBombAt <= 0) {
          const count = elapsed > 18 ? 2 : 1;
          for (let i = 0; i < count; i++) {
            const r = Math.random() * Math.max(1.5, arenaR - 1.2);
            const a = Math.random() * Math.PI * 2;
            const maxFuse = Math.max(1.35, 2.2 - elapsed * 0.02);
            bombs.push({ id: bombSeq++, x: Math.cos(a) * r, y: 7.5, z: Math.sin(a) * r, fuse: maxFuse, maxFuse });
          }
          nextBombAt = Math.max(0.85, 2.1 - elapsed * 0.035);
        }

        // Update bomb
        for (let i = bombs.length - 1; i >= 0; i--) {
          const b = bombs[i];
          b.fuse -= dt;
          b.y = Math.max(0, b.y - dt * 13);
          if (b.fuse <= 0) {
            explodeBomb(b);
            bombs.splice(i, 1);
          }
        }

        // Update players
        let aliveCount = 0;
        for (const ps of Object.values(pStates)) {
          if (!ps.alive) {
            if (ps.y > -5) ps.y -= dt * 11;
            continue;
          }
          aliveCount += 1;
          ps.cd = Math.max(0, ps.cd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);

          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, action: false, actionSeq: 0 });
          const speed = ps.stun > 0 ? 1.5 : 7.4;

          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 3 : 8));
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 3 : 8));
          ps.x += ps.vx * dt;
          ps.z += ps.vz * dt;

          if (Math.hypot(inp.dx, inp.dy) > 0.15) {
            ps.yaw = Math.atan2(inp.dx, inp.dy);
          }

          const triggerAction = isBot ? inp.action : (inp.actionSeq > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (triggerAction && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.2;
            ps.vx += Math.sin(ps.yaw) * 6;
            ps.vz += Math.cos(ps.yaw) * 6;
            sfx.playHit();
            particles.spawnBurst({ x: ps.x + Math.sin(ps.yaw) * 0.8, y: 0.9, z: ps.z + Math.cos(ps.yaw) * 0.8 }, 0xfef08a, 8, 5, 0.7);
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || !o.alive || o.hitImmune > 0) continue;
              const dx = o.x - ps.x;
              const dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.25 && d > 0.01) {
                o.vx += (dx / d) * 14.5;
                o.vz += (dz / d) * 14.5;
                o.stun = 0.35;
                o.hitImmune = 1.25;
                flashCharacterHit(meshes[o.id], 0.25);
                particles.spawnSparks({ x: o.x, y: 1.0, z: o.z }, 12);
                spawnShockwave?.({ x: o.x, y: 0.1, z: o.z }, { color: 0xfef08a, maxR: 2.5, duration: 0.26 });
                spawnPopup?.({ x: o.x, y: 2.2, z: o.z }, "ŠŤOUCH!", "#fde047", 0.95);
              }
            }
          }

          // Pád do lávy
          if (Math.hypot(ps.x, ps.z) > arenaR + 0.35) {
            ps.alive = false;
            ps.deathTime = elapsed;
            particles.spawnExplosion({ x: ps.x, y: 0.3, z: ps.z }, 0.95);
            spawnPopup?.({ x: ps.x, y: 2.1, z: ps.z }, "🔥 LÁVA!", "#fb923c", 1.15);
            sfx.playExplosion();
          }
        }

        // Kolize mezi hráči
        const aliveList = Object.values(pStates).filter((p) => p.alive);
        for (let i = 0; i < aliveList.length; i++) {
          for (let j = i + 1; j < aliveList.length; j++) {
            const a = aliveList[i], b = aliveList[j];
            const dx = b.x - a.x, dz = b.z - a.z;
            const d = Math.hypot(dx, dz);
            if (d < 1.05 && d > 0.001) {
              const push = (1.05 - d) * 0.5;
              const nx = dx / d, nz = dz / d;
              a.x -= nx * push; a.z -= nz * push;
              b.x += nx * push; b.z += nz * push;
            }
          }
        }

        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.2 : 0);
        if (aliveCount <= 1 && ids.length > 1) return { finished: true };
      }

      // Vizuál arény
      const scale = arenaR / INITIAL_R;
      platform.scale.set(scale, 1, scale);
      rim.scale.set(scale, 1, scale);
      dangerRing.scale.set(scale, scale, 1);
      syncBombMeshes();

      // Vizuál postav
      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.position.set(ps.x, ps.y, ps.z);
        m.rotation.y = ps.yaw;
        animateCharacterMesh(m, dt, elapsed, {
          speed: Math.hypot(ps.vx || 0, ps.vz || 0),
          stunned: (ps.stun || 0) > 0,
          ko: !ps.alive,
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
        arenaR: Number(arenaR.toFixed(2)),
        elapsed: Number(elapsed.toFixed(2)),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)), yaw: Number(p.yaw.toFixed(2)), alive: p.alive, dt: p.deathTime || 0, cd: Number(p.cd.toFixed(2)), st: p.stun > 0 ? 1 : 0 },
          ])
        ),
        bombs: bombs.map((b) => ({ id: b.id, x: Number(b.x.toFixed(2)), y: Number(b.y.toFixed(2)), z: Number(b.z.toFixed(2)), fuse: Number(b.fuse.toFixed(2)), maxFuse: b.maxFuse })),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.arenaR) arenaR = snap.arenaR;
      if (snap.elapsed) elapsed = snap.elapsed;
      if (Array.isArray(snap.bombs)) bombs = snap.bombs;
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
          ps.alive = sp.alive;
          ps.deathTime = sp.dt;
          ps.cd = sp.cd || 0;
          ps.stun = sp.st ? 0.2 : 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.2 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => {
          const ps = pStates[id];
          const val = ps.alive ? elapsed + 5 : (ps.deathTime || 0);
          return {
            playerId: id,
            score: val,
            label: ps.alive ? "Přežil! 🏆" : `${(ps.deathTime || 0).toFixed(1)} s`,
          };
        })
        .sort((a, b) => b.score - a.score);
    },
  };
}
