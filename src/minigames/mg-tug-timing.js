import * as THREE from "three";
import { FAKE_BAIT_PROMPTS } from "../config/constants.js";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 5: Divoký výstřel (Reflex + bluff)
 * 3 rychlá kola v pouštním kruhu. Nenech se nachytat falešnými povely!
 */
export function createTugTiming(ctx) {
  const { root, players, isHost, sm, particles, spawnShockwave, spawnPopup, setReflexState } = ctx;
  sm.setAtmosphere({ bg: 0x9a3412, fogDensity: 0.01, hemiSky: 0xffedd5, hemiGround: 0x7c2d12, sunColor: 0xfde047, sunIntensity: 1.75 });
  sm.setArenaCamera(8.5, 14.5, 0.8, true);

  root.add(createSkyDome("sunset"));

  // Texturovaná pouštní podlaha
  const sand = new THREE.Mesh(
    new THREE.CircleGeometry(42, 32),
    new THREE.MeshStandardMaterial({ map: getTexture("desert"), roughness: 0.92 })
  );
  sand.rotation.x = -Math.PI / 2;
  sand.receiveShadow = true;
  root.add(sand);
  root.add(createArenaRim({ shape: "circle", radius: 8.6, color: 0xf59e0b, skirtColor: 0x7c2d12, y: 0.04 }));

  // Vzdálené červené stolové hory (mesy)
  const mesaMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.95, flatShading: true });
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * 0.9 + (i / 5) * Math.PI * 0.8;
    const h = 5 + (i % 3) * 2.5;
    const mesa = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 6.2, h, 7), mesaMat);
    mesa.position.set(Math.cos(a) * 24, h * 0.5 - 0.5, Math.sin(a) * 22);
    root.add(mesa);
  }

  // Kaktusy okolo
  const cactusMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    const cac = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 2.4 + (i % 2) * 0.8, 7), cactusMat);
    cac.position.set(Math.cos(a) * 10.5, 1.2, Math.sin(a) * 9.5);
    cac.castShadow = true;
    root.add(cac);
  }

  // Prostřední signální totem
  const totemBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0x475569, emissive: 0x000000, emissiveIntensity: 1.0 })
  );
  totemBulb.position.set(0, 2.8, -1.5);
  root.add(totemBulb);
  const totemPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.25, 2.8, 8),
    new THREE.MeshStandardMaterial({ color: 0x78350f })
  );
  totemPost.position.set(0, 1.4, -1.5);
  root.add(totemPost);
  const totemRingMat = new THREE.MeshBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false });
  const totemRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.35, 24), totemRingMat);
  totemRing.rotation.x = -Math.PI / 2;
  totemRing.position.set(0, 0.05, -1.5);
  root.add(totemRing);

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const spread = Math.min(2.1, 10 / Math.max(2, ids.length));
    const x = (i - (ids.length - 1) / 2) * spread;
    pStates[id] = { id, x, z: 2.2, score: 0, reacted: false, foul: false, lastSeq: 0, botReactAt: 999, stun: 0 };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, 2.2);
    m.rotation.y = Math.PI; // otočení k totemu/kameře lehce
    m.rotation.y = 0;
    root.add(m);
    meshes[id] = m;
  });

  const TOTAL_ROUNDS = 3;
  let round = 1;
  let phase = "wait"; // wait | bait | fire | between
  let phaseTimer = 2.0;
  let baitLeft = 1;
  let promptText = "PŘIPRAV SE...";
  let fireRank = 0;
  let elapsed = 0;

  function startRound() {
    phase = "wait";
    phaseTimer = 1.6 + Math.random() * 1.4;
    baitLeft = 1 + (Math.random() < 0.65 ? 1 : 0);
    promptText = "PŘIPRAV SE...";
    fireRank = 0;
    for (const ps of Object.values(pStates)) {
      ps.reacted = false;
      ps.foul = false;
      ps.stun = 0;
      ps.botReactAt = 0.26 + Math.random() * 0.45;
    }
  }
  startRound();

  function handleTap(ps) {
    if (ps.reacted || phase === "between") return;
    if (phase === "fire") {
      ps.reacted = true;
      const pts = [15, 10, 6, 3, 2, 1, 1, 1][fireRank] ?? 1;
      fireRank += 1;
      ps.score += pts;
      particles.spawnSparkle({ x: ps.x, y: 1.5, z: ps.z }, 0x4ade80, 14);
      spawnShockwave?.({ x: ps.x, y: 0.1, z: ps.z }, { color: 0x4ade80, maxR: 3.0, duration: 0.3 });
      spawnPopup?.({ x: ps.x, y: 2.4, z: ps.z }, `+${pts} 🎯`, "#86efac", 1.15);
      sfx.playCoin();
    } else {
      ps.reacted = true;
      ps.foul = true;
      ps.stun = 1.1;
      ps.score = Math.max(0, ps.score - 5);
      flashCharacterHit(meshes[ps.id], 0.4);
      particles.spawnExplosion({ x: ps.x, y: 1.2, z: ps.z }, 0.8);
      spawnShockwave?.({ x: ps.x, y: 0.1, z: ps.z }, { color: 0xef4444, maxR: 3.0, duration: 0.3 });
      spawnPopup?.({ x: ps.x, y: 2.4, z: ps.z }, "-5 💥 ULITÝ!", "#fca5a5", 1.15);
      sm.triggerShake(0.3, 0.16);
      sfx.playBuzzer();
    }
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      const prevPhase = phase;

      if (isHost) {
        phaseTimer -= dt;
        // Čtení klepnutí hráčů
        for (const ps of Object.values(pStates)) {
          if (ps.stun > 0) ps.stun = Math.max(0, ps.stun - dt);
          const isBot = players[ps.id]?.isBot;
          if (!isBot) {
            const inp = inputs[ps.id];
            if (inp && (inp.actionSeq || 0) > ps.lastSeq) {
              ps.lastSeq = inp.actionSeq;
              handleTap(ps);
            }
          } else if (phase === "fire" && !ps.reacted) {
            ps.botReactAt -= dt;
            if (ps.botReactAt <= 0) handleTap(ps);
          } else if (phase === "bait" && !ps.reacted && Math.random() < dt * 0.22) {
            handleTap(ps);
          }
        }

        if (phase === "wait" && phaseTimer <= 0) {
          if (baitLeft > 0) {
            baitLeft -= 1;
            phase = "bait";
            phaseTimer = 0.85 + Math.random() * 0.55;
            promptText = FAKE_BAIT_PROMPTS[Math.floor(Math.random() * FAKE_BAIT_PROMPTS.length)];
            sfx.playClick();
          } else {
            phase = "fire";
            phaseTimer = 2.6;
            promptText = "PAL!";
            sfx.playCountdown(true);
          }
        } else if (phase === "bait" && phaseTimer <= 0) {
          phase = "wait";
          phaseTimer = 0.9 + Math.random() * 1.1;
          promptText = "PŘIPRAV SE...";
        } else if (phase === "fire") {
          const allDone = Object.values(pStates).every((p) => p.reacted);
          if (allDone || phaseTimer <= 0) {
            phase = "between";
            phaseTimer = 1.8;
            promptText = round >= TOTAL_ROUNDS ? "KONEC!" : `KOLO ${round + 1}/${TOTAL_ROUNDS}`;
          }
        } else if (phase === "between" && phaseTimer <= 0) {
          if (round >= TOTAL_ROUNDS) return { finished: true };
          round += 1;
          startRound();
        }
      }

      // Totem color
      if (phase === "fire" && prevPhase !== "fire") {
        spawnShockwave?.({ x: 0, y: 0.15, z: -1.5 }, { color: 0x4ade80, maxR: 8.5, duration: 0.42 });
        sm.triggerShake(0.22, 0.12);
      }
      if (phase === "fire") {
        totemBulb.material.color.setHex(0x4ade80);
        totemBulb.material.emissive.setHex(0x22c55e);
        totemRingMat.color.setHex(0x4ade80);
      } else if (phase === "bait") {
        totemBulb.material.color.setHex(0xf97316);
        totemBulb.material.emissive.setHex(0xea580c);
        totemRingMat.color.setHex(0xf97316);
      } else {
        totemBulb.material.color.setHex(0x475569);
        totemBulb.material.emissive.setHex(0x000000);
        totemRingMat.color.setHex(0x475569);
      }

      // Reflex UI tlačítko
      const me = pStates[myId];
      if (me?.reacted) {
        setReflexState("done", me.foul ? "ULITÝ START! (-5)" : "VÝSTŘEL!");
      } else if (phase === "fire") {
        setReflexState("fire", "🔥 PAL! 🔥");
      } else if (phase === "bait") {
        setReflexState("bait", promptText);
      } else {
        setReflexState("waiting", promptText);
      }

      for (const id of ids) {
        const ps = pStates[id];
        animateCharacterMesh(meshes[id], dt, elapsed, {
          stunned: ps.foul,
          active: id === myId,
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
        promptText,
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [id, { s: p.score, r: p.reacted ? 1 : 0, f: p.foul ? 1 : 0 }])
        ),
      };
    },

    applySnapshot(snap) {
      if (!snap) return;
      round = snap.round || round;
      phase = snap.phase || phase;
      promptText = snap.promptText || promptText;
      if (snap.players) {
        for (const [id, sp] of Object.entries(snap.players)) {
          const ps = pStates[id];
          if (!ps) continue;
          ps.score = sp.s;
          ps.reacted = Boolean(sp.r);
          ps.foul = Boolean(sp.f);
        }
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
