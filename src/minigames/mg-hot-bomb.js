import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 1: Horká bomba (Survival / Běhačka)
 * - 1 hráč má tikající bombu (+15 % rychlost)
 * - Dotykem ji předá soupeři
 * - Po vypršení bomba vybuchne a okamžitě se objeví nová s kratším časem
 */
export function createHotBomb(ctx) {
  const { root, players, isHost, sm, particles, spawnShockwave, spawnPopup, setPromptHtml, myId: initMyId } = ctx;
  sm.setAtmosphere({ bg: 0x451a03, fogDensity: 0.011, hemiSky: 0xffedd5, hemiGround: 0x451a03, sunColor: 0xfde047, sunIntensity: 1.55 });
  sm.setArenaCamera(18.5, 17, 0, true);

  root.add(createSkyDome("sunset"));

  const HALF = 8.4;
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(HALF * 2 + 1.2, 1.0, HALF * 2 + 1.2),
    new THREE.MeshStandardMaterial({ map: getTexture("arena_stone"), color: 0xf3e4c3, roughness: 0.72 })
  );
  floor.position.y = -0.5;
  floor.receiveShadow = true;
  root.add(floor);
  root.add(createArenaRim({ shape: "box", halfW: HALF + 0.6, halfD: HALF + 0.6, color: 0xf97316, skirtColor: 0x451a03, y: 0.04 }));

  const wallMat = new THREE.MeshStandardMaterial({ map: getTexture("wood"), roughness: 0.85 });
  for (const [x, z, w, d] of [
    [0, -HALF - 0.5, HALF * 2 + 2, 1],
    [0, HALF + 0.5, HALF * 2 + 2, 1],
    [-HALF - 0.5, 0, 1, HALF * 2 + 2],
    [HALF + 0.5, 0, 1, HALF * 2 + 2],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.35, d), wallMat);
    wall.position.set(x, 0.65, z);
    wall.castShadow = true;
    root.add(wall);
  }

  // Rohové sloupky a středový výstražný kruh arény
  const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.5 });
  const orbMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  for (const sx of [-HALF - 0.55, HALF + 0.55]) {
    for (const sz of [-HALF - 0.55, HALF + 0.55]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 2.2, 8), postMat);
      post.position.set(sx, 1.1, sz);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), orbMat);
      orb.position.set(sx, 2.35, sz);
      root.add(post, orb);
    }
  }
  const centerCircle = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.35, 28),
    new THREE.MeshBasicMaterial({ color: 0xb45309, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  centerCircle.rotation.x = -Math.PI / 2;
  centerCircle.position.y = 0.025;
  root.add(centerCircle);

  // 4 dřevěné bedny pro uhýbání / kličkování
  const crates = [
    { x: -3.8, z: -3.8, r: 1.15 },
    { x: 3.8, z: -3.8, r: 1.15 },
    { x: -3.8, z: 3.8, r: 1.15 },
    { x: 3.8, z: 3.8, r: 1.15 },
  ];
  for (const c of crates) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.4, 1.7), wallMat);
    m.position.set(c.x, 0.7, c.z);
    m.castShadow = true;
    root.add(m);
  }

  // Velká 3D tikající bomba nad nositelem
  const bombGroup = new THREE.Group();
  const bombBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0xef4444, emissiveIntensity: 0.4, roughness: 0.35 })
  );
  const spark = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  spark.position.set(0.28, 0.58, 0);
  const warnRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.05, 0.08, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85 })
  );
  warnRing.rotation.x = Math.PI / 2;
  warnRing.position.y = -2.1;
  bombGroup.add(bombBall, spark, warnRing);
  root.add(bombGroup);

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 5.2;
    const z = Math.sin(ang) * 5.2;
    pStates[id] = { id, x, z, vx: 0, vz: 0, yaw: -ang, alive: true, deathTime: 0, cd: 0, stun: 0, lastSeq: 0, meleeCd: 0, lastAltSeq: 0, hitImmune: 0 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });
  sm.setFollowCamera(pStates[initMyId] || { x: 0, z: 0 }, { height: 13.4, back: 13.4, lookY: 0.4, lookAhead: 0.8, xFactor: 0.36, zFactor: 0.36, shadowHalf: 18, instant: true });

  let holderId = ids[Math.floor(Math.random() * ids.length)];
  let baseFuse = 10.0;
  let bombTimer = baseFuse;
  let passImmune = 0.6;
  let lastPasserId = null;
  let passBackCd = 0;
  let fuseSparkT = 0;
  let elapsed = 0;

  function pickNextHolder() {
    const alive = ids.filter((id) => pStates[id].alive);
    if (alive.length <= 1) return null;
    baseFuse = Math.max(4.5, baseFuse - 1.35);
    bombTimer = baseFuse;
    passImmune = 0.9;
    lastPasserId = null;
    passBackCd = 0;
    for (const id of alive) pStates[id].stun = 0;
    return alive[Math.floor(Math.random() * alive.length)];
  }

  function updatePrompt() {
    const holder = holderId ? pStates[holderId] : null;
    const hName = holderId ? (players[holderId]?.name || "?") : "-";
    const urgent = bombTimer < 3.0;
    const stunTag = holder && holder.stun > 0 ? " (💫 OCHROMEN!)" : "";
    setPromptHtml(`
      <div class="mg-prompt-card" style="border-color:${urgent ? "#ef4444" : "#f97316"};">
        <div class="mg-prompt-q" style="margin:0;color:${urgent ? "#fca5a5" : "#fde047"};">
          💣 BOMBA: ${hName}${stunTag} • ${Math.max(0, bombTimer).toFixed(1)}s
        </div>
      </div>
    `);
  }

  function botInput(ps) {
    let dx = 0, dz = 0, action = false;
    if (ps.id === holderId) {
      const aliveCount = Object.values(pStates).filter((p) => p.alive).length;
      let near = null, nd = 99;
      for (const o of Object.values(pStates)) {
        if (o.id === ps.id || !o.alive) continue;
        if (aliveCount > 2 && passBackCd > 0 && o.id === lastPasserId) continue;
        const d = Math.hypot(o.x - ps.x, o.z - ps.z);
        if (d < nd) { nd = d; near = o; }
      }
      if (!near) {
        for (const o of Object.values(pStates)) {
          if (o.id === ps.id || !o.alive) continue;
          const d = Math.hypot(o.x - ps.x, o.z - ps.z);
          if (d < nd) { nd = d; near = o; }
        }
      }
      if (near) {
        dx = near.x - ps.x;
        dz = near.z - ps.z;
        if (nd < 4.5 && ps.cd <= 0 && ps.stun <= 0) action = true;
      }
    } else if (holderId && pStates[holderId]) {
      const h = pStates[holderId];
      dx = ps.x - h.x;
      dz = ps.z - h.z;
      const d = Math.hypot(dx, dz);
      if (Math.abs(ps.x) > HALF * 0.72) dx -= ps.x * 0.6;
      if (Math.abs(ps.z) > HALF * 0.72) dz -= ps.z * 0.6;
      if (d < 3.6 && ps.cd <= 0 && ps.stun <= 0) action = true;
    }
    let alt = false;
    if (ps.id !== holderId && ps.meleeCd <= 0 && ps.stun <= 0 && holderId && pStates[holderId]?.alive) {
      if (Math.hypot(pStates[holderId].x - ps.x, pStates[holderId].z - ps.z) < 2.2) alt = true;
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action, alt };
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;

      if (isHost) {
        passImmune = Math.max(0, passImmune - dt);
        passBackCd = Math.max(0, passBackCd - dt);
        bombTimer -= dt;

        // Výbuch bomby!
        if (holderId && pStates[holderId] && bombTimer <= 0) {
          const v = pStates[holderId];
          v.alive = false;
          v.deathTime = elapsed;
          particles.spawnExplosion({ x: v.x, y: 1.0, z: v.z }, { radius: 1.35, count: 28 });
          spawnShockwave?.({ x: v.x, y: 0, z: v.z }, { color: 0xef4444, maxR: 5.5, duration: 0.45 });
          spawnPopup?.(v.x, 2.3, v.z, "💥 BUM!", { color: "#fca5a5", scale: 1.25 });
          sm.triggerShake(0.65, 0.35);
          sfx.playExplosion();
          holderId = pickNextHolder();
        }

        const aliveList = Object.values(pStates).filter((p) => p.alive);
        if (aliveList.length <= 1 && ids.length > 1) return { finished: true };

        for (const ps of aliveList) {
          ps.cd = Math.max(0, ps.cd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.meleeCd = Math.max(0, ps.meleeCd - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0, altSeq: 0 });
          const speed = ps.stun > 0 ? 0 : (ps.id === holderId ? 8.4 : 7.3); // Nositel bomby je o ~15 % rychlejší!

          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 6 : 10));
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 6 : 10));
          if (ps.stun <= 0 && Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const dashTrig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (dashTrig && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.5;
            ps.vx = Math.sin(ps.yaw) * 16.0;
            ps.vz = Math.cos(ps.yaw) * 16.0;
            particles.spawnBurst({ x: ps.x, y: 0.6, z: ps.z }, 0xfef08a, 8, 5, 0.7);
            sfx.playHop();
          }

          const meleeTrig = isBot ? inp.alt : ((inp.altSeq || 0) > ps.lastAltSeq);
          if (!isBot) ps.lastAltSeq = inp.altSeq || ps.lastAltSeq;
          if (meleeTrig && ps.meleeCd <= 0 && ps.stun <= 0) {
            ps.meleeCd = 1.5;
            particles.spawnBurst({ x: ps.x + Math.sin(ps.yaw) * 0.9, y: 0.9, z: ps.z + Math.cos(ps.yaw) * 0.9 }, [0xfbbf24, 0xf97316], 10, 6, 0.55);
            let landedHit = false;
            for (const o of aliveList) {
              if (o.id === ps.id || o.hitImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.4 && d > 0.01) {
                o.vx = (dx / d) * 11.5;
                o.vz = (dz / d) * 11.5;
                o.stun = Math.max(o.stun, 0.45);
                o.hitImmune = 1.0;
                flashCharacterHit(meshes[o.id], 0.3);
                particles.spawnBurst({ x: o.x, y: 1.0, z: o.z }, [0xfef08a, 0xef4444], 12, 7, 0.7);
                landedHit = true;
              }
            }
            if (landedHit) { sfx.playHit(); sm.triggerShake(0.2, 0.12); }
          }

          ps.x = clamp(ps.x + ps.vx * dt, -HALF + 0.55, HALF - 0.55);
          ps.z = clamp(ps.z + ps.vz * dt, -HALF + 0.55, HALF - 0.55);

          for (const c of crates) {
            const dx = ps.x - c.x, dz = ps.z - c.z;
            const d = Math.hypot(dx, dz);
            const minD = c.r + 0.3;
            if (d < minD && d > 0.01) {
              ps.x = c.x + (dx / d) * minD;
              ps.z = c.z + (dz / d) * minD;
            }
          }
        }

        // Předání bomby dotykem (příjemce je krátce ochromen + anti-ping-pong)
        if (holderId && pStates[holderId]?.alive && passImmune <= 0 && pStates[holderId].stun <= 0) {
          const h = pStates[holderId];
          for (const o of aliveList) {
            if (o.id === holderId) continue;
            if (o.id === lastPasserId && passBackCd > 0 && aliveList.length > 2) continue;
            if (Math.hypot(o.x - h.x, o.z - h.z) < 1.38) {
              const dx = h.x - o.x, dz = h.z - o.z;
              const d = Math.hypot(dx, dz) || 1;
              lastPasserId = h.id;
              holderId = o.id;
              passImmune = 1.05;
              passBackCd = 1.55;
              o.stun = 0.85;
              o.vx = 0;
              o.vz = 0;
              h.vx = (dx / d) * 9.5;
              h.vz = (dz / d) * 9.5;
              flashCharacterHit(meshes[o.id], 0.35);
              particles.spawnSparks({ x: o.x, y: 1.5, z: o.z }, [0xf97316, 0xfacc15], 12, 8);
              spawnShockwave?.({ x: o.x, y: 0, z: o.z }, { color: 0xf97316, maxR: 3.0, duration: 0.3 });
              spawnPopup?.(o.x, 2.3, o.z, "💣 BOMBA!", { color: "#fde047" });
              sfx.playHit();
              break;
            }
          }
        }

        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.5 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.5 : 0);
      }

      // Vizuál bomby nad hlavou nositele
      const holder = holderId ? pStates[holderId] : null;
      bombGroup.visible = Boolean(holder && holder.alive);
      if (holder && holder.alive) {
        const pulse = 1 + Math.sin(elapsed * (bombTimer < 3 ? 28 : 12)) * 0.14;
        bombGroup.position.set(holder.x, 2.35 + Math.sin(elapsed * 8) * 0.1, holder.z);
        bombBall.scale.setScalar(pulse);
        bombBall.material.emissiveIntensity = Math.sin(elapsed * (bombTimer < 3 ? 28 : 12)) > 0 ? 1.6 : 0.25;
        fuseSparkT -= dt;
        if (fuseSparkT <= 0) {
          fuseSparkT = bombTimer < 3 ? 0.08 : 0.22;
          particles.spawnSparks({ x: holder.x + 0.28, y: 2.95, z: holder.z }, [0xfef08a, 0xf97316], bombTimer < 3 ? 4 : 2, 4.5);
        }
      }

      updatePrompt();

      const meCam = pStates[myId];
      if (meCam?.alive) {
        sm.setFollowCamera(meCam, { height: 13.4, back: 13.4, lookY: 0.4, lookAhead: 0.8, xFactor: 0.36, zFactor: 0.36, lerp: 4.5, shadowHalf: 18 });
      } else {
        sm.setArenaCamera(18.5, 17, 0, false);
      }

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.visible = ps.alive;
        m.position.set(ps.x, 0, ps.z);
        m.rotation.y = ps.yaw;
        animateCharacterMesh(m, dt, elapsed, {
          speed: Math.hypot(ps.vx || 0, ps.vz || 0),
          stunned: (ps.stun || 0) > 0,
          invuln: (ps.hitImmune || 0) > 0,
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
        hi: holderId || "",
        bt: Number(bombTimer.toFixed(1)),
        el: Number(elapsed.toFixed(2)),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), yaw: Number(p.yaw.toFixed(2)), a: p.alive ? 1 : 0, dt: p.deathTime || 0, cd: Number(p.cd.toFixed(2)), st: p.stun > 0 ? 1 : 0, mcd: Number(p.meleeCd.toFixed(2)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      holderId = snap.hi || null;
      if (snap.bt !== undefined) bombTimer = snap.bt;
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
          ps.alive = Boolean(sp.a);
          ps.deathTime = sp.dt;
          ps.cd = sp.cd || 0;
          ps.stun = sp.st ? 0.25 : 0;
          ps.meleeCd = sp.mcd || 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.5 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.5 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => {
          const ps = pStates[id];
          return {
            playerId: id,
            score: ps.alive ? elapsed + 5 : (ps.deathTime || 0),
            label: ps.alive ? "Přežil! 🏆" : `${(ps.deathTime || 0).toFixed(1)} s`,
          };
        })
        .sort((a, b) => b.score - a.score);
    },
  };
}
