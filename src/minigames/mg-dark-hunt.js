import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 14: Lov ve tmě (Sbírání / Omezená viditelnost)
 * - Celá aréna je zahalená tmou; každý hráč vidí jen malé kolečko kolem sebe a kužel baterky
 * - Drahokamy (+1) a vzácný diamant (+3)
 * - Akční tlačítko: světelný záblesk (oslepí blízké soupeře na 1,5 s, odhodí je a shodí 1 drahokam)
 */
export function createDarkHunt(ctx) {
  const { root, players, isHost, sm, particles, spawnShockwave, spawnPopup, customOverlayEl, myId: initMyId } = ctx;
  sm.setAtmosphere({
    bg: 0x020308,
    fogDensity: 0.048,
    hemiSky: 0x1e293b,
    hemiGround: 0x020617,
    hemiIntensity: 0.09,
    sunColor: 0x334155,
    sunIntensity: 0.08,
  });

  const HALF = 9.4;
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(HALF * 2 + 1, 0.8, HALF * 2 + 1),
    new THREE.MeshStandardMaterial({ map: getTexture("cavern_floor"), color: 0x64748b, roughness: 0.84, metalness: 0.08 })
  );
  floor.position.y = -0.4;
  floor.receiveShadow = true;
  root.add(floor);
  root.add(createArenaRim({ shape: "box", halfW: HALF + 0.45, halfD: HALF + 0.45, color: 0x38bdf8, skirtColor: 0x020617, y: 0.06 }));

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  for (const [x, z, w, d] of [
    [0, -HALF - 0.4, HALF * 2 + 1.6, 0.8],
    [0, HALF + 0.4, HALF * 2 + 1.6, 0.8],
    [-HALF - 0.4, 0, 0.8, HALF * 2 + 1.6],
    [HALF + 0.4, 0, 0.8, HALF * 2 + 1.6],
  ]) {
    const wMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 1.5, d), wallMat);
    wMesh.position.set(x, 0.75, z);
    root.add(wMesh);
  }

  // Osobní světlo + kužel baterky pro lokálního hráče
  const localAuraLight = new THREE.PointLight(0xe0f2fe, 14, 7.8, 1.6);
  localAuraLight.position.set(0, 2.5, 0);
  root.add(localAuraLight);

  const localSpot = new THREE.SpotLight(0xfef9c3, 38, 14, Math.PI * 0.24, 0.6, 1.1);
  localSpot.position.set(0, 2.4, 0);
  root.add(localSpot);
  root.add(localSpot.target);

  const coneMesh = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 6.2, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })
  );
  coneMesh.rotation.x = Math.PI / 2;
  root.add(coneMesh);

  const beamDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.5, 22),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.1, depthWrite: false })
  );
  beamDisc.rotation.x = -Math.PI / 2;
  beamDisc.position.y = 0.04;
  root.add(beamDisc);

  // Blind flash overlay
  const blindEl = document.createElement("div");
  blindEl.className = "dh-blind-flash";
  blindEl.style.opacity = "0";
  customOverlayEl.appendChild(blindEl);
  customOverlayEl.classList.remove("hidden");

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 5.6;
    const z = Math.sin(ang) * 5.6;
    pStates[id] = { id, x, z, vx: 0, vz: 0, yaw: -ang, score: 0, blind: 0, hitImmune: 0, cd: 0, lastSeq: 0 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });
  sm.setFollowCamera(pStates[initMyId] || { x: 0, z: 0 }, { height: 9.2, back: 8.8, lookY: 0.5, lookAhead: 1.4, xFactor: 0.78, zFactor: 0.78, shadowHalf: 16, instant: true });

  // Pool drahokamů (12 slotů)
  const MAX_GEMS = 12;
  const gems = [];
  const gemMeshes = [];
  const gemHalos = [];
  const gemGeo = new THREE.OctahedronGeometry(0.45, 0);
  const haloGeo = new THREE.RingGeometry(0.42, 0.62, 16);
  for (let i = 0; i < MAX_GEMS; i++) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.25, roughness: 0.15, metalness: 0.5 });
    const gm = new THREE.Mesh(gemGeo, mat);
    gm.position.set(0, 0.7, 0);
    gm.visible = false;
    root.add(gm);
    const halo = new THREE.Mesh(
      haloGeo,
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(0, 0.05, 0);
    halo.visible = false;
    root.add(halo);
    gems.push({ x: 0, z: 0, active: false, diamond: false });
    gemMeshes.push(gm);
    gemHalos.push(halo);
  }

  function spawnGem(x = null, z = null, forceDiamond = false) {
    const slot = gems.find((g) => !g.active);
    if (!slot) return;
    slot.x = x !== null ? clamp(x, -HALF + 1, HALF - 1) : (Math.random() - 0.5) * (HALF * 1.8);
    slot.z = z !== null ? clamp(z, -HALF + 1, HALF - 1) : (Math.random() - 0.5) * (HALF * 1.8);
    slot.diamond = forceDiamond || Math.random() < 0.16;
    slot.active = true;
  }

  for (let i = 0; i < 8; i++) spawnGem();

  function botInput(ps) {
    let best = null, bd = 99;
    for (const g of gems) {
      if (!g.active) continue;
      const d = Math.hypot(g.x - ps.x, g.z - ps.z);
      if (d < 6.0 && d < bd) { bd = d; best = g; }
    }
    let dx = 0, dz = 0, action = false;
    if (best) {
      dx = best.x - ps.x; dz = best.z - ps.z;
    } else {
      const a = elapsed * 0.7 + ps.id.charCodeAt(0);
      dx = Math.cos(a) * 6 - ps.x;
      dz = Math.sin(a) * 6 - ps.z;
    }
    if (ps.cd <= 0) {
      for (const o of Object.values(pStates)) {
        if (o.id !== ps.id && o.blind <= 0 && o.hitImmune <= 0 && o.score > 0 && Math.hypot(o.x - ps.x, o.z - ps.z) < 3.4) { action = true; break; }
      }
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action };
  }

  let elapsed = 0;
  let spawnTimer = 2.0;

  return {
    update(dt, inputs, myId) {
      elapsed += dt;

      if (isHost) {
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnTimer = 1.65;
          spawnGem();
        }

        for (const ps of Object.values(pStates)) {
          ps.cd = Math.max(0, ps.cd - dt);
          ps.blind = Math.max(0, ps.blind - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
          const speed = ps.blind > 0 ? 3.5 : 7.0;

          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * 10);
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * 10);
          if (Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const trig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (trig && ps.cd <= 0 && ps.blind <= 0) {
            ps.cd = 4.5;
            particles.spawnBurst({ x: ps.x, y: 1.2, z: ps.z }, [0xffffff, 0xfef08a], 24, 10, 0.9);
            spawnShockwave?.({ x: ps.x, y: 0.12, z: ps.z }, { color: 0xfef08a, maxR: 4.4, duration: 0.36 });
            spawnPopup?.({ x: ps.x, y: 2.3, z: ps.z }, "⚡ BLESK!", "#fef08a", 1.1);
            sm.triggerShake(0.28, 0.16);
            sfx.playExplosion();
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || o.blind > 0 || o.hitImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 4.2 && d > 0.01) {
                o.blind = 1.5;
                o.hitImmune = 2.8;
                o.vx += (dx / d) * 14;
                o.vz += (dz / d) * 14;
                flashCharacterHit(meshes[o.id], 0.35);
                spawnPopup?.({ x: o.x, y: 2.2, z: o.z }, "💫 OSLEPEN!", "#fca5a5", 1.0);
                if (o.score > 0) {
                  o.score -= 1;
                  spawnGem(o.x + (dx / d) * 1.1, o.z + (dz / d) * 1.1, false);
                }
              }
            }
          }

          ps.x = clamp(ps.x + ps.vx * dt, -HALF + 0.55, HALF - 0.55);
          ps.z = clamp(ps.z + ps.vz * dt, -HALF + 0.55, HALF - 0.55);

          for (const g of gems) {
            if (g.active && Math.hypot(ps.x - g.x, ps.z - g.z) < 1.15) {
              g.active = false;
              ps.score += g.diamond ? 3 : 1;
              if (ps.id === myId) sfx.playCoin();
              particles.spawnSparkle({ x: g.x, y: 0.9, z: g.z }, g.diamond ? 0xf0abfc : 0x22d3ee, g.diamond ? 14 : 8);
              spawnPopup?.({ x: g.x, y: 2.1, z: g.z }, g.diamond ? "+3 💠" : "+1 💎", g.diamond ? "#f0abfc" : "#67e8f9", g.diamond ? 1.15 : 0.95);
            }
          }
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 4.5 : 0);
      }

      const me = pStates[myId];
      if (me) {
        localAuraLight.position.set(me.x, 2.8, me.z);
        localSpot.position.set(me.x, 2.6, me.z);
        const fx = me.x + Math.sin(me.yaw) * 6.5;
        const fz = me.z + Math.cos(me.yaw) * 6.5;
        localSpot.target.position.set(fx, 0.2, fz);
        coneMesh.position.set(me.x + Math.sin(me.yaw) * 3.1, 0.65, me.z + Math.cos(me.yaw) * 3.1);
        coneMesh.rotation.set(Math.PI / 2, 0, -me.yaw);
        beamDisc.position.set(me.x + Math.sin(me.yaw) * 3.8, 0.04, me.z + Math.cos(me.yaw) * 3.8);
        blindEl.style.opacity = me.blind > 0 ? String(Math.min(0.92, me.blind * 0.75)) : "0";
        sm.setFollowCamera(me, { height: 9.2, back: 8.8, lookY: 0.5, lookAhead: 1.4, xFactor: 0.78, zFactor: 0.78, lerp: 5.5, shadowHalf: 16 });
      }

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.position.set(ps.x, 0, ps.z);
        m.rotation.y = ps.yaw;
        animateCharacterMesh(m, dt, elapsed, {
          speed: Math.hypot(ps.vx || 0, ps.vz || 0),
          stunned: ps.blind > 0,
          active: id === myId,
        });
      }

      for (let i = 0; i < MAX_GEMS; i++) {
        const g = gems[i];
        const gm = gemMeshes[i];
        const halo = gemHalos[i];
        gm.visible = g.active;
        halo.visible = g.active;
        if (g.active) {
          gm.position.set(g.x, 0.72 + Math.sin(elapsed * 4 + i) * 0.16, g.z);
          gm.rotation.y += dt * 2.5;
          gm.scale.setScalar(g.diamond ? 1.45 : 0.95);
          gm.material.color.setHex(g.diamond ? 0xe879f9 : 0x22d3ee);
          gm.material.emissive.setHex(g.diamond ? 0xc026d3 : 0x0891b2);
          halo.position.set(g.x, 0.05, g.z);
          halo.scale.setScalar((g.diamond ? 1.35 : 1.0) * (1 + Math.sin(elapsed * 5 + i) * 0.15));
          halo.material.color.setHex(g.diamond ? 0xe879f9 : 0x22d3ee);
        }
      }

      return {
        finished: false,
        scores: ids.map((id) => ({ id, score: pStates[id].score, alive: true })),
      };
    },

    getSnapshot() {
      return {
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), y: Number(p.yaw.toFixed(2)), s: p.score, b: Number(p.blind.toFixed(2)), cd: Number(p.cd.toFixed(2)) },
          ])
        ),
        gems: gems.map((g) => (g.active ? [Number(g.x.toFixed(1)), Number(g.z.toFixed(1)), g.diamond ? 1 : 0] : null)),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.players) {
        for (const [id, sp] of Object.entries(snap.players)) {
          const ps = pStates[id];
          if (!ps) continue;
          ps.x += (sp.x - ps.x) * 0.5;
          ps.z += (sp.z - ps.z) * 0.5;
          ps.yaw = sp.y;
          ps.score = sp.s;
          ps.blind = sp.b || 0;
          ps.cd = sp.cd || 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 4.5 : 0);
      }
      if (snap.gems) {
        snap.gems.forEach((sg, i) => {
          if (!gems[i]) return;
          if (!sg) gems[i].active = false;
          else { gems[i].active = true; gems[i].x = sg[0]; gems[i].z = sg[1]; gems[i].diamond = Boolean(sg[2]); }
        });
      }
    },

    getResults() {
      return ids
        .map((id) => ({
          playerId: id,
          score: pStates[id].score,
          label: `${pStates[id].score} 💎`,
        }))
        .sort((a, b) => b.score - a.score);
    },

    dispose() {
      gemGeo.dispose();
      haloGeo.dispose();
    },
  };
}
