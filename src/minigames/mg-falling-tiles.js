import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { getCrackTexture } from "../engine/arena-fx.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 3: Propadající se dlaždice (4 patra! Hex grid + 0.55s propad + krátký SKOK)
 * - Hráči začínají na nejvyšším 4. patře a po propadu padají na nižší patra
 * - Patra nad hráčem zprůhlední, aby nikdy neclonila výhled
 */
export function createFallingTiles(ctx) {
  const { root, players, isHost, sm, particles, setPromptHtml, myId: initMyId } = ctx;
  sm.setAtmosphere({ bg: 0x1e1b4b, fogDensity: 0.0085, hemiSky: 0xc7d2fe, hemiGround: 0x3b0764, sunColor: 0xfef3c7, sunIntensity: 1.55 });

  root.add(createSkyDome("night"));

  const lavaTex = getTexture("lava_sea");
  const lava = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140),
    new THREE.MeshBasicMaterial({ map: lavaTex })
  );
  lava.rotation.x = -Math.PI / 2;
  lava.position.y = -4.2;
  root.add(lava);

  const FLOORS = 4;
  const FLOOR_STEP = 10.0; // Velká 10m mezera mezi patry, aby kamera vždy viděla pod strop!
  const FLOOR_Y = [0, 10.0, 20.0, 30.0]; // index 0 = 1. patro (dole), index 3 = 4. patro (nahoře)
  const FLOOR_COLORS = [
    [0xc084fc, 0xe879f9], // P1 (dole) - purpurová
    [0xfacc15, 0xfb923c], // P2 - zlatooranžová
    [0x4ade80, 0x22c55e], // P3 - smaragdová
    [0x38bdf8, 0x22d3ee], // P4 (nahoře) - azurová
  ];

  // Šestiúhelníková mřížka: 37 políček × 4 patra = 148 dlaždic
  const HEX_R = 1.24;
  const GAP = 1.07;
  const RADIUS = 3;
  const hexGeo = new THREE.CylinderGeometry(HEX_R, HEX_R * 0.94, 0.48, 6);
  const crackGeo = new THREE.CircleGeometry(HEX_R * 0.88, 6);
  const crackMat = new THREE.MeshBasicMaterial({ map: getCrackTexture(), transparent: true, opacity: 0.92, depthWrite: false });
  const discoTex = getTexture("disco");
  const tiles = [];
  const floorBuckets = Array.from({ length: FLOORS }, () => []);

  for (let f = 0; f < FLOORS; f++) {
    const baseY = FLOOR_Y[f];
    const [colA, colB] = FLOOR_COLORS[f];
    for (let q = -RADIUS; q <= RADIUS; q++) {
      for (let r = -RADIUS; r <= RADIUS; r++) {
        if (Math.abs(q + r) > RADIUS) continue;
        const x = HEX_R * GAP * Math.sqrt(3) * (q + r / 2);
        const z = HEX_R * GAP * 1.5 * r;
        const idx = tiles.length;
        const mat = new THREE.MeshStandardMaterial({
          map: discoTex,
          color: (q - r) % 2 === 0 ? colA : colB,
          roughness: 0.3,
          metalness: 0.14,
        });
        const mesh = new THREE.Mesh(hexGeo, mat);
        mesh.position.set(x, baseY - 0.24, z);
        mesh.receiveShadow = true;
        const crack = new THREE.Mesh(crackGeo, crackMat);
        crack.rotation.x = -Math.PI / 2;
        crack.rotation.z = Math.PI / 6;
        crack.position.y = 0.252;
        crack.visible = false;
        mesh.add(crack);
        root.add(mesh);
        const t = { idx, floor: f, q, r, x, baseY, z, state: 0, timer: 0, mesh, crack, colA, colB };
        tiles.push(t);
        floorBuckets[f].push(t);
      }
    }
  }

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  const TOP_FLOOR = FLOORS - 1;
  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 3.1;
    const z = Math.sin(ang) * 3.1;
    pStates[id] = {
      id, x, y: FLOOR_Y[TOP_FLOOR], z,
      vx: 0, vy: 0, vz: 0, yaw: -ang,
      floor: TOP_FLOOR, alive: true, deathTime: 0, cd: 0, lastSeq: 0,
      meleeCd: 0, lastAltSeq: 0, stun: 0, hitImmune: 0,
    };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, FLOOR_Y[TOP_FLOOR], z);
    root.add(m);
    meshes[id] = m;
  });

  let elapsed = 0;
  const initMe = pStates[initMyId] || { x: 0, y: FLOOR_Y[TOP_FLOOR], z: 0 };
  let camX = initMe.x;
  let camY = initMe.y;
  let camZ = initMe.z;
  sm.setFollowCamera(initMe, { height: 6.2, back: 10.8, lookY: 0.2, lookAhead: 1.4, xFactor: 0.55, zFactor: 0.55, instant: true });

  function findTileAt(floorIdx, x, z) {
    const bucket = floorBuckets[floorIdx];
    if (!bucket) return null;
    let best = null;
    let bestD = 1.32;
    for (const t of bucket) {
      const d = Math.hypot(t.x - x, t.z - z);
      if (d < bestD) { bestD = d; best = t; }
    }
    return best;
  }

  function botInput(ps) {
    let best = null;
    let bestScore = -999;
    const curBucket = floorBuckets[ps.floor] || floorBuckets[0];
    for (const t of curBucket) {
      if (t.state === 2) continue;
      const dist = Math.hypot(t.x - ps.x, t.z - ps.z);
      const safeBonus = t.state === 0 ? 5.2 : -2.8;
      const score = safeBonus - dist * 0.65;
      if (score > bestScore) { bestScore = score; best = t; }
    }
    if (!best && ps.floor > 0) {
      const lowerBucket = floorBuckets[ps.floor - 1];
      for (const t of lowerBucket) {
        if (t.state === 2) continue;
        const dist = Math.hypot(t.x - ps.x, t.z - ps.z);
        const score = (t.state === 0 ? 4.0 : -1.0) - dist * 0.5;
        if (score > bestScore) { bestScore = score; best = t; }
      }
    }
    let dx = 0, dz = 0, action = false, alt = false;
    if (best) {
      dx = best.x - ps.x;
      dz = best.z - ps.z;
      const under = findTileAt(ps.floor, ps.x, ps.z);
      const grounded = Math.abs(ps.y - FLOOR_Y[ps.floor]) < 0.1;
      if ((!under || under.state === 1) && grounded && ps.cd <= 0 && Math.hypot(dx, dz) > 1.8) {
        action = true;
      }
    }
    if (ps.meleeCd <= 0 && ps.stun <= 0) {
      for (const o of Object.values(pStates)) {
        if (o.id !== ps.id && o.alive && Math.abs(o.y - ps.y) < 2.4 && Math.hypot(o.x - ps.x, o.z - ps.z) < 2.1) {
          alt = true;
          break;
        }
      }
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action, alt };
  }

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      lavaTex.offset.x -= dt * 0.04;
      lavaTex.offset.y += dt * 0.02;

      if (isHost) {
        for (const t of tiles) {
          if (t.state === 1) {
            t.timer -= dt;
            if (t.timer <= 0) {
              t.state = 2;
              particles.spawnDust({ x: t.x, y: t.baseY, z: t.z }, { count: 4, color: t.colA, scale: 1.05 });
            }
          }
        }

        let aliveCount = 0;
        for (const ps of Object.values(pStates)) {
          if (!ps.alive) {
            if (ps.y > -8) ps.y -= dt * 12;
            continue;
          }
          aliveCount += 1;
          ps.cd = Math.max(0, ps.cd - dt);
          ps.meleeCd = Math.max(0, ps.meleeCd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0, altSeq: 0 });
          const spd = ps.stun > 0 ? 1.6 : 7.5;

          ps.vx += (inp.dx * spd - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 3 : 9));
          ps.vz += (inp.dy * spd - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 3 : 9));
          if (ps.stun <= 0 && Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const grounded = Math.abs(ps.y - FLOOR_Y[ps.floor]) < 0.1 && Math.abs(ps.vy) < 0.3;
          const jumpTrig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (jumpTrig && grounded && ps.cd <= 0 && ps.stun <= 0) {
            ps.vy = 10.6;
            ps.cd = 0.85;
            ps.vx += Math.sin(ps.yaw) * 3.4;
            ps.vz += Math.cos(ps.yaw) * 3.4;
            sfx.playHop();
          }

          const meleeTrig = isBot ? inp.alt : ((inp.altSeq || 0) > ps.lastAltSeq);
          if (!isBot) ps.lastAltSeq = inp.altSeq || ps.lastAltSeq;
          if (meleeTrig && ps.meleeCd <= 0 && ps.stun <= 0) {
            ps.meleeCd = 1.3;
            particles.spawnBurst({ x: ps.x + Math.sin(ps.yaw) * 0.9, y: ps.y + 0.95, z: ps.z + Math.cos(ps.yaw) * 0.9 }, [0xfbbf24, 0xf97316], 10, 6, 0.55);
            let landedHit = false;
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || !o.alive || o.hitImmune > 0) continue;
              if (Math.abs(o.y - ps.y) > 2.5) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.35 && d > 0.01) {
                o.vx = (dx / d) * 12.5;
                o.vz = (dz / d) * 12.5;
                o.vy = Math.max(o.vy, 2.2);
                o.stun = 0.45;
                o.hitImmune = 0.9;
                flashCharacterHit(meshes[o.id], 0.3);
                particles.spawnBurst({ x: o.x, y: o.y + 1.0, z: o.z }, [0xfef08a, 0xef4444], 12, 7, 0.7);
                landedHit = true;
              }
            }
            if (landedHit) { sfx.playHit(); sm.triggerShake(0.2, 0.12); }
          }

          const prevY = ps.y;
          const prevFloor = ps.floor;
          ps.vy -= 28 * dt;
          ps.y += ps.vy * dt;
          ps.x += ps.vx * dt;
          ps.z += ps.vz * dt;

          // Kontrola přistání na všech patrech shora dolů (proti tunelování)
          let landed = false;
          if (ps.vy <= 0) {
            for (let f = FLOORS - 1; f >= 0; f--) {
              const fy = FLOOR_Y[f];
              if (prevY >= fy - 0.35 && ps.y <= fy + 0.08) {
                const under = findTileAt(f, ps.x, ps.z);
                if (under && under.state !== 2) {
                  ps.y = fy;
                  ps.vy = 0;
                  ps.floor = f;
                  landed = true;
                  if (f < prevFloor) {
                    particles.spawnBurst({ x: ps.x, y: fy + 0.2, z: ps.z }, [under.colA, 0xffffff], 10, 5, 0.75);
                    if (ps.id === myId) sfx.playClick();
                  }
                  if (under.state === 0) {
                    under.state = 1;
                    under.timer = 0.72;
                  }
                  break;
                }
              }
            }
          }

          if (!landed && ps.y < -2.4) {
            ps.alive = false;
            ps.deathTime = elapsed;
            particles.spawnBurst({ x: ps.x, y: -1.6, z: ps.z }, [0xef4444, 0xf97316], 18, 8, 1.0);
            sfx.playExplosion();
          }
        }

        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 0.85 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.3 : 0);
        if (aliveCount <= 1 && ids.length > 1) return { finished: true };
      }

      // Podstropní 3rd-person kamera a úplné skrytí pater nad hráčem (žádné blokování výhledu!)
      const me = pStates[myId];
      let focusTarget = { x: 0, y: 0, z: 0 };
      if (me?.alive) {
        focusTarget = me;
      } else {
        const aliveList = Object.values(pStates).filter((p) => p.alive);
        if (aliveList.length > 0) {
          focusTarget = aliveList.sort((a, b) => b.y - a.y)[0];
        }
      }
      const kCam = Math.min(1, dt * 6);
      const floorY = FLOOR_Y[focusTarget.floor ?? 0] ?? 0;
      const targetCamY = focusTarget.y < floorY - 0.2 ? focusTarget.y : floorY;
      camX += (focusTarget.x - camX) * kCam;
      camY += (targetCamY - camY) * kCam;
      camZ += (focusTarget.z - camZ) * kCam;
      sm.setFollowCamera({ x: camX, y: camY, z: camZ }, {
        height: 6.2, back: 10.8, lookY: 0.2, lookAhead: 1.4,
        xFactor: 0.55, zFactor: 0.55, lerp: 6.0, shadowHalf: 18,
      });

      const leftCounts = [0, 0, 0, 0];
      for (const t of tiles) {
        if (t.state !== 2) leftCounts[t.floor] += 1;

        const isAbove = t.baseY > focusTarget.y + 4.0 && t.state !== 2;
        t.mesh.visible = !isAbove;
        if (isAbove) continue;

        if (t.state === 0) {
          t.mesh.position.set(t.x, t.baseY - 0.24, t.z);
          t.mesh.material.color.setHex((t.q - t.r) % 2 === 0 ? t.colA : t.colB);
          t.mesh.material.emissive.setHex(0x000000);
          t.crack.visible = false;
        } else if (t.state === 1) {
          const jit = Math.sin(elapsed * 58 + t.idx) * 0.08;
          t.mesh.position.set(t.x + jit, t.baseY - 0.24 + Math.cos(elapsed * 48 + t.idx) * 0.05, t.z - jit * 0.7);
          t.mesh.material.color.setHex(t.timer < 0.25 ? 0xef4444 : 0xfacc15);
          t.mesh.material.emissive.setHex(t.timer < 0.25 ? 0x7f1d1d : 0x78350f);
          t.crack.visible = true;
        } else {
          t.mesh.position.y = Math.max(-12, t.mesh.position.y - dt * 13);
          t.mesh.material.color.setHex(0x475569);
          t.mesh.material.emissive.setHex(0x000000);
          t.crack.visible = false;
        }
      }

      const curFloorNum = me?.alive ? (me.floor + 1) : (Math.floor(Math.max(0, focusTarget.y + 0.5) / FLOOR_STEP) + 1);
      setPromptHtml(`
        <div class="mg-prompt-card" style="border-color:#38bdf8;">
          <div class="mg-prompt-q" style="margin:0;color:#bae6fd;font-size:13px;">
            🏢 Patro ${curFloorNum}/4 • Dlaždice: P4: ${leftCounts[3]} · P3: ${leftCounts[2]} · P2: ${leftCounts[1]} · P1: ${leftCounts[0]}
          </div>
        </div>
      `);

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.position.set(ps.x, ps.y, ps.z);
        m.rotation.y = ps.yaw;
        animateCharacterMesh(m, dt, elapsed, {
          speed: Math.hypot(ps.vx || 0, ps.vz || 0),
          ko: !ps.alive,
          inAir: ps.alive && (Math.abs(ps.vy || 0) > 0.35 || Math.abs(ps.y - FLOOR_Y[ps.floor]) > 0.12),
          active: id === myId,
        });
      }

      return {
        finished: false,
        scores: ids.map((id) => ({
          id,
          score: pStates[id].alive ? `P${pStates[id].floor + 1}` : "KO",
          alive: pStates[id].alive,
        })),
      };
    },

    getSnapshot() {
      return {
        el: Number(elapsed.toFixed(2)),
        tiles: tiles.map((t) => (t.state === 0 ? "0" : t.state === 2 ? "2" : "1")).join(""),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            {
              x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)),
              yaw: Number(p.yaw.toFixed(2)), fl: p.floor, a: p.alive ? 1 : 0, dt: p.deathTime || 0, cd: Number(p.cd.toFixed(2)), mcd: Number(p.meleeCd.toFixed(2)), st: p.stun > 0 ? 1 : 0,
            },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.el !== undefined) elapsed = snap.el;
      if (typeof snap.tiles === "string") {
        for (let i = 0; i < Math.min(tiles.length, snap.tiles.length); i++) {
          const st = Number(snap.tiles[i]);
          tiles[i].state = st;
          if (st === 1 && tiles[i].timer <= 0) tiles[i].timer = 0.35;
        }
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
          ps.floor = sp.fl ?? ps.floor;
          ps.alive = Boolean(sp.a);
          ps.deathTime = sp.dt;
          ps.cd = sp.cd || 0;
          ps.meleeCd = sp.mcd || 0;
          ps.stun = sp.st ? 0.25 : 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 0.85 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.3 : 0);
      }
    },

    getResults() {
      return ids
        .map((id) => {
          const ps = pStates[id];
          return {
            playerId: id,
            score: ps.alive ? elapsed + 10 + ps.floor * 2 : (ps.deathTime || 0),
            label: ps.alive ? `Ustál (P${ps.floor + 1})! 🏆` : `${(ps.deathTime || 0).toFixed(1)} s`,
          };
        })
        .sort((a, b) => b.score - a.score);
    },

    dispose() {
      hexGeo.dispose();
      crackGeo.dispose();
    },
  };
}
