import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { sfx } from "../audio/sfx.js";

const COLORS = [
  { name: "ČERVENÁ", emoji: "🟥", hex: 0xef4444, css: "#ef4444" },
  { name: "MODRÁ",   emoji: "🟦", hex: 0x3b82f6, css: "#3b82f6" },
  { name: "ZELENÁ",  emoji: "🟩", hex: 0x22c55e, css: "#22c55e" },
  { name: "ŽLUTÁ",   emoji: "🟨", hex: 0xeab308, css: "#eab308" },
  { name: "FIALOVÁ", emoji: "🟪", hex: 0xa855f7, css: "#a855f7" },
  { name: "ORANŽOVÁ",emoji: "🟧", hex: 0xf97316, css: "#f97316" },
];

/**
 * Minihra 9: Barevný chaos
 * 6×6 barevná mřížka nad lávou! Doběhni na bezpečnou barvu dřív, než ostatní zmizí.
 */
export function createColorRush(ctx) {
  const { root, players, isHost, sm, particles, spawnShockwave, spawnPopup, setPromptHtml } = ctx;
  sm.setAtmosphere({ bg: 0x0f172a, fogDensity: 0.012, hemiSky: 0xf8fafc, hemiGround: 0x312e81, sunColor: 0xffffff, sunIntensity: 1.45 });
  sm.setArenaCamera(18.5, 16.5, 0, true);

  root.add(createSkyDome("night"));

  const lavaTex = getTexture("lava_sea");
  const lava = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90),
    new THREE.MeshBasicMaterial({ map: lavaTex })
  );
  lava.rotation.x = -Math.PI / 2;
  lava.position.y = -4.2;
  root.add(lava);

  const N = 6;
  const STEP = 2.4;
  const HALF = ((N - 1) * STEP) / 2;
  const tileGeo = new THREE.BoxGeometry(2.26, 0.52, 2.26);
  const gridTex = getTexture("arena_grid");
  const tiles = [];

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const colorIdx = (r * 3 + c) % COLORS.length;
      const mat = new THREE.MeshStandardMaterial({ map: gridTex, color: COLORS[colorIdx].hex, roughness: 0.35, metalness: 0.1 });
      const mesh = new THREE.Mesh(tileGeo, mat);
      const x = c * STEP - HALF;
      const z = r * STEP - HALF;
      mesh.position.set(x, -0.26, z);
      mesh.receiveShadow = true;
      root.add(mesh);
      tiles.push({ idx: r * N + c, x, z, colorIdx, mesh });
    }
  }

  // Tenký zářící rám kolem 6×6 mřížky (bez plného dna, ať pod padajícími poli prosvítá láva)
  const borderHalf = HALF + 1.38;
  const railMat = new THREE.MeshStandardMaterial({ color: COLORS[0].hex, emissive: COLORS[0].hex, emissiveIntensity: 0.45, metalness: 0.55, roughness: 0.25 });
  for (const [rx, rz, rw, rd] of [
    [0, -borderHalf, borderHalf * 2 + 0.28, 0.28],
    [0, borderHalf, borderHalf * 2 + 0.28, 0.28],
    [-borderHalf, 0, 0.28, borderHalf * 2 + 0.28],
    [borderHalf, 0, 0.28, borderHalf * 2 + 0.28],
  ]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.24, rd), railMat);
    rail.position.set(rx, 0.06, rz);
    root.add(rail);
  }

  // Obří vznášející se barevný krystal uprostřed vysoko nad arénou
  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.15),
    new THREE.MeshStandardMaterial({ color: COLORS[0].hex, emissive: COLORS[0].hex, emissiveIntensity: 0.75, roughness: 0.2 })
  );
  beacon.position.set(0, 5.2, -5.5);
  root.add(beacon);

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 3.8;
    const z = Math.sin(ang) * 3.8;
    pStates[id] = { id, x, y: 0, z, vx: 0, vz: 0, yaw: -ang, alive: true, deathTime: 0, cd: 0, lastSeq: 0, stun: 0, hitImmune: 0 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    root.add(m);
    meshes[id] = m;
  });

  let phase = "show"; // show | drop
  let phaseTimer = 3.4;
  let safeColor = 0;
  let roundNum = 1;
  let elapsed = 0;

  function shuffleColors() {
    for (let i = 0; i < tiles.length; i++) {
      tiles[i].colorIdx = Math.floor(Math.random() * COLORS.length);
    }
    // Zaručit alespoň 5 bezpečných políček
    safeColor = Math.floor(Math.random() * COLORS.length);
    for (let k = 0; k < 5; k++) {
      tiles[Math.floor(Math.random() * tiles.length)].colorIdx = safeColor;
    }
  }

  function applyColors() {
    tiles.forEach((t) => {
      t.mesh.material.color.setHex(COLORS[t.colorIdx].hex);
    });
    beacon.material.color.setHex(COLORS[safeColor].hex);
    beacon.material.emissive.setHex(COLORS[safeColor].hex);
    railMat.color.setHex(COLORS[safeColor].hex);
    railMat.emissive.setHex(COLORS[safeColor].hex);
  }

  function updatePrompt() {
    const c = COLORS[safeColor] || COLORS[0];
    const msg = phase === "drop" ? `💥 PADÁ VŠE KROMĚ ${c.emoji} ${c.name}!` : `🎨 STŮJ NA: ${c.emoji} ${c.name} (${Math.ceil(Math.max(0, phaseTimer))}s)`;
    setPromptHtml(`
      <div class="mg-prompt-card" style="border-color:${c.css};box-shadow:0 0 22px ${c.css}88;">
        <div class="mg-prompt-q" style="color:${c.css};margin:0;">${msg}</div>
      </div>
    `);
  }

  function tileAt(x, z) {
    const c = Math.round((x + HALF) / STEP);
    const r = Math.round((z + HALF) / STEP);
    if (r < 0 || r >= N || c < 0 || c >= N) return null;
    return tiles[r * N + c];
  }

  function botInput(ps) {
    let best = null, bd = 999;
    for (const t of tiles) {
      if (t.colorIdx !== safeColor) continue;
      const d = Math.hypot(t.x - ps.x, t.z - ps.z);
      if (d < bd) { bd = d; best = t; }
    }
    let dx = 0, dz = 0, action = false;
    if (best && bd > 0.55) {
      dx = best.x - ps.x; dz = best.z - ps.z;
    } else {
      for (const o of Object.values(pStates)) {
        if (o.id === ps.id || !o.alive) continue;
        if (Math.hypot(o.x - ps.x, o.z - ps.z) < 2.1 && ps.cd <= 0) {
          dx = o.x - ps.x; dz = o.z - ps.z; action = true; break;
        }
      }
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action };
  }

  if (isHost) { shuffleColors(); applyColors(); }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      lavaTex.offset.x += dt * 0.04;
      beacon.rotation.y += dt * 2.2;
      beacon.position.y = 5.2 + Math.sin(elapsed * 3) * 0.25;

      if (isHost) {
        phaseTimer -= dt;
        if (phase === "show" && phaseTimer <= 0) {
          phase = "drop";
          phaseTimer = 1.9;
          sm.triggerShake(0.28, 0.16);
          particles.spawnDust({ x: 0, y: 0.2, z: 0 }, 12);
          sfx.playExplosion();
        } else if (phase === "drop" && phaseTimer <= 0) {
          phase = "show";
          roundNum += 1;
          phaseTimer = Math.max(1.85, 3.45 - roundNum * 0.22);
          shuffleColors();
          applyColors();
          sfx.playClick();
        }

        let aliveCount = 0;
        for (const ps of Object.values(pStates)) {
          if (!ps.alive) {
            if (ps.y > -6) ps.y -= dt * 11;
            continue;
          }
          aliveCount += 1;
          ps.cd = Math.max(0, ps.cd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
          const spd = ps.stun > 0 ? 1.5 : 7.8;

          ps.vx += (inp.dx * spd - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 3 : 10));
          ps.vz += (inp.dy * spd - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 3 : 10));
          ps.x += ps.vx * dt;
          ps.z += ps.vz * dt;
          if (Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const trigger = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (trigger && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.2;
            sfx.playHit();
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || !o.alive || o.hitImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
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

          const under = tileAt(ps.x, ps.z);
          if (!under || (phase === "drop" && under.colorIdx !== safeColor)) {
            ps.alive = false;
            ps.deathTime = elapsed;
            particles.spawnExplosion({ x: ps.x, y: 0.3, z: ps.z }, 0.95);
            spawnPopup?.({ x: ps.x, y: 2.1, z: ps.z }, "🔥 PÁD!", "#fca5a5", 1.15);
            sfx.playExplosion();
          }
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.2 : 0);
        if (aliveCount <= 1 && ids.length > 1) return { finished: true };
      }

      // Animace dlaždic (+ třes nebezpečných polí těsně před propadem)
      const jittering = phase === "show" && phaseTimer < 0.85;
      for (const t of tiles) {
        const shouldDrop = phase === "drop" && t.colorIdx !== safeColor;
        if (shouldDrop) {
          t.mesh.position.x = t.x;
          t.mesh.position.z = t.z;
          t.mesh.position.y = Math.max(-7, t.mesh.position.y - dt * 13);
        } else {
          if (jittering && t.colorIdx !== safeColor) {
            t.mesh.position.x = t.x + Math.sin(elapsed * 55 + t.idx) * 0.055;
            t.mesh.position.z = t.z + Math.cos(elapsed * 49 + t.idx) * 0.055;
          } else {
            t.mesh.position.x = t.x;
            t.mesh.position.z = t.z;
          }
          t.mesh.position.y = THREE.MathUtils.lerp(t.mesh.position.y, -0.26, 0.25);
        }
      }

      updatePrompt();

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
        ph: phase,
        pt: Number(phaseTimer.toFixed(1)),
        sc: safeColor,
        el: Number(elapsed.toFixed(2)),
        tc: tiles.map((t) => t.colorIdx),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)), yaw: Number(p.yaw.toFixed(2)), a: p.alive ? 1 : 0, dt: p.deathTime || 0, st: p.stun > 0 ? 1 : 0, cd: Number(p.cd.toFixed(2)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      phase = snap.ph || phase;
      phaseTimer = snap.pt ?? phaseTimer;
      safeColor = snap.sc ?? safeColor;
      if (snap.el !== undefined) elapsed = snap.el;
      if (Array.isArray(snap.tc)) {
        snap.tc.forEach((c, i) => { if (tiles[i]) tiles[i].colorIdx = c; });
        applyColors();
      }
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
            score: ps.alive ? elapsed + 5 : (ps.deathTime || 0),
            label: ps.alive ? "Přežil! 🏆" : `${(ps.deathTime || 0).toFixed(1)} s`,
          };
        })
        .sort((a, b) => b.score - a.score);
    },
  };
}
