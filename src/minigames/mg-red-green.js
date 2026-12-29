import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 8: Červená, zelená... BUM! (Maraton 96 m!)
 * - Obří trať 96 m (START_Z = 48 -> FINISH_Z = -48) s milníky 25 %, 50 %, 75 %
 * - Plovoucí 3D majákový dron nad tratí před hráčem vždy jasně ukazuje barvu světla
 * - Druhé tlačítko (altSeq): hod kamínkem po soupeři vpřed, který ho popostrčí!
 */
export function createRedGreen(ctx) {
  const { root, players, isHost, sm, particles, trails, spawnShockwave, spawnPopup, setRedGreenLabel, setAltCooldown, setPromptHtml, myId: initMyId } = ctx;
  sm.setAtmosphere({ bg: 0x0c4a6e, fogDensity: 0.0085, hemiSky: 0xdbeafe, hemiGround: 0x166534, sunColor: 0xfef3c7, sunIntensity: 1.65 });

  root.add(createSkyDome("tropical"));

  const START_Z = 48.0;
  const FINISH_Z = -48.0;
  const TRACK_W = 18.0;

  // Maratonská trať 96 m
  const track = new THREE.Mesh(
    new THREE.BoxGeometry(TRACK_W, 0.8, 106.0),
    new THREE.MeshStandardMaterial({ map: getTexture("sand"), roughness: 0.88 })
  );
  track.position.y = -0.4;
  track.receiveShadow = true;
  root.add(track);

  const grassMat = new THREE.MeshStandardMaterial({ map: getTexture("grass"), roughness: 0.9 });
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(18, 0.7, 114), grassMat);
  sideL.position.set(-TRACK_W / 2 - 9, -0.45, 0);
  const sideR = sideL.clone();
  sideR.position.x = TRACK_W / 2 + 9;
  root.add(sideL, sideR);

  // Červenobílé obrubníky podél celé 96m tratě pro lepší pocit rychlosti
  const curbRed = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55 });
  const curbWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
  const curbGeo = new THREE.BoxGeometry(0.55, 0.22, 4.0);
  for (let cz = -50; cz <= 50; cz += 4.0) {
    const mat = Math.floor((cz + 50) / 4) % 2 === 0 ? curbRed : curbWhite;
    const cL = new THREE.Mesh(curbGeo, mat);
    cL.position.set(-TRACK_W / 2 - 0.28, 0.11, cz);
    const cR = new THREE.Mesh(curbGeo, mat);
    cR.position.set(TRACK_W / 2 + 0.28, 0.11, cz);
    root.add(cL, cR);
  }

  // Startovní čára
  const startLine = new THREE.Mesh(
    new THREE.PlaneGeometry(TRACK_W, 1.2),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide })
  );
  startLine.rotation.x = -Math.PI / 2;
  startLine.position.set(0, 0.035, START_Z);
  root.add(startLine);

  // 3 barevné milníky (25 %, 50 %, 75 %) s postranními praporky
  const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
  for (const [mz, col] of [
    [24.0, 0x38bdf8],
    [0.0, 0xa855f7],
    [-24.0, 0xf97316],
  ]) {
    const stripe = new THREE.Mesh(
      new THREE.PlaneGeometry(TRACK_W, 0.9),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(0, 0.035, mz);
    root.add(stripe);
    for (const sx of [-TRACK_W / 2 - 0.5, TRACK_W / 2 + 0.5]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 3.6, 7), postMat);
      p.position.set(sx, 1.8, mz);
      const flag = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 3), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
      flag.rotation.z = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
      flag.position.set(sx + (sx < 0 ? 0.65 : -0.65), 3.25, mz);
      root.add(p, flag);
    }
  }

  // Zlatá cílová čára
  const finishLine = new THREE.Mesh(
    new THREE.PlaneGeometry(TRACK_W, 1.8),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
  );
  finishLine.rotation.x = -Math.PI / 2;
  finishLine.position.set(0, 0.04, FINISH_Z);
  root.add(finishLine);

  // Obří strážný robot (semafor) v cíli (zvětšen 1.45× pro 96m trať!)
  const guardian = new THREE.Group();
  guardian.position.set(0, 0, FINISH_Z - 3.6);
  guardian.scale.setScalar(1.45);
  const gBody = new THREE.Mesh(
    new THREE.CylinderGeometry(1.3, 1.6, 4.2, 10),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.45 })
  );
  gBody.position.y = 2.1;
  gBody.castShadow = true;
  const gHead = new THREE.Mesh(
    new THREE.SphereGeometry(1.25, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
  );
  gHead.position.y = 5.0;
  const signalLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  signalLamp.position.set(0, 5.1, 1.05);
  guardian.add(gBody, gHead, signalLamp);
  root.add(guardian);

  // Plovoucí 3D majákový dron sledující lokálního hráče (barva světla je vždy perfektně viditelná!)
  const droneGroup = new THREE.Group();
  const droneRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.14, 8, 22),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 })
  );
  droneRing.rotation.x = Math.PI / 2;
  const droneLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.82, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  droneGroup.add(droneRing, droneLamp);
  droneGroup.position.set(0, 4.4, START_Z - 11.5);
  root.add(droneGroup);

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const spread = Math.min(1.9, 14.5 / Math.max(2, ids.length));
    const x = (i - (ids.length - 1) / 2) * spread;
    pStates[id] = { id, x, z: START_Z, speed: 0, stun: 0, finishedAt: null, pebCd: 0, lastAltSeq: 0, botHold: true };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, START_Z);
    m.rotation.y = Math.PI;
    root.add(m);
    meshes[id] = m;
  });
  sm.setFollowCamera(pStates[initMyId] || { x: 0, z: START_Z }, { height: 5.2, back: 9.0, lookY: 1.6, lookAhead: 14.0, xFactor: 0.55, zFactor: 1.0, shadowHalf: 22, instant: true });

  // Kamínky v letu
  let pebbles = []; // { id, fromId, targetId, sx, sz, ex, ez, t, dur }
  const pebbleMeshes = new Map();
  let seq = 1;

  let light = "green"; // green | orange | red
  let lightTimer = 2.4;
  let redGrace = 0;
  let elapsed = 0;

  function syncPebbles() {
    const keep = new Set(pebbles.map((p) => p.id));
    for (const [id, m] of pebbleMeshes.entries()) {
      if (!keep.has(id)) { root.remove(m); pebbleMeshes.delete(id); }
    }
    for (const p of pebbles) {
      let m = pebbleMeshes.get(p.id);
      if (!m) {
        m = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.32, 0),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 })
        );
        root.add(m);
        pebbleMeshes.set(p.id, m);
      }
      const k = clamp(p.t / p.dur, 0, 1);
      m.position.set(p.sx + (p.ex - p.sx) * k, 1.0 + Math.sin(k * Math.PI) * 2.5, p.sz + (p.ez - p.sz) * k);
      trails?.emit(m.position, { color: 0xcbd5e1, scale: 0.55, life: 0.18 });
    }
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;

      if (isHost) {
        lightTimer -= dt;
        redGrace = Math.max(0, redGrace - dt);
        if (lightTimer <= 0) {
          if (light === "green") {
            light = "orange";
            lightTimer = 0.7;
            sfx.playClick();
          } else if (light === "orange") {
            light = "red";
            lightTimer = 1.6 + Math.random() * 1.1;
            redGrace = 0.22;
            sfx.playBuzzer();
          } else {
            light = "green";
            lightTimer = 2.1 + Math.random() * 1.5;
            sfx.playCountdown(true);
          }
        }

        // Update kamínků
        for (let i = pebbles.length - 1; i >= 0; i--) {
          const pb = pebbles[i];
          pb.t += dt;
          if (pb.t >= pb.dur) {
            const victim = pStates[pb.targetId];
            if (victim && victim.finishedAt === null && victim.stun <= 0) {
              victim.z = Math.max(FINISH_Z, victim.z - 0.9);
              victim.speed = 6.6;
              flashCharacterHit(meshes[victim.id], 0.2);
              particles.spawnSparks({ x: victim.x, y: 1.0, z: victim.z }, 0xcbd5e1, 8, 6);
              spawnPopup?.(victim.x, 2.1, victim.z, "🪨 AU!", { color: "#e2e8f0" });
              sfx.playHit();
              if (light === "red" && redGrace <= 0) {
                victim.z = Math.min(START_Z, victim.z + 6.5);
                victim.stun = 0.85;
                particles.spawnExplosion({ x: victim.x, y: 1.1, z: victim.z }, { radius: 0.95, count: 18 });
                spawnShockwave?.({ x: victim.x, y: 0, z: victim.z }, { color: 0xef4444, maxR: 3.4, duration: 0.35 });
                spawnPopup?.(victim.x, 2.3, victim.z, "🚨 POHYB!", { color: "#fca5a5" });
                sfx.playExplosion();
              }
            }
            pebbles.splice(i, 1);
          }
        }

        for (const ps of Object.values(pStates)) {
          if (ps.finishedAt !== null) continue;
          ps.pebCd = Math.max(0, ps.pebCd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          const isBot = players[ps.id]?.isBot;
          let hold = false;
          let throwPeb = false;

          if (isBot) {
            if (light === "green") hold = true;
            else if (light === "orange") hold = Math.random() < 0.2;
            else hold = Math.random() < dt * 0.2;
            if (light === "red" && ps.pebCd <= 0 && Math.random() < dt * 0.35) throwPeb = true;
          } else {
            const inp = inputs[ps.id] || { action: false, altSeq: 0 };
            hold = Boolean(inp.action);
            if ((inp.altSeq || 0) > ps.lastAltSeq) {
              ps.lastAltSeq = inp.altSeq;
              throwPeb = true;
            }
          }

          if (throwPeb && ps.pebCd <= 0) {
            const ahead = Object.values(pStates).filter((o) => o.id !== ps.id && o.finishedAt === null).sort((a, b) => a.z - b.z)[0];
            if (ahead) {
              ps.pebCd = 3.5;
              pebbles.push({ id: seq++, fromId: ps.id, targetId: ahead.id, sx: ps.x, sz: ps.z, ex: ahead.x, ez: ahead.z, t: 0, dur: 0.42 });
              sfx.playHop();
            }
          }

          if (ps.stun > 0) {
            ps.speed = 0;
            continue;
          }

          if (hold) {
            if (light === "red" && redGrace <= 0) {
              ps.z = Math.min(START_Z, ps.z + 6.5);
              ps.stun = 0.85;
              ps.speed = 0;
              flashCharacterHit(meshes[ps.id], 0.35);
              particles.spawnExplosion({ x: ps.x, y: 1.1, z: ps.z }, { radius: 1.0, count: 20 });
              spawnShockwave?.({ x: ps.x, y: 0, z: ps.z }, { color: 0xef4444, maxR: 3.6, duration: 0.35 });
              spawnPopup?.(ps.x, 2.3, ps.z, "🚨 POHYB!", { color: "#fca5a5" });
              sfx.playExplosion();
              continue;
            }
            ps.speed = 6.6;
            ps.z = Math.max(FINISH_Z, ps.z - ps.speed * dt);
          } else {
            ps.speed = 0;
          }

          if (ps.z <= FINISH_Z + 0.5) {
            ps.finishedAt = elapsed;
            particles.spawnConfetti({ x: ps.x, y: 1.8, z: ps.z }, { count: 44, spread: 8, height: 6.5 });
            sfx.playGoblet();
            return { finished: true };
          }
        }
        ctx.setAltCooldown(pStates[myId] ? pStates[myId].pebCd / 3.5 : 0);
      }

      // Vizuál semaforu i majákového dronu
      const lightHex = light === "green" ? 0x22c55e : light === "orange" ? 0xf97316 : 0xef4444;
      signalLamp.material.color.setHex(lightHex);
      droneLamp.material.color.setHex(lightHex);
      if (light === "green") {
        guardian.rotation.y = THREE.MathUtils.lerp(guardian.rotation.y, Math.PI, 0.14);
        setRedGreenLabel("", "🟢 DRŽ = BĚŽ!");
      } else if (light === "orange") {
        guardian.rotation.y = THREE.MathUtils.lerp(guardian.rotation.y, Math.PI * 0.5, 0.18);
        setRedGreenLabel("warn", "🟠 POZOR... PUSŤ!");
      } else {
        guardian.rotation.y = THREE.MathUtils.lerp(guardian.rotation.y, 0, 0.25);
        setRedGreenLabel("stop", "🔴 STŮJ!!!");
      }

      const me = pStates[myId];
      const myDist = me ? clamp(Math.round(START_Z - me.z), 0, 96) : 0;
      setPromptHtml(`
        <div class="mg-prompt-card" style="border-color:${light === "green" ? "#22c55e" : light === "orange" ? "#f97316" : "#ef4444"};">
          <div class="mg-prompt-q" style="margin:0;">
            ${light === "green" ? "🟢 ZELENÁ — UTÍKEJ!" : light === "orange" ? "🟠 ORANŽOVÁ — BRZY STOP!" : "🔴 ČERVENÁ — ANI SE NEHNI!"} • ${myDist}/96 m
          </div>
        </div>
      `);

      syncPebbles();

      if (me) {
        droneGroup.position.set(0, 4.4 + Math.sin(elapsed * 3.5) * 0.25, Math.max(FINISH_Z, me.z - 15.0));
        sm.setFollowCamera(
          { x: me.x, y: 0, z: clamp(me.z, FINISH_Z + 8, START_Z) },
          { height: 5.2, back: 9.0, lookY: 1.6, lookAhead: 14.0, xFactor: 0.55, zFactor: 1.0, lerp: 5.0, shadowHalf: 22 }
        );
      }

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.position.set(ps.x, 0, ps.z);
        m.rotation.y = Math.PI;
        animateCharacterMesh(m, dt, elapsed, {
          speed: ps.speed || 0,
          stunned: (ps.stun || 0) > 0,
          active: id === myId,
        });
      }

      return {
        finished: false,
        scores: ids.map((id) => ({
          id,
          score: `${clamp(Math.round(START_Z - pStates[id].z), 0, 96)}m`,
          alive: true,
        })),
      };
    },

    getSnapshot() {
      return {
        lt: light,
        el: Number(elapsed.toFixed(2)),
        pb: pebbles.map((p) => ({ id: p.id, sx: Number(p.sx.toFixed(1)), sz: Number(p.sz.toFixed(1)), ex: Number(p.ex.toFixed(1)), ez: Number(p.ez.toFixed(1)), t: Number(p.t.toFixed(2)), dur: p.dur })),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { z: Number(p.z.toFixed(2)), spd: Number(p.speed.toFixed(1)), st: p.stun > 0 ? 1 : 0, f: p.finishedAt || 0, pc: Number(p.pebCd.toFixed(1)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      light = snap.lt || light;
      if (snap.el !== undefined) elapsed = snap.el;
      if (Array.isArray(snap.pb)) pebbles = snap.pb;
      if (snap.players) {
        for (const [id, sp] of Object.entries(snap.players)) {
          const ps = pStates[id];
          if (!ps) continue;
          ps.z += (sp.z - ps.z) * 0.45;
          ps.speed = sp.spd || 0;
          ps.stun = sp.st ? 0.25 : 0;
          ps.finishedAt = sp.f > 0 ? sp.f : null;
          ps.pebCd = sp.pc || 0;
        }
        ctx.setAltCooldown(pStates[myId] ? pStates[myId].pebCd / 3.5 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => {
          const ps = pStates[id];
          const mDist = clamp(Math.round(START_Z - ps.z), 0, 96);
          return {
            playerId: id,
            score: ps.finishedAt !== null ? 200 - ps.finishedAt : mDist,
            label: ps.finishedAt !== null ? `Cíl! ${ps.finishedAt.toFixed(1)} s 🏆` : `${mDist}/96 m`,
          };
        })
        .sort((a, b) => b.score - a.score);
    },
  };
}
