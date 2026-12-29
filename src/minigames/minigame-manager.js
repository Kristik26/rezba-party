import { MINIGAMES, getAvatar } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";
import { bgm, getMinigameMusicTheme } from "../audio/bgm.js";
import { renderAvatarPortrait } from "../ui/avatar-portraits.js";
import { canFullscreen, isFullscreen, toggleFullscreen } from "../ui/fullscreen.js";
import { createArenaEnvironment } from "../engine/arena-decor.js";
import { ShockwavePool } from "../engine/arena-fx.js";
import { createBombArena } from "./mg-bomb-arena.js";
import { createFallingTiles } from "./mg-falling-tiles.js";
import { createMeteorCoins } from "./mg-meteor-coins.js";
import { createTugTiming } from "./mg-tug-timing.js";
import { createBluffDoors } from "./mg-bluff-doors.js";
import { createLaserSpin } from "./mg-laser-spin.js";
import { createIceSumo } from "./mg-ice-sumo.js";
import { createColorRush } from "./mg-color-rush.js";
import { createCannonDodge } from "./mg-cannon-dodge.js";
import { createHotBomb } from "./mg-hot-bomb.js";
import { createCoinThieves } from "./mg-coin-thieves.js";
import { createKingHill } from "./mg-king-hill.js";
import { createMemoryMines } from "./mg-memory-mines.js";
import { createRedGreen } from "./mg-red-green.js";
import { createCrowdedBunker } from "./mg-crowded-bunker.js";
import { createRocketFingers } from "./mg-rocket-fingers.js";
import { createNeonTrails } from "./mg-neon-trails.js";
import { createBounceDodgeball } from "./mg-bounce-dodgeball.js";
import { createCrusherEscape } from "./mg-crusher-escape.js";
import { createDarkHunt } from "./mg-dark-hunt.js";
import { createCrownSteal } from "./mg-crown-steal.js";
import { createMeteorRain } from "./mg-meteor-rain.js";
import { createPaintChaos } from "./mg-paint-chaos.js";
import { createChainFlail } from "./mg-chain-flail.js";
import { createShootingGallery } from "./mg-shooting-gallery.js";
import { createGoldenNotch } from "./mg-golden-notch.js";
import { createGoldMaze } from "./mg-gold-maze.js";
import { createTowerConquest } from "./mg-tower-conquest.js";
import { createZombieSiege } from "./mg-zombie-siege.js";

const FACTORIES = {
  hot_bomb: createHotBomb,
  ice_sumo: createIceSumo,
  falling_tiles: createFallingTiles,
  coin_thieves: createCoinThieves,
  laser_spin: createLaserSpin,
  king_hill: createKingHill,
  memory_mines: createMemoryMines,
  red_green_boom: createRedGreen,
  crowded_bunker: createCrowdedBunker,
  rocket_fingers: createRocketFingers,
  neon_trails: createNeonTrails,
  bounce_dodgeball: createBounceDodgeball,
  crusher_escape: createCrusherEscape,
  dark_hunt: createDarkHunt,
  crown_steal: createCrownSteal,
  meteor_rain: createMeteorRain,
  paint_chaos: createPaintChaos,
  chain_flail: createChainFlail,
  shooting_gallery: createShootingGallery,
  golden_notch: createGoldenNotch,
  bomb_arena: createBombArena,
  meteor_coins: createMeteorCoins,
  tug_timing: createTugTiming,
  bluff_doors: createBluffDoors,
  color_rush: createColorRush,
  cannon_dodge: createCannonDodge,
  gold_maze: createGoldMaze,
  tower_conquest: createTowerConquest,
  zombie_siege: createZombieSiege,
};

