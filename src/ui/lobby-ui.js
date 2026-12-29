import { AVATARS, MINIGAMES, getAvatar } from "../config/constants.js";
import { renderAvatarPortrait } from "./avatar-portraits.js";
import {
  buildConfigFileSnippet,
  clearRuntimeFirebaseConfig,
  getEffectiveFirebaseConfig,
  saveRuntimeFirebaseConfig,
} from "../config/firebase-config.js";
import { sfx } from "../audio/sfx.js";
import { bgm } from "../audio/bgm.js";
import { canFullscreen, isFullscreen, toggleFullscreen } from "./fullscreen.js";

const PROFILE_KEY = "rezba_profile";

export function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (p?.name) {
        const validAv = AVATARS.some((a) => a.id === p.avatar) ? p.avatar : AVATARS[0].id;
        return { name: String(p.name).slice(0, 18), avatar: validAv };
      }
    }
  } catch {
    // ignore
  }
  return { name: "Hráč", avatar: AVATARS[0].id };
}

function saveProfile(p) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    // ignore
  }
}

export class LobbyUI {
  constructor({ container, modalLayer, toast, handlers }) {
    this.el = container;
    this.modalLayer = modalLayer;
    this.toast = toast;
    this.handlers = handlers;
    this.profile = loadProfile();
    this.room = null;
    this.myId = null;
    this.isHost = false;
    this.mode = getEffectiveFirebaseConfig() ? "firebase" : "local";
    this.prefillCode = new URLSearchParams(window.location.search).get("room")?.toUpperCase() || "";
  }

  setMode(mode) {
    this.mode = mode;
    if (!this.room) this.renderLanding();
  }

  show() {
    this.el.classList.remove("hidden");
  }

  hide() {
    this.el.classList.add("hidden");
  }

