import * as THREE from "three";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, createSkyDome } from "../engine/textures.js";
import { createArenaRim } from "../engine/arena-fx.js";
import { clamp } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 12: Odrazová vybíjená (PvP / Aréna)
 * - Uzavřená aréna se 4 pevnými bloky
 * - Míče se sbírají přeběhnutím a hází ve směru pohybu
 * - Míče se až 3× odráží od stěn/bloků a po každém odrazu zrychlují
 * - Každý hráč má 2 životy (zásah = -1 HP + krátká nesmrtelnost)
 */
export function createBounceDodgeball(ctx) {
  const { root, players, isHost, sm, particles, trails, spawnShockwave, spawnPopup, myId: initMyId } = ctx;
  sm.setAtmosphere({ bg: 0x1e293b, fogDensity: 0.011, hemiSky: 0xf8fafc, hemiGround: 0x334155, sunColor: 0xfef3c7, sunIntensity: 1.65 });
  sm.setArenaCamera(20, 16.5, 0, true);

  root.add(createSkyDome("sunset"));

  const HALF = 9.2;
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(HALF * 2 + 1, 0.8, HALF * 2 + 1),
    new THREE.MeshStandardMaterial({ map: getTexture("wood"), color: 0xe2b887, roughness: 0.58 })
  );
  floor.position.y = -0.4;
  floor.receiveShadow = true;
  root.add(floor);
  root.add(createArenaRim({ shape: "box", halfW: HALF + 0.45, halfD: HALF + 0.45, color: 0xf97316, skirtColor: 0x1e293b, y: 0.06 }));

  const wallMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x475569, roughness: 0.72 });
  for (const [x, z, w, d] of [
    [0, -HALF - 0.4, HALF * 2 + 1.6, 0.8],
    [0, HALF + 0.4, HALF * 2 + 1.6, 0.8],
    [-HALF - 0.4, 0, 0.8, HALF * 2 + 1.6],
    [HALF + 0.4, 0, 0.8, HALF * 2 + 1.6],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.35, d), wallMat);
    wall.position.set(x, 0.65, z);
    wall.castShadow = true;
    root.add(wall);
  }

  // Čáry hřiště vybíjené (středová čára + středový kruh + rohové sloupky)
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
  const midLine = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 1.9, 0.18), lineMat);
  midLine.rotation.x = -Math.PI / 2;
  midLine.position.y = 0.025;
  const midRing = new THREE.Mesh(new THREE.RingGeometry(1.85, 2.05, 28), lineMat);
  midRing.rotation.x = -Math.PI / 2;
  midRing.position.y = 0.026;
  root.add(midLine, midRing);

  // 4 pevné bloky uvnitř arény
  const blocks = [
    { x: -4.2, z: -4.2, hw: 1.05, hd: 1.05 },
    { x: 4.2, z: -4.2, hw: 1.05, hd: 1.05 },
    { x: -4.2, z: 4.2, hw: 1.05, hd: 1.05 },
    { x: 4.2, z: 4.2, hw: 1.05, hd: 1.05 },
  ];
  const blockMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x334155, roughness: 0.62 });
  const blockCapMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x92400e, emissiveIntensity: 0.35, metalness: 0.5, roughness: 0.3 });
  for (const b of blocks) {
    const bm = new THREE.Mesh(new THREE.BoxGeometry(b.hw * 2, 1.65, b.hd * 2), blockMat);
    bm.position.set(b.x, 0.82, b.z);
    bm.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(b.hw * 2 + 0.12, 0.12, b.hd * 2 + 0.12), blockCapMat);
    cap.position.set(b.x, 1.66, b.z);
    root.add(bm, cap);
  }

  const ids = Object.keys(players);
  const pStates = {};
  const meshes = {};
  const heldBalls = {};
  const ballGeo = new THREE.SphereGeometry(0.46, 12, 10);

  ids.forEach((id, i) => {
    const ang = (i / ids.length) * Math.PI * 2;
    const x = Math.cos(ang) * 6.8;
    const z = Math.sin(ang) * 6.8;
    pStates[id] = {
      id, x, z, vx: 0, vz: 0, yaw: -ang,
      hp: 2, alive: true, invuln: 0, survive: 0,
      hasBall: false, cd: 0, lastSeq: 0, meleeCd: 0, lastAltSeq: 0, stun: 0, hitImmune: 0,
    };
    const m = createCharacterMesh(players[id].avatar);
    m.position.set(x, 0, z);
    const hb = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.35 }));
    hb.scale.setScalar(0.85);
    hb.position.set(0, 1.0, 0.72);
    hb.visible = false;
    m.add(hb);
    heldBalls[id] = hb;
    root.add(m);
    meshes[id] = m;
  });
  sm.setFollowCamera(pStates[initMyId] || { x: 0, z: 0 }, { height: 13.4, back: 13.4, lookY: 0.4, lookAhead: 0.8, xFactor: 0.36, zFactor: 0.36, shadowHalf: 18, instant: true });

  // 5 míčů na hřišti
  const BALL_COUNT = 5;
  const balls = [];
  const ballMeshes = [];
  for (let i = 0; i < BALL_COUNT; i++) {
    const a = (i / BALL_COUNT) * Math.PI * 2;
    const bx = i === 0 ? 0 : Math.cos(a) * 2.2;
    const bz = i === 0 ? 0 : Math.sin(a) * 2.2;
    const mat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.3, roughness: 0.25 });
    const mesh = new THREE.Mesh(ballGeo, mat);
    mesh.position.set(bx, 0.48, bz);
    mesh.castShadow = true;
    root.add(mesh);
    balls.push({ id: i, x: bx, z: bz, vx: 0, vz: 0, active: false, ownerId: null, bounces: 0, visible: true });
    ballMeshes.push(mesh);
  }

  function pushOutOfBlocks(ent, r) {
    for (const b of blocks) {
      const cx = clamp(ent.x, b.x - b.hw, b.x + b.hw);
      const cz = clamp(ent.z, b.z - b.hd, b.z + b.hd);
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
        return { hit: true, nx: d > 0.001 ? dx / d : 1, nz: d > 0.001 ? dz / d : 0 };
      }
    }
    return { hit: false, nx: 0, nz: 0 };
  }

  function botInput(ps) {
    let dx = 0, dz = 0, action = false;
    // Uhni před letícím míčem
    for (const b of balls) {
      if (!b.active || b.ownerId === ps.id) continue;
      const d = Math.hypot(ps.x - b.x, ps.z - b.z);
      if (d < 3.4) {
        dx = -b.vz; dz = b.vx;
        if (d < 2.2 && !ps.hasBall && ps.cd <= 0) action = true;
        const len = Math.hypot(dx, dz) || 1;
        return { dx: dx / len, dy: dz / len, action };
      }
    }
    if (ps.hasBall) {
      let near = null, nd = 99;
      for (const o of Object.values(pStates)) {
        if (o.id === ps.id || !o.alive) continue;
        const d = Math.hypot(o.x - ps.x, o.z - ps.z);
        if (d < nd) { nd = d; near = o; }
      }
      if (near) {
        dx = near.x - ps.x;
        dz = near.z - ps.z;
        if (nd < 9.5 && Math.random() < 0.08) action = true;
      }
    } else {
      let best = null, bd = 99;
      for (const b of balls) {
        if (!b.visible || b.active) continue;
        const d = Math.hypot(b.x - ps.x, b.z - ps.z);
        if (d < bd) { bd = d; best = b; }
      }
      if (best) { dx = best.x - ps.x; dz = best.z - ps.z; }
    }
    let alt = false;
    if (ps.meleeCd <= 0 && ps.stun <= 0) {
      for (const o of Object.values(pStates)) {
        if (o.id !== ps.id && o.alive && Math.hypot(o.x - ps.x, o.z - ps.z) < 2.15) { alt = true; break; }
      }
    }
    const len = Math.hypot(dx, dz) || 1;
    return { dx: dx / len, dy: dz / len, action, alt };
  }

  let elapsed = 0;
  let trailAcc = 0;

  return {
    update(dt, inputs, myId) {
      elapsed += dt;
      trailAcc += dt;
      const emitTrail = trailAcc >= 0.03;
      if (emitTrail) trailAcc = 0;

      if (isHost) {
        let aliveCount = 0;
        for (const ps of Object.values(pStates)) {
          if (!ps.alive) continue;
          aliveCount += 1;
          ps.survive = elapsed;
          ps.cd = Math.max(0, ps.cd - dt);
          ps.invuln = Math.max(0, ps.invuln - dt);
          ps.meleeCd = Math.max(0, ps.meleeCd - dt);
          ps.stun = Math.max(0, ps.stun - dt);
          ps.hitImmune = Math.max(0, ps.hitImmune - dt);

          const isBot = players[ps.id]?.isBot;
          const inp = isBot ? botInput(ps) : (inputs[ps.id] || { dx: 0, dy: 0, actionSeq: 0, altSeq: 0 });
          const speed = ps.stun > 0 ? 1.8 : 7.4;
          ps.vx += (inp.dx * speed - ps.vx) * Math.min(1, dt * (ps.stun > 0 ? 3 : 10));
          ps.vz += (inp.dy * speed - ps.vz) * Math.min(1, dt * (ps.stun > 0 ? 3 : 10));
          if (ps.stun <= 0 && Math.hypot(inp.dx, inp.dy) > 0.15) ps.yaw = Math.atan2(inp.dx, inp.dy);

          const trig = isBot ? inp.action : ((inp.actionSeq || 0) > ps.lastSeq);
          if (!isBot) ps.lastSeq = inp.actionSeq || ps.lastSeq;
          if (trig && ps.stun <= 0) {
            if (ps.hasBall) {
              // Hod míčem!
              const freeBall = balls.find((b) => !b.visible);
              if (freeBall) {
                ps.hasBall = false;
                freeBall.visible = true;
                freeBall.active = true;
                freeBall.ownerId = ps.id;
                freeBall.bounces = 0;
                freeBall.x = ps.x + Math.sin(ps.yaw) * 0.95;
                freeBall.z = ps.z + Math.cos(ps.yaw) * 0.95;
                freeBall.vx = Math.sin(ps.yaw) * 13.5;
                freeBall.vz = Math.cos(ps.yaw) * 13.5;
                sfx.playHop();
              }
            } else if (ps.cd <= 0) {
              // Úhybný dash
              ps.cd = 1.6;
              ps.vx = Math.sin(ps.yaw) * 16.5;
              ps.vz = Math.cos(ps.yaw) * 16.5;
              particles.spawnDust({ x: ps.x, y: 0.15, z: ps.z }, 8);
              trails?.emitDashTrail(
                { x: ps.x, y: 0.65, z: ps.z },
                { x: ps.x - Math.sin(ps.yaw) * 1.4, y: 0.65, z: ps.z - Math.cos(ps.yaw) * 1.4 },
                0x38bdf8
              );
            }
          }

          const meleeTrig = isBot ? inp.alt : ((inp.altSeq || 0) > ps.lastAltSeq);
          if (!isBot) ps.lastAltSeq = inp.altSeq || ps.lastAltSeq;
          if (meleeTrig && ps.meleeCd <= 0 && ps.stun <= 0) {
            ps.meleeCd = 1.4;
            particles.spawnBurst({ x: ps.x + Math.sin(ps.yaw) * 0.9, y: 0.9, z: ps.z + Math.cos(ps.yaw) * 0.9 }, [0xfbbf24, 0xf97316], 10, 6, 0.55);
            let landedHit = false;
            for (const o of Object.values(pStates)) {
              if (o.id === ps.id || !o.alive || o.hitImmune > 0) continue;
              const dx = o.x - ps.x, dz = o.z - ps.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.4 && d > 0.01) {
                const nx = dx / d, nz = dz / d;
                o.vx = nx * 11.5;
                o.vz = nz * 11.5;
                o.stun = 0.55;
                o.hitImmune = 0.95;
                if (o.hasBall) {
                  const dropBall = balls.find((b) => !b.visible);
                  if (dropBall) {
                    o.hasBall = false;
                    dropBall.visible = true;
                    dropBall.active = false;
                    dropBall.ownerId = null;
                    dropBall.bounces = 0;
                    dropBall.x = clamp(o.x + nx * 1.1, -HALF + 0.6, HALF - 0.6);
                    dropBall.z = clamp(o.z + nz * 1.1, -HALF + 0.6, HALF - 0.6);
                  }
                }
                flashCharacterHit(meshes[o.id], 0.3);
                particles.spawnSparks({ x: o.x, y: 1.0, z: o.z }, 14);
                spawnShockwave?.({ x: o.x, y: 0.1, z: o.z }, { color: 0xfbbf24, maxR: 2.8, duration: 0.28 });
                spawnPopup?.({ x: o.x, y: 2.2, z: o.z }, "STUN!", "#fde047", 0.95);
                landedHit = true;
              }
            }
            if (landedHit) { sfx.playHit(); sm.triggerShake(0.2, 0.12); }
          }

          ps.x = clamp(ps.x + ps.vx * dt, -HALF + 0.58, HALF - 0.58);
          ps.z = clamp(ps.z + ps.vz * dt, -HALF + 0.58, HALF - 0.58);
          pushOutOfBlocks(ps, 0.6);

          // Sebrání volného míče
          if (!ps.hasBall) {
            for (const b of balls) {
              if (b.visible && !b.active && Math.hypot(ps.x - b.x, ps.z - b.z) < 1.15) {
                b.visible = false;
                ps.hasBall = true;
                if (ps.id === myId) sfx.playCoin();
                break;
              }
            }
          }
        }

        // Pohyb a odrazy míčů
        for (const b of balls) {
          if (!b.visible || !b.active) continue;
          b.x += b.vx * dt;
          b.z += b.vz * dt;

          let bounced = false;
          if (Math.abs(b.x) > HALF - 0.45) {
            b.x = Math.sign(b.x) * (HALF - 0.45);
            b.vx = -b.vx;
            bounced = true;
          }
          if (Math.abs(b.z) > HALF - 0.45) {
            b.z = Math.sign(b.z) * (HALF - 0.45);
            b.vz = -b.vz;
            bounced = true;
          }
          const bh = pushOutOfBlocks(b, 0.46);
          if (bh.hit) {
            const dot = b.vx * bh.nx + b.vz * bh.nz;
            b.vx -= 2 * dot * bh.nx;
            b.vz -= 2 * dot * bh.nz;
            bounced = true;
          }
          if (bounced) {
            b.bounces += 1;
            b.ownerId = null; // Po odrazu může zasáhnout i vrhače!
            particles.spawnSparks({ x: b.x, y: 0.85, z: b.z }, 10);
            spawnShockwave?.({ x: b.x, y: 0.1, z: b.z }, { color: b.bounces >= 2 ? 0xef4444 : 0xf97316, maxR: 2.1, duration: 0.24 });
            if (b.bounces >= 3) {
              b.active = false;
              b.vx *= 0.25;
              b.vz *= 0.25;
            } else {
              b.vx *= 1.18;
              b.vz *= 1.18;
              sfx.playClick();
            }
          }

          // Zásah hráče
          for (const ps of Object.values(pStates)) {
            if (!ps.alive || ps.invuln > 0 || b.ownerId === ps.id) continue;
            if (Math.hypot(ps.x - b.x, ps.z - b.z) < 0.96) {
              ps.hp -= 1;
              ps.invuln = 1.4;
              b.active = false;
              b.vx = 0; b.vz = 0;
              b.bounces = 0;
              flashCharacterHit(meshes[ps.id], 0.35);
              particles.spawnSparks({ x: ps.x, y: 1.0, z: ps.z }, 16);
              spawnShockwave?.({ x: ps.x, y: 0.1, z: ps.z }, { color: 0xef4444, maxR: 3.8, duration: 0.36 });
              spawnPopup?.({ x: ps.x, y: 2.3, z: ps.z }, ps.hp <= 0 ? "💀 K.O.!" : "-1 ❤️", "#fca5a5", 1.15);
              sm.triggerShake(0.45, 0.25);
              sfx.playHit();
              if (ps.hp <= 0) {
                ps.alive = false;
                aliveCount -= 1;
                if (ps.hasBall) {
                  ps.hasBall = false;
                  const fb = balls.find((x) => !x.visible);
                  if (fb) { fb.visible = true; fb.active = false; fb.x = ps.x; fb.z = ps.z; }
                }
              }
              break;
            }
          }
        }

        ctx.setCooldown(pStates[myId] && !pStates[myId].hasBall ? pStates[myId].cd / 1.6 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.4 : 0);
        if (aliveCount <= 1 && ids.length > 1) return { finished: true };
      }

      const meCam = pStates[myId];
      if (meCam?.alive) {
        sm.setFollowCamera(meCam, { height: 13.4, back: 13.4, lookY: 0.4, lookAhead: 0.8, xFactor: 0.36, zFactor: 0.36, lerp: 4.5, shadowHalf: 18 });
      } else {
        sm.setArenaCamera(20, 16.5, 0, false);
      }

      for (const id of ids) {
        const ps = pStates[id];
        const m = meshes[id];
        m.visible = ps.alive;
        heldBalls[id].visible = ps.hasBall;
        if (ps.alive) {
          m.position.set(ps.x, 0, ps.z);
          m.rotation.y = ps.yaw;
          animateCharacterMesh(m, dt, elapsed, { speed: Math.hypot(ps.vx || 0, ps.vz || 0), stunned: (ps.stun || 0) > 0, active: id === myId, invuln: ps.invuln > 0 });
        }
      }

      for (let i = 0; i < BALL_COUNT; i++) {
        const b = balls[i];
        const bm = ballMeshes[i];
        bm.visible = b.visible;
        bm.position.set(b.x, b.active ? 0.85 : 0.46 + Math.sin(elapsed * 4 + i) * 0.08, b.z);
        bm.material.color.setHex(b.active && b.bounces > 0 ? 0xef4444 : 0xf97316);
        bm.material.emissive.setHex(b.active ? 0xdc2626 : 0x9a3412);
        bm.material.emissiveIntensity = b.active ? 0.7 : 0.25;
        if (emitTrail && b.visible && b.active) {
          trails?.emit({ x: b.x, y: 0.85, z: b.z }, b.bounces > 0 ? 0xef4444 : 0xf97316, b.bounces > 0 ? 0.34 : 0.26, 0.22);
        }
      }

      return {
        finished: false,
        scores: ids.map((id) => ({
          id,
          score: pStates[id].alive ? `${"❤️".repeat(pStates[id].hp)}` : "KO",
          alive: pStates[id].alive,
        })),
      };
    },

    getSnapshot() {
      return {
        players: Object.fromEntries(
          Object.entries(pStates).map(([id, p]) => [
            id,
            { x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)), y: Number(p.yaw.toFixed(2)), h: p.hp, a: p.alive ? 1 : 0, b: p.hasBall ? 1 : 0, i: Number(p.invuln.toFixed(2)), cd: Number(p.cd.toFixed(2)), mcd: Number(p.meleeCd.toFixed(2)), st: p.stun > 0 ? 1 : 0 },
          ])
        ),
        balls: balls.map((b) => ({ x: Number(b.x.toFixed(2)), z: Number(b.z.toFixed(2)), a: b.active ? 1 : 0, v: b.visible ? 1 : 0, bo: b.bounces })),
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
          ps.hp = sp.h;
          ps.alive = Boolean(sp.a);
          ps.hasBall = Boolean(sp.b);
          ps.invuln = sp.i || 0;
          ps.cd = sp.cd || 0;
          ps.meleeCd = sp.mcd || 0;
          ps.stun = sp.st ? 0.25 : 0;
        }
        ctx.setCooldown(pStates[myId] && !pStates[myId].hasBall ? pStates[myId].cd / 1.6 : 0);
        ctx.setAltCooldown?.(pStates[myId] ? pStates[myId].meleeCd / 1.4 : 0);
      }
      if (snap.balls) {
        snap.balls.forEach((sb, i) => {
          if (!balls[i]) return;
          balls[i].x = sb.x; balls[i].z = sb.z;
          balls[i].active = Boolean(sb.a);
          balls[i].visible = Boolean(sb.v);
          balls[i].bounces = sb.bo || 0;
        });
      }
    },

    getResults() {
      return ids
        .map((id) => ({
          playerId: id,
          score: pStates[id].alive ? 1000 + pStates[id].hp * 10 : pStates[id].survive,
          label: pStates[id].alive ? `${pStates[id].hp} HP` : `${pStates[id].survive.toFixed(1)}s`,
        }))
        .sort((a, b) => b.score - a.score);
    },
  };
}