export class MinigameManager {
  constructor({ sceneManager, particles, trails = null, popups = null, input, transport, hudEl, onComplete, onLeaveMatch }) {
    this.sm = sceneManager;
    this.particles = particles;
    this.trails = trails;
    this.popups = popups;
    this.shockwaves = new ShockwavePool(sceneManager.effectsRoot);
    this.input = input;
    this.transport = transport;
    this.hudEl = hudEl;
    this.customOverlayEl = document.getElementById("mg-custom-overlay");
    this.onComplete = onComplete;
    this.onLeaveMatch = onLeaveMatch;
    this.arenaDecor = null;
    this._decorElapsed = 0;

    this.active = null;
    this.meta = null;
    this.players = {};
    this.phase = "idle"; // idle | intro | countdown | playing | done
    this.timer = 0;
    this.duration = 35;
    this.lastSec = 0;
    this.inputs = {};
    this.promptHtml = "";
    this._introKey = "";
    this._myIntroReady = false;
    this._readyMap = {};
    this._countLeft = 3.0;
    this._lastCountNum = 4;
    this._goFlashLeft = 0;
    this._myId = null;
    this._isHost = false;
    this._scoresHidden = false;
    this._menuOpen = false;
    this._lastHudMode = "";
    this._lastScores = [];
    this._lastPromptHtml = "";
    this._lastScoresHtml = "";
    this._lastCountdownHtml = "";

    this._onDocPointerDown = (e) => {
      if (!this._menuOpen) return;
      if (e.target?.closest?.("#minigame-hud .pp-more-wrap")) return;
      this._menuOpen = false;
      this._syncMenuVisibility();
    };
    document.addEventListener("pointerdown", this._onDocPointerDown);

    // Delegované kliknutí na HUD — tlačítka nikdy nezmizí pod prstem při aktualizaci skóre!
    this.hudEl?.addEventListener("click", async (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      if (btn.id === "mg-ready-btn") {
        this.toggleIntroReady();
      } else if (btn.id === "mg-intro-exit" || btn.id === "btn-mg-exit") {
        sfx.playClick();
        this._menuOpen = false;
        this._syncMenuVisibility();
        this.onLeaveMatch?.();
      } else if (btn.id === "btn-mg-scores") {
        sfx.playClick();
        this._scoresHidden = !this._scoresHidden;
        this._syncScoresVisibility();
      } else if (btn.id === "btn-mg-more") {
        e.stopPropagation();
        sfx.playClick();
        this._menuOpen = !this._menuOpen;
        this._syncMenuVisibility();
      } else if (btn.id === "btn-mg-music") {
        bgm.toggleMute();
        this._syncMenuVisibility();
      } else if (btn.id === "btn-mg-mute") {
        sfx.toggleMute();
        this._syncMenuVisibility();
      } else if (btn.id === "btn-mg-fs") {
        await toggleFullscreen();
        btn.textContent = isFullscreen() ? "🗗" : "⛶";
      }
    });
  }

  _syncMenuVisibility() {
    const moreBtn = this.hudEl?.querySelector("#btn-mg-more");
    const menuEl = this.hudEl?.querySelector(".pp-more-menu");
    if (moreBtn) {
      moreBtn.classList.toggle("open", this._menuOpen);
      moreBtn.setAttribute("aria-expanded", this._menuOpen ? "true" : "false");
    }
    if (menuEl) {
      menuEl.classList.toggle("hidden", !this._menuOpen);
    }
    const musicBtn = this.hudEl?.querySelector("#btn-mg-music");
    if (musicBtn) {
      const muted = bgm.isMuted();
      musicBtn.classList.toggle("is-off", muted);
      musicBtn.classList.toggle("is-on", !muted);
      const ico = musicBtn.querySelector(".pm-ico");
      const val = musicBtn.querySelector(".pm-val");
      if (ico) ico.textContent = muted ? "🔇" : "🎵";
      if (val) val.textContent = muted ? "VYP" : "ZAP";
    }
    const muteBtn = this.hudEl?.querySelector("#btn-mg-mute");
    if (muteBtn) {
      const muted = sfx.isMuted();
      muteBtn.classList.toggle("is-off", muted);
      muteBtn.classList.toggle("is-on", !muted);
      const ico = muteBtn.querySelector(".pm-ico");
      const val = muteBtn.querySelector(".pm-val");
      if (ico) ico.textContent = muted ? "🔇" : "🔊";
      if (val) val.textContent = muted ? "VYP" : "ZAP";
    }
  }

  _syncScoresVisibility() {
    const scBtn = this.hudEl?.querySelector("#btn-mg-scores");
    const scEl = this.hudEl?.querySelector(".mg-scores");
    if (scBtn) {
      scBtn.textContent = this._scoresHidden ? "👁️" : "📊";
      scBtn.style.opacity = this._scoresHidden ? "0.65" : "";
      scBtn.style.borderColor = this._scoresHidden ? "" : "rgba(250,204,21,0.6)";
    }
    if (scEl) {
      scEl.classList.toggle("hidden", this._scoresHidden || !this._lastScoresHtml);
    }
  }

