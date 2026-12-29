import { createSkyDome } from "../engine/textures.js";
import { sfx } from "../audio/sfx.js";

/**
 * Minihra 20: Zlatý zásek (Načasování / Rytmus — bez joysticku)
 * - Kruhový ukazatel s rotující ručičkou a zelenou zónou
 * - Zásah zelené zóny = +1 bod, změna směru, zrychlení a zmenšení zóny
 * - Minutí = 1 s stun + reset série; červená "past" = NEKLIKEJ (jinak -2 body)
 * - Výhra: první na 15 bodů nebo nejvíce po 45 s
 */
export function createGoldenNotch(ctx) {
  const { root, players, isHost, sm, particles, customOverlayEl, triggerActionTap } = ctx;
  sm.setAtmosphere({ bg: 0x1e1b4b, fogDensity: 0.01, hemiSky: 0xc4b5fd, hemiGround: 0x0f172a, sunColor: 0xfef08a, sunIntensity: 1.4 });
  sm.setArenaCamera(14, 18, 2, true);
  root.add(createSkyDome("night"));

  const TARGET_SCORE = 15;
  const ids = Object.keys(players);
  const pStates = {};
  ids.forEach((id) => {
    pStates[id] = {
      id,
      score: 0,
      streak: 0,
      angle: 0, // stupně 0..360
      dir: 1,
      speed: 145, // deg/s
      zoneStart: 120,
      zoneWidth: 66,
      isTrap: false,
      trapLeft: 0,
      roundsSinceTrap: 0,
      stun: 0,
      lastSeq: null,
      botCooldown: 0.45,
    };
  });

  customOverlayEl.innerHTML = `
    <div class="gn-tap-area" id="gn-tap-area">
      <div class="gn-hint-pill" id="gn-hint">ŤUKNI NEBO MEZERNÍK V ZELENÉM!</div>
      <div class="gn-dial">
        <svg viewBox="0 0 220 220">
          <circle cx="110" cy="110" r="102" fill="none" stroke="rgba(250,204,21,0.32)" stroke-width="3" stroke-dasharray="6 10"></circle>
          <circle cx="110" cy="110" r="88" fill="rgba(15,23,42,0.88)" stroke="rgba(255,255,255,0.18)" stroke-width="18"></circle>
          <path id="gn-arc" d="" fill="none" stroke="#22c55e" stroke-width="18" stroke-linecap="butt"></path>
          <line id="gn-needle" x1="110" y1="110" x2="110" y2="20" stroke="#fef08a" stroke-width="6" stroke-linecap="round"></line>
          <circle cx="110" cy="110" r="10" fill="#fef08a" stroke="#78350f" stroke-width="3"></circle>
        </svg>
        <div class="gn-center-score">
          <div class="gn-score-big" id="gn-score">0 / ${TARGET_SCORE}</div>
          <div class="gn-status" id="gn-streak">Série: 0 🔥</div>
        </div>
      </div>
      <div class="gn-rivals-row" id="gn-rivals"></div>
    </div>
  `;
  customOverlayEl.classList.remove("hidden");

  const tapArea = customOverlayEl.querySelector("#gn-tap-area");
  const dialEl = customOverlayEl.querySelector(".gn-dial");
  const arcEl = customOverlayEl.querySelector("#gn-arc");
  const needleEl = customOverlayEl.querySelector("#gn-needle");
  const scoreEl = customOverlayEl.querySelector("#gn-score");
  const streakEl = customOverlayEl.querySelector("#gn-streak");
  const hintEl = customOverlayEl.querySelector("#gn-hint");
  const rivalsEl = customOverlayEl.querySelector("#gn-rivals");

  function pulseDial(cls) {
    if (!dialEl) return;
    dialEl.classList.remove("hit-good", "hit-bad");
    void dialEl.offsetWidth;
    dialEl.classList.add(cls);
  }

  const onTap = (e) => {
    e.preventDefault();
    triggerActionTap();
  };
  tapArea.addEventListener("pointerdown", onTap);

  function polar(deg, r) {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: 110 + Math.cos(rad) * r, y: 110 + Math.sin(rad) * r };
  }

  function arcPath(startDeg, widthDeg) {
    const endDeg = startDeg + widthDeg;
    const s = polar(startDeg, 88);
    const e = polar(endDeg, 88);
    const large = widthDeg > 180 ? 1 : 0;
    return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} A 88 88 0 ${large} 1 ${e.x.toFixed(1)} ${e.y.toFixed(1)}`;
  }

  function inZone(ang, start, width) {
    const norm = ((ang - start) % 360 + 360) % 360;
    return norm <= width;
  }

  function nextRound(ps) {
    ps.roundsSinceTrap += 1;
    if (ps.roundsSinceTrap >= 3 + Math.floor(Math.random() * 2)) {
      ps.roundsSinceTrap = 0;
      ps.isTrap = true;
      ps.trapLeft = 1.65;
      ps.zoneWidth = 72;
      ps.zoneStart = Math.floor(Math.random() * 360);
    } else {
      ps.isTrap = false;
      ps.zoneStart = Math.floor(Math.random() * 360);
    }
  }

  function handlePress(ps, isLocal) {
    if (ps.stun > 0) return;
    if (ps.isTrap) {
      ps.score = Math.max(0, ps.score - 2);
      ps.streak = 0;
      ps.stun = 1.0;
      ps.isTrap = false;
      ps.zoneStart = Math.floor(Math.random() * 360);
      if (isLocal) {
        pulseDial("hit-bad");
        sm.triggerShake(0.24, 0.14);
        sfx.playBuzzer();
      }
      return;
    }
    if (inZone(ps.angle, ps.zoneStart, ps.zoneWidth)) {
      ps.score += 1;
      ps.streak += 1;
      ps.dir = -ps.dir;
      ps.speed = Math.min(340, ps.speed + 18);
      ps.zoneWidth = Math.max(26, ps.zoneWidth - 3.5);
      nextRound(ps);
      if (isLocal) {
        pulseDial("hit-good");
        particles?.spawnSparkle({ x: 0, y: 3.2, z: 0 }, 0x4ade80, 14);
        if (ps.streak >= 5) particles?.spawnConfetti({ x: 0, y: 4.0, z: 0 }, 16);
        sfx.playCoin();
      }
    } else {
      ps.streak = 0;
      ps.stun = 1.0;
      if (isLocal) {
        pulseDial("hit-bad");
        sm.triggerShake(0.24, 0.14);
        sfx.playBuzzer();
      }
    }
  }

  return {
    update(dt, inputs, myId) {
      if (isHost) {
        let reachedWin = false;
        for (const ps of Object.values(pStates)) {
          ps.stun = Math.max(0, ps.stun - dt);
          ps.botCooldown = Math.max(0, ps.botCooldown - dt);
          ps.angle = (ps.angle + ps.dir * ps.speed * dt + 360) % 360;

          if (ps.isTrap) {
            ps.trapLeft -= dt;
            if (ps.trapLeft <= 0) {
              ps.isTrap = false;
              ps.zoneStart = Math.floor(Math.random() * 360);
            }
          }

          if (players[ps.id]?.isBot) {
            if (ps.stun <= 0 && ps.botCooldown <= 0) {
              if (ps.isTrap) {
                if (Math.random() < dt * 0.08) { handlePress(ps, false); ps.botCooldown = 0.5; }
              } else if (inZone(ps.angle, ps.zoneStart, ps.zoneWidth)) {
                if (Math.random() < 0.72) {
                  handlePress(ps, false);
                  ps.botCooldown = 0.45;
                }
              }
            }
          } else {
            const inp = inputs[ps.id] || {};
            const seq = inp.actionSeq || 0;
            if (ps.lastSeq === null) {
              ps.lastSeq = seq;
            } else if (seq > ps.lastSeq) {
              ps.lastSeq = seq;
              handlePress(ps, ps.id === myId);
            }
          }

          if (ps.score >= TARGET_SCORE) reachedWin = true;
        }
        if (reachedWin) return { finished: true };
      }

      const me = pStates[myId] || pStates[ids[0]];
      if (me) {
        arcEl.setAttribute("d", arcPath(me.zoneStart, me.zoneWidth));
        arcEl.setAttribute("stroke", me.isTrap ? "#ef4444" : me.stun > 0 ? "#64748b" : "#22c55e");
        const tip = polar(me.angle, 90);
        needleEl.setAttribute("x2", tip.x.toFixed(1));
        needleEl.setAttribute("y2", tip.y.toFixed(1));
        scoreEl.textContent = `${me.score} / ${TARGET_SCORE}`;
        streakEl.textContent = me.stun > 0 ? `OMRÁČEN (${me.stun.toFixed(1)}s)` : `Série: ${me.streak} 🔥`;
        hintEl.className = `gn-hint-pill${me.isTrap ? " trap" : me.stun > 0 ? " stun" : ""}`;
        hintEl.textContent = me.isTrap
          ? "⚠️ PAST — NEKLIKEJ!"
          : me.stun > 0
            ? "💫 VEDLE! Chvilku počkej..."
            : "ŤUKNI NEBO MEZERNÍK V ZELENÉM!";
      }

      rivalsEl.innerHTML = ids
        .map((id) => `<span class="gn-rival-chip${id === myId ? " is-me" : ""}">${players[id].name}: <b>${pStates[id].score}</b></span>`)
        .join("");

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
            {
              s: p.score, st: p.streak, a: Math.round(p.angle),
              zs: Math.round(p.zoneStart), zw: Math.round(p.zoneWidth),
              tr: p.isTrap ? 1 : 0, sn: Number(p.stun.toFixed(1)),
            },
          ])
        ),
      };
    },

    applySnapshot(snap) {
      if (!snap?.players) return;
      for (const [id, sp] of Object.entries(snap.players)) {
        const ps = pStates[id];
        if (!ps) continue;
        ps.score = sp.s; ps.streak = sp.st; ps.angle = sp.a;
        ps.zoneStart = sp.zs; ps.zoneWidth = sp.zw;
        ps.isTrap = Boolean(sp.tr); ps.stun = sp.sn || 0;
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
      tapArea?.removeEventListener("pointerdown", onTap);
    },
  };
}
