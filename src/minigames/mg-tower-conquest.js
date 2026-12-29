import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { getAvatar } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 28: Dobývání věží (3:00 týmová/FFA taktická bitka)
 * - Obří ostrov (R = 16.2) s 5 kontrolními věžemi:
 *   středová Citadela (+2 b./s) + 4 vnější věže (+1 b./s)
 * - Obsazení trvá 1,8 s; poslední minutu běží OVERDRIVE 2× BODY!
 * - Každých 30 s se objeví Power Orb (rychlost + štít na 8 s)
 * - Výhra: první na 200 b. nebo nejvíce bodů po 3:00
 */
export function createTowerConquest(ctx) {
  const { root, players, isHost, sm, particles, trails, spawnShockwave, spawnPopup, setPromptHtml, myId: initMyId } = ctx;
  sm.setAtmosphere({ bg: 0x1e3a8a, fogDensity: 0.008, hemiSky: 0xffedd5, hemiGround: 0x166534, sunColor: 0xfef08a, sunIntensity: 1.6 });
  root.add(createSkyDome("sunset"));

  const ISLAND_R = 16.2;
  const TARGET_SCORE = 200;

  // Velký kruhový ostrov pevnosti
  const island = new THREE.Mesh(
    new THREE.CylinderGeometry(ISLAND_R, ISLAND_R + 2.0, 1.8, 36),
    new THREE.MeshStandardMaterial({ map: getTexture("grass"), color: 0x86efac, roughness: 0.85 })
  );
  island.position.y = -0.9;
  island.receiveShadow = true;
  root.add(island);
  root.add(createArenaRim({ shape: "circle", radius: ISLAND_R, color: 0xf59e0b, skirtColor: 0x334155, y: 0.05 }));

  // Kamenné cesty křížem mezi věžemi
  const pathMat = new THREE.MeshStandardMaterial({ map: getTexture("arena_stone"), color: 0xd6d3d1, roughness: 0.78 });
  const pathNS = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 22), pathMat);
  pathNS.position.y = 0.02;
  const pathEW = new THREE.Mesh(new THREE.BoxGeometry(22, 0.08, 2.6), pathMat);
  pathEW.position.y = 0.02;
  root.add(pathNS, pathEW);

  // 5 kontrolních věží
  const towerDefs = [
    { name: "Citadela", x: 0, z: 0, r: 2.9, rate: 2 },
    { name: "Západ", x: -9.2, z: 0, r: 2.4, rate: 1 },
    { name: "Východ", x: 9.2, z: 0, r: 2.4, rate: 1 },
    { name: "Sever", x: 0, z: -9.2, r: 2.4, rate: 1 },
    { name: "Jih", x: 0, z: 9.2, r: 2.4, rate: 1 },
  ];

  const towerGeo = new THREE.CylinderGeometry(0.65, 0.82, 2.6, 8);
  const towers = towerDefs.map((td, idx) => {
    const g = new THREE.Group();
    g.position.set(td.x, 0, td.z);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(td.r - 0.35, td.r, 28), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;

    const fillMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.22, side: THREE.DoubleSide });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(td.r - 0.35, 28), fillMat);
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.04;

    const pillar = new THREE.Mesh(
      towerGeo,
      new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: idx === 0 ? 0xf59e0b : 0x64748b, roughness: 0.65 })
    );
    pillar.position.y = 1.3;
    pillar.scale.setScalar(idx === 0 ? 1.25 : 1.0);
    pillar.castShadow = true;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 6), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    pole.position.y = 3.2;

    const flagMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.72), flagMat);
    flag.position.set(0.68, 2.2, 0);

    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 16, 10, 1, true), beaconMat);
    beacon.position.y = 8.0;

    g.add(ring, fill, pillar, pole, flag, beacon);
    root.add(g);

    return {
      ...td, idx, ownerId: null, capBy: null, capProg: 0,
      ringMat, fillMat, flag, flagMat, beaconMat,
    };
  });

  // Power Orb (rychlost + štít na 8 s každých 30 s)
  const orbMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.62, 0),
    new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.9, roughness: 0.15 })
  );
  orbMesh.visible = false;
  root.add(orbMesh);
  const powerOrb = { active: false, x: 5.5, z: 5.5 };

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2 + 0.4;
    const x = Math.cos(ang) * 12.6;
    const z = Math.sin(ang) * 12.6;
    pStates[id] = {
      id, x, z, vx: 0, vz: 0, yaw: -ang,
      score: 0, cd: 0, stun: 0, hitImmune: 0, powerLeft: 0, lastSeq: 0,
    };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });
  sm.setFollowCamera(pStates[initMyId] || { x: 0, z: 0 }, { height: 10.2, back: 11.4, lookY: 0.8, lookAhead: 2.0, xFactor: 0.82, zFactor: 0.82, shadowHalf: 24, instant: true });

  function botInput(ps) {
    let target = null, bs = -999;
    // Priorita: Power Orb, pokud je blízko
    if (powerOrb.active && Math.hypot(powerOrb.x - ps.x, powerOrb.z - ps.z) < 7.5) {
      target = powerOrb;
    } else {
      for (const tw of towers) {
        if (tw.ownerId === ps.id) continue;
        const d = Math.hypot(tw.x - ps.x, tw.z - ps.z);
        const val = (tw.idx === 0 ? 18 : 11) - d * 0.7;
        if (val > bs) { bs = val; target = tw; }
      }
      if (!target) target = towers[0];
    }
    let dx = target.x - ps.x;
    let dz = target.z - ps.z;
    let action = false;
    if (ps.cd <= 0) {
      for (const o of Object.values(pStates)) {
        if (o.id === ps.id || o.hitImmune > 0) continue;
        if (Math.hypot(o.x - ps.x, o.z - ps.z) < 2.2) { action = true; break; }
      }
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action };
  }

  let elapsed = 0;
  let nextOrbAt = 24;
  let trailAcc = 0;

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      trailAcc += dt;
      const emitTrail = trailAcc >= 0.035;
      if (emitTrail) trailAcc = 0;
      const overdrive = elapsed >= 120; // Poslední 60 s = 2× body!

      if (isHost) {
        if (!powerOrb.active && elapsed >= nextOrbAt) {
          const spots = [[5.5, 5.5], [-5.5, 5.5], [5.5, -5.5], [-5.5, -5.5]];
          const sp = spots[Math.floor(Math.random() * spots.length)];
          powerOrb.active = true;
          powerOrb.x = sp[0];
          powerOrb.z = sp[1];
          nextOrbAt = elapsed + 32;
        }

        // Body z vlastněných věží
        const mult = overdrive ? 2 : 1;
        for (const tw of towers) {
          if (tw.ownerId && pStates[tw.ownerId]) {
            pStates[tw.ownerId].score += tw.rate * mult * dt;
          }
          // Vyhodnocení obsazování
          const inside = Object.values(pStates).filter((p) => Math.hypot(p.x - tw.x, p.z - tw.z) <= tw.r && p.stun <= 0);
          if (inside.length === 1) {
            const cap = inside[0];
            if (tw.ownerId !== cap.id) {
              if (tw.capBy === cap.id) {
                tw.capProg += dt / 1.8;
              } else {
                tw.capBy = cap.id;
                tw.capProg = dt / 1.8;
              }
              if (tw.capProg >= 1.0) {
                tw.ownerId = cap.id;
                tw.capProg = 1.0;
                const col = getAvatar(players[cap.id]?.avatar).color;
                particles.spawnSparkle({ x: tw.x, y: 2.4, z: tw.z }, col, 18);
                spawnShockwave?.({ x: tw.x, y: 0.12, z: tw.z }, { color: col, maxR: tw.r + 2.4, duration: 0.42 });
                spawnPopup?.({ x: tw.x, y: 3.2, z: tw.z }, "🏰 DOBYTO!", getAvatar(players[cap.id]?.avatar).hex, 1.2);
                sm.triggerShake(0.28, 0.18);
                sfx.playGoblet();
              }
            }
          } else if (inside.length === 0) {
            if (tw.ownerId === null) tw.capProg = Math.max(0, tw.capProg - dt * 0.4);
          }
        }

        for (const ps of Object.values(pStates)) {
          ps.cd = Math.max(0, ps.cd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          ps.powerLeft = Math.max(0, ps.powerLeft - dt);

          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
          const speed = ps.stun > 0 ? 0 : (ps.powerLeft > 0 ? 9.2 : 7.5);

          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 5 : 10));
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 5 : 10));
          if (ps.stun <= 0 && Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const trig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (trig && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.4;
            ps.vx = Math.sin(ps.yaw) * 15.5;
            ps.vz = Math.cos(ps.yaw) * 15.5;
            particles.spawnDust({ x: ps.x, y: 0.15, z: ps.z }, 7);
            trails?.emitDashTrail(
              { x: ps.x, y: 0.7, z: ps.z },
              { x: ps.x - Math.sin(ps.yaw) * 1.4, y: 0.7, z: ps.z - Math.cos(ps.yaw) * 1.4 },
              0xfef08a
            );
            sfx.playHit();
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || o.hitImmune > 0 || o.powerLeft > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.35 && d > 0.01) {
                o.vx = (dx / d) * 14.5;
                o.vz = (dz / d) * 14.5;
                o.stun = 0.6;
                o.hitImmune = 1.6;
                flashCharacterHit(meshes[o.id], 0.28);
                particles.spawnSparks({ x: o.x, y: 1.0, z: o.z }, 12);
                spawnShockwave?.({ x: o.x, y: 0.1, z: o.z }, { color: 0xfbbf24, maxR: 2.8, duration: 0.28 });
                spawnPopup?.({ x: o.x, y: 2.2, z: o.z }, "STUN!", "#fde047", 0.95);
              }
            }
          }

          ps.x += ps.vx * dt;
          ps.z += ps.vz * dt;
          const dr = Math.hypot(ps.x, ps.z);
          if (dr > ISLAND_R - 0.7) {
            ps.x = (ps.x / dr) * (ISLAND_R - 0.7);
            ps.z = (ps.z / dr) * (ISLAND_R - 0.7);
          }

          if (powerOrb.active && Math.hypot(ps.x - powerOrb.x, ps.z - powerOrb.z) < 1.25) {
            powerOrb.active = false;
            ps.powerLeft = 8.0;
            particles.spawnSparkle({ x: powerOrb.x, y: 1.2, z: powerOrb.z }, 0x22d3ee, 18);
            spawnShockwave?.({ x: powerOrb.x, y: 0.12, z: powerOrb.z }, { color: 0x22d3ee, maxR: 3.8, duration: 0.36 });
            spawnPopup?.({ x: powerOrb.x, y: 2.3, z: powerOrb.z }, "⚡ POWER ORB!", "#67e8f9", 1.15);
            if (ps.id === myId) sfx.playCoin();
          }

          if (ps.score >= TARGET_SCORE) return { finished: true };
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.4 : 0);
      }

      // Vizuály věží (vlajka, barva kruhu a sloup světla)
      for (const tw of towers) {
        const ownerHex = tw.ownerId && players[tw.ownerId] ? getAvatar(players[tw.ownerId].avatar).color : 0x94a3b8;
        const capHex = tw.capBy && players[tw.capBy] ? getAvatar(players[tw.capBy].avatar).color : ownerHex;
        tw.ringMat.color.setHex(tw.capProg > 0 && tw.capBy !== tw.ownerId ? capHex : ownerHex);
        tw.fillMat.color.setHex(ownerHex);
        tw.flagMat.color.setHex(ownerHex);
        tw.flag.position.y = 2.1 + Math.min(1, tw.capProg) * 2.3;
        tw.beaconMat.color.setHex(ownerHex);
        tw.beaconMat.opacity = tw.ownerId ? (overdrive ? 0.34 : 0.18) : 0;
      }

      orbMesh.visible = powerOrb.active;
      if (powerOrb.active) {
        orbMesh.position.set(powerOrb.x, 1.0 + Math.sin(elapsed * 4) * 0.25, powerOrb.z);
        orbMesh.rotation.y += dt * 2.5;
      }

      const me = pStates[myId];
      if (me) {
        sm.setFollowCamera(me, { height: 10.2, back: 11.4, lookY: 0.8, lookAhead: 2.0, xFactor: 0.82, zFactor: 0.82, lerp: 5.0, shadowHalf: 24 });
      }

      const ownedCount = towers.filter((t) => t.ownerId === myId).length;
      setPromptHtml(`
        <div class="mg-prompt-card" style="border-color:${overdrive ? "#f97316" : "#38bdf8"};">
          <div class="mg-prompt-q" style="margin:0;color:${overdrive ? "#fdba74" : "#bae6fd"};font-size:13px;">
            ${overdrive ? "🔥 POSLEDNÍ MINUTA: OVERDRIVE 2× BODY!" : `🏰 Cíl: ${TARGET_SCORE} b. • Citadela (+2 b./s) • Tvé věže: ${ownedCount}/5`}
          </div>
        </div>
      `);

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.visible = true;
        m.position.set(ps.x, 0, ps.z);
        m.rotation.y = ps.yaw;
        animateCharacterMesh(m, dt, elapsed, {
          speed: Math.hypot(ps.vx || 0, ps.vz || 0),
          stunned: (ps.stun || 0) > 0,
          invuln: (ps.hitImmune > 0 && ps.stun <= 0) || ps.powerLeft > 0,
          active: id === myId,
          hasCrown: ps.powerLeft > 0,
        });
        if (emitTrail && ps.powerLeft > 0) {
          trails?.emit({ x: ps.x, y: 0.6, z: ps.z }, 0x22d3ee, 0.28, 0.22);
        }
      }

      return {
        finished: false,
        scores: ids.map((id) => ({ id, score: Math.floor(pStates[id].score), alive: true })),
      };
    },

    getSnapshot() {
      return {
        el: Number(elapsed.toFixed(2)),
        tw: towers.map((t) => [t.ownerId || "", t.capBy || "", Number(t.capProg.toFixed(2))]),
        orb: powerOrb.active ? [powerOrb.x, powerOrb.z] : null,
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), y: Number(p.yaw.toFixed(2)), s: Number(p.score.toFixed(1)), st: p.stun > 0 ? 1 : 0, hi: p.hitImmune > 0 ? 1 : 0, pw: p.powerLeft > 0 ? 1 : 0, cd: Number(p.cd.toFixed(2)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.el !== undefined) elapsed = snap.el;
      if (Array.isArray(snap.tw)) {
        snap.tw.forEach((st, i) => {
          if (!towers[i]) return;
          towers[i].ownerId = st[0] || null;
          towers[i].capBy = st[1] || null;
          towers[i].capProg = st[2] || 0;
        });
      }
      if (snap.orb) { powerOrb.active = true; powerOrb.x = snap.orb[0]; powerOrb.z = snap.orb[1]; }
      else powerOrb.active = false;
      if (snap.players) {
        for (const [id, sp] of Object.entries(snap.players)) {
          const ps = pStates[id];
          if (!ps) continue;
          ps.vx = (sp.x - ps.x) * 8;
          ps.vz = (sp.z - ps.z) * 8;
          ps.x += (sp.x - ps.x) * 0.45;
          ps.z += (sp.z - ps.z) * 0.45;
          ps.yaw = sp.y;
          ps.score = sp.s;
          ps.stun = sp.st ? 0.25 : 0;
          ps.hitImmune = sp.hi ? 0.25 : 0;
          ps.powerLeft = sp.pw ? 1 : 0;
          ps.cd = sp.cd || 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.4 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => ({
          playerId: id,
          score: Math.floor(pStates[id].score),
          label: `${Math.floor(pStates[id].score)} b.`,
        }))
        .sort((a, b) => b.score - a.score);
    },

    dispose() {
      towerGeo.dispose();
    },
  };
}
