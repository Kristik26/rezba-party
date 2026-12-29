import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createStylizedWaterMaterial, updateWaterMaterial } from "../engine/water-shader.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 7: Minové pole paměti (Paměť / Závod)
 * - Mřížka 6×10 polí mezi Startem a Cílem
 * - Na startu na 3 s problikne bezpečná cesta, pak zmizí
 * - Šlápnutí na minu vrátí hráče na start a pole zůstane trvale odhalené červeně!
 */
export function createMemoryMines(ctx) {
  const { root, players, isHost, sm, particles, spawnShockwave, spawnPopup, setPromptHtml, myId: initMyId } = ctx;
  sm.setAtmosphere({ bg: 0x0f172a, fogDensity: 0.011, hemiSky: 0xdbeafe, hemiGround: 0x1e293b, sunColor: 0xfef9c3, sunIntensity: 1.55 });
  sm.setArenaCamera(19, 17, 0, true);

  root.add(createSkyDome("night"));

  const COLS = 6;
  const ROWS = 10;
  const STEP = 2.0;
  const HALF_W = ((COLS - 1) * STEP) / 2;
  const HALF_L = ((ROWS - 1) * STEP) / 2;
  const START_Z = HALF_L + 2.4;
  const FINISH_Z = -HALF_L - 2.4;

  // Stylizovaná GLSL voda pod minovým polem
  const waterMat = createStylizedWaterMaterial({
    deepColor: 0x0a1c42,
    midColor: 0x15346e,
    shallowColor: 0x38bdf8,
    foamColor: 0xe0f2fe,
    fogColor: 0x0f172a,
    fogNear: 36,
    fogFar: 88,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(110, 110, 18, 18), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = -2.0;
  root.add(water);

  // Start & Cíl plošiny
  const startPad = new THREE.Mesh(
    new THREE.BoxGeometry(COLS * STEP + 0.8, 0.7, 3.0),
    new THREE.MeshStandardMaterial({ map: getTexture("wood"), roughness: 0.8 })
  );
  startPad.position.set(0, -0.35, START_Z);
  startPad.receiveShadow = true;
  root.add(startPad);

  const finishPad = new THREE.Mesh(
    new THREE.BoxGeometry(COLS * STEP + 0.8, 0.7, 3.0),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xb45309, emissiveIntensity: 0.25, roughness: 0.35 })
  );
  finishPad.position.set(0, -0.35, FINISH_Z);
  finishPad.receiveShadow = true;
  root.add(finishPad);

  // Vygenerovat zaručenou bezpečnou cestu od řady 0 (start) k řadě 9 (cíl)
  const tileGeo = new THREE.BoxGeometry(1.86, 0.45, 1.86);
  const stoneTex = getTexture("cyber_metal");
  const tiles = [];
  const safeSet = new Set();

  let curC = Math.floor(Math.random() * COLS);
  for (let r = 0; r < ROWS; r++) {
    safeSet.add(`${r}_${curC}`);
    // Bezpečný krok do boku
    const shift = Math.floor(Math.random() * 3) - 1;
    const nextC = clamp(curC + shift, 0, COLS - 1);
    safeSet.add(`${r}_${nextC}`);
    curC = nextC;
  }

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const isMine = !safeSet.has(`${r}_${c}`);
      const x = c * STEP - HALF_W;
      const z = HALF_L - r * STEP; // řada 0 u startu (+Z), řada 9 u cíle (-Z)
      const mat = new THREE.MeshStandardMaterial({ map: stoneTex, color: 0x64748b, roughness: 0.55 });
      const mesh = new THREE.Mesh(tileGeo, mat);
      mesh.position.set(x, -0.22, z);
      mesh.receiveShadow = true;
      root.add(mesh);
      tiles.push({ idx: r * COLS + c, r, c, x, z, isMine, revealed: false, mesh });
    }
  }

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const x = (i - (ids.length - 1) / 2) * Math.min(1.5, 9 / Math.max(2, ids.length));
    pStates[id] = { id, x, z: START_Z, vx: 0, vz: 0, yaw: Math.PI, finishedAt: null, cd: 0, stun: 0, hitImmune: 0, lastSeq: 0, botTarget: { x, z: START_Z } };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, START_Z);
    root.add(m);
    meshes[id] = m;
  });
  sm.setFollowCamera({ x: 0, z: 0 }, { height: 15.5, back: 12.5, lookY: 0, lookAhead: 3.5, xFactor: 0.25, instant: true });

  let elapsed = 0;
  let revealLeft = 3.0;

  function findTile(x, z) {
    const c = Math.round((x + HALF_W) / STEP);
    const r = Math.round((HALF_L - z) / STEP);
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return null;
    return tiles[r * COLS + c];
  }

  function botInput(ps) {
    if (revealLeft > 0) return { dx: 0, dy: 0, action: false };
    const curRow = clamp(Math.floor((HALF_L + 1 - ps.z) / STEP), -1, ROWS - 1);
    const nextRow = Math.min(ROWS - 1, curRow + 1);
    let targetX = 0, targetZ = FINISH_Z;
    if (curRow < ROWS - 1) {
      const candidates = tiles.filter((t) => t.r === nextRow);
      const preferred = candidates.filter((t) => (!t.isMine && Math.random() < 0.8) || !t.revealed);
      const pick = preferred.sort((a, b) => Math.abs(a.x - ps.x) - Math.abs(b.x - ps.x))[0] || candidates[0];
      targetX = pick.x;
      targetZ = pick.z;
    }
    const dx = targetX - ps.x;
    const dz = targetZ - ps.z;
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action: false };
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      revealLeft = Math.max(0, revealLeft - dt);
      updateWaterMaterial(waterMat, elapsed);

      if (isHost) {
        for (const ps of Object.values(pStates)) {
          if (ps.finishedAt !== null) continue;
          ps.cd = Math.max(0, ps.cd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = revealLeft > 0 ? { dx: 0, dy: 0, actionSeq: 0 } : (isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 }));
          const spd = ps.stun > 0 ? 1.2 : 6.8;

          ps.vx += (inp.dx * spd - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 4 : 10));
          ps.vz += (inp.dy * spd - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 4 : 10));
          ps.x = clamp(ps.x + ps.vx * dt, -HALF_W - 0.8, HALF_W + 0.8);
          ps.z = clamp(ps.z + ps.vz * dt, FINISH_Z - 0.8, START_Z + 0.8);
          if (Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const atkTrig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (atkTrig && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.25;
            sfx.playHit();
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || o.finishedAt !== null || o.hitImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.2 && d > 0.01) {
                o.vx += (dx / d) * 14;
                o.vz += (dz / d) * 14;
                o.stun = 0.35;
                o.hitImmune = 1.35;
                flashCharacterHit(meshes[o.id], 0.25);
              }
            }
          }

          // Kontrola miny
          const t = findTile(ps.x, ps.z);
          if (t && t.isMine) {
            t.revealed = true;
            particles.spawnExplosion({ x: t.x, y: 0.65, z: t.z }, { radius: 1.05, count: 22 });
            spawnShockwave?.({ x: t.x, y: 0, z: t.z }, { color: 0xef4444, maxR: 3.8, duration: 0.38 });
            spawnPopup?.(t.x, 2.0, t.z, "💥 MINA!", { color: "#fca5a5" });
            sm.triggerShake(0.35, 0.2);
            sfx.playExplosion();
            ps.x = (ids.indexOf(ps.id) - (ids.length - 1) / 2) * 1.1;
            ps.z = START_Z;
            ps.vx = 0; ps.vz = 0;
          }

          if (ps.z <= FINISH_Z + 1.1) {
            ps.finishedAt = elapsed;
            sfx.playGoblet();
            particles.spawnConfetti({ x: ps.x, y: 1.5, z: ps.z }, { count: 40, spread: 7, height: 6 });
            return { finished: true };
          }
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.25 : 0);
      }

      // Vizuál políček: první 3 s zeleně svítí bezpečná cesta!
      for (const t of tiles) {
        if (t.revealed) {
          t.mesh.material.color.setHex(0xef4444);
          t.mesh.material.emissive.setHex(0x7f1d1d);
          t.mesh.material.emissiveIntensity = 0.5;
        } else if (revealLeft > 0 && !t.isMine) {
          t.mesh.material.color.setHex(0x22c55e);
          t.mesh.material.emissive.setHex(0x15803d);
          t.mesh.material.emissiveIntensity = 0.55;
        } else {
          t.mesh.material.color.setHex(0x64748b);
          t.mesh.material.emissive.setHex(0x000000);
          t.mesh.material.emissiveIntensity = 0;
        }
      }

      // Během 3s ukázky přehled celé mřížky, pak 3rd-person sledovací kamera za hráčem!
      const me = pStates[myId];
      if (revealLeft > 0) {
        sm.setFollowCamera(
          { x: me ? me.x : 0, z: 0 },
          { height: 15.5, back: 12.5, lookY: 0, lookAhead: 3.5, xFactor: 0.25, lerp: 4.5, shadowHalf: 20 }
        );
      } else if (me) {
        sm.setFollowCamera(
          { x: me.x, z: clamp(me.z, -7, 10) },
          { height: 9.2, back: 10.2, lookY: 0.2, lookAhead: 4.5, xFactor: 0.45, zFactor: 1.0, lerp: 4.5, shadowHalf: 18 }
        );
      }

      setPromptHtml(`
        <div class="mg-prompt-card" style="border-color:${revealLeft > 0 ? "#22c55e" : "#38bdf8"};">
          <div class="mg-prompt-q" style="margin:0;">
            ${revealLeft > 0 ? `🧠 ZAPAMATUJ SI ZELENOU CESTU! (${Math.ceil(revealLeft)}s)` : "🏃 Doběhni do zlatého cíle! Pozor na miny!"}
          </div>
        </div>
      `);

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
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
          score: Math.max(0, Math.round(((START_Z - pStates[id].z) / (START_Z - FINISH_Z)) * 100)),
          alive: true,
        })),
      };
    },

    getSnapshot() {
      return {
        el: Number(elapsed.toFixed(2)),
        rl: Number(revealLeft.toFixed(1)),
        rv: tiles.filter((t) => t.revealed).map((t) => t.idx),
        sf: tiles.filter((t) => !t.isMine).map((t) => t.idx),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), yaw: Number(p.yaw.toFixed(2)), f: p.finishedAt || 0, st: p.stun > 0 ? 1 : 0, cd: Number(p.cd.toFixed(2)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.el !== undefined) elapsed = snap.el;
      if (snap.rl !== undefined) revealLeft = snap.rl;
      if (Array.isArray(snap.sf)) {
        const set = new Set(snap.sf);
        tiles.forEach((t) => { t.isMine = !set.has(t.idx); });
      }
      if (Array.isArray(snap.rv)) {
        const rvSet = new Set(snap.rv);
        tiles.forEach((t) => { t.revealed = rvSet.has(t.idx); });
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
          ps.finishedAt = sp.f > 0 ? sp.f : null;
          ps.stun = sp.st ? 0.25 : 0;
          ps.cd = sp.cd || 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.25 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => {
          const ps = pStates[id];
          const pct = clamp(Math.round(((START_Z - ps.z) / (START_Z - FINISH_Z)) * 100), 0, 100);
          return {
            playerId: id,
            score: ps.finishedAt !== null ? 200 - ps.finishedAt : pct,
            label: ps.finishedAt !== null ? `Cíl! ${ps.finishedAt.toFixed(1)} s 🏆` : `${pct} % trasy`,
          };
        })
        .sort((a, b) => b.score - a.score);
    },
  };
}
