import { CANNON_COST, GOBLET_COST, ITEMS, MAX_HP, getAvatar } from "../config/constants.js";
import { renderAvatarPortrait } from "./avatar-portraits.js";
import { getTile, undirectedTileDist } from "../board/board-map.js";
import { sfx } from "../audio/sfx.js";
import { bgm } from "../audio/bgm.js";
import { canFullscreen, isFullscreen, toggleFullscreen } from "./fullscreen.js";

function hpToneClass(hp) {
  if (hp >= 20) return "hp-good";
  if (hp >= 10) return "hp-mid";
  return "hp-low";
}

export class BoardHUD {
  constructor({ container, modalLayer, onAction, onToggleOverview, onCameraAction, onLeaveMatch, onStartAim, onClearAim }) {
    this.el = container;
    this.modalLayer = modalLayer;
    this.onAction = onAction;
    this.onToggleOverview = onToggleOverview;
    this.onCameraAction = onCameraAction;
    this.onLeaveMatch = onLeaveMatch;
    this.onStartAim = onStartAim;
    this.onClearAim = onClearAim;
    this.overview = false;
    this.freeCam = false;
    this.lbCollapsed = typeof window !== "undefined" && window.innerHeight <= 520;
    this.menuOpen = false;
    this.aimingItem = null;
    this._lastState = null;
    this._lastMyId = null;
    this._lastStateKey = "";
    this._onDocPointerDown = (e) => {
      if (!this.menuOpen) return;
      if (e.target?.closest?.("#board-hud .pp-more-wrap")) return;
      this.menuOpen = false;
      this._lastStateKey = "";
      if (this._lastState) this.render(this._lastState, this._lastMyId);
    };
    document.addEventListener("pointerdown", this._onDocPointerDown);
  }

  setCameraMode({ freeCam, overview }) {
    this.freeCam = Boolean(freeCam);
    this.overview = Boolean(overview);
    this._lastStateKey = "";
  }

  show() {
    this.el.classList.remove("hidden");
  }

  clearAim() {
    if (!this.aimingItem) return;
    this.aimingItem = null;
    this.onClearAim?.();
    this._lastStateKey = "";
    if (this._lastState) this.render(this._lastState, this._lastMyId);
  }

  hide() {
    this.el.classList.add("hidden");
    this.menuOpen = false;
    this.aimingItem = null;
    this.onClearAim?.();
    this._lastStateKey = "";
  }

