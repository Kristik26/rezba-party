import { createSkyDome } from "../engine/textures.js";
import { getAvatar } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 19: Střelnice chaosu (Postřeh / Sdílená tabule — bez joysticku)
 * - 3 řady posouvajících se terčů: běžný (+1), zlatý malý (+3), bomba/lebka (-2)
 * - Kdo ťukne dřív, vezme terč a bod (barevný zásah podle hráče)
 */
export function createShootingGallery(ctx) {
  const { root, players, isHost, sm, particles, customOverlayEl, reportTap } = ctx;
  sm.setAtmosphere({ bg: 0x0f172a, fogDensity: 0.01, hemiSky: 0x93c5fd, hemiGround: 0x1e293b, sunColor: 0xfde047, sunIntensity: 1.35 });
  sm.setArenaCamera(14, 18, 2, true);
  root.add(createSkyDome("sunset"));

  const ids = Object.keys(players);
  const pStates = {};
  ids.forEach((id) => {
    pStates[id] = { id, score: 0, lastTapSeq: null, botNext: 0.8 + Math.random() * 0.9 };
  });

  // Vystavíme interaktivní 2D střelnici uvnitř #mg-custom-overlay
  customOverlayEl.innerHTML = `
    <div class="sg-wrap">
      <div class="sg-stage" id="sg-stage">
        <div class="sg-lane" data-lane="0"></div>
        <div class="sg-lane" data-lane="1"></div>
        <div class="sg-lane" data-lane="2"></div>
      </div>
    </div>
  `;
  customOverlayEl.classList.remove("hidden");
  const stageEl = customOverlayEl.querySelector("#sg-stage");
  const laneEls = [
    customOverlayEl.querySelector('[data-lane="0"]'),
    customOverlayEl.querySelector('[data-lane="1"]'),
    customOverlayEl.querySelector('[data-lane="2"]'),
  ];

  let nextId = 1;
  let targets = []; // [{id, lane, x, dir, speed, kind}]
  let hitPops = []; // [{id, x, lane, colorHex, text, ttl}]
  const domTargets = new Map();
  let spawnTimer = 0.25;
  let elapsed = 0;

  function spawnTarget() {
    if (targets.length >= 9) return;
    const lane = Math.floor(Math.random() * 3);
    const dir = lane % 2 === 0 ? 1 : -1;
    const r = Math.random();
    const kind = r < 0.18 ? "gold" : r < 0.36 ? "bomb" : "normal";
    const speedBase = (kind === "gold" ? 30 : 20) + Math.min(24, elapsed * 0.55);
    targets.push({
      id: `t${nextId++}`,
      lane,
      x: dir > 0 ? -8 : 108,
      dir,
      speed: speedBase,
      kind,
    });
  }

  for (let i = 0; i < 4; i++) {
    spawnTarget();
    if (targets[i]) targets[i].x = 20 + i * 20;
  }

  function claimTarget(playerId, targetId) {
    const idx = targets.findIndex((t) => t.id === targetId);
    if (idx < 0) return;
    const t = targets.splice(idx, 1)[0];
    const ps = pStates[playerId];
    if (!ps) return;
    const delta = t.kind === "gold" ? 3 : t.kind === "bomb" ? -2 : 1;
    ps.score += delta;
    const av = getAvatar(players[playerId].avatar);
    hitPops.push({
      id: `h${nextId++}`,
      x: t.x,
      lane: t.lane,
      colorHex: av.hex,
      text: `${delta > 0 ? "+" : ""}${delta} ${players[playerId].name.slice(0, 6)}`,
      kind: t.kind,
      ttl: 0.8,
    });
    const wx = (t.x / 100 - 0.5) * 14;
    const wy = 4.2 - t.lane * 2.1;
    if (t.kind === "gold") {
      particles?.spawnSparkle({ x: wx, y: wy, z: 0 }, 0xfacc15, 16);
    } else if (t.kind === "bomb") {
      particles?.spawnExplosion({ x: wx, y: wy, z: 0 }, 0.85);
      sm.triggerShake(0.28, 0.16);
      stageEl.classList.add("bomb-flash");
      setTimeout(() => stageEl.classList.remove("bomb-flash"), 240);
    }
    if (delta > 0) sfx.playCoin();
    else sfx.playBuzzer();
  }

  function syncDom() {
    const liveIds = new Set(targets.map((t) => t.id));
    for (const [tid, el] of domTargets.entries()) {
      if (!liveIds.has(tid)) {
        el.remove();
        domTargets.delete(tid);
      }
    }
    for (const t of targets) {
      let el = domTargets.get(t.id);
      if (!el) {
        el = document.createElement("button");
        el.type = "button";
        el.className = `sg-target ${t.kind}`;
        el.textContent = t.kind === "gold" ? "⭐" : t.kind === "bomb" ? "💣" : "🎯";
        el.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          e.stopPropagation();
          reportTap(t.id, t.x, t.lane);
        });
        laneEls[t.lane].appendChild(el);
        domTargets.set(t.id, el);
      }
      el.style.left = `${t.x}%`;
    }

    // Krátké barevné zásahy
    stageEl.querySelectorAll(".sg-hit-pop").forEach((n) => n.remove());
    for (const hp of hitPops) {
      const el = document.createElement("div");
      el.className = `sg-hit-pop ${hp.kind || "normal"}`;
      el.textContent = hp.text;
      el.style.background = hp.colorHex;
      el.style.left = `${hp.x}%`;
      el.style.top = `calc(${(hp.lane + 0.5) * 33.3}% - ${(1 - hp.ttl / 0.8) * 26}px)`;
      el.style.opacity = String(Math.max(0, hp.ttl / 0.8));
      stageEl.appendChild(el);
    }
  }

  return {
    update(dt, inputs) {
      elapsed += dt;
      if (isHost) {
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnTarget();
          spawnTimer = Math.max(0.55, 1.25 - elapsed * 0.015);
        }

        // Pohyb terčů
        for (let i = targets.length - 1; i >= 0; i--) {
          const t = targets[i];
          t.x += t.dir * t.speed * dt;
          if (t.x < -12 || t.x > 112) targets.splice(i, 1);
        }

        // Vstupy lidských hráčů
        for (const id of ids) {
          const ps = pStates[id];
          if (players[id]?.isBot) {
            ps.botNext -= dt;
            if (ps.botNext <= 0) {
              ps.botNext = 0.72 + Math.random() * 0.9;
              const visible = targets.filter((t) => t.x > 10 && t.x < 90);
              const good = visible.filter((t) => t.kind !== "bomb");
              if (good.length > 0) {
                const pick = (Math.random() < 0.06 && visible.some((t) => t.kind === "bomb"))
                  ? visible.find((t) => t.kind === "bomb")
                  : good[Math.floor(Math.random() * good.length)];
                if (pick) claimTarget(id, pick.id);
              }
            }
          } else {
            const inp = inputs[id] || {};
            const seq = inp.tapSeq || 0;
            if (ps.lastTapSeq === null) {
              ps.lastTapSeq = seq;
            } else if (seq > ps.lastTapSeq) {
              ps.lastTapSeq = seq;
              if (inp.tapTargetId) claimTarget(id, inp.tapTargetId);
            }
          }
        }

        for (let i = hitPops.length - 1; i >= 0; i--) {
          hitPops[i].ttl -= dt;
          if (hitPops[i].ttl <= 0) hitPops.splice(i, 1);
        }
      }

      syncDom();

      return {
        finished: false,
        scores: ids.map((id) => ({ id, score: pStates[id].score, alive: true })),
      };
    },

    getSnapshot() {
      return {
        targets: targets.map((t) => [t.id, t.lane, Number(t.x.toFixed(1)), t.kind]),
        pops: hitPops.map((p) => [p.id, p.lane, Number(p.x.toFixed(1)), p.colorHex, p.text, Number(p.ttl.toFixed(2)), p.kind || "normal"]),
        scores: Object.fromEntries(ids.map((id) => [id, pStates[id].score])),
      };
    },

    applySnapshot(snap) {
      if (!snap) return;
      if (snap.targets) {
        targets = snap.targets.map(([id, lane, x, kind]) => ({ id, lane, x, kind, dir: 1, speed: 0 }));
      }
      if (snap.pops) {
        hitPops = snap.pops.map(([id, lane, x, colorHex, text, ttl, kind]) => ({ id, lane, x, colorHex, text, ttl, kind: kind || "normal" }));
      }
      if (snap.scores) {
        for (const [id, sc] of Object.entries(snap.scores)) {
          if (pStates[id]) pStates[id].score = sc;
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

    dispose() {
      domTargets.clear();
    },
  };
}
