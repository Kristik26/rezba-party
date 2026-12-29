import { SceneManager } from "./engine/scene-manager.js";
import { ParticleSystem } from "./engine/particles.js";
import { TrailSystem } from "./engine/trails.js";
import { WorldPopupSystem } from "./engine/popup-layer.js";
import { setCharacterFxBus } from "./engine/character-mesh.js";
import { InputController } from "./engine/input.js";
import { BoardScene } from "./board/board-scene.js";
import { BoardController } from "./board/board-logic.js";
import { MinigameManager } from "./minigames/minigame-manager.js";
import { LobbyUI } from "./ui/lobby-ui.js";
import { BoardHUD } from "./ui/board-hud.js";
import { ResultsUI } from "./ui/results-ui.js";
import { createTransport } from "./network/transport.js";
import { getEffectiveFirebaseConfig } from "./config/firebase-config.js";
import { uid } from "./config/constants.js";
import { bgm } from "./audio/bgm.js";
import { bejrVoice } from "./audio/bejr-voice.js";

class RezbaPartyApp {
  constructor() {
    this.canvas = document.getElementById("game-canvas");
    this.worldOverlay = document.getElementById("world-overlay");
    this.bannerLayer = document.getElementById("banner-layer");
    this.toastLayer = document.getElementById("toast-layer");
    this.modalLayer = document.getElementById("modal-layer");

    this.sm = new SceneManager(this.canvas);
    this.particles = new ParticleSystem(this.sm.effectsRoot);
    this.trails = new TrailSystem(this.sm.effectsRoot);
    this.popups = new WorldPopupSystem(this.sm, document.getElementById("fx-popup-layer"));
    this.transitionEl = document.getElementById("screen-transition");
    this._lastScreen = "lobby";
    setCharacterFxBus({ particles: this.particles, trails: this.trails });
    this.input = new InputController();
    this.boardScene = new BoardScene(this.sm, this.particles, this.worldOverlay);

    this.transport = null;
    this.boardCtrl = null;
    this.mgManager = null;
    this.room = null;
    this.state = null;
    this.myId = sessionStorage.getItem("rezba_my_id") || uid("p");
    sessionStorage.setItem("rezba_my_id", this.myId);
    this._lastBannerId = null;
    this._bannerTimeout = null;
    this._activeMgKey = null;

    this.lobbyUI = new LobbyUI({
      container: document.getElementById("lobby-layer"),
      modalLayer: this.modalLayer,
      toast: (msg, tone) => this.showToast(msg, tone),
      handlers: {
        onCreateRoom: (profile) => this.createRoom(profile),
        onJoinRoom: (code, profile) => this.joinRoom(code, profile),
        onAddBot: () => this.transport?.addBot(),
        onRemoveBot: (botId) => this.transport?.removeBot(botId),
        onToggleReady: () => {
          const me = this.room?.players?.[this.myId];
          this.transport?.setReady(!me?.ready);
        },
        onUpdateSettings: (s) => this.transport?.updateSettings(s),
        onLeaveRoom: () => this.leaveRoom(),
        onStartGame: () => this.startGame(),
        onFirebaseConfigChanged: () => this.reinitTransport(),
      },
    });

    this.boardHUD = new BoardHUD({
      container: document.getElementById("board-hud"),
      modalLayer: this.modalLayer,
      onAction: (act) => this.transport?.pushAction(act),
      onToggleOverview: (enabled) => this.boardScene.setOverview(enabled),
      onCameraAction: (cmd) => {
        if (cmd === "zoom_in") this.boardScene.zoomBy(0.76);
        else if (cmd === "zoom_out") this.boardScene.zoomBy(1.3);
        else if (cmd === "rotate") this.boardScene.rotateBy(Math.PI / 4);
        else if (cmd === "reset") this.boardScene.resetCameraToActive();
      },
      onLeaveMatch: () => this.confirmLeaveMatch(),
      onStartAim: (cfg) => this.boardScene.setAimArrows(cfg),
      onClearAim: () => this.boardScene.clearAimArrows(),
    });
    this.boardScene.onCameraModeChange = ({ freeCam, overview }) => {
      this.boardHUD.setCameraMode({ freeCam, overview });
      if (this.state?.screen === "board") this.boardHUD.render(this.state, this.myId);
    };
    this.boardScene.onChooseBranch = (nextTileId) => {
      this.transport?.pushAction({ type: "choose_branch", nextTileId });
    };
    this.boardScene.onChooseAimDirection = ({ itemId, dirTileId }) => {
      this.boardHUD.clearAim();
      this.transport?.pushAction({ type: "use_item", itemId, dirTileId });
    };

    this.resultsUI = new ResultsUI({
      container: document.getElementById("results-layer"),
      onContinue: () => this.transport?.pushAction({ type: "next_after_minigame" }),
      onPlayAgain: () => this.startGame(),
      onBackToLobby: () => this.leaveRoom(),
    });

    this.reinitTransport();
    this.lobbyUI.renderLanding();
    bgm.setTheme("lobby");
    this.sm.showBoard();
    this.boardScene.setBoardInteractive(false);
    this.boardScene.setOverlayVisible(false);

    this._lastFrame = performance.now();
    this._elapsed = 0;
    this._loop = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this._lastFrame) / 1000));
      this._lastFrame = now;
      this._elapsed += dt;
      this._tick(dt);
      requestAnimationFrame(this._loop);
    };
    requestAnimationFrame(this._loop);
  }

  reinitTransport() {
    if (this.transport) {
      this.transport.destroy?.();
    }
    const hasFb = Boolean(getEffectiveFirebaseConfig());
    this.transport = createTransport(hasFb ? "firebase" : "local");
    this.transport.subscribe({
      onRoom: (room) => this._handleRoom(room),
      onState: (state) => this._handleState(state),
      onAction: (action) => this.boardCtrl?.handleAction(action),
      onInputs: (inputs) => this.mgManager?.setInputs(inputs),
      onMinigameSnapshot: (snap) => this.mgManager?.applySnapshot(snap),
    });

    this.boardCtrl = new BoardController({
      transport: this.transport,
      onStateChange: (s) => this._handleState(s),
      onStartMinigame: (mgId, players, round, totalRounds) => {
        this._launchMinigame(mgId, players, round, totalRounds);
      },
      onBanner: (title, sub, tone, ms) => this.showBanner(title, sub, tone, ms),
      onGameOver: () => {},
    });

    this.mgManager = new MinigameManager({
      sceneManager: this.sm,
      particles: this.particles,
      trails: this.trails,
      popups: this.popups,
      input: this.input,
      transport: this.transport,
      hudEl: document.getElementById("minigame-hud"),
      onLeaveMatch: () => this.confirmLeaveMatch(),
      onComplete: (ranking) => {
        this.transport.clearMinigameRealtime?.();
        this.boardCtrl?.finishMinigame(ranking);
      },
    });

    this.lobbyUI.setMode(this.transport.mode);
  }

  async createRoom(profile) {
    try {
      const res = await this.transport.createRoom(
        { ...profile, id: this.myId },
        { mode: "board", winCondition: "rounds", targetGoblets: 3, rounds: 10, mimicsEnabled: true, selectedMinigame: "all" }
      );
      this.room = res.room;
      this.showToast(`Místnost ${res.code} vytvořena!`, "success");
      this.lobbyUI.renderWaitingRoom(this.room, this.myId, this.transport.isHost, this.transport.mode);
    } catch (err) {
      this.showToast(err.message || "Chyba při vytváření místnosti.", "error");
    }
  }

  async joinRoom(code, profile) {
    try {
      const res = await this.transport.joinRoom(code, { ...profile, id: this.myId });
      this.room = res.room;
      this.showToast(`Připojeno do ${res.code}!`, "success");
      this.lobbyUI.renderWaitingRoom(this.room, this.myId, this.transport.isHost, this.transport.mode);
    } catch (err) {
      this.showToast(err.message || "Nepodařilo se připojit.", "error");
    }
  }

  confirmLeaveMatch() {
    this.modalLayer.classList.remove("hidden");
    this.modalLayer.innerHTML = `
      <div class="modal-card">
        <h3 class="modal-title">🏠 Opustit zápas?</h3>
        <p style="font-size:14px;color:#cbd5e1;margin:8px 0 16px;">Opravdu chceš ukončit rozehranou hru a vrátit se do hlavního menu?</p>
        <div class="btn-row">
          <button id="lv-cancel" class="btn btn-ghost" type="button">Zůstat ve hře</button>
          <button id="lv-confirm" class="btn btn-primary" type="button">Do menu</button>
        </div>
      </div>
    `;
    const close = () => {
      this.modalLayer.classList.add("hidden");
      this.modalLayer.innerHTML = "";
    };
    this.modalLayer.querySelector("#lv-cancel")?.addEventListener("click", close);
    this.modalLayer.querySelector("#lv-confirm")?.addEventListener("click", () => {
      close();
      this.leaveRoom();
    });
  }

  async leaveRoom() {
    bejrVoice.stop();
    this.boardCtrl?.stop();
    this.mgManager?.stop();
    this.boardHUD.hide();
    this.resultsUI.hide();
    await this.transport?.leaveRoom();
    this.room = null;
    this.state = null;
    this._activeMgKey = null;
    this.sm.showBoard();
    this.boardScene.setBoardInteractive(false);
    this.boardScene.setOverlayVisible(false);
    this.sm.setAtmosphere({ bg: 0x0c4a6e, fogDensity: 0.011 });
    this.lobbyUI.show();
    this.lobbyUI.renderLanding();
    bgm.setTheme("lobby");
  }

  startGame() {
    if (!this.transport?.isHost || !this.room) return;
    const players = this.room.players || {};
    const list = Object.values(players);
    if (list.length < 2) {
      this.showToast("Potřebuješ alespoň 2 hráče (přidej bota).", "error");
      return;
    }
    if (this.state?.screen !== "game_over" && list.some((p) => !p.ready)) {
      this.showToast("Všichni hráči musí nejprve kliknout READY!", "error");
      return;
    }
    this.resultsUI.hide();
    this._activeMgKey = null;
    this.transport.setStatus("playing");
    this.boardCtrl.initMatch(players, this.room.settings || {});
  }

  _handleRoom(room) {
    this.room = room;
    if (!room) return;
    if (room.meta?.status === "lobby" || !room.state) {
      this.lobbyUI.show();
      this.lobbyUI.renderWaitingRoom(room, this.myId, this.transport.isHost, this.transport.mode);
    }
  }

  triggerTransition() {
    if (!this.transitionEl) return;
    this.transitionEl.classList.remove("active");
    void this.transitionEl.offsetWidth;
    this.transitionEl.classList.add("active");
  }

  _launchMinigame(mgId, players, round, totalRounds) {
    bejrVoice.stop();
    const key = `${round}_${mgId}`;
    if (this._activeMgKey === key && this.mgManager.active) return;
    this._activeMgKey = key;
    if (this._lastScreen !== "minigame") this.triggerTransition();
    this._lastScreen = "minigame";
    clearTimeout(this._bannerTimeout);
    this.bannerLayer.innerHTML = "";
    this.boardHUD.hide();
    this.boardScene.hideLabels();
    this.boardScene.setBoardInteractive(false);
    this.boardScene.setOverlayVisible(false);
    this.resultsUI.hide();
    this.lobbyUI.hide();
    this.mgManager.start(mgId, players, {
      isHost: this.transport.isHost,
      myId: this.myId,
      round,
      totalRounds,
    });
  }

  _handleState(state) {
    if (!state) return;
    this.state = state;
    this.lobbyUI.hide();

    if (state.banner && state.banner.id !== this._lastBannerId) {
      this._lastBannerId = state.banner.id;
      this.showBanner(state.banner.title, state.banner.sub, state.banner.tone, 1950);
    }

    if (state.screen === "board") {
      if (this._lastScreen === "mg_results" || this._lastScreen === "minigame") this.triggerTransition();
      this._lastScreen = "board";
      if (this.mgManager.active) this.mgManager.stop();
      this._activeMgKey = null;
      this.resultsUI.hide();
      this.sm.showBoard();
      this.sm.setAtmosphere({
        bg: 0x0e5e8a,
        fogDensity: 0.0038,
        hemiSky: 0xe0f2fe,
        hemiGround: 0x4d7c0f,
        hemiIntensity: 1.05,
        sunColor: 0xfff3d6,
        sunIntensity: 1.92,
      });
      this.boardScene.setBoardInteractive(true);
      this.boardScene.setOverlayVisible(true);
      this.boardScene.syncState(state, this.myId);
      this.boardHUD.show();
      this.boardHUD.render(state, this.myId);
      bgm.setTheme("board");
    } else if (state.screen === "minigame") {
      if (!this.transport.isHost) {
        this._launchMinigame(state.currentMinigameId, state.players, state.round, state.totalRounds);
      }
    } else if (state.screen === "mg_results") {
      if (this._lastScreen !== "mg_results") {
        this.triggerTransition();
        this.particles.spawnConfetti({ x: 0, y: 4, z: 0 }, { count: 55, spread: 10, height: 8 });
      }
      this._lastScreen = "mg_results";
      if (this.mgManager.active) this.mgManager.stop();
      this._activeMgKey = null;
      this.boardHUD.hide();
      this.boardScene.setBoardInteractive(false);
      this.boardScene.hideLabels();
      this.resultsUI.showMinigameResults(state, this.transport.isHost);
      bgm.setTheme("victory");
    } else if (state.screen === "game_over") {
      if (this._lastScreen !== "game_over") {
        this.triggerTransition();
        this.particles.spawnConfetti({ x: 0, y: 4, z: 0 }, { count: 65, spread: 11, height: 9 });
      }
      this._lastScreen = "game_over";
      if (this.mgManager.active) this.mgManager.stop();
      this.boardHUD.hide();
      this.boardScene.setBoardInteractive(false);
      this.boardScene.hideLabels();
      this.resultsUI.showGameOver(state, this.transport.isHost);
      bgm.setTheme("victory");
    }
  }

  showBanner(title, sub = "", tone = "normal", ms = 1800) {
    clearTimeout(this._bannerTimeout);
    this.bannerLayer.innerHTML = `
      <div class="event-banner ${tone}">
        <div class="eb-title">${title}</div>
        ${sub ? `<div class="eb-sub">${sub}</div>` : ""}
      </div>
    `;
    this._bannerTimeout = setTimeout(() => {
      this.bannerLayer.innerHTML = "";
    }, ms);
  }

  showToast(msg, tone = "") {
    const el = document.createElement("div");
    el.className = `toast ${tone}`;
    el.textContent = msg;
    this.toastLayer.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  _tick(dt) {
    const inLobby = !this.state || this.state.screen === "lobby";
    if (this.state?.screen === "minigame") {
      this.mgManager?.update(dt);
    } else {
      this.boardScene.update(dt, this._elapsed, inLobby);
    }
    this.particles.update(dt);
    this.trails.update(dt);
    this.popups.update(dt);
    this.sm.updateCamera(dt);
    this.sm.render();
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.__REZBA_APP__ = new RezbaPartyApp();
});