  render(state, myId) {
    if (!state || !state.players) return;
    this._lastState = state;
    this._lastMyId = myId;
    const active = state.players[state.activePlayerId];
    const isMyTurn = state.activePlayerId === myId && active && !active.isBot;
    const me = state.players[myId];

    if (this.aimingItem && (!isMyTurn || state.phase !== "pre_roll" || (state.itemsUsedThisTurn || 0) >= 1)) {
      this.aimingItem = null;
      this.onClearAim?.();
    }

    const key = JSON.stringify({
      r: state.round,
      t: state.totalRounds,
      wc: state.winCondition,
      tg: state.targetGoblets,
      a: state.activePlayerId,
      ph: state.phase,
      ch: state.chestTileId,
      d: state.diceValue,
      s: state.stepsLeft,
      iu: state.itemsUsedThisTurn,
      ov: this.overview,
      fc: this.freeCam,
      lc: this.lbCollapsed,
      mo: this.menuOpen,
      aim: this.aimingItem || "",
      fb: Boolean(state.fastBots),
      bj: state.bejr ? `${state.bejr.active ? 1 : 0}:${state.bejr.state}:${state.bejr.roll || ""}:${state.bejr.targetId || ""}` : "",
      m: sfx.isMuted(),
      bm: bgm.isMuted(),
      or: state.orderRolls || {},
      ord: state.order,
      dk: Object.entries(state.droppedKeys || {}).map(([k, v]) => `${k}:${v?.amount || 0}`).sort().join(","),
      ps: state.order.map((id) => {
        const p = state.players[id];
        return [id, p.hp, p.keys, p.goblets, p.ko, p.shield, p.beeTurns, Boolean(p.frozen), (p.items || []).join(","), p.tileId];
      }),
    });
    if (key === this._lastStateKey) return;
    this._lastStateKey = key;

    // Pummel Party žebříček (seřazený podle Pohárů -> Klíčů -> HP)
    const rankedIds = [...state.order].sort((a, b) => {
      const pa = state.players[a];
      const pb = state.players[b];
      return (pb.goblets - pa.goblets) || (pb.keys - pa.keys) || (pb.hp - pa.hp);
    });

    const maxPips = state.winCondition === "goblets" ? Math.min(7, state.targetGoblets || 3) : 5;
    const leaderboardHtml = rankedIds
      .map((id, idx) => {
        const p = state.players[id];
        const av = getAvatar(p.avatar);
        const pips = Array.from({ length: maxPips }, (_, k) => `<i class="gp ${k < p.goblets ? "on" : ""}">🏆</i>`).join("");
        const status = `${p.shield ? "🛡️" : ""}${p.beeTurns > 0 ? "🐝" : ""}${p.frozen ? "❄️" : ""}`;
        return `
          <div class="pp-card ${id === state.activePlayerId ? "active" : ""} ${p.ko ? "ko" : ""}" style="--pc:${av.hex}">
            <div class="pp-row-top">
              <span class="pp-name">${p.name}${status ? ` ${status}` : ""}</span>
              <span class="pp-rank">${idx + 1}.</span>
            </div>
            <div class="pp-row-bot">
              <span class="pp-pips">${pips}</span>
              <span class="pp-keys">🔑${p.keys}</span>
              <span class="pp-hp ${hpToneClass(p.hp)}">${p.hp}</span>
            </div>
          </div>`;
      })
      .join("");

    // Turn Order čtverečky vpravo nahoře
    const orderDots = state.order
      .map((id) => {
        const av = getAvatar(state.players[id].avatar);
        return `<span class="to-dot ${id === state.activePlayerId ? "on" : ""}" style="background:${av.hex}" title="${state.players[id].name}"></span>`;
      })
      .join("");

    const turnBadge = state.winCondition === "goblets"
      ? `Kolo ${state.round} • Cíl ${state.targetGoblets} 🏆`
      : `Kolo ${state.round} / ${state.totalRounds}`;

    // Spodní část HUD
    let bottomHtml = "";
    if (state.phase === "order_roll") {
      const rolls = state.orderRolls || {};
      const myRolled = rolls[myId] !== undefined;
      const pills = state.order
        .map((id) => {
          const pl = state.players[id];
          const rv = rolls[id];
          return `<span class="order-roll-pill">${getAvatar(pl.avatar).emoji} ${pl.name}: <b>${rv !== undefined ? rv : "…"}</b></span>`;
        })
        .join("");
      bottomHtml = `
        <div class="order-roll-box">
          <div class="turn-banner-chip">🎲 Úvodní hod o pořadí tahů!</div>
          <div class="order-roll-list">${pills}</div>
          ${!myRolled
            ? `<button id="btn-order-roll" class="btn btn-gold btn-block" type="button">🎲 HODIT O POŘADÍ</button>`
            : `<div class="hint-line">Čekám na ostatní hráče...</div>`}
        </div>
      `;
    } else if (isMyTurn && state.phase === "pre_roll" && this.aimingItem) {
      const aimDef = ITEMS[this.aimingItem];
      bottomHtml = `
        <div class="turn-banner-chip magnet-aim-chip">${aimDef?.icon || "🧲"} Zvol směr magnetu na mapě (dosah ${aimDef?.maxRange || 2} pol. • 35 % klíčů)</div>
        <div class="board-actions" style="max-width:220px;">
          <button id="btn-aim-cancel" class="btn btn-ghost" type="button">✕ Zrušit</button>
        </div>
      `;
    } else if (isMyTurn && state.phase === "pre_roll") {
      // Spodní hotbar inventáře ve stylu Pummel Party!
      const counts = new Map();
      for (const itemId of me?.items || []) counts.set(itemId, (counts.get(itemId) || 0) + 1);
      const canUse = (state.itemsUsedThisTurn || 0) < 1;
      const hotbarSlots = Array.from(counts.entries())
        .map(([itemId, cnt]) => {
          const def = ITEMS[itemId];
          if (!def) return "";
          return `
            <button class="hotbar-slot" data-hot-item="${itemId}" type="button" ${canUse ? "" : "disabled"} title="${def.name}: ${def.desc}">
              <span class="hb-ico">${def.icon}</span>
              ${cnt > 1 ? `<span class="hb-cnt">${cnt}</span>` : ""}
            </button>`;
        })
        .join("");

      bottomHtml = `
        ${hotbarSlots ? `<div class="item-hotbar">${hotbarSlots}</div>` : ""}
        <div class="board-actions">
          <button id="btn-board-items" class="btn btn-cyan" type="button" ${canUse && (me?.items?.length || 0) > 0 ? "" : "disabled"} style="flex:0.62;">🎒 (${me?.items?.length || 0})</button>
          <button id="btn-board-roll" class="btn btn-gold" type="button">🎲 HODIT KOSTKOU</button>
        </div>
      `;
    } else if (isMyTurn && state.phase === "reaper_choice") {
      bottomHtml = `
        <div class="reaper-dialog">
          <div class="reaper-head">
            <div class="reaper-portrait">💀</div>
            <div>
              <div class="reaper-name">Smrtka</div>
              <div class="reaper-text">Toto políčko je nyní tvé! Co mám krást vetřelcům?</div>
            </div>
          </div>
          <div class="board-actions">
            <button id="btn-reaper-blood" class="btn btn-primary" type="button">🩸 Krev (-6 HP)</button>
            <button id="btn-reaper-keys" class="btn btn-gold" type="button">🔑 Klíče (-6 🔑)</button>
          </div>
        </div>
      `;
    } else if (isMyTurn && state.phase === "branch_choice") {
      bottomHtml = `<div class="turn-banner-chip">🧭 Křižovatka! Zvol šipku na mapě • zbývá ${state.stepsLeft} kroků</div>`;
    } else if (isMyTurn && state.phase === "chest_prompt") {
      bottomHtml = `
        <div class="chest-dialog">
          <div class="reaper-head">
            <div class="chest-portrait">🏆</div>
            <div>
              <div class="reaper-name" style="color:#fde047;">Truhla s pohárem!</div>
              <div class="reaper-text">Máš ${me.keys} 🔑 • Cena ${GOBLET_COST} 🔑${state.stepsLeft > 0 ? ` • Zbývá ${state.stepsLeft} kroků` : ""}</div>
            </div>
          </div>
          <div class="board-actions">
            <button id="btn-chest-skip" class="btn btn-ghost" type="button">Přeskočit</button>
            <button id="btn-chest-buy" class="btn btn-gold" type="button">🏆 Koupit pohár (-${GOBLET_COST} 🔑)</button>
          </div>
        </div>
      `;
    } else if (state.phase === "chest_locked") {
      bottomHtml = `<div class="turn-banner-chip">🔒 Truhla s pohárem — potřebuješ ${GOBLET_COST} 🔑 (máš ${active?.keys ?? 0} 🔑)</div>`;
    } else if (state.phase === "chest_reveal") {
      bottomHtml = `<div class="turn-banner-chip">🏆 Truhla s pohárem na nové pozici!</div>`;
    } else if (isMyTurn && state.phase === "cannon_prompt") {
      bottomHtml = `
        <div class="turn-banner-chip">🚀 Pirátské dělo — přelet na druhou stranu ostrova?</div>
        <div class="board-actions">
          <button id="btn-cannon-skip" class="btn btn-ghost" type="button">Zůstat</button>
          <button id="btn-cannon-fire" class="btn btn-cyan" type="button">🚀 Vystřelit (-${CANNON_COST} 🔑)</button>
        </div>
      `;
    } else if (state.phase === "moving" && state.diceValue) {
      bottomHtml = `<div class="dice-readout">${state.stepsLeft}</div>`;
    } else if (state.phase === "bejr_spawn") {
      bottomHtml = `<div class="turn-banner-chip bejr-chip">👹 Bejr dorazil na ostrov!</div>`;
    } else if (state.phase === "bejr_turn") {
      const targetName = state.bejr?.targetId ? (state.players[state.bejr.targetId]?.name || "?") : "?";
      bottomHtml = `<div class="turn-banner-chip bejr-chip">👹 Tah: Bejr • Cíl: ${targetName}</div>`;
    } else if (active) {
      bottomHtml = `<div class="turn-banner-chip">${active.isBot ? "🤖" : "⏳"} Hraje: ${active.name}</div>`;
    }

    const prevLbScroll = this.el.querySelector(".pp-leaderboard")?.scrollTop || 0;
    const prevOrderScroll = this.el.querySelector(".order-roll-list")?.scrollTop || 0;

    const lbToggleText = this.lbCollapsed && me
      ? `${me.name} • 🏆${me.goblets} • 🔑${me.keys} • ${me.hp} HP | 👥${state.order.length} ▼`
      : `👥 Hráči (${state.order.length}) • Skrýt ▲`;

    this.el.innerHTML = `
      <div class="pp-hud-top">
        <div class="pp-lb-wrap">
          <button id="btn-lb-toggle" class="pp-lb-toggle ${this.lbCollapsed ? "collapsed" : ""}" type="button" title="Skrýt / zobrazit seznam hráčů">${lbToggleText}</button>
          ${this.lbCollapsed ? "" : `<div class="pp-leaderboard">${leaderboardHtml}</div>`}
        </div>
        <div class="pp-top-right">
          <div class="hud-pill pp-turn-pill">${turnBadge}</div>
          <div class="pp-order-strip" title="Pořadí tahů">${orderDots}</div>
          <div class="pp-icon-row">
            <button id="btn-board-map" class="hud-icon-btn" type="button" title="Přehled mapy">${this.overview ? "🔎" : "🗺️"}</button>
            ${canFullscreen() ? `<button id="btn-board-fs" class="hud-icon-btn" type="button" title="Celá obrazovka">${isFullscreen() ? "🗗" : "⛶"}</button>` : ""}
            <div class="pp-more-wrap">
              <button id="btn-board-more" class="hud-icon-btn pp-more-btn ${this.menuOpen ? "open" : ""}" type="button" title="Další možnosti" aria-expanded="${this.menuOpen ? "true" : "false"}">⋮</button>
              ${this.menuOpen ? `
                <div class="pp-more-menu" role="menu">
                  <button id="btn-board-speed" class="pp-more-item ${state.fastBots ? "is-on" : ""}" type="button" role="menuitem">
                    <span class="pm-ico">⚡</span>
                    <span class="pm-lbl">Rychlost botů</span>
                    <span class="pm-val">${state.fastBots ? "2×" : "1×"}</span>
                  </button>
                  <button id="btn-board-music" class="pp-more-item ${bgm.isMuted() ? "is-off" : "is-on"}" type="button" role="menuitem">
                    <span class="pm-ico">${bgm.isMuted() ? "🔇" : "🎵"}</span>
                    <span class="pm-lbl">Hudba</span>
                    <span class="pm-val">${bgm.isMuted() ? "VYP" : "ZAP"}</span>
                  </button>
                  <button id="btn-board-mute" class="pp-more-item ${sfx.isMuted() ? "is-off" : "is-on"}" type="button" role="menuitem">
                    <span class="pm-ico">${sfx.isMuted() ? "🔇" : "🔊"}</span>
                    <span class="pm-lbl">Zvuky</span>
                    <span class="pm-val">${sfx.isMuted() ? "VYP" : "ZAP"}</span>
                  </button>
                  <div class="pp-more-sep"></div>
                  <button id="btn-board-exit" class="pp-more-item danger" type="button" role="menuitem">
                    <span class="pm-ico">🏠</span>
                    <span class="pm-lbl">Do menu</span>
                  </button>
                </div>
              ` : ""}
            </div>
          </div>
          <div class="pp-cam-bar" title="Ovládání kamery (táhni mapu prstem/myší)">
            <button id="btn-cam-in" class="hud-icon-btn cam-btn" type="button" title="Přiblížit">＋</button>
            <button id="btn-cam-out" class="hud-icon-btn cam-btn" type="button" title="Oddálit">－</button>
            <button id="btn-cam-rot" class="hud-icon-btn cam-btn" type="button" title="Otočit kameru">↻</button>
            ${(this.freeCam || this.overview) ? `<button id="btn-cam-reset" class="hud-icon-btn cam-btn cam-reset" type="button" title="Zpět na hráče">🎯</button>` : ""}
          </div>
        </div>
      </div>
      <div class="hud-bottom">${bottomHtml}</div>
    `;

    const lbEl = this.el.querySelector(".pp-leaderboard");
    if (lbEl && prevLbScroll > 0) lbEl.scrollTop = prevLbScroll;
    const orEl = this.el.querySelector(".order-roll-list");
    if (orEl && prevOrderScroll > 0) orEl.scrollTop = prevOrderScroll;

    this.el.querySelector("#btn-lb-toggle")?.addEventListener("click", () => {
      sfx.playClick();
      this.lbCollapsed = !this.lbCollapsed;
      this._lastStateKey = "";
      this.render(state, myId);
    });
    this.el.querySelector("#btn-board-more")?.addEventListener("click", (e) => {
      e.stopPropagation();
      sfx.playClick();
      this.menuOpen = !this.menuOpen;
      this._lastStateKey = "";
      this.render(state, myId);
    });
    this.el.querySelector("#btn-board-music")?.addEventListener("click", () => {
      bgm.toggleMute();
      this._lastStateKey = "";
      this.render(state, myId);
    });
    this.el.querySelector("#btn-board-mute")?.addEventListener("click", () => {
      sfx.toggleMute();
      this._lastStateKey = "";
      this.render(state, myId);
    });
    this.el.querySelector("#btn-board-fs")?.addEventListener("click", async () => {
      await toggleFullscreen();
      this._lastStateKey = "";
      this.render(state, myId);
    });
    this.el.querySelector("#btn-board-speed")?.addEventListener("click", () => {
      sfx.playClick();
      this.onAction({ type: "toggle_fast_bots" });
    });
    this.el.querySelector("#btn-board-exit")?.addEventListener("click", () => {
      sfx.playClick();
      this.menuOpen = false;
      this._lastStateKey = "";
      this.render(state, myId);
      this.onLeaveMatch?.();
    });
    this.el.querySelector("#btn-board-map")?.addEventListener("click", () => {
      sfx.playClick();
      this.overview = !this.overview;
      this.onToggleOverview?.(this.overview);
      this._lastStateKey = "";
      this.render(state, myId);
    });
    this.el.querySelector("#btn-cam-in")?.addEventListener("click", () => {
      sfx.playClick();
      this.onCameraAction?.("zoom_in");
    });
    this.el.querySelector("#btn-cam-out")?.addEventListener("click", () => {
      sfx.playClick();
      this.onCameraAction?.("zoom_out");
    });
    this.el.querySelector("#btn-cam-rot")?.addEventListener("click", () => {
      sfx.playClick();
      this.onCameraAction?.("rotate");
    });
    this.el.querySelector("#btn-cam-reset")?.addEventListener("click", () => {
      sfx.playClick();
      this.onCameraAction?.("reset");
    });
    this.el.querySelector("#btn-order-roll")?.addEventListener("click", () => {
      sfx.playDiceTick();
      this.onAction({ type: "roll_order" });
    });
    this.el.querySelector("#btn-board-roll")?.addEventListener("click", () => {
      sfx.playDiceTick();
      this.onAction({ type: "roll" });
    });
    this.el.querySelector("#btn-board-items")?.addEventListener("click", () => {
      sfx.playClick();
      this._openItemsModal(state, myId);
    });
    this.el.querySelectorAll("[data-hot-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playClick();
        this._triggerItemFlow(state, myId, btn.dataset.hotItem);
      });
    });
    this.el.querySelector("#btn-reaper-blood")?.addEventListener("click", () => {
      sfx.playHit();
      this.onAction({ type: "reaper_decision", mode: "blood" });
    });
    this.el.querySelector("#btn-reaper-keys")?.addEventListener("click", () => {
      sfx.playCoin();
      this.onAction({ type: "reaper_decision", mode: "keys" });
    });
    this.el.querySelector("#btn-chest-buy")?.addEventListener("click", () => {
      sfx.playGoblet();
      this.onAction({ type: "chest_decision", buy: true });
    });
    this.el.querySelector("#btn-chest-skip")?.addEventListener("click", () => {
      sfx.playClick();
      this.onAction({ type: "chest_decision", buy: false });
    });
    this.el.querySelector("#btn-cannon-fire")?.addEventListener("click", () => {
      sfx.playExplosion();
      this.onAction({ type: "cannon_decision", use: true });
    });
    this.el.querySelector("#btn-aim-cancel")?.addEventListener("click", () => {
      sfx.playClick();
      this.clearAim();
    });
    this.el.querySelector("#btn-cannon-skip")?.addEventListener("click", () => {
      sfx.playClick();
      this.onAction({ type: "cannon_decision", use: false });
    });
  }

  _triggerItemFlow(state, myId, itemId) {
    const def = ITEMS[itemId];
    if (!def) return;
    if (def.needsTarget) {
      this._openTargetModal(state, myId, itemId);
    } else if (def.needsDirection) {
      this.modalLayer.classList.add("hidden");
      this.modalLayer.innerHTML = "";
      this.aimingItem = itemId;
      this.onStartAim?.({
        itemId,
        playerId: myId,
        tileId: state.players[myId]?.tileId,
        range: def.maxRange || 2,
        state,
      });
      this._lastStateKey = "";
      this.render(state, myId);
    } else if (def.needsDiceChoice) {
      this._openDiceChoiceModal(itemId);
    } else {
      this.modalLayer.classList.add("hidden");
      this.modalLayer.innerHTML = "";
      this.onAction({ type: "use_item", itemId });
    }
  }

  _openDiceChoiceModal(itemId) {
    this.modalLayer.classList.remove("hidden");
    const btns = [1, 2, 3, 4, 5, 6, 7, 8]
      .map((n) => `<button class="btn btn-gold" data-dice="${n}" type="button" style="font-size:20px;">${n}</button>`)
      .join("");
    this.modalLayer.innerHTML = `
      <div class="modal-card">
        <h3 class="modal-title">🎯 Speciální kostka — vyber číslo</h3>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0;">${btns}</div>
        <button id="dc-cancel" class="btn btn-ghost btn-block" type="button">Zrušit</button>
      </div>
    `;
    const close = () => { this.modalLayer.classList.add("hidden"); this.modalLayer.innerHTML = ""; };
    this.modalLayer.querySelector("#dc-cancel").addEventListener("click", close);
    this.modalLayer.querySelectorAll("[data-dice]").forEach((b) => {
      b.addEventListener("click", () => {
        sfx.playDiceTick();
        const diceChoice = Number(b.dataset.dice);
        close();
        this.onAction({ type: "use_item", itemId, diceChoice });
      });
    });
  }

  _openItemsModal(state, myId) {
    const me = state.players[myId];
    const items = me?.items || [];
    if (!me || items.length === 0) return;

    const listHtml = items
      .map((itemId, idx) => {
        const def = ITEMS[itemId];
        if (!def) return "";
        return `
          <button class="item-btn" data-idx="${idx}" data-item="${itemId}" type="button">
            <span class="i-ico">${def.icon}</span>
            <div>
              <div class="i-name">${def.name}</div>
              <div class="i-desc">${def.desc}</div>
            </div>
          </button>`;
      })
      .join("");

    this.modalLayer.classList.remove("hidden");
    this.modalLayer.innerHTML = `
      <div class="modal-card">
        <h3 class="modal-title">🎒 Tvé předměty (${items.length}/6)</h3>
        <div class="item-grid">${listHtml}</div>
        <button id="item-cancel" class="btn btn-ghost btn-block" type="button">Zavřít</button>
      </div>
    `;

    const close = () => { this.modalLayer.classList.add("hidden"); this.modalLayer.innerHTML = ""; };
    this.modalLayer.querySelector("#item-cancel").addEventListener("click", close);
    this.modalLayer.querySelectorAll(".item-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._triggerItemFlow(state, myId, btn.dataset.item);
      });
    });
  }

  _openTargetModal(state, myId, itemId) {
    const def = ITEMS[itemId];
    const me = state.players[myId];
    const rivals = state.order.map((id) => state.players[id]).filter((p) => p && p.id !== myId && !p.ko);
    if (rivals.length === 0 || !me) {
      this.modalLayer.classList.add("hidden");
      return;
    }

    let rangeLabel = def.maxRange
      ? `📍 Dosah: max. ${def.maxRange} políčka`
      : `🌍 Dosah: Celá mapa`;
    if (def.splashRadius > 0) rangeLabel += ` • 💥 Plošně (+${def.splashRadius} pol.)`;
    else if (def.splashRadius === 0) rangeLabel += ` • 🎯 Jen 1 cíl`;

    const rows = rivals
      .map((p) => {
        const av = getAvatar(p.avatar);
        const dist = undirectedTileDist(me.tileId, p.tileId);
        const inRange = !def.maxRange || dist <= def.maxRange;
        const extra = (inRange && def.splashRadius > 0)
          ? rivals.filter((o) => o.id !== p.id && undirectedTileDist(p.tileId, o.tileId) <= def.splashRadius).length
          : 0;
        const extraBadge = extra > 0 ? ` <span style="font-size:11px;color:#fb923c;font-weight:900;">+${extra} další poblíž!</span>` : "";
        return `
          <button class="item-btn" data-target="${p.id}" type="button" ${inRange ? "" : "disabled"} style="${inRange ? "" : "opacity:0.45;cursor:not-allowed;"}">
            ${renderAvatarPortrait(p.avatar, 34)}
            <div style="flex:1;">
              <div class="i-name">${p.name} <span style="font-size:11px;color:${inRange ? "#86efac" : "#fca5a5"};">(${dist} pol.)</span>${extraBadge}</div>
              <div class="i-desc">${inRange ? `❤️ ${p.hp} HP • 🔑 ${p.keys} • 🏆 ${p.goblets}` : `Mimo dosah — max. ${def.maxRange} pol.`}</div>
            </div>
          </button>`;
      })
      .join("");

    this.modalLayer.classList.remove("hidden");
    this.modalLayer.innerHTML = `
      <div class="modal-card">
        <h3 class="modal-title">${def.icon} ${def.name}</h3>
        <div style="font-size:12px;font-weight:900;color:${def.maxRange ? "#fde047" : "#67e8f9"};margin-bottom:8px;">${rangeLabel}</div>
        <div class="item-grid">${rows}</div>
        <button id="tgt-cancel" class="btn btn-ghost btn-block" type="button">Zpět</button>
      </div>
    `;

    const close = () => { this.modalLayer.classList.add("hidden"); this.modalLayer.innerHTML = ""; };
    this.modalLayer.querySelector("#tgt-cancel").addEventListener("click", close);
    this.modalLayer.querySelectorAll("[data-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playClick();
        const targetId = btn.dataset.target;
        close();
        this.onAction({ type: "use_item", itemId, targetId });
      });
    });
  }
}
