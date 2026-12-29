import * as THREE from "three";
import { TRIVIA_QUESTIONS } from "../config/constants.js";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 6: Past nebo poklad (Kvíz + bluff + šťouchání na 3 plošinách A/B/C)
 */
export function createBluffDoors(ctx) {
  const { root, players, isHost, sm, particles, spawnShockwave, spawnPopup, setPromptHtml } = ctx;
  sm.setAtmosphere({ bg: 0x172554, fogDensity: 0.012, hemiSky: 0xbfdbfe, hemiGround: 0x312e81, sunColor: 0xfef3c7, sunIntensity: 1.55 });
  sm.setArenaCamera(15.5, 16.5, 0, true);

  root.add(createSkyDome("volcano"));

  const lavaTex = getTexture("lava_sea");
  const lava = new THREE.Mesh(
    new THREE.PlaneGeometry(96, 96),
    new THREE.MeshBasicMaterial({ map: lavaTex })
  );
  lava.rotation.x = -Math.PI / 2;
  lava.position.y = -4.0;
  root.add(lava);

  // 3 obří plošiny A, B, C
  const platConfigs = [
    { x: -5.8, color: 0xef4444, letter: "A" },
    { x: 0, color: 0x3b82f6, letter: "B" },
    { x: 5.8, color: 0x22c55e, letter: "C" },
  ];
  const discoTex = getTexture("disco");
  const platforms = platConfigs.map((cfg) => {
    const g = new THREE.Group();
    g.position.set(cfg.x, -0.35, 0);
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(5.1, 0.7, 8.6),
      new THREE.MeshStandardMaterial({ map: discoTex, color: cfg.color, roughness: 0.36, metalness: 0.12 })
    );
    pad.receiveShadow = true;
    g.add(pad);
    g.add(createArenaRim({ shape: "box", halfW: 2.55, halfD: 4.3, color: cfg.color, skirtColor: 0x1e293b, y: 0.36 }));

    const c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    const cx = c.getContext("2d");
    cx.fillStyle = "rgba(255,255,255,0.9)";
    cx.font = "900 84px Trebuchet MS, sans-serif";
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.fillText(cfg.letter, 64, 68);
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true })
    );
    decal.rotation.x = -Math.PI / 2;
    decal.position.y = 0.37;
    g.add(decal);

    root.add(g);
    return { ...cfg, mesh: g, drop: false };
  });

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const x = (i - (ids.length - 1) / 2) * 1.4;
    pStates[id] = { id, x, y: 0, z: 2.2, vx: 0, vz: 0, yaw: 0, score: 0, cd: 0, lastSeq: 0, stun: 0, hitImmune: 0, botChoice: 1 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, 2.2);
    root.add(m);
    meshes[id] = m;
  });

  const usedQ = new Set();
  const TOTAL_ROUNDS = 4;
  let round = 1;
  let phase = "choose"; // choose | reveal
  let phaseTimer = 7.5;
  let currentPrompt = null; // { kind:'trivia'|'bluff', q, opts, correct }
  let elapsed = 0;

  function pickRoundPrompt() {
    if (round % 2 === 0) {
      // Chamtivé truhly (bluff)
      return {
        kind: "bluff",
        q: "💰 CHAMTIVÉ TRUHLICE! Když na C budou 2+, vybuchne!",
        opts: ["A: +10 sdíleno", "B: +6 jistota", "C: +20 JEN 1 HRÁČ!"],
        correct: -1,
      };
    }
    let idx = Math.floor(Math.random() * TRIVIA_QUESTIONS.length);
    for (let k = 0; k < 10 && usedQ.has(idx); k++) idx = Math.floor(Math.random() * TRIVIA_QUESTIONS.length);
    usedQ.add(idx);
    const t = TRIVIA_QUESTIONS[idx];
    return {
      kind: "trivia",
      q: `❓ ${t.q}`,
      opts: [`A: ${t.opts[0]}`, `B: ${t.opts[1]}`, `C: ${t.opts[2]}`],
      correct: t.correct,
    };
  }

  function startRound() {
    phase = "choose";
    phaseTimer = 7.5;
    currentPrompt = pickRoundPrompt();
    platforms.forEach((pl) => { pl.drop = false; pl.mesh.rotation.x = 0; pl.mesh.position.y = -0.35; });
    ids.forEach((id, i) => {
      const ps = pStates[id];
      ps.x = (i - (ids.length - 1) / 2) * 1.4;
      ps.y = 0;
      ps.z = 2.0;
      ps.vx = 0; ps.vz = 0;
      if (currentPrompt.kind === "trivia") {
        ps.botChoice = Math.random() < 0.72 ? currentPrompt.correct : Math.floor(Math.random() * 3);
      } else {
        const r = Math.random();
        ps.botChoice = r < 0.45 ? 1 : r < 0.75 ? 0 : 2;
      }
    });
    renderPrompt();
  }

  function renderPrompt() {
    if (!currentPrompt) return;
    const label = phase === "reveal" ? (currentPrompt.kind === "trivia" ? `✅ Správně: ${platConfigs[currentPrompt.correct].letter}!` : "💥 Vyhodnocení truhlic!") : `${currentPrompt.q} (${Math.ceil(Math.max(0, phaseTimer))}s)`;
    setPromptHtml(`
      <div class="mg-prompt-card">
        <div class="mg-prompt-q">${label}</div>
        <div class="mg-prompt-opts">
          <div class="mg-opt-pill mg-opt-a">${currentPrompt.opts[0]}</div>
          <div class="mg-opt-pill mg-opt-b">${currentPrompt.opts[1]}</div>
          <div class="mg-opt-pill mg-opt-c">${currentPrompt.opts[2]}</div>
        </div>
      </div>
    `);
  }

  function platformIndexAt(x) {
    if (x < -2.9) return 0;
    if (x > 2.9) return 2;
    return 1;
  }

  function botInput(ps) {
    const tx = platConfigs[ps.botChoice].x;
    let dx = tx - ps.x;
    let dz = 0 - ps.z;
    const d = Math.hypot(dx, dz);
    let action = false;
    if (d < 1.2) {
      dx = 0; dz = 0;
      for (const o of Object.values(pStates)) {
        if (o.id === ps.id) continue;
        if (Math.hypot(o.x - ps.x, o.z - ps.z) < 2.0 && ps.cd <= 0 && Math.random() < 0.25) action = true;
      }
    } else {
      dx /= d; dz /= d;
    }
    return { dx, dy: dz, action };
  }

  if (isHost) startRound();

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      lavaTex.offset.x += dt * 0.04;
      lavaTex.offset.y -= dt * 0.02;

      if (isHost) {
        phaseTimer -= dt;
        if (phase === "choose") {
          for (const ps of Object.values(pStates)) {
            ps.cd = Math.max(0, ps.cd - dt);
            ps.stun = Math.max(0, ps.stun - dt);
            ps.hitImmune = Math.max(0, ps.hitImmune - dt);
            const isBot = players[ps.id]?.isBot;
            const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
            const spd = ps.stun > 0 ? 1.5 : 7.4;
            ps.vx += (inp.dx * spd - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 4 : 9));
            ps.vz += (inp.dy * spd - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 4 : 9));
            ps.x = clamp(ps.x + ps.vx * dt, -8.1, 8.1);
            ps.z = clamp(ps.z + ps.vz * dt, -3.8, 3.8);
            if (Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

            const trigger = isBot ? inp.action : (inp.actionSeq > ps.lastSeq);
            if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
            if (trigger && ps.cd <= 0 && ps.stun <= 0) {
              ps.cd = 1.2;
              sfx.playHit();
              for (const o of Object.values(pStates)) {
                if (o.id === ps.id || o.hitImmune > 0) continue;
                const dx = o.x - ps.x, dz = o.z - ps.z;
                const dist = Math.hypot(dx, dz);
                if (dist < 2.2 && dist > 0.01) {
                  o.vx += (dx / dist) * 15;
                  o.vz += (dz / dist) * 11;
                  o.stun = 0.35;
                  o.hitImmune = 1.35;
                  flashCharacterHit(meshes[o.id], 0.25);
                  particles.spawnSparks({ x: o.x, y: 1.0, z: o.z }, 12);
                  spawnShockwave?.({ x: o.x, y: 0.1, z: o.z }, { color: 0xfef08a, maxR: 2.6, duration: 0.26 });
                  spawnPopup?.({ x: o.x, y: 2.2, z: o.z }, "ŠŤOUCH!", "#fde047", 0.95);
                }
              }
            }
          }

          if (phaseTimer <= 0) {
            phase = "reveal";
            phaseTimer = 2.6;
            if (currentPrompt.kind === "trivia") {
              platforms.forEach((pl, idx) => { pl.drop = idx !== currentPrompt.correct; });
              spawnShockwave?.({ x: platConfigs[currentPrompt.correct].x, y: 0.15, z: 0 }, { color: 0x4ade80, maxR: 4.5, duration: 0.4 });
              for (const ps of Object.values(pStates)) {
                if (platformIndexAt(ps.x) === currentPrompt.correct) {
                  ps.score += 12;
                  particles.spawnConfetti({ x: ps.x, y: 2.0, z: ps.z }, 12);
                  spawnPopup?.({ x: ps.x, y: 2.4, z: ps.z }, "+12 ✅", "#86efac", 1.15);
                }
              }
              sfx.playGoblet();
            } else {
              const groups = [[], [], []];
              for (const ps of Object.values(pStates)) groups[platformIndexAt(ps.x)].push(ps);
              // A: sdílí 10
              if (groups[0].length > 0) {
                const share = Math.round(10 / groups[0].length);
                groups[0].forEach((p) => {
                  p.score += share;
                  spawnPopup?.({ x: p.x, y: 2.3, z: p.z }, `+${share} 💰`, "#fca5a5", 1.05);
                });
              }
              // B: jistota 6
              groups[1].forEach((p) => {
                p.score += 6;
                spawnPopup?.({ x: p.x, y: 2.3, z: p.z }, "+6 🛡️", "#93c5fd", 1.05);
              });
              // C: riziko!
              if (groups[2].length === 1) {
                const p = groups[2][0];
                p.score += 20;
                particles.spawnConfetti({ x: p.x, y: 2.2, z: p.z }, 24);
                spawnShockwave?.({ x: p.x, y: 0.15, z: p.z }, { color: 0xfacc15, maxR: 4.6, duration: 0.42 });
                spawnPopup?.({ x: p.x, y: 2.5, z: p.z }, "+20 👑 JACKPOT!", "#fde047", 1.25);
                sfx.playGoblet();
              } else if (groups[2].length > 1) {
                platforms[2].drop = true;
                particles.spawnExplosion({ x: platConfigs[2].x, y: 0.8, z: 0 }, 1.2);
                spawnShockwave?.({ x: platConfigs[2].x, y: 0.15, z: 0 }, { color: 0xef4444, maxR: 4.8, duration: 0.42 });
                sm.triggerShake(0.45, 0.25);
                groups[2].forEach((p) => spawnPopup?.({ x: p.x, y: 2.3, z: p.z }, "💥 CHAMTIVOST!", "#fca5a5", 1.15));
                sfx.playExplosion();
              }
            }
          }
        } else if (phase === "reveal") {
          for (const ps of Object.values(pStates)) {
            if (platforms[platformIndexAt(ps.x)].drop) ps.y = Math.max(-6, ps.y - dt * 11);
          }
          if (phaseTimer <= 0) {
            if (round >= TOTAL_ROUNDS) return { finished: true };
            round += 1;
            startRound();
          }
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.2 : 0);
      }

      // Animace padajících plošin
      platforms.forEach((pl) => {
        if (pl.drop) {
          pl.mesh.rotation.x = Math.min(1.1, pl.mesh.rotation.x + dt * 3.5);
          pl.mesh.position.y = Math.max(-6, pl.mesh.position.y - dt * 9);
        } else {
          pl.mesh.rotation.x = 0;
          pl.mesh.position.y = -0.35;
        }
      });

      renderPrompt();

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.position.set(ps.x, ps.y, ps.z);
        m.rotation.y = ps.yaw;
        animateCharacterMesh(m, dt, elapsed, {
          speed: Math.hypot(ps.vx || 0, ps.vz || 0),
          stunned: (ps.stun || 0) > 0,
          active: id === myId,
          ko: ps.y < -2,
        });
      }

      return {
        finished: false,
        scores: ids.map((id) => ({ id, score: pStates[id].score, alive: true })),
      };
    },

    getSnapshot() {
      return {
        round,
        phase,
        phaseTimer: Number(phaseTimer.toFixed(1)),
        prompt: currentPrompt,
        drops: platforms.map((pl) => (pl.drop ? 1 : 0)),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)), yaw: Number(p.yaw.toFixed(2)), s: p.score, st: p.stun > 0 ? 1 : 0, cd: Number(p.cd.toFixed(2)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      round = snap.round || round;
      phase = snap.phase || phase;
      phaseTimer = snap.phaseTimer ?? phaseTimer;
      if (snap.prompt) currentPrompt = snap.prompt;
      if (Array.isArray(snap.drops)) snap.drops.forEach((d, i) => { if (platforms[i]) platforms[i].drop = Boolean(d); });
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
          ps.score = sp.s;
          ps.stun = sp.st ? 0.25 : 0;
          ps.cd = sp.cd || 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.2 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => ({
          playerId: id,
          score: pStates[id].score,
          label: `${pStates[id].score} b.`,
        }))
        .sort((a, b) => b.score - a.score);
    },
  };
}