  start(mgId, playersMap, { isHost, myId, round = 1, totalRounds = 5 }) {
    this.stop();
    const meta = MINIGAMES.find((m) => m.id === mgId) || MINIGAMES[0];
    const factory = FACTORIES[meta.id] || createBombArena;

    this.meta = meta;
    this.players = playersMap;
    this._isHost = Boolean(isHost);
    this._myId = myId;
    this.duration = meta.duration;
    this.timer = meta.duration;
    this.phase = "intro";
    this._introKey = `${round}_${meta.id}`;
    this._myIntroReady = false;
    this._readyMap = {};
    for (const p of Object.values(playersMap || {})) {
      this._readyMap[p.id] = Boolean(p.isBot);
    }
    this._countLeft = 3.0;
    this._lastCountNum = 4;
    this._goFlashLeft = 0;
    this.promptHtml = "";
    this.inputs = {};
    this._scoresHidden = false;
    this._menuOpen = false;
    this._lastHudKey = "";
    this._lastHudMode = "";
    this._lastScores = [];
    this._lastPromptHtml = "";
    this._lastScoresHtml = "";
    this._lastCountdownHtml = "";

    this.sm.clearMinigame();
    this.particles.clear();
    this.trails?.clear();
    this.popups?.clear();
    this.shockwaves?.clear();
    this.sm.showMinigame();

    this.active = factory({
      root: this.sm.minigameRoot,
      players: playersMap,
      isHost: this._isHost,
      myId: this._myId,
      sm: this.sm,
      particles: this.particles,
      trails: this.trails,
      popups: this.popups,
      shockwaves: this.shockwaves,
      spawnShockwave: (pos, opts) => this.shockwaves.spawn(pos, opts),
      spawnPopup: (x, y, z, text, opts) => this.popups?.spawn(x, y, z, text, opts),
      setCooldown: (f) => this.input.setCooldown(f),
      setAltCooldown: (f) => this.input.setAltCooldown(f),
      setRocketSabotage: (v, x, y) => this.input.setRocketSabotage(v, x, y),
      setRedGreenLabel: (c, t) => this.input.setRedGreenLabel(c, t),
      setReflexState: (cls, txt) => this.input.setReflexState(cls, txt),
      setPromptHtml: (html) => { this.promptHtml = html; },
      customOverlayEl: this.customOverlayEl,
      reportTap: (tid, x, y) => this.input.reportTap(tid, x, y),
      triggerActionTap: () => this.input.triggerActionTap(),
    });
    this.arenaDecor = createArenaEnvironment(meta.id, this.sm.minigameRoot);
    this._decorElapsed = 0;
    bgm.setTheme(getMinigameMusicTheme(meta.id));
    if (this.customOverlayEl) this.customOverlayEl.classList.add("hidden");

    this.input.setMode("none");
    this.hudEl.classList.remove("hidden");
    this._renderHud(round, totalRounds, []);
  }

  toggleIntroReady() {
    if (this.phase !== "intro") return;
    sfx.playClick();
    this._myIntroReady = !this._myIntroReady;
    this._readyMap[this._myId] = this._myIntroReady;
    const payload = {
      ...this.input.getState(),
      introReady: this._myIntroReady,
      introKey: this._introKey,
    };
    this.transport.setMinigameInput(payload, true);
    if (this._isHost) {
      this.inputs[this._myId] = payload;
    }
    this._renderHud();
  }

  setInputs(inputMap) {
    this.inputs = inputMap || {};
  }

  applySnapshot(snap) {
    if (!this.active || !snap) return;
    if (snap.readyMap) {
      this._readyMap = snap.readyMap;
    }
    if (snap.phase && snap.phase !== this.phase && this.phase !== "done") {
      this.phase = snap.phase;
      this._lastHudKey = "";
      if (this.phase === "countdown") {
        this._countLeft = snap.countLeft ?? 3.0;
        this._lastCountNum = Math.ceil(this._countLeft) + 1;
      }
      if (this.phase === "playing") {
        this._goFlashLeft = 0.72;
        sfx.playCountdown(true);
        if (this.customOverlayEl?.innerHTML.trim()) this.customOverlayEl.classList.remove("hidden");
        this.input.setMode(this.meta.ctrlType, {
          actionLabel: this.meta.actionLabel,
          actionIcon: this.meta.actionIcon,
          altLabel: this.meta.altLabel,
          altIcon: this.meta.altIcon,
        });
      }
    } else if (this.phase === "countdown" && snap.countLeft !== undefined) {
      this._countLeft = snap.countLeft;
    }
    if (snap.timer !== undefined) this.timer = snap.timer;
    this.active.applySnapshot?.(snap.data, this._myId);
  }

