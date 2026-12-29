import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 13: Útěk před drtičem (Auto-scroll survival / závod)
 * - Kamera i smrtící drtič postupují vpřed (-Z) stále rychleji
 * - Zdi s úzkými průchody, bažiny (zpomalení) a zrychlovací šipky
 * - Akční tlačítko: šťouch do soupeře
 */
export function createCrusherEscape(ctx) {
  const { root, players, isHost, sm, particles, trails, spawnShockwave, spawnPopup, myId: initMyId } = ctx;
  sm.setAtmosphere({ bg: 0x1c1917, fogDensity: 0.011, hemiSky: 0xfdba74, hemiGround: 0x292524, sunColor: 0xfde68a, sunIntensity: 1.55 });
  root.add(createSkyDome("volcano"));

  const HALF_X = 6.4;
  const FINISH_Z = -112;
  const trackTex = getTexture("arena_stone").clone();
  trackTex.needsUpdate = true;
  trackTex.repeat.set(3, 26);
  const track = new THREE.Mesh(
    new THREE.BoxGeometry(HALF_X * 2 + 1.2, 0.8, 128),
    new THREE.MeshStandardMaterial({ map: trackTex, color: 0x94a3b8, roughness: 0.78 })
  );
  track.position.set(0, -0.4, -56);
  track.receiveShadow = true;
  root.add(track);

  // Boční mantinely
  const railMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
  for (const sx of [-HALF_X - 0.55, HALF_X + 0.55]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 128), railMat);
    rail.position.set(sx, 0.6, -56);
    root.add(rail);
  }

  // Cílová čára
  const finishLine = new THREE.Mesh(
    new THREE.BoxGeometry(HALF_X * 2, 0.08, 2.2),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  finishLine.position.set(0, 0.03, FINISH_Z);
  root.add(finishLine);

  // Zdi s úzkými průchody
  const walls = [];
  const wallMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x475569, roughness: 0.8 });
  const wallDefs = [
    { z: -18, gapX: -2.4, gapW: 3.1 },
    { z: -34, gapX: 2.6, gapW: 3.0 },
    { z: -50, gapX: -0.2, gapW: 2.9 },
    { z: -66, gapX: -3.2, gapW: 2.8 },
    { z: -82, gapX: 2.2, gapW: 2.8 },
    { z: -98, gapX: 0.4, gapW: 2.7 },
  ];
  for (const wd of wallDefs) {
    const leftEdge = wd.gapX - wd.gapW / 2;
    const rightEdge = wd.gapX + wd.gapW / 2;
    if (leftEdge > -HALF_X) {
      const w = leftEdge - (-HALF_X);
      const cx = -HALF_X + w / 2;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.8, 1.1), wallMat);
      m.position.set(cx, 0.9, wd.z);
      m.castShadow = true;
      root.add(m);
      walls.push({ x: cx, z: wd.z, hw: w / 2, hd: 0.55 });
    }
    if (rightEdge < HALF_X) {
      const w = HALF_X - rightEdge;
      const cx = rightEdge + w / 2;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.8, 1.1), wallMat);
      m.position.set(cx, 0.9, wd.z);
      m.castShadow = true;
      root.add(m);
      walls.push({ x: cx, z: wd.z, hw: w / 2, hd: 0.55 });
    }
  }

  // Bažiny (zpomalení)
  const swamps = [
    { x: 2.2, z: -24, r: 2.2 },
    { x: -2.4, z: -42, r: 2.4 },
    { x: 1.5, z: -58, r: 2.3 },
    { x: -1.8, z: -74, r: 2.4 },
    { x: 2.6, z: -90, r: 2.1 },
  ];
  const swampMat = new THREE.MeshStandardMaterial({ color: 0x581c87, emissive: 0x3b0764, emissiveIntensity: 0.45, roughness: 0.25 });
  const swampRingMat = new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
  for (const s of swamps) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(s.r, 16), swampMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(s.x, 0.04, s.z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(s.r - 0.14, s.r + 0.08, 22), swampRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(s.x, 0.05, s.z);
    root.add(m, ring);
  }

  // Zrychlovací šipky
  const boosts = [
    { x: -3.2, z: -12, r: 1.4 },
    { x: 3.1, z: -28, r: 1.4 },
    { x: 0.0, z: -44, r: 1.4 },
    { x: -3.0, z: -61, r: 1.4 },
    { x: 3.0, z: -76, r: 1.4 },
    { x: -2.0, z: -92, r: 1.4 },
  ];
  const boostMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
  for (const b of boosts) {
    const pad = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.0, 3), boostMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(b.x, 0.06, b.z);
    root.add(pad);
  }

  // Obří ostnatý drtič
  const crusher = new THREE.Group();
  const cBody = new THREE.Mesh(
    new THREE.BoxGeometry(HALF_X * 2 + 1.8, 3.4, 2.4),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.65, metalness: 0.6, roughness: 0.3 })
  );
  cBody.position.y = 1.7;
  crusher.add(cBody);
  const spikeMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.8 });
  for (let sx = -5.5; sx <= 5.5; sx += 1.8) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.4, 6), spikeMat);
    sp.rotation.x = -Math.PI / 2;
    sp.position.set(sx, 1.1, -1.7);
    crusher.add(sp);
  }
  const warnStripMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
  const warnStrip = new THREE.Mesh(new THREE.PlaneGeometry(HALF_X * 2, 2.0), warnStripMat);
  warnStrip.rotation.x = -Math.PI / 2;
  warnStrip.position.set(0, 0.05, -2.25);
  crusher.add(warnStrip);
  let crusherZ = 4.8;
  crusher.position.set(0, 0, crusherZ);
  root.add(crusher);

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const x = (i - (ids.length - 1) / 2) * Math.min(1.8, 9.6 / Math.max(2, ids.length));
    pStates[id] = { id, x, z: -3.5, vx: 0, vz: 0, yaw: Math.PI, alive: true, finished: false, boostLeft: 0, cd: 0, stun: 0, hitImmune: 0, lastSeq: 0, bestZ: -3.5 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, -3.5);
    root.add(m);
    meshes[id] = m;
  });
  sm.setFollowCamera(pStates[initMyId] || { x: 0, z: -3.5 }, { height: 8.2, back: 10.8, lookY: 0.8, lookAhead: 8.5, xFactor: 0.45, zFactor: 1.0, shadowHalf: 20, instant: true });

  function botInput(ps) {
    // Najdi nejbližší zeď před sebou a miř do jejího průchodu
    const nextWall = wallDefs.find((wd) => wd.z < ps.z + 0.8 && wd.z > ps.z - 12);
    let tx = ps.x;
    if (nextWall) tx = nextWall.gapX;
    // Vyhni se bažině
    for (const s of swamps) {
      if (Math.hypot(ps.x - s.x, ps.z - 2.0 - s.z) < s.r + 0.6) {
        tx = s.x >= 0 ? -3.4 : 3.4;
      }
    }
    const dx = clamp((tx - ps.x) * 0.9, -1, 1);
    const dy = -1;
    let action = false;
    if (ps.cd <= 0) {
      for (const o of Object.values(pStates)) {
        if (o.id !== ps.id && o.alive && Math.hypot(o.x - ps.x, o.z - ps.z) < 1.85) { action = true; break; }
      }
    }
    return { dx, dy, action };
  }

  let elapsed = 0;
  let trailAcc = 0;

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      trailAcc += dt;
      const emitTrail = trailAcc >= 0.035;
      if (emitTrail) trailAcc = 0;
      warnStripMat.opacity = 0.28 + Math.sin(elapsed * 14) * 0.16;
      if (isHost) {
        const scrollSpeed = Math.min(5.9, 2.55 + elapsed * 0.08);
        crusherZ = Math.max(FINISH_Z + 2, crusherZ - scrollSpeed * dt);

        let aliveCount = 0;
        let winner = false;
        for (const ps of Object.values(pStates)) {
          if (!ps.alive) continue;
          aliveCount += 1;
          ps.cd = Math.max(0, ps.cd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          ps.boostLeft = Math.max(0, ps.boostLeft - dt);

          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
          const prevBoost = ps.boostLeft;
          const inSwamp = swamps.some((s) => Math.hypot(ps.x - s.x, ps.z - s.z) < s.r);
          const inBoostPad = boosts.some((b) => Math.hypot(ps.x - b.x, ps.z - b.z) < b.r);
          if (inBoostPad) {
            ps.boostLeft = 0.9;
            if (prevBoost <= 0.15) {
              spawnShockwave?.({ x: ps.x, y: 0.08, z: ps.z }, { color: 0x4ade80, maxR: 2.5, duration: 0.28 });
              spawnPopup?.({ x: ps.x, y: 2.1, z: ps.z }, "⚡ BOOST!", "#86efac", 0.95);
              if (ps.id === myId) sfx.playHop();
            }
          }

          const baseSpeed = (inSwamp ? 3.5 : 7.4) * (ps.boostLeft > 0 ? 1.55 : 1.0);
          const speed = ps.stun > 0 ? baseSpeed * 0.25 : baseSpeed;
          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 4 : 10));
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 4 : 10));
          if (Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const trig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (trig && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.6;
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || !o.alive || o.hitImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.0 && d > 0.01) {
                o.vx += (dx / d) * 12;
                o.vz += (dz / d) * 11;
                o.stun = 0.35;
                o.hitImmune = 1.35;
                flashCharacterHit(meshes[o.id], 0.25);
                particles.spawnSparks({ x: o.x, y: 1.0, z: o.z }, 12);
                spawnShockwave?.({ x: o.x, y: 0.1, z: o.z }, { color: 0xfef08a, maxR: 2.6, duration: 0.28 });
                spawnPopup?.({ x: o.x, y: 2.2, z: o.z }, "ŠŤOUCH!", "#fde047", 0.95);
                sfx.playHit();
              }
            }
          }

          ps.x = clamp(ps.x + ps.vx * dt, -HALF_X + 0.52, HALF_X - 0.52);
          ps.z = ps.z + ps.vz * dt;
          if (ps.z < ps.bestZ) ps.bestZ = ps.z;

          // Kolize se zdmi
          for (const w of walls) {
            const cx = clamp(ps.x, w.x - w.hw, w.x + w.hw);
            const cz = clamp(ps.z, w.z - w.hd, w.z + w.hd);
            const dx = ps.x - cx, dz = ps.z - cz;
            const d = Math.hypot(dx, dz);
            if (d < 0.52) {
              if (d > 0.001) {
                ps.x = cx + (dx / d) * 0.52;
                ps.z = cz + (dz / d) * 0.52;
              } else ps.z = w.z + w.hd + 0.52;
            }
          }

          if (ps.z >= crusherZ - 1.35) {
            ps.alive = false;
            aliveCount -= 1;
            particles.spawnExplosion({ x: ps.x, y: 0.9, z: ps.z }, 1.1);
            spawnShockwave?.({ x: ps.x, y: 0.1, z: ps.z }, { color: 0xef4444, maxR: 4.2, duration: 0.4 });
            spawnPopup?.({ x: ps.x, y: 2.3, z: ps.z }, "💥 DRTIČ!", "#fca5a5", 1.15);
            sm.triggerShake(0.42, 0.22);
            sfx.playExplosion();
          } else if (ps.z <= FINISH_Z + 0.8) {
            ps.finished = true;
            winner = true;
            particles.spawnConfetti({ x: ps.x, y: 2.4, z: ps.z }, 28);
            spawnPopup?.({ x: ps.x, y: 2.5, z: ps.z }, "🏆 CÍL!", "#fde047", 1.25);
            sfx.playGoblet();
          }
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.6 : 0);
        if (winner || (aliveCount <= 1 && ids.length > 1)) return { finished: true };
      }

      crusher.position.z = crusherZ;
      const me = pStates[myId];
      const focusZ = me?.alive ? Math.min(me.z, crusherZ - 1.5) : crusherZ - 4.0;
      sm.setFollowCamera(
        { x: me?.alive ? me.x : 0, y: 0, z: focusZ },
        { height: 8.2, back: 10.8, lookY: 0.8, lookAhead: 8.5, xFactor: 0.45, zFactor: 1.0, lerp: 5.0, shadowHalf: 20 }
      );

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.visible = ps.alive;
        if (ps.alive) {
          m.position.set(ps.x, 0, ps.z);
          m.rotation.y = ps.yaw;
          animateCharacterMesh(m, dt, elapsed, { speed: Math.hypot(ps.vx || 0, ps.vz || 0), stunned: (ps.stun || 0) > 0, active: id === myId });
          if (emitTrail && ps.boostLeft > 0) {
            trails?.emit({ x: ps.x, y: 0.55, z: ps.z }, 0x4ade80, 0.28, 0.2);
          }
        }
      }

      return {
        finished: false,
        scores: ids.map((id) => ({
          id,
          score: pStates[id].alive ? `${Math.max(0, Math.round(-pStates[id].z))}m` : "DRŤ",
          alive: pStates[id].alive,
        })),
      };
    },

    getSnapshot() {
      return {
        cz: Number(crusherZ.toFixed(2)),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), y: Number(p.yaw.toFixed(2)), a: p.alive ? 1 : 0, st: p.stun > 0 ? 1 : 0, cd: Number(p.cd.toFixed(2)), bz: Number(p.bestZ.toFixed(1)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.cz !== undefined) crusherZ = snap.cz;
      if (snap.players) {
        for (const [id, sp] of Object.entries(snap.players)) {
          const ps = pStates[id];
          if (!ps) continue;
          ps.x += (sp.x - ps.x) * 0.5;
          ps.z += (sp.z - ps.z) * 0.5;
          ps.yaw = sp.y;
          ps.alive = Boolean(sp.a);
          ps.stun = sp.st ? 0.25 : 0;
          ps.cd = sp.cd || 0;
          ps.bestZ = sp.bz ?? ps.bestZ;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.6 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => ({
          playerId: id,
          score: (pStates[id].finished ? 1000 : 0) + (pStates[id].alive ? 300 : 0) + Math.max(0, -pStates[id].bestZ),
          label: pStates[id].finished ? "Cíl! 🏆" : pStates[id].alive ? `${Math.round(-pStates[id].bestZ)}m` : `Drtič (${Math.round(-pStates[id].bestZ)}m)`,
        }))
        .sort((a, b) => b.score - a.score);
    },

    dispose() {
      trackTex.dispose();
    },
  };
}