  renderLanding() {
    this.room = null;
    const isOnline = Boolean(getEffectiveFirebaseConfig());
    const avatarHtml = AVATARS.map(
      (a) => `
      <button type="button" class="avatar-pill ${this.profile.avatar === a.id ? "selected" : ""}" data-av="${a.id}">
        ${renderAvatarPortrait(a.id, 46)}
        <span class="av-name">${a.name}</span>
      </button>`
    ).join("");

    this.el.innerHTML = `
      <div class="lobby-shell">
        <div class="brand-header">
          <div class="brand-badge ${isOnline ? "online" : ""}">
            ${isOnline ? "🟢 Online režim (Firebase)" : "🟡 Lokální režim (sólo + boti / více oken)"}
          </div>
          <h1 class="brand-title">ŘEZBA PARTY</h1>
          <p class="brand-sub">3D párty hra na mobily • 8 hráčů, Cíl pohárů & ${MINIGAMES.length} miniher</p>
        </div>

        <div class="card">
          <div class="card-title">
            <span>Tvá postava</span>
            <div style="display:flex;gap:6px;">
              <button id="btn-music-lobby" class="btn btn-ghost btn-sm" type="button">${bgm.isMuted() ? "🔇 Hudba" : "🎵 Hudba"}</button>
              <button id="btn-mute-lobby" class="btn btn-ghost btn-sm" type="button">${sfx.isMuted() ? "🔇 Zvuk" : "🔊 Zvuk"}</button>
              ${canFullscreen() ? `<button id="btn-fs-lobby" class="btn btn-ghost btn-sm" type="button" title="Celá obrazovka">${isFullscreen() ? "🗗" : "⛶"}</button>` : ""}
            </div>
          </div>
          <label class="field-label" for="nick-input">Přezdívka</label>
          <input id="nick-input" class="text-input" maxlength="18" placeholder="Zadej jméno..." value="${this.profile.name}" />
          <div class="avatar-grid">${avatarHtml}</div>
        </div>

        <div class="card">
          <button id="btn-create-room" class="btn btn-primary btn-block" type="button">🎮 Vytvořit místnost</button>
          <div class="join-row">
            <input id="join-code-input" class="text-input code-input" maxlength="4" placeholder="KÓD" value="${this.prefillCode}" />
            <button id="btn-join-room" class="btn btn-gold" type="button">Připojit</button>
          </div>
        </div>

        <div class="btn-row">
          <button id="btn-fb-setup" class="btn btn-ghost btn-sm" type="button">⚙️ Nastavení Firebase</button>
          <button id="btn-how-to-play" class="btn btn-ghost btn-sm" type="button">❓ Jak hrát</button>
        </div>

        <p class="hint-line">
          ${isOnline
            ? "Sdílej 4-místný kód nebo odkaz kamarádům — hrajte každý na svém telefonu!"
            : "Bez Firebase můžeš hned hrát s chytrými boty nebo otevřít hru ve více záložkách prohlížeče."}
        </p>
      </div>
    `;

    const nickEl = this.el.querySelector("#nick-input");
    nickEl.addEventListener("input", () => {
      this.profile.name = nickEl.value.trim().slice(0, 18) || "Hráč";
      saveProfile(this.profile);
    });

    this.el.querySelectorAll(".avatar-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playClick();
        this.profile.avatar = btn.dataset.av;
        saveProfile(this.profile);
        this.el.querySelectorAll(".avatar-pill").forEach((b) => b.classList.toggle("selected", b === btn));
      });
    });

    this.el.querySelector("#btn-music-lobby").addEventListener("click", (e) => {
      const m = bgm.toggleMute();
      e.currentTarget.textContent = m ? "🔇 Hudba" : "🎵 Hudba";
    });

    this.el.querySelector("#btn-mute-lobby").addEventListener("click", (e) => {
      const m = sfx.toggleMute();
      e.currentTarget.textContent = m ? "🔇 Zvuk" : "🔊 Zvuk";
    });

    this.el.querySelector("#btn-fs-lobby")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      const on = await toggleFullscreen();
      btn.textContent = on ? "🗗" : "⛶";
    });

    this.el.querySelector("#btn-create-room").addEventListener("click", async () => {
      sfx.playClick();
      this.profile.name = nickEl.value.trim().slice(0, 18) || "Hráč";
      saveProfile(this.profile);
      await this.handlers.onCreateRoom(this.profile);
    });

    this.el.querySelector("#btn-join-room").addEventListener("click", async () => {
      sfx.playClick();
      this.profile.name = nickEl.value.trim().slice(0, 18) || "Hráč";
      saveProfile(this.profile);
      const code = this.el.querySelector("#join-code-input").value.trim().toUpperCase();
      if (code.length !== 4) {
        this.toast("Zadej 4-místný kód místnosti.", "error");
        return;
      }
      await this.handlers.onJoinRoom(code, this.profile);
    });

    this.el.querySelector("#btn-fb-setup").addEventListener("click", () => this.openFirebaseModal());
    this.el.querySelector("#btn-how-to-play").addEventListener("click", () => this.openHelpModal());
  }

  renderWaitingRoom(room, myId, isHost, transportMode) {
    this.room = room;
    this.myId = myId;
    this.isHost = isHost;
    const code = room?.meta?.code || "----";
    const settings = room?.settings || { mode: "board", winCondition: "rounds", targetGoblets: 3, rounds: 10, mimicsEnabled: true, selectedMinigame: "all" };
    const winCond = settings.winCondition || "rounds";
    const players = Object.values(room?.players || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
    const me = room?.players?.[myId];
    const readyCount = players.filter((p) => p.ready).length;
    const allReady = players.length >= 2 && readyCount === players.length;

    const playerRows = players
      .map((p) => {
        const av = getAvatar(p.avatar);
        const badges = [
          p.id === room.meta?.hostId ? `<span class="chip host">HOST</span>` : "",
          p.isBot ? `<span class="chip bot">BOT</span>` : "",
          p.id === myId ? `<span class="chip me">TY</span>` : "",
          p.ready ? `<span class="chip ready">✅ READY</span>` : `<span class="chip wait">⏳ ČEKÁ</span>`,
        ].join("");
        const removeBtn = isHost && p.isBot ? `<button class="btn btn-ghost btn-sm" data-rm-bot="${p.id}" type="button">✕</button>` : "";
        return `
          <div class="player-row">
            <div class="p-av" style="background:transparent;border:none;padding:0;">${renderAvatarPortrait(p.avatar, 36)}</div>
            <div class="p-name">${p.name}</div>
            ${badges}
            ${removeBtn}
          </div>`;
      })
      .join("");

    const mgOptions = [
      `<option value="all" ${settings.selectedMinigame === "all" ? "selected" : ""}>🎲 Všechny náhodně (mix ${MINIGAMES.length} miniher)</option>`,
      ...MINIGAMES.map(
        (m) => {
          const durTag = m.duration >= 120 ? ` (${Math.floor(m.duration / 60)}:${String(m.duration % 60).padStart(2, "0")})` : "";
          return `<option value="${m.id}" ${settings.selectedMinigame === m.id ? "selected" : ""}>${m.icon} ${m.name}${durTag}</option>`;
        }
      ),
    ].join("");

    const goalSelectorHtml = settings.mode === "tournament"
      ? `
          <label class="field-label">Počet kol turnaje</label>
          <div class="seg-group" style="margin-bottom:10px;">
            ${[3, 5, 8, 12].map((n) => `<button class="seg-btn ${Number(settings.rounds) === n ? "active" : ""}" data-rounds="${n}" ${isHost ? "" : "disabled"}>${n}</button>`).join("")}
          </div>
      `
      : `
          <label class="field-label">Podmínka výhry</label>
          <div class="seg-group" style="margin-bottom:8px;">
            <button class="seg-btn ${winCond === "rounds" ? "active" : ""}" data-winc="rounds" ${isHost ? "" : "disabled"}>⏱️ Počet kol</button>
            <button class="seg-btn ${winCond === "goblets" ? "active" : ""}" data-winc="goblets" ${isHost ? "" : "disabled"}>🏆 Cíl pohárů</button>
          </div>
          ${winCond === "goblets"
            ? `<div class="seg-group" style="margin-bottom:8px;">
                ${[2, 3, 5, 7].map((n) => `<button class="seg-btn ${Number(settings.targetGoblets || 3) === n ? "active" : ""}" data-goblets="${n}" ${isHost ? "" : "disabled"}>${n} 🏆</button>`).join("")}
               </div>`
            : `<div class="seg-group" style="margin-bottom:8px;">
                ${[10, 15, 20].map((n) => `<button class="seg-btn ${Number(settings.rounds || 10) === n ? "active" : ""}" data-rounds="${n}" ${isHost ? "" : "disabled"}>${n} kol</button>`).join("")}
               </div>`}
          <button id="btn-toggle-mimics" class="btn ${settings.mimicsEnabled !== false ? "btn-cyan" : "btn-ghost"} btn-sm btn-block" style="margin-bottom:10px;" type="button" ${isHost ? "" : "disabled"}>
            ${settings.mimicsEnabled !== false ? "👹 Falešné Mimic truhly: ZAP" : "👹 Falešné Mimic truhly: VYP"}
          </button>
      `;

    this.el.innerHTML = `
      <div class="lobby-shell">
        <div class="brand-header">
          <div class="brand-badge ${transportMode === "firebase" ? "online" : ""}">
            ${transportMode === "firebase" ? "🟢 Online místnost (Firebase)" : "🟡 Lokální místnost"}
          </div>
          <div class="room-code-box">
            <div>
              <div class="room-code-label">Kód místnosti</div>
              <div class="room-code-val">${code}</div>
            </div>
            <button id="btn-share-room" class="btn btn-cyan btn-sm" type="button">📤 Sdílet odkaz</button>
          </div>
        </div>

        <div class="waiting-grid">
          <div class="card">
            <div class="card-title">
              <span>Hráči (${players.length}/8) • Ready ${readyCount}/${players.length}</span>
              ${isHost && players.length < 8 ? `<button id="btn-add-bot" class="btn btn-gold btn-sm" type="button">+ Přidat bota</button>` : ""}
            </div>
            <div class="player-list">${playerRows}</div>
          </div>

          <div class="card">
            <div class="card-title"><span>Nastavení hry</span></div>
            <label class="field-label">Režim</label>
            <div class="seg-group" style="margin-bottom:10px;">
              <button class="seg-btn ${settings.mode === "board" ? "active" : ""}" data-mode="board" ${isHost ? "" : "disabled"}>🏝️ Mapa + Minihry</button>
              <button class="seg-btn ${settings.mode === "tournament" ? "active" : ""}" data-mode="tournament" ${isHost ? "" : "disabled"}>🏆 Turnaj miniher</button>
            </div>

            ${goalSelectorHtml}

            <label class="field-label" for="mg-select">Výběr minihry</label>
            <select id="mg-select" class="select-input" ${isHost ? "" : "disabled"}>${mgOptions}</select>
          </div>
        </div>

        <div class="waiting-actions">
          <button id="btn-toggle-ready" class="btn ${me?.ready ? "btn-ghost" : "btn-success"} btn-block" type="button">
            ${me?.ready ? "⬜ Zrušit READY" : "✅ JSEM READY!"}
          </button>

          <div class="btn-row">
            <button id="btn-leave-room" class="btn btn-ghost" type="button">← Odejít</button>
            ${isHost
              ? `<button id="btn-start-game" class="btn btn-primary" type="button" ${allReady ? "" : "disabled"}>🚀 SPUSTIT HRU</button>`
              : `<button class="btn btn-ghost" type="button" disabled>Čekám na hostitele...</button>`}
          </div>
        </div>
        ${players.length < 2
          ? `<p class="hint-line">Přidej alespoň 1 bota nebo pozvi kamaráda!</p>`
          : !allReady
          ? `<p class="hint-line">Všichni hráči musí potvrdit READY (${readyCount}/${players.length}).</p>`
          : `<p class="hint-line" style="color:#86efac;">Všichni jsou připraveni! Můžeme začít.</p>`}
      </div>
    `;

    this.el.querySelector("#btn-share-room").addEventListener("click", async () => {
      const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
      try {
        if (navigator.share) {
          await navigator.share({ title: "Řežba Party", text: `Pojď hrát Řežba Party! Kód: ${code}`, url });
        } else {
          await navigator.clipboard.writeText(url);
          this.toast("Odkaz zkopírován do schránky!", "success");
        }
      } catch {
        this.toast(`Kód místnosti: ${code}`);
      }
    });

    this.el.querySelector("#btn-add-bot")?.addEventListener("click", () => {
      sfx.playClick();
      this.handlers.onAddBot();
    });

    this.el.querySelectorAll("[data-rm-bot]").forEach((b) => {
      b.addEventListener("click", () => this.handlers.onRemoveBot(b.dataset.rmBot));
    });

    this.el.querySelectorAll("[data-mode]").forEach((b) => {
      b.addEventListener("click", () => this.handlers.onUpdateSettings({ mode: b.dataset.mode }));
    });
    this.el.querySelectorAll("[data-rounds]").forEach((b) => {
      b.addEventListener("click", () => this.handlers.onUpdateSettings({ rounds: Number(b.dataset.rounds) }));
    });
    this.el.querySelectorAll("[data-goblets]").forEach((b) => {
      b.addEventListener("click", () => this.handlers.onUpdateSettings({ targetGoblets: Number(b.dataset.goblets) }));
    });
    this.el.querySelectorAll("[data-winc]").forEach((b) => {
      b.addEventListener("click", () => this.handlers.onUpdateSettings({ winCondition: b.dataset.winc }));
    });
    this.el.querySelector("#btn-toggle-mimics")?.addEventListener("click", () => {
      sfx.playClick();
      this.handlers.onUpdateSettings({ mimicsEnabled: settings.mimicsEnabled === false });
    });
    this.el.querySelector("#btn-toggle-ready")?.addEventListener("click", () => {
      sfx.playClick();
      this.handlers.onToggleReady();
    });
    this.el.querySelector("#mg-select")?.addEventListener("change", (e) => {
      this.handlers.onUpdateSettings({ selectedMinigame: e.target.value });
    });

    this.el.querySelector("#btn-leave-room").addEventListener("click", () => {
      sfx.playClick();
      this.handlers.onLeaveRoom();
    });

    this.el.querySelector("#btn-start-game")?.addEventListener("click", () => {
      sfx.playGoblet();
      this.handlers.onStartGame();
    });
  }

  openFirebaseModal() {
    const current = getEffectiveFirebaseConfig();
    const initialJson = current ? JSON.stringify(current, null, 2) : `{\n  "apiKey": "",\n  "authDomain": "",\n  "databaseURL": "https://tvuj-projekt-default-rtdb.europe-west1.firebasedatabase.app",\n  "projectId": "",\n  "storageBucket": "",\n  "messagingSenderId": "",\n  "appId": ""\n}`;
    this.modalLayer.classList.remove("hidden");
    this.modalLayer.innerHTML = `
      <div class="modal-card">
        <h3 class="modal-title">🔥 Nastavení Firebase</h3>
        <p style="font-size:12px;color:#cbd5e1;margin:0 0 10px;line-height:1.45;">
          Vlož JSON objekt <code>firebaseConfig</code> z Firebase Console (nutný je <b>apiKey</b>, <b>databaseURL</b> a <b>projectId</b>). Uloží se v tomto prohlížeči.
        </p>
        <textarea id="fb-json" class="textarea-input">${initialJson}</textarea>
        <div class="btn-row" style="margin-top:10px;">
          <button id="fb-copy-snippet" class="btn btn-ghost btn-sm" type="button">📋 Kopírovat JS</button>
          <button id="fb-clear" class="btn btn-ghost btn-sm" type="button">Vypnout (Lokální)</button>
        </div>
        <div class="btn-row" style="margin-top:8px;">
          <button id="fb-cancel" class="btn btn-ghost" type="button">Zavřít</button>
          <button id="fb-save" class="btn btn-success" type="button">Uložit & Zapnout</button>
        </div>
      </div>
    `;

    const close = () => {
      this.modalLayer.classList.add("hidden");
      this.modalLayer.innerHTML = "";
    };
    this.modalLayer.querySelector("#fb-cancel").addEventListener("click", close);
    this.modalLayer.querySelector("#fb-clear").addEventListener("click", () => {
      clearRuntimeFirebaseConfig();
      this.handlers.onFirebaseConfigChanged();
      this.toast("Přepnuto na Lokální režim.", "success");
      close();
    });
    this.modalLayer.querySelector("#fb-copy-snippet").addEventListener("click", async () => {
      try {
        const parsed = JSON.parse(this.modalLayer.querySelector("#fb-json").value);
        await navigator.clipboard.writeText(buildConfigFileSnippet(parsed));
        this.toast("JS kód zkopírován pro src/config/firebase-config.js!", "success");
      } catch {
        this.toast("Neplatný JSON.", "error");
      }
    });
    this.modalLayer.querySelector("#fb-save").addEventListener("click", () => {
      try {
        const parsed = JSON.parse(this.modalLayer.querySelector("#fb-json").value);
        saveRuntimeFirebaseConfig(parsed);
        this.handlers.onFirebaseConfigChanged();
        this.toast("Firebase aktivován! Můžeš hrát online.", "success");
        close();
      } catch (err) {
        this.toast(err.message || "Neplatný JSON.", "error");
      }
    });
  }

  openHelpModal() {
    this.modalLayer.classList.remove("hidden");
    this.modalLayer.innerHTML = `
      <div class="modal-card">
        <h3 class="modal-title">❓ Jak hrát Řežba Party</h3>
        <div style="font-size:13px;color:#e2e8f0;line-height:1.5;display:flex;flex-direction:column;gap:8px;">
          <div><b>🏆 Cíl hry:</b> Nasbírej nejvíce zlatých pohárů! <b>Truhla s pohárem</b> se náhodně spawne na mapě — když k ní dojdeš s alespoň <b>40 klíči 🔑</b>, můžeš ji otevřít a dostaneš pouze <b>1 pohár 🏆</b> (žádné klíče ani HP navíc). Pak se přesune jinam.</div>
          <div><b>🥊 Škodolibé předměty:</b> Každý tah můžeš použít 1 předmět (boxerská rukavice, mina, magnet, portál, bomba, lékárnička, zlatá kostka) a pak hodit kostkou.</div>
          <div><b>💀 Krev, klíče a Hřbitov:</b> Když utrpíš poškození, vypadnou z tebe klíče přímo na políčko — sebrat je může <b>jen jiný hráč</b>, když přes políčko přejde (ty sám své klíče nesebereš). Při 0 HP vypadne polovina klíčů a jdeš na <b>🪦 Hřbitov</b>.</div>
          <div><b>✅ Start hry:</b> Vyber <b>Cíl pohárů (2/3/5/7 🏆)</b> a jakmile všichni hráči (až 8) kliknou <b>READY</b>, hostitel hru odstartuje.</div>
          <div><b>🔄 Pořadí tahů:</b> První kolo určuje úvodní hod kostkou. Každé další kolo na mapě se hraje přesně podle umístění z právě odehrané minihry (1. → poslední).</div>
          <div><b>🗺️ Souostroví Lebek:</b> <b>4 ostrovy a 76 políček</b> — hlavní ostrov se sopkou + <b>3 volitelné okruhy</b> (Pirátský poloostrov kolem hospody, Ostrov pevnosti, Chrámový ostrov kolem pyramidy), <b>středový most pod sopkou</b>, most přes lagunu, <b>3 páry 🚀 děl</b> a samostatný 🪦 Hřbitov!</div>
          <div><b>🎥 Volná kamera na mapě:</b> Tážením prstem/myší posouváš mapu, dvěma prsty / kolečkem přibližuješ a oddaluješ, pravým tlačítkem / <code>↻</code> otáčíš (na PC i <code>WASD</code> / <code>Q</code> / <code>E</code>) a <b>🎯</b> tě vrátí na hráče!</div>
          <div><b>🎮 ${MINIGAMES.length} miniher:</b> Všechny tvé top minihry + 3-minutové strategické maratony. Většina arénových miniher má i vedlejší tlačítko <b>👊 RÁNA</b> (klávesa <code>E</code> / <code>Shift</code>) pro odstrkování a mlácení soupeřů!</div>
          <div><b>📱 Ovládání:</b> Na mobilu palec vlevo = joystick, palec vpravo = šťouch/sprint. Na PC funguje WASD / šipky + mezerník.</div>
        </div>
        <button id="help-close" class="btn btn-gold btn-block" style="margin-top:14px;" type="button">Rozumím!</button>
      </div>
    `;
    this.modalLayer.querySelector("#help-close").addEventListener("click", () => {
      this.modalLayer.classList.add("hidden");
      this.modalLayer.innerHTML = "";
    });
  }
}