  stop() {
    this.active?.dispose?.();
    this.active = null;
    this.arenaDecor = null;
    this.phase = "idle";
    this._menuOpen = false;
    this.input.setMode("none");
    this.input.onReflexTap = null;
    this.hudEl.classList.add("hidden");
    this.hudEl.innerHTML = "";
    if (this.customOverlayEl) {
      this.customOverlayEl.classList.add("hidden");
      this.customOverlayEl.innerHTML = "";
    }
    this.particles.clear();
    this.trails?.clear();
    this.popups?.clear();
    this.shockwaves?.clear();
    this._goFlashLeft = 0;
    this.sm.clearMinigame();
  }

  update(dt) {
    if (!this.active || this.phase === "idle" || this.phase === "done") return;
    this._decorElapsed += dt;
    this.arenaDecor?.update(dt, this._decorElapsed);
    this.shockwaves?.update(dt);

    if (this.phase === "intro") {
      const myPayload = {
        ...this.input.getState(),
        introReady: this._myIntroReady,
        introKey: this._introKey,
      };
      this.transport.setMinigameInput(myPayload);
      if (this._isHost) {
        this.inputs[this._myId] = myPayload;
        const playerList = Object.values(this.players || {});
        const nextReady = {};
        for (const p of playerList) {
          if (p.isBot) {
            nextReady[p.id] = true;
          } else if (p.id === this._myId) {
            nextReady[p.id] = this._myIntroReady;
          } else {
            const inp = this.inputs[p.id];
            nextReady[p.id] = Boolean(inp?.introReady && inp?.introKey === this._introKey);
          }
        }
        this._readyMap = nextReady;
        const allReady = playerList.length > 0 && playerList.every((p) => nextReady[p.id]);
        if (allReady) {
          this.phase = "countdown";
          this._countLeft = 3.0;
          this._lastCountNum = 4;
          this._lastHudKey = "";
          this.transport.setMinigameSnapshot({
            phase: this.phase,
            readyMap: this._readyMap,
            countLeft: Number(this._countLeft.toFixed(1)),
            timer: Number(this.timer.toFixed(1)),
            data: {},
          }, true);
        } else {
          this.transport.setMinigameSnapshot({
            phase: this.phase,
            readyMap: this._readyMap,
            timer: Number(this.timer.toFixed(1)),
            data: {},
          });
        }
      }
      this._renderHud();
      return;
    }

    if (this.phase === "countdown") {
      this._countLeft -= dt;
      const num = Math.ceil(this._countLeft);
      if (num < this._lastCountNum && num >= 1) {
        this._lastCountNum = num;
        sfx.playCountdown(false);
      }
      if (this._isHost) {
        if (this._countLeft <= 0) {
          this.phase = "playing";
          this._goFlashLeft = 0.72;
          this._lastHudKey = "";
          sfx.playCountdown(true);
          if (this.customOverlayEl?.innerHTML.trim()) this.customOverlayEl.classList.remove("hidden");
          this.input.setMode(this.meta.ctrlType, {
            actionLabel: this.meta.actionLabel,
            actionIcon: this.meta.actionIcon,
            altLabel: this.meta.altLabel,
            altIcon: this.meta.altIcon,
          });
          this.transport.setMinigameSnapshot({
            phase: this.phase,
            countLeft: 0,
            timer: Number(this.timer.toFixed(1)),
            data: this.active.getSnapshot?.() || {},
          }, true);
        } else {
          this.transport.setMinigameSnapshot({
            phase: this.phase,
            countLeft: Number(this._countLeft.toFixed(1)),
            timer: Number(this.timer.toFixed(1)),
            data: {},
          });
        }
      } else if (this._countLeft < 0) {
        this._countLeft = 0;
      }
      this._renderHud();
      return;
    }

    if (this._goFlashLeft > 0) {
      this._goFlashLeft = Math.max(0, this._goFlashLeft - dt);
    }

    // Playing phase: odešli lokální vstup
    const myInp = this.input.getState();
    this.transport.setMinigameInput(myInp);
    if (this._isHost) {
      this.inputs[this._myId] = myInp;
    }

    const res = this.active.update(dt, this.inputs, this._myId);
    if (this._isHost) {
      this.timer = Math.max(0, this.timer - dt);
      this.transport.setMinigameSnapshot({
        phase: this.phase,
        timer: Number(this.timer.toFixed(1)),
        data: this.active.getSnapshot?.() || {},
      });

      if (res?.finished || this.timer <= 0) {
        this.phase = "done";
        this.input.setMode("none");
        const ranking = this.active.getResults();
        this.onComplete?.(ranking);
        return;
      }
    }

    this._renderHud(null, null, res?.scores || []);
  }

