import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createStylizedWaterMaterial, updateWaterMaterial } from "../engine/water-shader.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 2: Ledové sumo (Fyzikální aréna)
 * - Kruhová ledová kra se setrvačností (klouzavý pohyb)
 * - Každých 10 s se okraj kry po 2s varování zmenší
 * - Podržením tlačítka se nabije silný náraz vpřed (pomalý pohyb během nabíjení)
 */
export function createIceSumo(ctx) {
  const { root, players, isHost, sm, particles, spawnShockwave, spawnPopup } = ctx;
  sm.setAtmosphere({ bg: 0x0c4a6e, fogDensity: 0.011, hemiSky: 0xe0f2fe, hemiGround: 0x0369a1, sunColor: 0xffffff, sunIntensity: 1.55 });
  sm.setArenaCamera(16.5, 16.5, 0, true);

  root.add(createSkyDome("arctic"));

  const STAGES = [9.0, 7.3, 5.8, 4.4];
  let stageIdx = 0;
  let arenaR = STAGES[0];
  let nextShrinkAt = 10.0;

  // Stylizovaný arktický GLSL oceán s tyrkysovou mělčinou & pěnou kolem zmenšující se kry
  const seaMat = createStylizedWaterMaterial({
    deepColor: 0x062d52,
    midColor: 0x0c4a6e,
    shallowColor: 0x38bdf8,
    foamColor: 0xe0f2fe,
    fogColor: 0x083358,
    fogNear: 32,
    fogFar: 78,
    islands: [{ x: 0, z: 0, rx: STAGES[0], rz: STAGES[0] }],
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(120, 120, 22, 22), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -2.4;
  root.add(sea);

  // Ledovce bezpečně mimo všechny 3 zadní tribuny (arena-decor.js: [-0.85π, -0.5π, -0.15π])
  const standAngles = [-Math.PI * 0.85, -Math.PI * 0.5, -Math.PI * 0.15];
  const bergMat = new THREE.MeshStandardMaterial({ map: getTexture("ice"), roughness: 0.28, flatShading: true });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.12;
    const normA = a > Math.PI ? a - Math.PI * 2 : a;
    if (standAngles.some((sa) => Math.abs(sa - normA) < 0.35)) continue;
    const h = 2.8 + (i % 3) * 1.4;
    const berg = new THREE.Mesh(new THREE.ConeGeometry(2.3 + (i % 2) * 0.9, h, 6), bergMat);
    berg.position.set(Math.cos(a) * 21.0, -1.6 + h * 0.4, Math.sin(a) * 21.0);
    root.add(berg);
  }

  const iceFloe = new THREE.Mesh(
    new THREE.CylinderGeometry(STAGES[0], STAGES[0] - 0.8, 1.5, 30),
    new THREE.MeshStandardMaterial({ map: getTexture("ice"), roughness: 0.16, metalness: 0.12 })
  );
  iceFloe.position.y = -0.75;
  iceFloe.receiveShadow = true;
  root.add(iceFloe);

  const iceRim = createArenaRim({ shape: "circle", radius: STAGES[0], color: 0x7dd3fc, skirtColor: 0x0c4a6e, y: 0.02 });
  root.add(iceRim);

  const warnRim = new THREE.Mesh(
    new THREE.RingGeometry(STAGES[0] - 0.5, STAGES[0], 32),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.0, side: THREE.DoubleSide })
  );
  warnRim.rotation.x = -Math.PI / 2;
  warnRim.position.y = 0.04;
  root.add(warnRim);

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  const chargeRings = {};

  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * Math.min(5.0, 3.2 + ids.length * 0.25);
    const z = Math.sin(ang) * Math.min(5.0, 3.2 + ids.length * 0.25);
    pStates[id] = {
      id, x, y: 0, z, vx: 0, vz: 0, yaw: -ang,
      alive: true, deathTime: 0, cd: 0, charge: 0, charging: false, stun: 0, hitImmune: 0,
      botChargeLeft: 0,
    };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.11, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.12;
    ring.visible = false;
    m.add(ring);
    chargeRings[id] = ring;
  });

  let elapsed = 0;
  let snowTimer = 0;

  function fireCharge(ps) {
    const power = 10.5 + ps.charge * 11.5;
    ps.vx += Math.sin(ps.yaw) * power;
    ps.vz += Math.cos(ps.yaw) * power;
    ps.cd = 1.15;
    ps.charging = false;
    ps.charge = 0;
    particles.spawnSparks({ x: ps.x, y: 0.45, z: ps.z }, [0xe0f2fe, 0xfacc15], 10, 7);
    spawnShockwave?.({ x: ps.x, y: 0, z: ps.z }, { color: 0x7dd3fc, maxR: 2.8 + ps.charge * 1.2, duration: 0.32 });
    sfx.playClick();
  }

  function botInput(ps, dt) {
    let dx = 0, dz = 0, action = false;
    const distC = Math.hypot(ps.x, ps.z);
    if (distC > arenaR * 0.65) {
      dx -= (ps.x / distC) * 2.5;
      dz -= (ps.z / distC) * 2.5;
      ps.botChargeLeft = 0;
    } else {
      let near = null, nd = 99;
      for (const o of Object.values(pStates)) {
        if (o.id === ps.id || !o.alive) continue;
        const d = Math.hypot(o.x - ps.x, o.z - ps.z);
        if (d < nd) { nd = d; near = o; }
      }
      if (near) {
        dx = near.x - ps.x;
        dz = near.z - ps.z;
        if (ps.botChargeLeft > 0) {
          ps.botChargeLeft -= dt;
          action = ps.botChargeLeft > 0;
        } else if (nd < 4.2 && ps.cd <= 0 && Math.random() < dt * 2.2) {
          ps.botChargeLeft = 0.4 + Math.random() * 0.45;
          action = true;
        }
      }
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action };
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      updateWaterMaterial(seaMat, elapsed);
      snowTimer -= dt;
      if (snowTimer <= 0) {
        snowTimer = 0.28;
        particles.spawnBurst({ x: (Math.random() - 0.5) * 18, y: 9, z: (Math.random() - 0.5) * 18 }, 0xf8fafc, 2, 1.5, 0.45, 2.2);
      }

      if (isHost) {
        // Každých 10 s skokové zmenšení ledové kry
        if (stageIdx < STAGES.length - 1 && elapsed >= nextShrinkAt) {
          stageIdx += 1;
          arenaR = STAGES[stageIdx];
          nextShrinkAt += 10.0;
          particles.spawnBurst({ x: 0, y: 0.2, z: 0 }, [0xe0f2fe, 0x38bdf8], 26, 9, 1.1);
          spawnShockwave?.({ x: 0, y: 0, z: 0 }, { color: 0xef4444, startR: arenaR * 0.8, maxR: arenaR + 3.2, duration: 0.48 });
          spawnPopup?.(0, 2.2, 0, "❄️ KRA SE ZMENŠUJE!", { color: "#7dd3fc", scale: 1.05 });
          sm.triggerShake(0.45, 0.3);
          sfx.playExplosion();
        }

        let aliveCount = 0;
        for (const ps of Object.values(pStates)) {
          if (!ps.alive) {
            if (ps.y > -5) ps.y -= dt * 10;
            continue;
          }
          aliveCount += 1;
          ps.cd = Math.max(0, ps.cd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps, dt) : (inputs[ps.id] || { dx: 0, dy: 0, action: false });

          // Hold-to-charge: během nabíjení je hráč výrazně pomalejší!
          if (inp.action && ps.cd <= 0 && ps.stun <= 0) {
            ps.charging = true;
            ps.charge = Math.min(1, ps.charge + dt / 0.85);
            if (ps.charge >= 1 && ps.cd <= 0 && !isBot) {
              // necháme hráče držet až do 1.0, nebo uvolnit
            }
          } else if (ps.charging) {
            fireCharge(ps);
          }

          const accel = ps.stun > 0 ? 3.0 : ps.charging ? 5.2 : 14.5;
          ps.vx += inp.dx * accel * dt;
          ps.vz += inp.dy * accel * dt;
          const drag = Math.exp(-(ps.charging ? 3.6 : 1.55) * dt);
          ps.vx *= drag;
          ps.vz *= drag;

          const spd = Math.hypot(ps.vx, ps.vz);
          if (spd > 19.5) {
            ps.vx = (ps.vx / spd) * 19.5;
            ps.vz = (ps.vz / spd) * 19.5;
          }
          if (Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          ps.x += ps.vx * dt;
          ps.z += ps.vz * dt;

          if (Math.hypot(ps.x, ps.z) > arenaR + 0.35) {
            ps.alive = false;
            ps.deathTime = elapsed;
            ps.charging = false;
            ps.charge = 0;
            particles.spawnBurst({ x: ps.x, y: -0.2, z: ps.z }, [0xe0f2fe, 0x38bdf8], 18, 7, 1.0);
            sfx.playExplosion();
          }
        }

        // Silné odrazy mezi hráči
        const aliveList = Object.values(pStates).filter((p) => p.alive);
        for (let i = 0; i < aliveList.length; i++) {
          for (let j = i + 1; j < aliveList.length; j++) {
            const a = aliveList[i], b = aliveList[j];
            const dx = b.x - a.x, dz = b.z - a.z;
            const d = Math.hypot(dx, dz);
            if (d < 1.25 && d > 0.001) {
              const nx = dx / d, nz = dz / d;
              const overlap = 1.25 - d;
              a.x -= nx * overlap * 0.5; a.z -= nz * overlap * 0.5;
              b.x += nx * overlap * 0.5; b.z += nz * overlap * 0.5;
              if (a.hitImmune <= 0 || b.hitImmune <= 0) {
                const aSpd = Math.hypot(a.vx, a.vz);
                const bSpd = Math.hypot(b.vx, b.vz);
                const push = Math.max(8.0, (aSpd + bSpd) * 0.92);
                a.vx -= nx * push * (bSpd >= aSpd ? 0.9 : 0.4);
                a.vz -= nz * push * (bSpd >= aSpd ? 0.9 : 0.4);
                b.vx += nx * push * (aSpd >= bSpd ? 0.9 : 0.4);
                b.vz += nz * push * (aSpd >= bSpd ? 0.9 : 0.4);
                a.hitImmune = 0.25;
                b.hitImmune = 0.25;
                if (aSpd > 11 && aSpd > bSpd + 3) {
                  b.stun = 0.35; b.charging = false; b.charge = 0; b.hitImmune = 0.55;
                } else if (bSpd > 11 && bSpd > aSpd + 3) {
                  a.stun = 0.35; a.charging = false; a.charge = 0; a.hitImmune = 0.55;
                }
                flashCharacterHit(meshes[a.id], 0.16);
                flashCharacterHit(meshes[b.id], 0.16);
                particles.spawnSparks({ x: (a.x + b.x) / 2, y: 0.9, z: (a.z + b.z) / 2 }, [0xe0f2fe, 0xfacc15], 10, 7);
                spawnShockwave?.({ x: (a.x + b.x) / 2, y: 0, z: (a.z + b.z) / 2 }, { color: 0xfef08a, maxR: 2.6, duration: 0.28 });
                sfx.playHit();
              }
            }
          }
        }

        const me = pStates[myId];
        ctx.setCooldown(me ? (me.charging ? 1 - me.charge : me.cd / 1.15) : 0);
        if (aliveCount <= 1 && ids.length > 1) return { finished: true };
      }

      // Plynulý vizuální přechod kry + varovný červený okraj 2 s před zmenšením
      const sc = arenaR / STAGES[0];
      iceFloe.scale.x += (sc - iceFloe.scale.x) * Math.min(1, dt * 7);
      iceFloe.scale.z = iceFloe.scale.x;
      iceRim.scale.set(iceFloe.scale.x, 1, iceFloe.scale.x);
      warnRim.scale.set(iceFloe.scale.x, iceFloe.scale.x, 1);
      if (seaMat.uniforms?.uIslands?.value?.[0]) {
        const curR = iceFloe.scale.x * STAGES[0];
        seaMat.uniforms.uIslands.value[0].z = curR + 0.6;
        seaMat.uniforms.uIslands.value[0].w = curR + 0.6;
      }
      const shrinkSoon = stageIdx < STAGES.length - 1 && (nextShrinkAt - elapsed) <= 2.2;
      warnRim.material.opacity = shrinkSoon ? (Math.sin(elapsed * 18) > 0 ? 0.78 : 0.2) : 0;

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.position.set(ps.x, ps.y, ps.z);
        m.rotation.y = ps.yaw;
        const cr = chargeRings[id];
        cr.visible = Boolean(ps.charging && ps.alive);
        if (cr.visible) {
          const cs = 0.65 + ps.charge * 0.85;
          cr.scale.set(cs, cs, 1);
          cr.material.color.setHex(ps.charge > 0.75 ? 0xef4444 : ps.charge > 0.35 ? 0xfacc15 : 0x38bdf8);
        }
        animateCharacterMesh(m, dt, elapsed, {
          speed: Math.hypot(ps.vx || 0, ps.vz || 0),
          stunned: (ps.stun || 0) > 0,
          ko: !ps.alive,
          active: id === myId,
          charge: ps.charging ? ps.charge : 0,
          invuln: (ps.hitImmune || 0) > 0,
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
        ar: Number(arenaR.toFixed(2)),
        si: stageIdx,
        ns: Number(nextShrinkAt.toFixed(1)),
        el: Number(elapsed.toFixed(2)),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            {
              x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)),
              yaw: Number(p.yaw.toFixed(2)), a: p.alive ? 1 : 0, dt: p.deathTime || 0,
              cd: Number(p.cd.toFixed(2)), ch: Number(p.charge.toFixed(2)), cg: p.charging ? 1 : 0,
            },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.ar) arenaR = snap.ar;
      if (snap.si !== undefined) stageIdx = snap.si;
      if (snap.ns !== undefined) nextShrinkAt = snap.ns;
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
          ps.cd = sp.cd || 0;
          ps.charge = sp.ch || 0;
          ps.charging = Boolean(sp.cg);
        }
        const me = pStates[myId];
        ctx.setCooldown(me ? (me.charging ? 1 - me.charge : me.cd / 1.15) : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => {
          const ps = pStates[id];
          return {
            playerId: id,
            score: ps.alive ? elapsed + 5 : (ps.deathTime || 0),
            label: ps.alive ? "Král ledu! 🏆" : `${(ps.deathTime || 0).toFixed(1)} s`,
          };
        })
        .sort((a, b) => b.score - a.score);
    },
  };
}
