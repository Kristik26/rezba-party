import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 27: Zlatý labyrint (3:00 strategický lov pokladů)
 * - 15×15 kamenný labyrint s propojenými chodbami (bez slepých pastí)
 * - 2 teleportační portály v rozích
 * - Zlatá relikvie (+10 b.) se světelným sloupem do nebe každých 40 s
 * - 2 hlídkující kamenní golemové + VÝPAD/ŠŤOUCH proti soupeřům (anti-spam stun + imunita)
 * - Výhra: první na 60 b. nebo nejvíce bodů po 3:00
 */
const MAZE_GRID = [
  "###############",
  "#.............#",
  "#.###.###.###.#",
  "#.#...#.#...#.#",
  "#.#.#.....#.#.#",
  "#...#.###.#...#",
  "###.#.....#.###",
  "#.....###.....#",
  "###.#.....#.###",
  "#...#.###.#...#",
  "#.#.#.....#.#.#",
  "#.#...#.#...#.#",
  "#.###.###.###.#",
  "#.............#",
  "###############",
];

export function createGoldMaze(ctx) {
  const { root, players, isHost, sm, particles, trails, spawnShockwave, spawnPopup, setPromptHtml, myId: initMyId } = ctx;
  sm.setAtmosphere({ bg: 0x0f766e, fogDensity: 0.0085, hemiSky: 0xd1fae5, hemiGround: 0x064e3b, sunColor: 0xfef08a, sunIntensity: 1.55 });
  root.add(createSkyDome("temple"));

  const N = 15;
  const CELL = 2.1;
  const HALF = (N * CELL) / 2;
  const TARGET_SCORE = 60;

  // Podlaha chrámového labyrintu
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(N * CELL + 1.2, 0.8, N * CELL + 1.2),
    new THREE.MeshStandardMaterial({ map: getTexture("arena_stone"), color: 0xe7d3a8, roughness: 0.78 })
  );
  floor.position.y = -0.4;
  floor.receiveShadow = true;
  root.add(floor);
  root.add(createArenaRim({ shape: "box", halfW: HALF + 0.45, halfD: HALF + 0.45, color: 0xfacc15, skirtColor: 0x064e3b, y: 0.06 }));

  const cellToWorld = (r, c) => ({
    x: -HALF + (c + 0.5) * CELL,
    z: -HALF + (r + 0.5) * CELL,
  });

  // Zdi a otevřená pole
  const walls = [];
  const openCells = [];
  const wallGeo = new THREE.BoxGeometry(CELL, 1.35, CELL);
  const wallMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x8c8273, roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xb8aa90, roughness: 0.78 });

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const { x, z } = cellToWorld(r, c);
      if (MAZE_GRID[r][c] === "#") {
        const w = new THREE.Mesh(wallGeo, wallMat);
        w.position.set(x, 0.675, z);
        w.castShadow = true;
        w.receiveShadow = true;
        root.add(w);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(CELL + 0.02, 0.14, CELL + 0.02), trimMat);
        cap.position.set(x, 1.38, z);
        root.add(cap);
        walls.push({ x, z, hw: CELL * 0.5, hd: CELL * 0.5 });
      } else {
        openCells.push({ r, c, x, z });
      }
    }
  }

  // 2 azurové teleportační portály v protilehlých rozích
  const portalA = cellToWorld(1, 1);
  const portalB = cellToWorld(13, 13);
  const portalRings = [];
  for (const pt of [portalA, portalB]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.12, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(pt.x, 0.15, pt.z);
    const pad = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 18),
      new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(pt.x, 0.04, pt.z);
    root.add(ring, pad);
    portalRings.push(ring);
  }

  // Hráči rozmístěni v rozích a otevřených chodbách
  const spawnCells = [
    [1, 13], [13, 1], [1, 7], [13, 7],
    [7, 1], [7, 13], [3, 5], [11, 9],
  ];
  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  ids.forEach((id, i) => {
    const [sr, sc] = spawnCells[i % spawnCells.length];
    const pos = cellToWorld(sr, sc);
    pStates[id] = {
      id, x: pos.x, z: pos.z, vx: 0, vz: 0, yaw: 0,
      score: 0, cd: 0, stun: 0, hitImmune: 0, portalCd: 0, lastSeq: 0,
      botGoal: null,
    };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(pos.x, 0, pos.z);
    root.add(m);
    meshes[id] = m;
  });
  sm.setFollowCamera(pStates[initMyId] || { x: 0, z: 0 }, { height: 10.8, back: 9.0, lookY: 0.5, lookAhead: 2.0, xFactor: 0.92, zFactor: 0.92, shadowHalf: 18, instant: true });

  // 2 hlídkující kamenní golemové (trasy vedou striktně volnými chodbami bez průchodu zdí)
  const golemGeo = new THREE.DodecahedronGeometry(0.66, 0);
  const golemMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 0.5, roughness: 0.45 });
  const patrolLoops = [
    [
      cellToWorld(1, 5), cellToWorld(1, 13), cellToWorld(5, 13), cellToWorld(5, 11),
      cellToWorld(3, 11), cellToWorld(3, 9), cellToWorld(6, 9), cellToWorld(6, 5),
    ],
    [
      cellToWorld(13, 9), cellToWorld(13, 1), cellToWorld(9, 1), cellToWorld(9, 3),
      cellToWorld(11, 3), cellToWorld(11, 5), cellToWorld(8, 5), cellToWorld(8, 9),
    ],
  ];
  const golems = patrolLoops.map((loop, idx) => {
    const g = new THREE.Mesh(golemGeo, golemMat);
    g.position.set(loop[0].x, 0.72, loop[0].z);
    g.castShadow = true;
    root.add(g);
    return { x: loop[0].x, z: loop[0].z, wp: 1, loop, mesh: g, speed: 3.4 + idx * 0.4 };
  });

  // Zlatá relikvie (+10 b.) s vysokým světelným sloupem do nebe
  const relicGroup = new THREE.Group();
  const relicOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.68, 0),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.85, metalness: 0.7, roughness: 0.15 })
  );
  relicOrb.position.y = 1.05;
  const relicBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.68, 18, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
  );
  relicBeam.position.y = 9.0;
  relicGroup.add(relicOrb, relicBeam);
  relicGroup.visible = false;
  root.add(relicGroup);
  const relic = { active: false, x: 0, z: 0 };

  // Mince a truhly (pool 18 slotů)
  const MAX_PICKUPS = 18;
  const pickups = [];
  const pickupMeshes = [];
  const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 12);
  const chestGeo = new THREE.BoxGeometry(0.68, 0.56, 0.52);
  for (let i = 0; i < MAX_PICKUPS; i++) {
    const g = new THREE.Group();
    const cm = new THREE.Mesh(coinGeo, new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xb45309, emissiveIntensity: 0.45, metalness: 0.75 }));
    cm.rotation.x = Math.PI / 2;
    const ch = new THREE.Mesh(chestGeo, new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x047857, emissiveIntensity: 0.5, roughness: 0.3 }));
    g.add(cm, ch);
    g.userData = { cm, ch };
    g.visible = false;
    root.add(g);
    pickups.push({ x: 0, z: 0, active: false, chest: false, ignoreId: null, ignoreT: 0 });
    pickupMeshes.push(g);
  }

  function spawnPickup(x = null, z = null, forceChest = null, ignoreId = null) {
    const slot = pickups.find((p) => !p.active);
    if (!slot) return;
    if (x === null || z === null) {
      const cell = openCells[Math.floor(Math.random() * openCells.length)];
      slot.x = cell.x;
      slot.z = cell.z;
    } else {
      slot.x = clamp(x, -HALF + 1.2, HALF - 1.2);
      slot.z = clamp(z, -HALF + 1.2, HALF - 1.2);
    }
    slot.chest = forceChest !== null ? forceChest : Math.random() < 0.22;
    slot.ignoreId = ignoreId;
    slot.ignoreT = ignoreId ? 0.8 : 0;
    slot.active = true;
  }

  function spawnRelic() {
    const spots = [cellToWorld(4, 7), cellToWorld(10, 7), cellToWorld(7, 4), cellToWorld(7, 10), cellToWorld(4, 5), cellToWorld(10, 9)];
    const spot = spots[Math.floor(Math.random() * spots.length)];
    relic.active = true;
    relic.x = spot.x;
    relic.z = spot.z;
    particles.spawnBurst({ x: relic.x, y: 1.8, z: relic.z }, [0xfacc15, 0xfef08a], 24, 9, 1.2);
    sfx.playGoblet();
  }

  for (let i = 0; i < 14; i++) spawnPickup();

  function pushOutOfWalls(ent, r = 0.52) {
    for (const w of walls) {
      const cx = clamp(ent.x, w.x - w.hw, w.x + w.hw);
      const cz = clamp(ent.z, w.z - w.hd, w.z + w.hd);
      const dx = ent.x - cx;
      const dz = ent.z - cz;
      const d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 0.001) {
          ent.x = cx + (dx / d) * r;
          ent.z = cz + (dz / d) * r;
        } else {
          ent.x += r;
        }
      }
    }
  }

  function botInput(ps) {
    let tx = null, tz = null, action = false;
    // Priorita 1: Zlatá relikvie!
    if (relic.active) {
      tx = relic.x; tz = relic.z;
    } else {
      let best = null, bs = -999;
      for (const pk of pickups) {
        if (!pk.active || (pk.ignoreId === ps.id && pk.ignoreT > 0)) continue;
        const d = Math.hypot(pk.x - ps.x, pk.z - ps.z);
        const val = (pk.chest ? 12 : 4) - d * 0.65;
        if (val > bs) { bs = val; best = pk; }
      }
      if (best) { tx = best.x; tz = best.z; }
    }
    let dx = (tx ?? 0) - ps.x;
    let dz = (tz ?? 0) - ps.z;
    // Vyhni se golemům
    for (const g of golems) {
      const gd = Math.hypot(ps.x - g.x, ps.z - g.z);
      if (gd < 3.2 && gd > 0.01) {
        dx += ((ps.x - g.x) / gd) * 8;
        dz += ((ps.z - g.z) / gd) * 8;
      }
    }
    // Občasný výpad na blízkého soupeře
    if (ps.cd <= 0) {
      for (const o of Object.values(pStates)) {
        if (o.id === ps.id || o.hitImmune > 0 || o.score <= 0) continue;
        if (Math.hypot(o.x - ps.x, o.z - ps.z) < 2.2) { action = true; break; }
      }
    }
    // Jemný skluz podél stěn (náhodná odchylka pokud se bot zasekne)
    if (Math.hypot(ps.vx, ps.vz) < 1.2) {
      const ang = elapsed * 2.1 + ps.id.charCodeAt(0);
      dx += Math.cos(ang) * 4;
      dz += Math.sin(ang) * 4;
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action };
  }

  let elapsed = 0;
  let spawnTimer = 1.6;
  let nextRelicAt = 25;
  let fxAcc = 0;
  let fxTick = 0;

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      fxAcc += dt;
      const emitFx = fxAcc >= 0.045;
      if (emitFx) {
        fxAcc = 0;
        fxTick += 1;
      }
      portalRings.forEach((pr, idx) => { pr.rotation.z += dt * (idx === 0 ? 2.5 : -2.5); });

      if (isHost) {
        spawnTimer -= dt;
        const activeCount = pickups.filter((p) => p.active).length;
        if (spawnTimer <= 0 && activeCount < 14) {
          spawnPickup();
          spawnTimer = 1.1;
        }
        if (!relic.active && elapsed >= nextRelicAt) {
          spawnRelic();
          nextRelicAt = elapsed + 40;
        }
        for (const pk of pickups) {
          if (pk.ignoreT > 0) pk.ignoreT -= dt;
        }

        // Hlídkující golemové (pohyb strictly po ortogonálních chodbách + kolize se zdmi)
        for (const g of golems) {
          const wp = g.loop[g.wp];
          const dx = wp.x - g.x, dz = wp.z - g.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.15) {
            g.x = wp.x;
            g.z = wp.z;
            g.wp = (g.wp + 1) % g.loop.length;
          } else {
            g.x += (dx / d) * g.speed * dt;
            g.z += (dz / d) * g.speed * dt;
          }
          pushOutOfWalls(g, 0.66);
        }

        for (const ps of Object.values(pStates)) {
          ps.cd = Math.max(0, ps.cd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);
          ps.portalCd = Math.max(0, ps.portalCd - dt);

          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0 });
          const speed = ps.stun > 0 ? 0 : 7.3;

          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 5 : 10));
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 5 : 10));
          if (ps.stun <= 0 && Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const trig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (trig && ps.cd <= 0 && ps.stun <= 0) {
            ps.cd = 1.4;
            ps.vx = Math.sin(ps.yaw) * 14.5;
            ps.vz = Math.cos(ps.yaw) * 14.5;
            particles.spawnDust({ x: ps.x, y: 0.15, z: ps.z }, 7);
            trails?.emitDashTrail(
              { x: ps.x, y: 0.7, z: ps.z },
              { x: ps.x - Math.sin(ps.yaw) * 1.4, y: 0.7, z: ps.z - Math.cos(ps.yaw) * 1.4 },
              0xfef08a
            );
            sfx.playHit();
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || o.stun > 0 || o.hitImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.15 && d > 0.01) {
                o.stun = 0.85;
                o.hitImmune = 2.0;
                o.vx = (dx / d) * 11;
                o.vz = (dz / d) * 11;
                flashCharacterHit(meshes[o.id], 0.3);
                particles.spawnSparks({ x: o.x, y: 1.0, z: o.z }, 12);
                spawnShockwave?.({ x: o.x, y: 0.1, z: o.z }, { color: 0xfbbf24, maxR: 2.6, duration: 0.28 });
                spawnPopup?.({ x: o.x, y: 2.2, z: o.z }, "STUN!", "#fde047", 0.95);
                const drop = Math.min(2, o.score);
                o.score -= drop;
                for (let k = 0; k < drop; k++) spawnPickup(o.x + (Math.random() - 0.5) * 1.4, o.z + (Math.random() - 0.5) * 1.4, false, o.id);
              }
            }
          }

          ps.x = clamp(ps.x + ps.vx * dt, -HALF + 0.55, HALF - 0.55);
          ps.z = clamp(ps.z + ps.vz * dt, -HALF + 0.55, HALF - 0.55);
          pushOutOfWalls(ps, 0.52);

          // Teleport portály
          if (ps.portalCd <= 0) {
            if (Math.hypot(ps.x - portalA.x, ps.z - portalA.z) < 0.95) {
              ps.x = portalB.x; ps.z = portalB.z; ps.portalCd = 3.0;
              particles.spawnBurst({ x: ps.x, y: 1.0, z: ps.z }, 0x22d3ee, 14, 7, 0.9);
              spawnShockwave?.({ x: ps.x, y: 0.12, z: ps.z }, { color: 0x22d3ee, maxR: 3.2, duration: 0.34 });
              spawnPopup?.({ x: ps.x, y: 2.2, z: ps.z }, "🌀 PORTÁL!", "#67e8f9", 1.0);
              if (ps.id === myId) sfx.playHop();
            } else if (Math.hypot(ps.x - portalB.x, ps.z - portalB.z) < 0.95) {
              ps.x = portalA.x; ps.z = portalA.z; ps.portalCd = 3.0;
              particles.spawnBurst({ x: ps.x, y: 1.0, z: ps.z }, 0x22d3ee, 14, 7, 0.9);
              spawnShockwave?.({ x: ps.x, y: 0.12, z: ps.z }, { color: 0x22d3ee, maxR: 3.2, duration: 0.34 });
              spawnPopup?.({ x: ps.x, y: 2.2, z: ps.z }, "🌀 PORTÁL!", "#67e8f9", 1.0);
              if (ps.id === myId) sfx.playHop();
            }
          }

          // Kolize s golemem
          for (const g of golems) {
            const dx = ps.x - g.x, dz = ps.z - g.z;
            const d = Math.hypot(dx, dz);
            if (d < 1.15 && ps.hitImmune <= 0) {
              ps.stun = 0.85;
              ps.hitImmune = 2.2;
              const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0;
              ps.vx = nx * 13; ps.vz = nz * 13;
              flashCharacterHit(meshes[ps.id], 0.35);
              particles.spawnExplosion({ x: ps.x, y: 0.85, z: ps.z }, 0.9);
              spawnShockwave?.({ x: ps.x, y: 0.12, z: ps.z }, { color: 0xef4444, maxR: 3.6, duration: 0.35 });
              spawnPopup?.({ x: ps.x, y: 2.3, z: ps.z }, "🪨 GOLEM!", "#fca5a5", 1.15);
              sm.triggerShake(0.35, 0.2);
              const lost = Math.min(3, ps.score);
              ps.score -= lost;
              for (let k = 0; k < lost; k++) spawnPickup(ps.x + (Math.random() - 0.5) * 1.6, ps.z + (Math.random() - 0.5) * 1.6, false, ps.id);
              sfx.playExplosion();
            }
          }

          // Sběr mincí a truhel
          for (const pk of pickups) {
            if (!pk.active || (pk.ignoreId === ps.id && pk.ignoreT > 0)) continue;
            if (Math.hypot(ps.x - pk.x, ps.z - pk.z) < 1.08 && ps.stun <= 0) {
              pk.active = false;
              ps.score += pk.chest ? 5 : 1;
              if (ps.id === myId) sfx.playCoin();
              particles.spawnSparkle({ x: pk.x, y: 0.85, z: pk.z }, pk.chest ? 0x10b981 : 0xfacc15, pk.chest ? 12 : 7);
              spawnPopup?.({ x: pk.x, y: 2.0, z: pk.z }, pk.chest ? "+5 💎" : "+1 🪙", pk.chest ? "#6ee7b7" : "#fde047", pk.chest ? 1.1 : 0.9);
            }
          }

          // Zlatá relikvie (+10 b.)
          if (relic.active && Math.hypot(ps.x - relic.x, ps.z - relic.z) < 1.28 && ps.stun <= 0) {
            relic.active = false;
            ps.score += 10;
            particles.spawnConfetti({ x: relic.x, y: 2.0, z: relic.z }, 22);
            spawnShockwave?.({ x: relic.x, y: 0.12, z: relic.z }, { color: 0xfacc15, maxR: 5.0, duration: 0.44 });
            spawnPopup?.({ x: relic.x, y: 2.5, z: relic.z }, "+10 ✨ RELIKVIE!", "#fde047", 1.25);
            sfx.playGoblet();
          }

          if (ps.score >= TARGET_SCORE) return { finished: true };
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.4 : 0);
      }

      // Vizuály golemů, relikvie a mincí
      for (const g of golems) {
        g.mesh.position.set(g.x, 0.72 + Math.sin(elapsed * 5) * 0.1, g.z);
        g.mesh.rotation.y += dt * 1.8;
        if (emitFx) trails?.emit({ x: g.x, y: 0.72, z: g.z }, 0xef4444, 0.28, 0.24);
      }
      relicGroup.visible = relic.active;
      if (relic.active) {
        relicGroup.position.set(relic.x, 0, relic.z);
        relicOrb.rotation.y += dt * 2.8;
        relicOrb.position.y = 1.05 + Math.sin(elapsed * 4) * 0.2;
        if (emitFx && fxTick % 4 === 0) {
          particles.spawnSparkle({ x: relic.x + (Math.random() - 0.5) * 1.1, y: 1.1, z: relic.z + (Math.random() - 0.5) * 1.1 }, 0xfacc15, 2);
        }
      }
      for (let i = 0; i < MAX_PICKUPS; i++) {
        const pk = pickups[i];
        const pm = pickupMeshes[i];
        pm.visible = pk.active;
        if (pk.active) {
          pm.position.set(pk.x, 0.65 + Math.sin(elapsed * 4 + i) * 0.12, pk.z);
          pm.rotation.y += dt * 2.2;
          pm.userData.cm.visible = !pk.chest;
          pm.userData.ch.visible = pk.chest;
        }
      }

      const me = pStates[myId];
      if (me) {
        sm.setFollowCamera(me, { height: 10.8, back: 9.0, lookY: 0.5, lookAhead: 2.0, xFactor: 0.92, zFactor: 0.92, lerp: 5.5, shadowHalf: 18 });
      }

      setPromptHtml(`
        <div class="mg-prompt-card" style="border-color:${relic.active ? "#facc15" : "#10b981"};">
          <div class="mg-prompt-q" style="margin:0;color:${relic.active ? "#fef08a" : "#6ee7b7"};font-size:13px;">
            ${relic.active ? "✨ ZLATÁ RELIKVIE (+10 b.) v labyrintu! Sleduj paprsek!" : `🏛️ Cíl: ${TARGET_SCORE} b. • Mince +1, Truhla +5 • Pozor na golemy!`}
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
          invuln: ps.hitImmune > 0 && ps.stun <= 0,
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
        el: Number(elapsed.toFixed(2)),
        rl: relic.active ? [Number(relic.x.toFixed(1)), Number(relic.z.toFixed(1))] : null,
        gl: golems.map((g) => [Number(g.x.toFixed(1)), Number(g.z.toFixed(1))]),
        pk: pickups.map((p) => (p.active ? [Number(p.x.toFixed(1)), Number(p.z.toFixed(1)), p.chest ? 1 : 0] : null)),
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), y: Number(p.yaw.toFixed(2)), s: p.score, st: p.stun > 0 ? 1 : 0, hi: p.hitImmune > 0 ? 1 : 0, cd: Number(p.cd.toFixed(2)) },
          ])
        ),
      };
    },

    applySnapshot(snap, myId) {
      if (!snap) return;
      if (snap.el !== undefined) elapsed = snap.el;
      if (snap.rl) { relic.active = true; relic.x = snap.rl[0]; relic.z = snap.rl[1]; }
      else relic.active = false;
      if (Array.isArray(snap.gl)) {
        snap.gl.forEach((sg, i) => { if (golems[i]) { golems[i].x = sg[0]; golems[i].z = sg[1]; } });
      }
      if (Array.isArray(snap.pk)) {
        snap.pk.forEach((sp, i) => {
          if (!pickups[i]) return;
          if (!sp) pickups[i].active = false;
          else { pickups[i].active = true; pickups[i].x = sp[0]; pickups[i].z = sp[1]; pickups[i].chest = Boolean(sp[2]); }
        });
      }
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
          ps.cd = sp.cd || 0;
        }
        ctx.setCooldown(pStates[myId] ? pStates[myId].cd / 1.4 : 0);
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

    dispose() {
      wallGeo.dispose();
      golemGeo.dispose();
      coinGeo.dispose();
      chestGeo.dispose();
    },
  };
}
