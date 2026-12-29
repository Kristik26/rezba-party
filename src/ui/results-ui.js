import { ITEMS, MINIGAMES, getAvatar } from "../config/constants.js";
import { renderAvatarPortrait } from "./avatar-portraits.js";
import { sfx } from "../audio/sfx.js";

const MEDALS = ["🥇", "🥈", "🥉"];

export class ResultsUI {
  constructor({ container, onContinue, onPlayAgain, onBackToLobby }) {
    this.el = container;
    this.onContinue = onContinue;
    this.onPlayAgain = onPlayAgain;
    this.onBackToLobby = onBackToLobby;
  }

  hide() {
    this.el.classList.add("hidden");
    this.el.innerHTML = "";
  }

  showMinigameResults(state, isHost) {
    const mg = MINIGAMES.find((m) => m.id === state.currentMinigameId) || MINIGAMES[0];
    const rows = state.lastMinigameResults || [];
    const listHtml = rows
      .map((r, i) => {
        const av = getAvatar(r.avatar);
        const rank = r.rank || (i + 1);
        const itemBadge = r.bonusItem && ITEMS[r.bonusItem]
          ? ` + <span title="${ITEMS[r.bonusItem].name}">${ITEMS[r.bonusItem].icon}</span>`
          : "";
        return `
          <div class="standing-row ${rank === 1 ? "rank-1" : ""}">
            <div class="standing-rank">${MEDALS[rank - 1] || `${rank}.`}</div>
            ${renderAvatarPortrait(r.avatar, 36)}
            <div class="standing-info">
              <div class="standing-name">${r.name}</div>
              <div class="standing-meta">${r.label || ""}</div>
            </div>
            <div class="standing-reward">+${r.reward} 🔑${itemBadge}</div>
          </div>`;
      })
      .join("");

    const isTourney = state.mode === "tournament";
    const byRounds = isTourney || state.winCondition === "rounds";
    const isLast = byRounds
      ? state.round >= state.totalRounds
      : Object.values(state.players || {}).some((p) => p.goblets >= (state.targetGoblets || 3));
    const subText = byRounds
      ? `Výsledky ${state.round}. kola z ${state.totalRounds}`
      : `Výsledky ${state.round}. kola • Cíl: ${state.targetGoblets || 3} 🏆`;
    this.el.classList.remove("hidden");
    this.el.innerHTML = `
      <div class="results-card">
        <h2 class="results-title">${mg.icon} ${mg.name}</h2>
        <p class="results-sub">${subText}</p>
        <div class="results-scroll-body">
          <div class="standing-list">${listHtml}</div>
          ${!isTourney && !isLast ? `<div class="results-order-note">🔄 Další kolo na mapě se hraje v tomto pořadí (1. → ${rows.length}.)</div>` : ""}
        </div>
        <div class="btn-row">
          <button id="btn-mg-lobby" class="btn btn-ghost" type="button" style="flex:0.42;">🏠 Menu</button>
          ${isHost
            ? `<button id="btn-mg-continue" class="btn btn-gold" type="button" style="flex:1;">${isLast ? "🏆 Konečné výsledky!" : "▶️ Pokračovat"}</button>`
            : `<button class="btn btn-ghost" type="button" style="flex:1;" disabled>Čekám na hostitele...</button>`}
        </div>
      </div>
    `;
    this.el.querySelector("#btn-mg-lobby")?.addEventListener("click", () => {
      sfx.playClick();
      this.onBackToLobby?.();
    });
    this.el.querySelector("#btn-mg-continue")?.addEventListener("click", () => {
      sfx.playClick();
      this.onContinue();
    });
  }

  showGameOver(state, isHost) {
    sfx.playVictory();
    const sorted = Object.values(state.players).sort((a, b) => {
      if (state.mode === "tournament") {
        return (b.stats.mgWins - a.stats.mgWins) || (b.keys - a.keys);
      }
      return (b.goblets - a.goblets) || (b.keys - a.keys) || (b.hp - a.hp);
    });

    const rowsHtml = sorted
      .map((p, i) => {
        const av = getAvatar(p.avatar);
        return `
          <div class="standing-row ${i === 0 ? "rank-1" : ""}">
            <div class="standing-rank">${MEDALS[i] || `${i + 1}.`}</div>
            ${renderAvatarPortrait(p.avatar, 38)}
            <div class="standing-info">
              <div class="standing-name">${p.name}</div>
              <div class="standing-meta">Výher miniher: ${p.stats.mgWins} • DMG: ${p.stats.dmgDealt}</div>
            </div>
            <div class="standing-reward">${state.mode === "tournament" ? `🔑 ${p.keys}` : `🏆 ${p.goblets} • 🔑 ${p.keys}`}</div>
          </div>`;
      })
      .join("");

    const awardsHtml = (state.bonusAwards || [])
      .map(
        (a) => `
        <div class="award-item">
          <div><b>${a.icon} ${a.title}</b><div style="color:#cbd5e1;font-size:11px;">${a.desc}</div></div>
          <div style="font-weight:900;color:#fde047;">+1 🏆 ${a.winner}</div>
        </div>`
      )
      .join("");

    this.el.classList.remove("hidden");
    this.el.innerHTML = `
      <div class="results-card">
        <h2 class="results-title">🏆 ${sorted[0]?.name || "Vítěz"} VÍTĚZÍ!</h2>
        <p class="results-sub">${state.mode === "tournament" ? "Konečné pořadí turnaje" : "Konečné pořadí na Ostrově Lebek"}</p>
        <div class="results-scroll-body">
          ${awardsHtml ? `<div class="award-chips">${awardsHtml}</div>` : ""}
          <div class="standing-list">${rowsHtml}</div>
        </div>
        <div class="btn-row">
          <button id="btn-back-lobby" class="btn btn-ghost" type="button">Do menu</button>
          ${isHost ? `<button id="btn-play-again" class="btn btn-primary" type="button">🔁 Hrát znovu</button>` : ""}
        </div>
      </div>
    `;
    this.el.querySelector("#btn-back-lobby")?.addEventListener("click", () => {
      sfx.playClick();
      this.onBackToLobby();
    });
    this.el.querySelector("#btn-play-again")?.addEventListener("click", () => {
      sfx.playGoblet();
      this.onPlayAgain();
    });
  }
}
