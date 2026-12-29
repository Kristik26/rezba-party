import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim, createDangerZone, updateDangerZone } from "../engine/arena-fx.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 9: Přeplněný bunkr (Blafování / Taktika)
 * - 4 bunkry v rozích s omezenou kapacitou
 * - Po 5 s odpočtu spadne meteorit a zničí 1–3 náhodné bunkry (vždy >= 1 přežije)
 * - Celkem 5 vln, kapacita postupně klesá!
 */
export function createCrowdedBunker(ctx) {
  const { root, players, isHost, sm, particles, spawnShockwave, spawnPopup, setPromptHtml } = ctx;
  sm.setAtmosphere({ bg: 0x3b0a0a, fogDensity: 0.012, hemiSky: 0xffedd5, hemiGround: 0x450a0a, sunColor: 0xfed7aa, sunIntensity: 1.5 });
  sm.setArenaCamera(19, 17, 0, true);

  root.add(createSkyDome("volcano"));

  const HALF = 8.4;
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(HALF * 2 + 1.4, 1.0, HALF * 2 + 1.4),
    new THREE.MeshStandardMaterial({ map: getTexture("arena_stone"), color: 0xb09f8e, roughness: 0.82 })
  );
  floor.position.y = -0.5;
  floor.receiveShadow = true;
  root.add(floor);
  root.add(createArenaRim({ shape: "box", halfW: HALF + 0.7, halfD: HALF + 0.7, color: 0xf97316, skirtColor: 0x450a0a, y: 0.04 }));

  const bunkerCoords = [
    { id: 0, x: -5.4, z: -5.4, color: 0x38bdf8 },
    { id: 1, x:  5.4, z: -5.4, color: 0x22c55e },
    { id: 2, x: -5.4, z:  5.4, color: 0xfacc15 },
    { id: 3, x:  5.4, z:  5.4, color: 0xa855f7 },
  ];

  const bunkers = bunkerCoords.map((b) => {
    const g = new THREE.Group();
    g.position.set(b.x, 0, b.z);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.5, 0.2, 16),
      new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.45 })
    );
    pad.position.y = 0.08;
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(2.3, 0.22, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.35 })
    );
    arch.rotation.x = Math.PI / 2;
    arch.position.y = 0.22;
    const shield = new THREE.Mesh(
      new THREE.SphereGeometry(2.35, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshBasicMaterial({ color: b.color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    const dangerZone = createDangerZone(2.75, { color: 0xef4444, fillColor: 0xfb923c });
    dangerZone.position.y = 0.06;
    g.add(pad, arch, shield, dangerZone);
    g.userData = { pad, shield };
    root.add(g);
    return { ...b, mesh: g, dangerZone, occupants: [], destroyed: false };
  });

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 2.2;
    const z = Math.sin(ang) * 2.2;
    pStates[id] = { id, x, z, vx: 0, vz: 0, yaw: -ang, alive: true, deathTime: 0, cd: 0, lastSeq: 0, stun: 0, hitImmune: 0, botTarget: i % 4 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });

  const TOTAL_WAVES = 7;
  let wave = 1;
  let phase = "hide"; // hide | impact
  let phaseTimer = 5.0;
  let capacity = Math.max(2, Math.ceil(ids.length * 0.6));
  let elapsed = 0;

  function calcCapacity(aliveCount, w) {
    if (aliveCount <= 2) return 1;
    if (w <= 1) return Math.max(2, Math.ceil(aliveCount * 0.6));
    if (w <= 3) return Math.max(1, Math.ceil(aliveCount * 0.45));
    return Math.max(1, Math.min(2, Math.floor(aliveCount * 0.4)));
  }

  function startWave() {
    phase = "hide";
    phaseTimer = 5.0;
    const aliveList = Object.values(pStates).filter((p) => p.alive);
    capacity = calcCapacity(aliveList.length, wave);
    bunkers.forEach((b) => {
      b.destroyed = false;
      b.occupants = [];
      b.mesh.userData.shield.visible = true;
      b.mesh.userData.pad.material.color.setHex(b.color);
    });
    aliveList.forEach((p, idx) => {
      p.botTarget = (idx + Math.floor(Math.random() * 4)) % 4;
    });
  }

  function bunkerAt(x, z) {
    for (const b of bunkers) {
      if (Math.hypot(x - b.x, z - b.z) < 2.2) return b;
    }
    return null;
  }

  function botInput(ps) {
    let target = bunkers[ps.botTarget] || bunkers[0];
    if (target.occupants.length >= capacity && !target.occupants.includes(ps.id)) {
      const open = bunkers.find((b) => b.occupants.length < capacity);
      if (open) { target = open; ps.botTarget = open.id; }
    }
    let dx = target.x - ps.x;
    let dz = target.z - ps.z;
    const d = Math.hypot(dx, dz);
    let action = false;
    if (d < 1.2) {
      dx = 0; dz = 0;
      for (const o of Object.values(pStates)) {
        if (o.id === ps.id || !o.alive) continue;
        if (Math.hypot(o.x - ps.x, o.z - ps.z) < 2.0 && ps.cd <= 0 && Math.random() < 0.25) action = true;
      }
    } else {
      dx /= d; dz /= d;
    }
    return { dx, dy: dz, action };
  }

  if (isHost) startWave();

  return {
    update(dt, inputs, myId) {
      elapsed += dt;

      if (isHost) {
        phaseTimer -= dt;
        const aliveList = Object.values(pStates).filter((p) => p.alive);

        if (phase === "hide") {
          bunkers.forEach((b) => { b.occupants = []; });

          for (const ps of aliveList) {
            ps.cd = Math.max(0, ps.cd - dt);
            ps.stun = Math.max(0, ps.stun - dt);
            ps.hitImmune = Math.max(0, ps.hitImmune - dt);
            const isBot = players[ps.id]?.isBot;
            const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
            const spd = ps.stun > 0 ? 1.5 : 7.6;

            ps.vx += (inp.dx * spd - ps.vx) * Math.min(1, dt * 9);
            ps.vz += (inp.dy * spd - ps.vz) * Math.min(1, dt * 9);
            const nx = clamp(ps.x + ps.vx * dt, -HALF + 0.5, HALF - 0.5);
            const nz = clamp(ps.z + ps.vz * dt, -HALF + 0.5, HALF - 0.5);

            // Omezená kapacita bunkru! Kdo je navíc, odrazí se ven!
            const targetB = bunkerAt(nx, nz);
            if (targetB && !targetB.occupants.includes(ps.id) && targetB.occupants.length >= capacity) {
              const bx = ps.x - targetB.x, bz = ps.z - targetB.z;
              const bd = Math.hypot(bx, bz) || 1;
              ps.x = targetB.x + (bx / bd) * 2.5;
              ps.z = targetB.z + (bz / bd) * 2.5;
              ps.vx = (bx / bd) * 6.5;
              ps.vz = (bz / bd) * 6.5;
            } else {
              ps.x = nx;
              ps.z = nz;
              if (targetB && !targetB.occupants.includes(ps.id)) targetB.occupants.push(ps.id);
            }

            if (Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

            const atkTrig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
            if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
            if (atkTrig && ps.cd <= 0 && ps.stun <= 0) {
              ps.cd = 1.2;
              sfx.playHit();
              for (const o of aliveList) {
                if (o.id === ps.id || o.hitImmune > 0) continue;
                const dx = o.x - ps.x, dz = o.z - ps.z;
                const d = Math.hypot(dx, dz);
                if (d < 2.2 && d > 0.01) {
                  o.vx += (dx / d) * 15;
                  o.vz += (dz / d) * 15;
                  o.stun = 0.4;
                  o.hitImmune = 1.3;
                  flashCharacterHit(meshes[o.id], 0.25);
                }
              }
            }
          }

          if (phaseTimer <= 0) {
            phase = "impact";
            phaseTimer = 2.1;
            // Znič 1 až 3 náhodné bunkry (vždy alespoň 1 bezpečný zůstane)
            const destroyCount = Math.min(3, Math.max(1, 1 + Math.floor(Math.random() * 3)));
            const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
            for (let k = 0; k < destroyCount; k++) {
              const b = bunkers[order[k]];
              b.destroyed = true;
              particles.spawnExplosion({ x: b.x, y: 1.4, z: b.z }, { radius: 1.45, count: 28 });
              spawnShockwave?.({ x: b.x, y: 0, z: b.z }, { color: 0xef4444, maxR: 4.8, duration: 0.48 });
              spawnPopup?.(b.x, 2.2, b.z, "☄️ ZNIČEN!", { color: "#fca5a5" });
            }
            sm.triggerShake(0.65, 0.35);
            sfx.playExplosion();

            for (const ps of aliveList) {
              const b = bunkerAt(ps.x, ps.z);
              if (!b || b.destroyed) {
                ps.alive = false;
                ps.deathTime = elapsed;
              }
            }
          }
        } else if (phase === "impact" && phaseTimer <= 0) {
          const left = Object.values(pStates).filter((p) => p.alive).length;
          if (wave >= TOTAL_WAVES || (left <= 1 && ids.length > 1) || left === 0) {
            return { finished: true };
          }
          wave += 1;
          startWave();
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.2 : 0);
      }

      // Vizuál bunkrů + plnící se červený telegraf dopadu meteoritu
      const hideProg = phase === "hide" ? clamp(1 - phaseTimer / 5.0, 0, 1) : 0;
      bunkers.forEach((b) => {
        b.mesh.userData.shield.visible = !b.destroyed;
        b.mesh.userData.pad.material.color.setHex(b.destroyed ? 0x1e293b : b.color);
        b.dangerZone.visible = phase === "hide" && !b.destroyed;
        if (b.dangerZone.visible) updateDangerZone(b.dangerZone, hideProg, elapsed);
      });

      const capText = bunkers.map((b) => `${b.destroyed ? "💥" : `${b.occupants.length}/${capacity}`}`).join("  •  ");
      setPromptHtml(`
        <div class="mg-prompt-card" style="border-color:${phase === "impact" ? "#ef4444" : "#facc15"};">
          <div class="mg-prompt-q" style="margin-bottom:2px;">
            ${phase === "impact" ? "☄️ DOPAD METEORITŮ!" : `🛡️ VLNA ${wave}/${TOTAL_WAVES}: Běž do bunkru! (${Math.ceil(Math.max(0, phaseTimer))}s)`}
          </div>
          <div style="font-size:11px;font-weight:900;color:#cbd5e1;">Kapacita (max ${capacity}): ${capText}</div>
        </div>
      `);

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.visible = ps.alive;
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
        scores: ids.map((id) => ({
          id,
          score: pStates[id].alive ? wave : 0,
          alive: pStates[id].alive,
        })),
      };
    },

    getSnapshot() {
      return {
        w: wave, ph: phase, pt: Number(phaseTimer.toFixed(1)), cap: capacity,
        el: Number(elapsed.toFixed(2)),
        bk: bunkers.map((b) => ({ d: b.destroyed ? 1 : 0, n: b.occupants.length })),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), yaw: Number(p.yaw.toFixed(2)), a: p.alive ? 1 : 0, dt: p.deathTime || 0, st: p.stun > 0 ? 1 : 0, cd: Number(p.cd.toFixed(2)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      wave = snap.w || wave;
      phase = snap.ph || phase;
      phaseTimer = snap.pt ?? phaseTimer;
      capacity = snap.cap || capacity;
      if (snap.el !== undefined) elapsed = snap.el;
      if (Array.isArray(snap.bk)) {
        snap.bk.forEach((sb, i) => {
          if (bunkers[i]) {
            bunkers[i].destroyed = Boolean(sb.d);
            bunkers[i].occupants = new Array(sb.n || 0);
          }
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
          ps.yaw = sp.yaw;
          ps.alive = Boolean(sp.a);
          ps.deathTime = sp.dt;
          ps.stun = sp.st ? 0.25 : 0;
          ps.cd = sp.cd || 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.2 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => {
          const ps = pStates[id];
          return {
            playerId: id,
            score: ps.alive ? elapsed + 10 : (ps.deathTime || 0),
            label: ps.alive ? "Přežil! 🛡️" : `${(ps.deathTime || 0).toFixed(1)} s`,
          };
        })
        .sort((a, b) => b.score - a.score);
    },
  };
}
