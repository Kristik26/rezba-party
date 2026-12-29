import * as THREE from "three";
import { getAvatar, clamp } from "../config/constants.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 10: Raketové prsty (Rychlost / Sabotáž)
 * - Každý hráč má vlastní 3D raketu (0–100 % tlaku)
 * - Rychlé ťukání plní raketu
 * - Občas vyskočí SABOTÁŽ! — kdo na ni klikne první, ubere lídrovi 20 % tlaku!
 */
export function createRocketFingers(ctx) {
  const { root, players, isHost, sm, particles, trails, spawnShockwave, spawnPopup, setRocketSabotage, setPromptHtml } = ctx;
  sm.setAtmosphere({ bg: 0x020617, fogDensity: 0.008, hemiSky: 0xbfdbfe, hemiGround: 0x1e293b, sunColor: 0xfef08a, sunIntensity: 1.55 });
  sm.setArenaCamera(9.5, 19.5, 2.2, true);

  root.add(createSkyDome("night"));

  // Startovací rampa s kovovým panelem a neonovým lemem
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(20, 1.0, 10),
    new THREE.MeshStandardMaterial({ map: getTexture("cyber_metal"), roughness: 0.5, metalness: 0.35 })
  );
  pad.position.y = -0.5;
  pad.receiveShadow = true;
  root.add(pad);
  root.add(createArenaRim({ shape: "box", halfW: 10.1, halfD: 5.1, color: 0x38bdf8, skirtColor: 0x0f172a, y: 0.04 }));

  const ids = Object.keys(players);
  const pStates = {};
  const rockets = {};

  ids.forEach((id, i) => {
    const av = getAvatar(players[id].avatar);
    const spread = Math.min(2.15, 13.0 / Math.max(2, ids.length));
    const x = (i - (ids.length - 1) / 2) * spread;
    pStates[id] = { id, x, pressure: 0, lastSeq: 0, lastAltSeq: 0, botRate: 4.1 + Math.random() * 1.4, botAcc: 0, launchY: 0 };

    const rg = new THREE.Group();
    rg.position.set(x, 0, 0);

    // Tělo rakety
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.54, 2.2, 12),
      new THREE.MeshStandardMaterial({ color: av.color, metalness: 0.45, roughness: 0.3 })
    );
    body.position.y = 1.4;
    body.castShadow = true;
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.46, 0.95, 12),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 })
    );
    nose.position.y = 2.95;
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 1.1, 8),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    flame.rotation.x = Math.PI;
    flame.position.y = 0.05;

    // 3D ukazatel tlaku za raketou
    const gaugeBg = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 6.2, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x0f172a })
    );
    gaugeBg.position.set(0, 3.1, -1.25);
    const gaugeFill = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 1.0, 0.26),
      new THREE.MeshBasicMaterial({ color: av.color })
    );
    gaugeFill.position.set(0, 0.5, -1.25);

    const rocketBody = new THREE.Group();
    const finMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.4 });
    for (let fi = 0; fi < 3; fi++) {
      const fa = (fi / 3) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.75, 0.52), finMat);
      fin.position.set(Math.sin(fa) * 0.55, 0.78, Math.cos(fa) * 0.55);
      fin.rotation.y = fa;
      rocketBody.add(fin);
    }
    const porthole = new THREE.Mesh(
      new THREE.CircleGeometry(0.2, 12),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
    );
    porthole.position.set(0, 1.85, 0.49);
    rocketBody.add(body, nose, flame, porthole);
    rg.add(rocketBody, gaugeBg, gaugeFill);
    root.add(rg);
    rockets[id] = { rg, rocketBody, flame, gaugeFill };
  });

  let sabotageActive = false;
  let sabotageLeft = 0;
  let sabotageX = 50;
  let sabotageY = 42;
  let nextSabotageAt = 4.2;
  let elapsed = 0;
  let winnerId = null;

  return {
    update(dt, inputs, myId) {
      elapsed += dt;

      if (isHost) {
        if (!sabotageActive && elapsed >= nextSabotageAt) {
          sabotageActive = true;
          sabotageLeft = 2.5;
          sabotageX = 22 + Math.random() * 56;
          sabotageY = 30 + Math.random() * 34;
          nextSabotageAt = elapsed + 5.2 + Math.random() * 2.5;
          sfx.playCountdown(false);
        }
        if (sabotageActive) {
          sabotageLeft -= dt;
          if (sabotageLeft <= 0) sabotageActive = false;
        }

        for (const ps of Object.values(pStates)) {
          const isBot = players[ps.id]?.isBot;
          let taps = 0;
          let sabClick = false;

          if (isBot) {
            ps.botAcc += dt * ps.botRate;
            if (ps.botAcc >= 1) {
              taps = Math.floor(ps.botAcc);
              ps.botAcc -= taps;
            }
            if (sabotageActive && Math.random() < dt * 0.45) sabClick = true;
          } else {
            const inp = inputs[ps.id] || { actionSeq: 0, altSeq: 0 };
            const curSeq = inp.actionSeq || 0;
            if (curSeq > ps.lastSeq) {
              taps = Math.min(6, curSeq - ps.lastSeq);
              ps.lastSeq = curSeq;
            }
            const curAlt = inp.altSeq || 0;
            if (curAlt > ps.lastAltSeq) {
              ps.lastAltSeq = curAlt;
              sabClick = true;
            }
          }

          if (taps > 0) {
            ps.pressure = clamp(ps.pressure + taps * 3.4, 0, 100);
            if (ps.id === myId) sfx.playClick();
          }

          // Lehký přirozený pokles tlaku nad 40 %, ať se musí fakt ťukat!
          if (ps.pressure > 40 && ps.pressure < 100) {
            ps.pressure = Math.max(40, ps.pressure - dt * 1.6);
          }

          // Sabotáž ubere lídrovi 20 % tlaku!
          if (sabClick && sabotageActive) {
            sabotageActive = false;
            const leader = Object.values(pStates)
              .filter((o) => o.id !== ps.id)
              .sort((a, b) => b.pressure - a.pressure)[0];
            if (leader) {
              leader.pressure = Math.max(0, leader.pressure - 20);
              particles.spawnExplosion({ x: leader.x, y: 2.8, z: 0 }, { colors: [0xa855f7, 0xef4444, 0xfacc15], radius: 1.05, count: 22 });
              spawnShockwave?.({ x: leader.x, y: 0.1, z: 0 }, { color: 0xc084fc, maxR: 3.4, duration: 0.36 });
              spawnPopup?.(leader.x, 3.6, 0, "⚡ -20%!", { color: "#fb7185", scale: 1.2 });
              sm.triggerShake(0.45, 0.25);
              sfx.playExplosion();
            }
          }

          if (ps.pressure >= 100 && !winnerId) {
            winnerId = ps.id;
            sfx.playGoblet();
            return { finished: true };
          }
        }
      }

      setRocketSabotage(sabotageActive, sabotageX, sabotageY);

      const myPct = Math.round(pStates[myId]?.pressure || 0);
      setPromptHtml(`
        <div class="mg-prompt-card" style="border-color:#f97316;">
          <div class="mg-prompt-q" style="margin:0;color:#fde047;">
            🚀 Tvůj tlak: ${myPct} % / 100 %
          </div>
        </div>
      `);

      for (const id of ids) {
        const ps = pStates[id];
        const r = rockets[id];
        const frac = clamp(ps.pressure / 100, 0, 1);
        r.gaugeFill.scale.y = Math.max(0.05, frac * 6.0);
        r.gaugeFill.position.y = Math.max(0.05, frac * 6.0) * 0.5;
        const shake = frac > 0.2 ? Math.sin(elapsed * 45 + ps.x) * frac * 0.08 : 0;
        r.rocketBody.position.x = shake;
        r.rocketBody.position.y = frac * 1.4 + (winnerId === id ? 6 : 0);
        r.flame.scale.set(0.6 + frac * 0.9, 0.4 + frac * 2.1, 0.6 + frac * 0.9);
        r.flame.material.color.setHex(Math.sin(elapsed * 30) > 0 ? 0xf97316 : 0xfef08a);
        if (frac > 0.25 && Math.random() < dt * (2.5 + frac * 8)) {
          particles.spawnSmoke({ x: ps.x, y: Math.max(0.1, r.rocketBody.position.y - 0.15), z: 0 }, { count: 1, color: 0xe2e8f0, scale: 0.8 + frac * 0.5, rise: -0.6 });
        }
        if (winnerId === id) {
          trails?.emit({ x: ps.x, y: r.rocketBody.position.y - 0.2, z: 0 }, { color: 0xfacc15, scale: 1.4, life: 0.3 });
        }
      }

      return {
        finished: false,
        scores: ids.map((id) => ({ id, score: Math.round(pStates[id].pressure), alive: true })),
      };
    },

    getSnapshot() {
      return {
        sa: sabotageActive ? 1 : 0,
        sx: Number(sabotageX.toFixed(0)),
        sy: Number(sabotageY.toFixed(0)),
        wi: winnerId || "",
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [id, { pr: Math.round(p.pressure) }])
        ),
      };
    },

    applySnapshot(snap) {
      if (!snap) return;
      sabotageActive = Boolean(snap.sa);
      if (snap.sx !== undefined) sabotageX = snap.sx;
      if (snap.sy !== undefined) sabotageY = snap.sy;
      winnerId = snap.wi || null;
      if (snap.players) {
        for (const [id, sp] of Object.entries(snap.players)) {
          if (pStates[id]) pStates[id].pressure = sp.pr || 0;
        }
      }
    },

    getResults() {
      return ids
        .map((id) => ({
          playerId: id,
          score: Math.round(pStates[id].pressure),
          label: `${Math.round(pStates[id].pressure)} %`,
        }))
        .sort((a, b) => b.score - a.score);
    },
  };
}
