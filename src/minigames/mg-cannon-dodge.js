import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createStylizedWaterMaterial, updateWaterMaterial } from "../engine/water-shader.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 10: Dělová palba
 * 6 pirátských děl pálí napříč dřevěnou palubou! Uhýbej koulím pomocí sprintu a sbírej dublony (+5 b.).
 */
export function createCannonDodge(ctx) {
  const { root, players, isHost, sm, particles, trails, spawnShockwave, spawnPopup } = ctx;
  sm.setAtmosphere({ bg: 0x7c2d12, fogDensity: 0.011, hemiSky: 0xfed7aa, hemiGround: 0x3b0764, sunColor: 0xfde047, sunIntensity: 1.6 });
  sm.setArenaCamera(17.5, 17.5, 0, true);

  root.add(createSkyDome("sunset"));

  // Dřevěná pirátská paluba
  const HALF = 7.6;
  const seaMat = createStylizedWaterMaterial({
    deepColor: 0x0c4a6e,
    shallowColor: 0x0284c7,
    foamColor: 0xe0f2fe,
    islands: [[0, 0, HALF * 1.15]],
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(130, 130), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -2.2;
  root.add(sea);

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(HALF * 2, 1.2, HALF * 2),
    new THREE.MeshStandardMaterial({ map: getTexture("wood"), roughness: 0.78 })
  );
  deck.position.y = -0.6;
  deck.receiveShadow = true;
  root.add(deck);

  const railMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 });
  for (const [x, z, w, d] of [
    [0, -HALF, HALF * 2 + 0.6, 0.45],
    [0, HALF, HALF * 2 + 0.6, 0.45],
    [-HALF, 0, 0.45, HALF * 2 + 0.6],
    [HALF, 0, 0.45, HALF * 2 + 0.6],
  ]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), railMat);
    r.position.set(x, 0.25, z);
    root.add(r);
  }
  const bollardGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.85, 8);
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7, roughness: 0.28 });
  for (const [bx, bz] of [[-HALF, -HALF], [HALF, -HALF], [-HALF, HALF], [HALF, HALF]]) {
    const bol = new THREE.Mesh(bollardGeo, bollardMat);
    bol.position.set(bx, 0.42, bz);
    bol.castShadow = true;
    root.add(bol);
  }

  // 6 Pirátských děl kolem paluby
  const cannonDefs = [
    { x: -4.2, z: -HALF - 1.3, dx: 0, dz: 1 },
    { x: 4.2,  z: -HALF - 1.3, dx: 0, dz: 1 },
    { x: -4.2, z: HALF + 1.3,  dx: 0, dz: -1 },
    { x: 4.2,  z: HALF + 1.3,  dx: 0, dz: -1 },
    { x: -HALF - 1.3, z: 0,    dx: 1, dz: 0 },
    { x: HALF + 1.3,  z: 0,    dx: -1, dz: 0 },
  ];
  const cannonMeshes = cannonDefs.map((cd) => {
    const g = new THREE.Group();
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.58, 1.9, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 })
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.y = 0.75;
    barrel.castShadow = true;
    const warnLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.48, HALF * 2 + 1.2),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    warnLine.rotation.x = -Math.PI / 2;
    warnLine.position.set(0, 0.08, HALF + 1.2);
    warnLine.visible = false;
    g.add(barrel, warnLine);
    g.position.set(cd.x, 0, cd.z);
    g.lookAt(cd.x + cd.dx * 5, 0, cd.z + cd.dz * 5);
    g.userData = { warnLine };
    root.add(g);
    return g;
  });

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 3.0;
    const z = Math.sin(ang) * 3.0;
    pStates[id] = { id, x, z, vx: 0, vz: 0, yaw: -ang, hp: 3, alive: true, deathTime: 0, bonus: 0, cd: 0, invuln: 0, lastSeq: 0, meleeCd: 0, lastAltSeq: 0, stun: 0, hitImmune: 0 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });

  let warnings = []; // { cIdx, t }
  let balls = [];    // { id, x, z, vx, vz }
  let coins = [];    // { id, x, z }
  const ballMeshes = new Map();
  const coinMeshes = new Map();
  let seq = 1;
  let fireTimer = 1.1;
  let coinTimer = 1.5;
  let elapsed = 0;
  let trailAcc = 0;

  function syncBalls() {
    const keep = new Set(balls.map((b) => b.id));
    for (const [id, m] of ballMeshes.entries()) {
      if (!keep.has(id)) { root.remove(m); ballMeshes.delete(id); }
    }
    for (const b of balls) {
      let m = ballMeshes.get(b.id);
      if (!m) {
        m = new THREE.Mesh(
          new THREE.SphereGeometry(0.55, 10, 10),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x7c2d12, emissiveIntensity: 0.4, metalness: 0.8, roughness: 0.25 })
        );
        m.castShadow = true;
        root.add(m);
        ballMeshes.set(b.id, m);
      }
      m.position.set(b.x, 0.72, b.z);
    }
  }

  function syncCoins() {
    const keep = new Set(coins.map((c) => c.id));
    for (const [id, m] of coinMeshes.entries()) {
      if (!keep.has(id)) { root.remove(m); coinMeshes.delete(id); }
    }
    for (const c of coins) {
      let m = coinMeshes.get(c.id);
      if (!m) {
        m = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.45, 0.14, 12),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xb45309, emissiveIntensity: 0.5, metalness: 0.75, roughness: 0.2 })
        );
        m.rotation.x = Math.PI / 2;
        root.add(m);
        coinMeshes.set(c.id, m);
      }
      m.position.set(c.x, 0.75 + Math.sin(elapsed * 4 + c.id) * 0.15, c.z);
      m.rotation.z += 0.06;
    }
  }

  function botInput(ps) {
    let dx = 0, dz = 0, action = false;
    for (const b of balls) {
      const bx = ps.x - b.x, bz = ps.z - b.z;
      const d = Math.hypot(bx, bz);
      if (d < 3.4 && d > 0.05) {
        dx += (bx / d) * 3.5;
        dz += (bz / d) * 3.5;
        if (d < 1.9 && ps.cd <= 0) action = true;
      }
    }
    for (const w of warnings) {
      const cd = cannonDefs[w.cIdx];
      if (Math.abs(cd.dx) > 0 && Math.abs(ps.z - cd.z) < 1.4) dz += ps.z >= cd.z ? 2.5 : -2.5;
      if (Math.abs(cd.dz) > 0 && Math.abs(ps.x - cd.x) < 1.4) dx += ps.x >= cd.x ? 2.5 : -2.5;
    }
    if (coins[0]) {
      dx += (coins[0].x - ps.x) * 0.25;
      dz += (coins[0].z - ps.z) * 0.25;
    }
    let alt = false;
    if (ps.meleeCd <= 0 && ps.stun <= 0) {
      for (const o of Object.values(pStates)) {
        if (o.id !== ps.id && o.alive && Math.hypot(o.x - ps.x, o.z - ps.z) < 2.15) {
          alt = true;
          break;
        }
      }
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action, alt };
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      trailAcc += dt;
      const emitTrail = trailAcc >= 0.03;
      if (emitTrail) trailAcc = 0;
      updateWaterMaterial(seaMat, elapsed);

      if (isHost) {
        fireTimer -= dt;
        if (fireTimer <= 0) {
          const count = elapsed > 16 ? 2 : 1;
          for (let i = 0; i < count; i++) {
            const cIdx = Math.floor(Math.random() * cannonDefs.length);
            if (!warnings.some((w) => w.cIdx === cIdx)) warnings.push({ cIdx, t: 0.85 });
          }
          fireTimer = Math.max(0.75, 1.65 - elapsed * 0.025);
        }

        coinTimer -= dt;
        if (coinTimer <= 0 && coins.length < 4) {
          coins.push({ id: seq++, x: (Math.random() - 0.5) * 11, z: (Math.random() - 0.5) * 11 });
          coinTimer = 2.6;
        }

        for (let i = warnings.length - 1; i >= 0; i--) {
          const w = warnings[i];
          w.t -= dt;
          if (w.t <= 0) {
            const cd = cannonDefs[w.cIdx];
            const spd = 11.5 + elapsed * 0.16;
            balls.push({ id: seq++, x: cd.x, z: cd.z, vx: cd.dx * spd, vz: cd.dz * spd });
            particles.spawnSmoke({ x: cd.x + cd.dx * 1.1, y: 0.9, z: cd.z + cd.dz * 1.1 }, 8);
            particles.spawnSparks({ x: cd.x + cd.dx * 1.1, y: 0.85, z: cd.z + cd.dz * 1.1 }, 10);
            spawnShockwave?.({ x: cd.x + cd.dx * 1.0, y: 0.12, z: cd.z + cd.dz * 1.0 }, { color: 0xf97316, maxR: 2.4, duration: 0.26 });
            sfx.playExplosion();
            warnings.splice(i, 1);
          }
        }

        for (let i = balls.length - 1; i >= 0; i--) {
          const b = balls[i];
          b.x += b.vx * dt;
          b.z += b.vz * dt;
          if (Math.abs(b.x) > HALF + 3 || Math.abs(b.z) > HALF + 3) {
            balls.splice(i, 1);
          }
        }

        let aliveCount = 0;
        for (const ps of Object.values(pStates)) {
          if (!ps.alive) continue;
          aliveCount += 1;
          ps.cd = Math.max(0, ps.cd - dt);
          ps.invuln = Math.max(0, ps.invuln - dt);
          ps.meleeCd = Math.max(0, ps.meleeCd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0, altSeq: 0 });
          const spd = ps.stun > 0 ? 1.8 : 7.4;
          ps.vx += (inp.dx * spd - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 3 : 10));
          ps.vz += (inp.dy * spd - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 3 : 10));
          if (ps.stun <= 0 && Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const dashTrig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (dashTrig && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.2;
            ps.invuln = 0.35;
            ps.vx = Math.sin(ps.yaw) * 16.5;
            ps.vz = Math.cos(ps.yaw) * 16.5;
            particles.spawnDust({ x: ps.x, y: 0.15, z: ps.z }, 8);
            trails?.emitDashTrail(
              { x: ps.x, y: 0.7, z: ps.z },
              { x: ps.x - Math.sin(ps.yaw) * 1.5, y: 0.7, z: ps.z - Math.cos(ps.yaw) * 1.5 },
              0x38bdf8
            );
            sfx.playHop();
          }

          const meleeTrig = isBot ? inp.alt : ((inp.altSeq || 0) > ps.lastAltSeq);
          if (!isBot) ps.lastAltSeq = inp.altSeq || ps.lastAltSeq;
          if (meleeTrig && ps.meleeCd <= 0 && ps.stun <= 0) {
            ps.meleeCd = 1.35;
            particles.spawnBurst({ x: ps.x + Math.sin(ps.yaw) * 0.9, y: 0.9, z: ps.z + Math.cos(ps.yaw) * 0.9 }, [0xfbbf24, 0xf97316], 10, 6, 0.55);
            let landedHit = false;
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || !o.alive || o.hitImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.4 && d > 0.01) {
                o.vx = (dx / d) * 12.0;
                o.vz = (dz / d) * 12.0;
                o.stun = 0.5;
                o.hitImmune = 0.95;
                flashCharacterHit(meshes[o.id], 0.3);
                particles.spawnSparks({ x: o.x, y: 1.0, z: o.z }, 12);
                spawnShockwave?.({ x: o.x, y: 0.1, z: o.z }, { color: 0xfbbf24, maxR: 2.6, duration: 0.26 });
                spawnPopup?.({ x: o.x, y: 2.2, z: o.z }, "STUN!", "#fde047", 0.95);
                landedHit = true;
              }
            }
            if (landedHit) { sfx.playHit(); sm.triggerShake(0.2, 0.12); }
          }

          ps.x = clamp(ps.x + ps.vx * dt, -HALF + 0.6, HALF - 0.6);
          ps.z = clamp(ps.z + ps.vz * dt, -HALF + 0.6, HALF - 0.6);

          // Sběr dublonů
          for (let i = coins.length - 1; i >= 0; i--) {
            if (Math.hypot(ps.x - coins[i].x, ps.z - coins[i].z) < 1.15) {
              ps.bonus += 5;
              sfx.playCoin();
              particles.spawnSparkle({ x: coins[i].x, y: 0.9, z: coins[i].z }, 0xfacc15, 12);
              spawnPopup?.({ x: coins[i].x, y: 2.1, z: coins[i].z }, "+5 🪙", "#fde047", 1.05);
              coins.splice(i, 1);
            }
          }

          // Zásah dělovou koulí
          if (ps.invuln <= 0) {
            for (let i = balls.length - 1; i >= 0; i--) {
              const b = balls[i];
              if (Math.hypot(ps.x - b.x, ps.z - b.z) < 0.95) {
                ps.hp -= 1;
                ps.invuln = 1.0;
                flashCharacterHit(meshes[ps.id], 0.35);
                particles.spawnExplosion({ x: ps.x, y: 0.9, z: ps.z }, 0.95);
                spawnShockwave?.({ x: ps.x, y: 0.12, z: ps.z }, { color: 0xef4444, maxR: 3.6, duration: 0.34 });
                spawnPopup?.({ x: ps.x, y: 2.3, z: ps.z }, ps.hp <= 0 ? "💀 K.O.!" : "-1 ❤️", "#fca5a5", 1.15);
                sm.triggerShake(0.4, 0.2);
                sfx.playHit();
                balls.splice(i, 1);
                if (ps.hp <= 0) {
                  ps.alive = false;
                  ps.deathTime = elapsed;
                }
                break;
              }
            }
          }
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.2 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.35 : 0);
        if (aliveCount <= 1 && ids.length > 1) return { finished: true };
      }

      // Update varování u děl
      cannonMeshes.forEach((cm, idx) => {
        const active = warnings.some((w) => w.cIdx === idx);
        cm.userData.warnLine.visible = active;
        if (active) cm.userData.warnLine.material.opacity = Math.sin(elapsed * 26) > 0 ? 0.65 : 0.2;
      });
      syncBalls();
      if (emitTrail) {
        for (const b of balls) {
          trails?.emit({ x: b.x, y: 0.72, z: b.z }, 0xf97316, 0.28, 0.22);
        }
      }
      syncCoins();

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.position.set(ps.x, ps.alive ? 0 : -1.5, ps.z);
        m.rotation.y = ps.yaw;
        m.visible = ps.alive;
        animateCharacterMesh(m, dt, elapsed, {
          speed: Math.hypot(ps.vx || 0, ps.vz || 0),
          stunned: (ps.stun || 0) > 0,
          invuln: ps.invuln > 0,
          active: id === myId,
        });
      }

      return {
        finished: false,
        scores: ids.map((id) => {
          const ps = pStates[id];
          const sc = (ps.alive ? Math.round(elapsed * 2) : Math.round((ps.deathTime || 0) * 2)) + ps.bonus;
          return { id, score: sc, alive: ps.alive };
        }),
      };
    },

    getSnapshot() {
      return {
        el: Number(elapsed.toFixed(2)),
        w: warnings.map((x) => ({ cIdx: x.cIdx, t: Number(x.t.toFixed(2)) })),
        b: balls.map((x) => ({ id: x.id, x: Number(x.x.toFixed(1)), z: Number(x.z.toFixed(1)) })),
        c: coins.map((x) => ({ id: x.id, x: Number(x.x.toFixed(1)), z: Number(x.z.toFixed(1)) })),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), yaw: Number(p.yaw.toFixed(2)), hp: p.hp, a: p.alive ? 1 : 0, dt: p.deathTime || 0, bn: p.bonus, i: Number(p.invuln.toFixed(2)), cd: Number(p.cd.toFixed(2)), mcd: Number(p.meleeCd.toFixed(2)), st: p.stun > 0 ? 1 : 0 },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.el !== undefined) elapsed = snap.el;
      if (Array.isArray(snap.w)) warnings = snap.w;
      if (Array.isArray(snap.b)) balls = snap.b;
      if (Array.isArray(snap.c)) coins = snap.c;
      if (snap.players) {
        for (const [id, sp] of Object.entries(snap.players)) {
          const ps = pStates[id];
          if (!ps) continue;
          ps.vx = (sp.x - ps.x) * 8;
          ps.vz = (sp.z - ps.z) * 8;
          ps.x += (sp.x - ps.x) * 0.45;
          ps.z += (sp.z - ps.z) * 0.45;
          ps.yaw = sp.yaw;
          ps.hp = sp.hp;
          ps.alive = Boolean(sp.a);
          ps.deathTime = sp.dt;
          ps.bonus = sp.bn;
          ps.invuln = sp.i || 0;
          ps.cd = sp.cd || 0;
          ps.meleeCd = sp.mcd || 0;
          ps.stun = sp.st ? 0.25 : 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.2 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.35 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => {
          const ps = pStates[id];
          const sc = (ps.alive ? elapsed + 5 : (ps.deathTime || 0)) * 2 + ps.bonus;
          return {
            playerId: id,
            score: sc,
            label: `${Math.round(sc)} b. (${ps.hp}❤️)`,
          };
        })
        .sort((a, b) => b.score - a.score);
    },
  };
}