  _renderHud(_round, _totalRounds, scores = []) {
    if (!this.meta) return;
    if (this.phase === "intro") {
      const playerList = Object.values(this.players || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
      const readyCount = playerList.filter((p) => this._readyMap[p.id]).length;
      const readySig = playerList.map((p) => `${p.id}:${this._readyMap[p.id] ? 1 : 0}`).join(",");
      const introHudKey = `intro|${this.meta.id}|${this._myIntroReady}|${readySig}`;
      if (introHudKey === this._lastHudKey) return;
      this._lastHudKey = introHudKey;

      const durLabel = this.duration >= 60
        ? `${Math.floor(this.duration / 60)}:${String(this.duration % 60).padStart(2, "0")}`
        : `${this.duration} s`;
      const chipsHtml = playerList
        .map((p) => {
          const ok = Boolean(this._readyMap[p.id]);
          return `
            <div class="mg-ready-chip ${ok ? "is-ready" : "is-wait"}">
              ${renderAvatarPortrait(p.avatar, 24)}
              <span class="mg-ready-name">${p.name}</span>
              <span class="mg-ready-mark">${ok ? "✅" : "⏳"}</span>
            </div>`;
        })
        .join("");

      this.hudEl.innerHTML = `
        <div class="mg-intro-overlay">
          <div class="mg-intro-card">
            <div class="mg-intro-icon">${this.meta.icon}</div>
            <div class="mg-intro-title">${this.meta.name}</div>
            <div class="mg-intro-dur">⏱️ ${durLabel}</div>
            <p class="mg-intro-desc">${this.meta.desc}</p>
            <div class="mg-intro-ctrl">${this.meta.ctrlHint}</div>
            <div class="mg-ready-header">Připraveno: <b>${readyCount} / ${playerList.length}</b></div>
            <div class="mg-ready-list">${chipsHtml}</div>
            <div class="mg-intro-actions">
              <button id="mg-ready-btn" class="btn ${this._myIntroReady ? "btn-ghost" : "btn-success"} btn-block" type="button">
                ${this._myIntroReady ? "⏳ ČEKÁM NA OSTATNÍ... (Zrušit)" : "✅ JSEM READY!"}
              </button>
              <button id="mg-intro-exit" class="btn btn-ghost btn-sm btn-block" style="margin-top:8px;" type="button">🏠 Do menu</button>
            </div>
          </div>
        </div>
      `;
      this._lastHudMode = "intro";
      return;
    }

    this._lastScores = scores;
    const countNum = this.phase === "countdown" ? Math.max(1, Math.min(3, Math.ceil(this._countLeft))) : 0;
    const goFlag = this.phase === "playing" && this._goFlashLeft > 0 ? 1 : 0;
    const timerSec = Math.ceil(Math.max(0, this.timer));
    const timerLabel = timerSec >= 60 ? `${Math.floor(timerSec / 60)}:${String(timerSec % 60).padStart(2, "0")}` : `${timerSec}s`;
    const urgent = timerSec <= 7 && this.phase === "playing";
    const scoreChips = scores
      .map((s) => {
        const p = this.players[s.id];
        if (!p) return "";
        const av = getAvatar(p.avatar);
        const isMe = s.id === this._myId;
        const dead = s.alive === false;
        return `<span class="mg-score-chip ${dead ? "dead" : ""} ${isMe ? "is-me" : ""}" style="--pc:${av.hex}">${renderAvatarPortrait(p.avatar, 20)}<span class="mg-sc-name">${p.name}</span><b class="mg-sc-val">${dead ? "💀" : s.score}</b></span>`;
      })
      .join("");

    const countdownHtml = countNum > 0
      ? `<div class="mg-countdown-banner"><div class="mg-countdown-num c-${countNum}">${countNum}</div></div>`
      : goFlag
      ? `<div class="mg-countdown-banner"><div class="mg-countdown-num c-go">START!</div></div>`
      : "";

    // Vytvoř kostru HUD jen jednou (tlačítka v .mg-bar zůstanou trvale v DOM!)
    if (this._lastHudMode !== "play" || !this.hudEl.querySelector(".mg-bar")) {
      this._lastHudMode = "play";
      this._lastPromptHtml = "";
      this._lastScoresHtml = "";
      this._lastCountdownHtml = "";
      this.hudEl.innerHTML = `
        <div class="mg-top">
          <div class="mg-bar">
            <div class="hud-pill mg-title-pill">${this.meta.icon} ${this.meta.name}</div>
            <div id="mg-prompt-slot"></div>
            <div class="mg-controls">
              <div class="mg-timer ${urgent ? "urgent" : ""}">${timerLabel}</div>
              <button id="btn-mg-scores" class="hud-icon-btn" type="button" title="Skrýt / zobrazit skóre hráčů" style="${this._scoresHidden ? "opacity:0.65;" : "border-color:rgba(250,204,21,0.6);"}">${this._scoresHidden ? "👁️" : "📊"}</button>
              ${canFullscreen() ? `<button id="btn-mg-fs" class="hud-icon-btn" type="button" title="Celá obrazovka">${isFullscreen() ? "🗗" : "⛶"}</button>` : ""}
              <div class="pp-more-wrap">
                <button id="btn-mg-more" class="hud-icon-btn pp-more-btn ${this._menuOpen ? "open" : ""}" type="button" title="Další možnosti" aria-expanded="${this._menuOpen ? "true" : "false"}">⋮</button>
                <div class="pp-more-menu ${this._menuOpen ? "" : "hidden"}" role="menu">
                  <button id="btn-mg-music" class="pp-more-item ${bgm.isMuted() ? "is-off" : "is-on"}" type="button" role="menuitem">
                    <span class="pm-ico">${bgm.isMuted() ? "🔇" : "🎵"}</span>
                    <span class="pm-lbl">Hudba</span>
                    <span class="pm-val">${bgm.isMuted() ? "VYP" : "ZAP"}</span>
                  </button>
                  <button id="btn-mg-mute" class="pp-more-item ${sfx.isMuted() ? "is-off" : "is-on"}" type="button" role="menuitem">
                    <span class="pm-ico">${sfx.isMuted() ? "🔇" : "🔊"}</span>
                    <span class="pm-lbl">Zvuky</span>
                    <span class="pm-val">${sfx.isMuted() ? "VYP" : "ZAP"}</span>
                  </button>
                  <div class="pp-more-sep"></div>
                  <button id="btn-mg-exit" class="pp-more-item danger" type="button" role="menuitem">
                    <span class="pm-ico">🏠</span>
                    <span class="pm-lbl">Do menu</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div class="mg-scores hidden"></div>
        </div>
        <div id="mg-countdown-slot"></div>
      `;
    }

    const timerEl = this.hudEl.querySelector(".mg-timer");
    if (timerEl) {
      if (timerEl.textContent !== timerLabel) timerEl.textContent = timerLabel;
      timerEl.classList.toggle("urgent", urgent);
    }

    const promptHtml = this.promptHtml || "";
    if (promptHtml !== this._lastPromptHtml) {
      this._lastPromptHtml = promptHtml;
      const ps = this.hudEl.querySelector("#mg-prompt-slot");
      if (ps) ps.innerHTML = promptHtml;
    }

    if (scoreChips !== this._lastScoresHtml) {
      this._lastScoresHtml = scoreChips;
      const scEl = this.hudEl.querySelector(".mg-scores");
      if (scEl) {
        const prevLeft = scEl.scrollLeft;
        scEl.innerHTML = scoreChips;
        if (prevLeft > 0) scEl.scrollLeft = prevLeft;
      }
      this._syncScoresVisibility();
    }

    const scBtn = this.hudEl.querySelector("#btn-mg-scores");
    if (scBtn) {
      scBtn.classList.toggle("hidden", !scoreChips);
    }

    if (countdownHtml !== this._lastCountdownHtml) {
      this._lastCountdownHtml = countdownHtml;
      const cs = this.hudEl.querySelector("#mg-countdown-slot");
      if (cs) cs.innerHTML = countdownHtml;
    }
  }
}
