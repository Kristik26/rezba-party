import {
  CANNON_COST,
  GOBLET_COST,
  ITEMS,
  ITEM_IDS,
  ITEM_TIERS,
  MAX_HP,
  MAX_INVENTORY,
  MINIGAMES,
  MINIGAME_REWARDS,
  START_HP,
  START_KEYS,
  clamp,
  getAvatar,
  uid,
} from "../config/constants.js";
import {
  BOARD_TILES,
  CHEST_SPOTS,
  GRAVEYARD_TILE_ID,
  findTileBefore,
  getDirectionalTiles,
  getMagnetDirections,
  getTile,
  shortestDistTo,
  undirectedTileDist,
} from "./board-map.js";
import { BEJR_CONFIG, findBejrPath, getTerrainHeight, pickBejrSpawn, trimPathForBejrTurn } from "./bejr-nav.js";
import { bejrVoice, getBejrClipDurationMs } from "../audio/bejr-voice.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Host-authoritative stavový automat deskové hry ve stylu Pummel Party.
 * Zahrnuje:
 * - Úvodní hod kostkou o pořadí hráčů (order_roll)
 * - Podmínka výhry: počet kol (10/15/20) nebo počet pohárů (2/3/5/7)
 * - Falešné Mimic truhly
 * - Smrtka (Reaper) zabíraná políčka (krade Krev nebo Klíče)
 * - Všech 15 předmětů (včetně brokovnice, rakety, včelího úlu, štítu, lilku, speciální/trojité kostky, teleportu)
 * - Bonusový předmět pro vítěze minihry
 */
export class BoardController {
  constructor({ transport, onStateChange, onStartMinigame, onBanner, onGameOver }) {
    this.transport = transport;
    this.onStateChange = onStateChange;
    this.onStartMinigame = onStartMinigame;
    this.onBanner = onBanner;
    this.onGameOver = onGameOver;
    this.state = null;
    this.busy = false;
    this._runToken = 0;
    this._skippedChestTile = null;
    this._postTileChest = false;
    this._chestHandledOnTile = null;
  }

  initMatch(playersMap, settings) {
    this._runToken += 1;
    const token = this._runToken;
    const order = Object.keys(playersMap).sort((a, b) => (playersMap[a].joinedAt || 0) - (playersMap[b].joinedAt || 0));
    const players = {};
    for (const id of order) {
      const src = playersMap[id];
      players[id] = {
        id,
        name: src.name,
        avatar: src.avatar,
        isBot: Boolean(src.isBot),
        hp: START_HP,
        keys: START_KEYS,
        goblets: 0,
        tileId: 0,
        items: [], // Všichni začínají bez předmětů — náhodně se získávají z políček nebo výhrou v minihře
        ko: false,
        shield: false,
        beeTurns: 0,
        frozen: false,
        stats: {
          dmgDealt: 0,
          dmgTaken: 0,
          mgWins: 0,
        },
      };
    }

    const mode = settings.mode || "board";
    const winCondition = mode === "tournament" ? "rounds" : (settings.winCondition || "rounds");
    const totalRounds = Number(settings.rounds) || 10;
    const targetGoblets = Number(settings.targetGoblets) || 3;
    const mimicsEnabled = mode === "board" && settings.mimicsEnabled !== false;
    const chestPool = CHEST_SPOTS.filter((id) => shortestDistTo(0, id) >= 4);
    const initialPool = chestPool.length > 0 ? chestPool : CHEST_SPOTS;
    const chestTileId = initialPool[Math.floor(Math.random() * initialPool.length)] ?? CHEST_SPOTS[0];
    const mimicTileId = mimicsEnabled ? this._pickNewChestTile(chestTileId) : null;
    const maxSpawnR = winCondition === "rounds"
      ? Math.min(BEJR_CONFIG.maxSpawnRound, Math.max(BEJR_CONFIG.minSpawnRound, totalRounds - 1))
      : BEJR_CONFIG.maxSpawnRound;
    const bejrSpawnRound = mode === "board"
      ? BEJR_CONFIG.minSpawnRound + Math.floor(Math.random() * (maxSpawnR - BEJR_CONFIG.minSpawnRound + 1))
      : null;

    this.state = {
      screen: mode === "tournament" ? "minigame" : "board",
      mode,
      winCondition,
      round: 1,
      totalRounds,
      targetGoblets,
      mimicsEnabled,
      fastBots: false,
      selectedMinigame: settings.selectedMinigame || "all",
      order,
      orderRolls: {},
      turnIdx: 0,
      activePlayerId: order[0],
      phase: mode === "board" ? "order_roll" : "minigame",
      itemsUsedThisTurn: 0,
      diceValue: null,
      stepsLeft: 0,
      chestTileId,
      mimicTileId,
      mines: {}, // tileId -> ownerId
      bananas: {}, // tileId -> ownerId
      droppedKeys: {}, // tileId -> { amount, ownerId, colorHex, colorNum }
      reapers: {}, // tileId -> { ownerId, mode: "blood"|"keys" }
      bejr: mode === "board" ? {
        active: false,
        spawnRound: bejrSpawnRound,
        x: 0,
        y: 0.16,
        z: 0,
        yaw: 0,
        state: "idle",
        roll: null,
        targetId: null,
        path: null,
        moveDur: 0,
        moveId: null,
        spawnAnnounced: false,
      } : null,
      players,
      banner: null,
      lastFx: null,
      usedMinigames: [],
      currentMinigameId: null,
      lastMinigameResults: null,
      bonusAwards: null,
    };

    this._commit();
    if (mode === "tournament") {
      this._triggerNextMinigame();
    } else {
      this._setBanner("🎲 Hod o pořadí tahů!", "Všichni hodí kostkou — nejvyšší začíná!");
      this._commit();
      this._autoRollBotsForOrder(token);
    }
  }

  stop() {
    this._runToken += 1;
    this.busy = false;
    this._skippedChestTile = null;
    this._postTileChest = false;
    this._chestHandledOnTile = null;
  }

  _commit() {
    if (!this.state) return;
    this.transport.setGameState(this.state);
    this.onStateChange?.(this.state);
  }

  _fx(fx) {
    this.state.lastFx = { ...fx, id: uid("fx") };
  }

  _setBanner(title, sub = "", tone = "normal", ms = 1900) {
    this.state.banner = { title, sub, tone, id: uid("bn") };
    this.onBanner?.(title, sub, tone, ms);
  }

  async _autoRollBotsForOrder(token) {
    await sleep(650);
    if (token !== this._runToken || this.state?.phase !== "order_roll") return;
    for (const id of this.state.order) {
      const p = this.state.players[id];
      if (p?.isBot && this.state.orderRolls[id] === undefined) {
        this._recordOrderRoll(id);
        await sleep(220);
        if (token !== this._runToken || this.state?.phase !== "order_roll") return;
      }
    }
  }

  _recordOrderRoll(playerId) {
    if (!this.state || this.state.phase !== "order_roll") return;
    if (this.state.orderRolls[playerId] !== undefined) return;
    const val = 1 + Math.floor(Math.random() * 8);
    this.state.orderRolls[playerId] = val;
    this._fx({ type: "dice", playerId });
    this._fx({ type: "popup", playerId, text: `🎲 ${val}`, color: "#fde047" });
    this._commit();

    const allDone = this.state.order.every((id) => this.state.orderRolls[id] !== undefined);
    if (allDone) {
      const token = this._runToken;
      (async () => {
        await sleep(850);
        if (token !== this._runToken || this.state?.phase !== "order_roll") return;
        this.state.order = [...this.state.order].sort((a, b) => {
          const diff = (this.state.orderRolls[b] || 0) - (this.state.orderRolls[a] || 0);
          return diff !== 0 ? diff : Math.random() - 0.5;
        });
        this.state.turnIdx = 0;
        this.state.activePlayerId = this.state.order[0];
        const summary = this.state.order.map((id, idx) => `${idx + 1}. ${this.state.players[id].name}`).slice(0, 4).join(" • ");
        this._setBanner("🎲 Pořadí tahů určeno!", summary, "success", 2200);
        this._commit();
        await sleep(1700);
        if (token !== this._runToken) return;
        this.state.phase = "chest_reveal";
        this._fx({ type: "chest_focus", tileId: this.state.chestTileId, isInitial: true });
        this._setBanner("🏆 TRUHLA S POHÁREM!", "Tady čeká první pohár (40 🔑)!", "success", 2300);
        this._commit();
        await sleep(2300);
        if (token !== this._runToken) return;
        this._announceTurn();
      })();
    }
  }

  _announceTurn() {
    const p = this.state.players[this.state.activePlayerId];
    if (!p) return;
    const token = this._runToken;

    if (p.ko) {
      p.ko = false;
      p.hp = START_HP;
      p.tileId = GRAVEYARD_TILE_ID;
      p.beeTurns = 0;
      p.frozen = false;
      this._setBanner(`🪦 ${p.name} vstává z Hřbitova!`, "Pokračuje přímo ze Hřbitova s plnými HP.", "success", 2200);
      this._fx({ type: "heal", playerId: p.id });
    } else if (p.beeTurns > 0) {
      p.beeTurns -= 1;
      this._setBanner(`🐝 Včelí úl štípe!`, `${p.name} dostává -4 HP (zbývá ${p.beeTurns} tahů).`, "danger");
      this._dealDamage(p, 4, null);
      if (p.ko) {
        this._commit();
        setTimeout(() => { if (token === this._runToken) this._advanceTurn(); }, 1300);
        return;
      }
    } else {
      const baseSub = this.state.winCondition === "goblets"
        ? `Kolo ${this.state.round} • Cíl ${this.state.targetGoblets} 🏆`
        : `Kolo ${this.state.round} / ${this.state.totalRounds}`;
      const sub = this.state.round > 1 && this.state.turnIdx === 0
        ? `${baseSub} • 1. z minihry`
        : baseSub;
      this._setBanner(`Tah: ${p.name}`, sub);
    }

    this.state.phase = "pre_roll";
    this.state.itemsUsedThisTurn = 0;
    this.state.diceValue = null;
    this.state.stepsLeft = 0;
    this._skippedChestTile = null;
    this._postTileChest = false;
    this._chestHandledOnTile = null;
    this._commit();

    if (p.isBot) {
      this._runBotTurn(this._runToken);
    }
  }

  _dropKeysOnTile(tileId, amount, victim) {
    if (amount <= 0) return;
    if (!this.state.droppedKeys) this.state.droppedKeys = {};
    const key = String(tileId);
    const av = getAvatar(victim.avatar);
    const prev = this.state.droppedKeys[key];
    const byOwner = {};
    if (prev?.byOwner) {
      for (const [oid, entry] of Object.entries(prev.byOwner)) {
        if (entry?.amount > 0) byOwner[oid] = { ...entry };
      }
    } else if (prev?.amount > 0 && prev.ownerId) {
      byOwner[prev.ownerId] = {
        amount: prev.amount,
        colorHex: prev.colorHex || "#facc15",
        colorNum: prev.colorNum || 0xfacc15,
      };
    }
    const existing = byOwner[victim.id];
    byOwner[victim.id] = {
      amount: (existing?.amount || 0) + amount,
      colorHex: av.hex,
      colorNum: av.color,
    };
    const totalAmount = Object.values(byOwner).reduce((sum, e) => sum + (e.amount || 0), 0);
    this.state.droppedKeys[key] = {
      amount: totalAmount,
      ownerId: victim.id,
      colorHex: av.hex,
      colorNum: av.color,
      byOwner,
    };
    this._fx({ type: "drop_keys", tileId, amount, colorNum: av.color });
  }

  _collectDroppedKeysIfAny(p) {
    if (p.ko || !this.state.droppedKeys) return;
    const key = String(p.tileId);
    const pile = this.state.droppedKeys[key];
    if (!pile || pile.amount <= 0) return;

    const entries = pile.byOwner
      ? Object.entries(pile.byOwner)
      : (pile.ownerId ? [[pile.ownerId, { amount: pile.amount, colorHex: pile.colorHex || "#facc15", colorNum: pile.colorNum || 0xfacc15 }]] : []);

    let collected = 0;
    let popupColor = "#fde047";
    const remaining = {};
    for (const [oid, entry] of entries) {
      if (!entry || entry.amount <= 0) continue;
      if (oid === p.id) {
        remaining[oid] = { ...entry };
      } else {
        collected += entry.amount;
        if (entry.colorHex) popupColor = entry.colorHex;
      }
    }

    if (collected <= 0) return;

    p.keys += collected;
    const remEntries = Object.entries(remaining);
    if (remEntries.length === 0) {
      delete this.state.droppedKeys[key];
    } else {
      const [repOwnerId, repEntry] = remEntries[remEntries.length - 1];
      const remTotal = remEntries.reduce((sum, [, e]) => sum + e.amount, 0);
      this.state.droppedKeys[key] = {
        amount: remTotal,
        ownerId: repOwnerId,
        colorHex: repEntry.colorHex || "#facc15",
        colorNum: repEntry.colorNum || 0xfacc15,
        byOwner: remaining,
      };
    }

    this._fx({ type: "popup", playerId: p.id, text: `+${collected} 🔑!`, color: popupColor });
    this._fx({ type: "heal", playerId: p.id });
    this._setBanner(`🔑 ${p.name} sebral ${collected} klíčů!`, "Ležely volně na zemi.", "success", 1600);
  }

  _dealDamage(victim, amount, attacker = null, { dropKeys = true } = {}) {
    if (amount <= 0) return false;
    if (victim.shield) {
      victim.shield = false;
      this._fx({ type: "popup", playerId: victim.id, text: "🛡️ ZABLOKOVÁNO!", color: "#67e8f9" });
      this._setBanner(`🛡️ ${victim.name} měl štít!`, "Útok byl odražen!", "success");
      return false;
    }

    const real = Math.min(victim.hp, amount);
    victim.hp = clamp(victim.hp - amount, 0, MAX_HP);
    victim.stats.dmgTaken += real;
    if (attacker && attacker.id !== victim.id) attacker.stats.dmgDealt += real;

    const deathTileId = victim.tileId;
    let dropped = 0;
    if (dropKeys && victim.keys > 0) {
      // Nikdy neposíláme klíče přímo útočníkovi — vypadnou pod zasaženým hráčem v jeho barvě!
      const isFatal = victim.hp <= 0;
      const rawDrop = isFatal
        ? Math.max(8, Math.round(victim.keys * 0.5))
        : Math.max(1, Math.min(4, Math.round(real * 0.25)));
      dropped = Math.min(victim.keys, rawDrop);
      victim.keys -= dropped;
      this._dropKeysOnTile(deathTileId, dropped, victim);
    }

    this._fx({
      type: "popup",
      playerId: victim.id,
      text: dropped > 0 ? `-${real} HP • -${dropped} 🔑` : `-${real} HP`,
      color: "#fca5a5",
    });

    if (victim.hp <= 0 && !victim.ko) {
      victim.ko = true;
      victim.tileId = GRAVEYARD_TILE_ID;
      this._fx({ type: "graveyard_send", playerId: victim.id, fromTile: deathTileId, toTile: GRAVEYARD_TILE_ID });
      this._setBanner(
        `🪦 ${victim.name} zemřel!`,
        dropped > 0
          ? `Jde na Hřbitov (pokračuje odtamtud) • vypadlo ${dropped} 🔑!`
          : "Jde na Hřbitov (pokračuje odtamtud).",
        "danger",
        2500
      );
    }
    return true;
  }

  _getSplashTargets(caster, primaryTarget, splashRadius = 0) {
    if (!primaryTarget) return [];
    const list = [primaryTarget];
    if (splashRadius > 0) {
      for (const o of Object.values(this.state.players)) {
        if (o && o.id !== caster.id && o.id !== primaryTarget.id && !o.ko) {
          if (undirectedTileDist(primaryTarget.tileId, o.tileId) <= splashRadius) {
            list.push(o);
          }
        }
      }
    }
    return list;
  }

  _pickNewChestTile(excludeId) {
    const occupied = new Set(
      Object.values(this.state?.players || {})
        .filter((pl) => pl && !pl.ko)
        .map((pl) => pl.tileId)
    );
    const nonExcluded = CHEST_SPOTS.filter(
      (id) => id !== excludeId && id !== this.state?.chestTileId && id !== this.state?.mimicTileId
    );
    const unoccupied = nonExcluded.filter((id) => !occupied.has(id));
    if (unoccupied.length > 0) return unoccupied[Math.floor(Math.random() * unoccupied.length)];
    if (nonExcluded.length > 0) return nonExcluded[Math.floor(Math.random() * nonExcluded.length)];
    const fallback = CHEST_SPOTS.filter((id) => id !== excludeId);
    return fallback[Math.floor(Math.random() * fallback.length)] || CHEST_SPOTS[0];
  }

  _botMs(ms) {
    return this.state?.fastBots ? Math.max(90, Math.round(ms * 0.44)) : ms;
  }

  async _runBotTurn(token) {
    const p = this.state?.players?.[this.state.activePlayerId];
    if (!p || !p.isBot) return;
    await sleep(this._botMs(900));
    if (token !== this._runToken || this.state.activePlayerId !== p.id || this.state.phase !== "pre_roll") return;

    if (this.state.itemsUsedThisTurn < 1 && p.items.length > 0 && Math.random() < 0.72) {
      const rivals = Object.values(this.state.players).filter((o) => o.id !== p.id && !o.ko);
      const leader = [...rivals].sort((a, b) => b.goblets - a.goblets || b.keys - a.keys)[0];
      if (p.hp <= 15 && p.items.includes("medkit")) {
        await this.handleAction({ type: "use_item", playerId: p.id, itemId: "medkit" });
      } else if (!p.shield && p.items.includes("shield")) {
        await this.handleAction({ type: "use_item", playerId: p.id, itemId: "shield" });
      } else if (p.items.includes("punch") && rivals.some((o) => undirectedTileDist(p.tileId, o.tileId) <= ITEMS.punch.maxRange)) {
        const close = rivals.find((o) => undirectedTileDist(p.tileId, o.tileId) <= ITEMS.punch.maxRange);
        await this.handleAction({ type: "use_item", playerId: p.id, itemId: "punch", targetId: close.id });
      } else if (leader && p.items.includes("wrecking_ball")) {
        await this.handleAction({ type: "use_item", playerId: p.id, itemId: "wrecking_ball", targetId: leader.id });
      } else if (leader && p.items.includes("rocket")) {
        await this.handleAction({ type: "use_item", playerId: p.id, itemId: "rocket", targetId: leader.id });
      } else if (rivals.length > 0 && p.items.includes("lightning")) {
        await this.handleAction({ type: "use_item", playerId: p.id, itemId: "lightning" });
      } else if (leader && p.items.includes("ufo_abduct")) {
        await this.handleAction({ type: "use_item", playerId: p.id, itemId: "ufo_abduct", targetId: leader.id });
      } else if (p.items.includes("freeze_ray")) {
        const close = rivals.find((o) => undirectedTileDist(p.tileId, o.tileId) <= ITEMS.freeze_ray.maxRange);
        if (close) await this.handleAction({ type: "use_item", playerId: p.id, itemId: "freeze_ray", targetId: close.id });
      } else if (p.items.includes("beehive")) {
        const close = rivals.find((o) => undirectedTileDist(p.tileId, o.tileId) <= ITEMS.beehive.maxRange);
        if (close) await this.handleAction({ type: "use_item", playerId: p.id, itemId: "beehive", targetId: close.id });
      } else if (p.items.includes("magnet")) {
        const range = ITEMS.magnet.maxRange || 2;
        const pct = ITEMS.magnet.stealPct || 0.35;
        const dirs = getMagnetDirections(p.tileId, range);
        let bestDir = null;
        let bestTotal = 0;
        for (const d of dirs) {
          let total = 0;
          for (const o of rivals) {
            if (o.keys > 0 && d.tileIds.includes(o.tileId)) {
              total += Math.min(o.keys, Math.max(1, Math.round(o.keys * pct)));
            }
          }
          if (total > bestTotal) {
            bestTotal = total;
            bestDir = d;
          }
        }
        if (bestDir && bestTotal > 0) {
          await this.handleAction({ type: "use_item", playerId: p.id, itemId: "magnet", dirTileId: bestDir.dirTileId });
        }
      } else if (p.items.includes("triple_dice")) {
        await this.handleAction({ type: "use_item", playerId: p.id, itemId: "triple_dice" });
        return;
      } else if (p.items.includes("double_dice")) {
        await this.handleAction({ type: "use_item", playerId: p.id, itemId: "double_dice" });
        return;
      } else if (p.items.includes("bomb_aoe") && rivals.length > 0) {
        await this.handleAction({ type: "use_item", playerId: p.id, itemId: "bomb_aoe" });
      } else if (p.items.includes("mine")) {
        await this.handleAction({ type: "use_item", playerId: p.id, itemId: "mine" });
      } else if (p.items.includes("banana")) {
        await this.handleAction({ type: "use_item", playerId: p.id, itemId: "banana" });
      }
      await sleep(this._botMs(900));
      if (token !== this._runToken || this.state.activePlayerId !== p.id || this.state.phase !== "pre_roll") return;
    }

    await this.handleAction({ type: "roll", playerId: p.id });
  }

  async handleAction(action) {
    if (!this.state || !this.transport.isHost) return;
    if (action.type === "toggle_fast_bots") {
      this.state.fastBots = !this.state.fastBots;
      this._commit();
      return;
    }
    if (action.type === "next_after_minigame") {
      this._afterMinigameContinue();
      return;
    }
    if (this.state.screen !== "board") return;
    if (action.type === "roll_order" && this.state.phase === "order_roll") {
      this._recordOrderRoll(action.playerId);
      return;
    }
    if (action.playerId !== this.state.activePlayerId) return;
    const p = this.state.players[action.playerId];
    if (!p) return;

    if (action.type === "roll" && this.state.phase === "pre_roll") {
      await this._executeRoll(p, 1);
    } else if (action.type === "use_item" && this.state.phase === "pre_roll" && this.state.itemsUsedThisTurn < 1) {
      await this._executeItem(p, action.itemId, action.targetId, action.diceChoice, action.dirTileId);
    } else if (action.type === "choose_branch" && this.state.phase === "branch_choice") {
      await this._continueMove(p, Number(action.nextTileId));
    } else if (action.type === "chest_decision" && this.state.phase === "chest_prompt") {
      await this._resolveChestDecision(p, Boolean(action.buy));
    } else if (action.type === "cannon_decision" && this.state.phase === "cannon_prompt") {
      await this._resolveCannonDecision(p, Boolean(action.use));
    } else if (action.type === "reaper_decision" && this.state.phase === "reaper_choice") {
      await this._resolveReaperChoice(p, action.mode === "blood" ? "blood" : "keys");
    }
  }

  async _executeItem(p, itemId, targetId, diceChoice, dirTileId) {
    if (this.busy) return;
    const idx = p.items.indexOf(itemId);
    const def = ITEMS[itemId];
    if (idx < 0 || !def) return;
    const token = this._runToken;
    this.busy = true;

    try {
      p.items.splice(idx, 1);
      this.state.itemsUsedThisTurn += 1;

      const target = targetId ? this.state.players[targetId] : null;
      const rivals = Object.values(this.state.players).filter((o) => o.id !== p.id && !o.ko);

      // Kontrola dosahu pro cílené předměty (např. boxerská rukavice = max 2 políčka!)
      if (def.needsTarget && target && def.maxRange && undirectedTileDist(p.tileId, target.tileId) > def.maxRange) {
        p.items.splice(idx, 0, itemId); // Vrátit předmět zpět
        this.state.itemsUsedThisTurn = Math.max(0, this.state.itemsUsedThisTurn - 1);
        this._setBanner(`⚠️ ${target.name} je mimo dosah!`, `${def.name} má dosah max. ${def.maxRange} políčka.`, "danger", 1800);
        this._commit();
        return;
      }

      // Kostky & Teleporty (spotřebují tah)
      if (itemId === "double_dice" || itemId === "triple_dice") {
        const cnt = itemId === "triple_dice" ? 3 : 2;
        this._setBanner(`${def.icon} ${p.name}: ${def.name}!`, `Hod ${cnt} kostkami!`, "success");
        this._commit();
        await sleep(650);
        if (token !== this._runToken) return;
        this.busy = false;
        await this._executeRoll(p, cnt);
        return;
      }

      if (itemId === "custom_dice") {
        const chosen = clamp(Number(diceChoice) || 4, 1, 8);
        this._setBanner(`🎯 ${p.name}: Speciální kostka!`, `Jde přesně o ${chosen} políček.`, "success");
        this._commit();
        await sleep(600);
        if (token !== this._runToken) return;
        this.busy = false;
        await this._executeFixedRoll(p, chosen);
        return;
      }

      if (itemId === "portal_chest") {
        const dest = findTileBefore(this.state.chestTileId);
        const fromTile = p.tileId;
        this._fx({ type: "cannon", playerId: p.id, fromTile, toTile: dest });
        this._setBanner(`✨ TELEPORT K TRUHLE!`, `${p.name} se přenesl přímo před truhlu!`, "success");
        this._commit();
        await sleep(820);
        if (token !== this._runToken) return;
        p.tileId = dest;
        this._collectDroppedKeysIfAny(p);
        this._commit();
        await sleep(450);
        if (token !== this._runToken) return;
        this.busy = false;
        await this._advanceTurn();
        return;
      }

      // Ostatní předměty s plnou 3D animací a synchronizovaným dopadem
      if (itemId === "medkit") {
        const heal = Math.min(MAX_HP - p.hp, 15);
        p.hp += heal;
        this._fx({ type: "heal", playerId: p.id });
        this._fx({ type: "popup", playerId: p.id, text: `+${heal} HP`, color: "#86efac" });
        this._setBanner(`${def.icon} ${p.name} se léčí`, `+${heal} HP`, "success");
      } else if (itemId === "shield") {
        p.shield = true;
        this._fx({ type: "shield", playerId: p.id });
        this._fx({ type: "popup", playerId: p.id, text: "🛡️ ŠTÍT AKTIVNÍ", color: "#67e8f9" });
        this._setBanner(`🛡️ ${p.name} aktivoval štít!`, "Zablokuje příští útok nebo past.", "success");
      } else if (itemId === "mine") {
        this.state.mines[String(p.tileId)] = p.id;
        this._fx({ type: "mine_place", playerId: p.id, tileId: p.tileId });
        this._setBanner(`${def.icon} ${p.name} položil past!`, "Kdo na políčko vstoupí, schytá -7 HP.", "danger");
      } else if (itemId === "shotgun") {
        const hitRivals = rivals.filter((o) => undirectedTileDist(p.tileId, o.tileId) <= (def.maxRange || 4));
        this._fx({ type: "shotgun", playerId: p.id, targetIds: hitRivals.map((o) => o.id) });
        this._setBanner(`🔫 BROKOVNICE!`, `${p.name} pálí na blízko!`, "danger");
        this._commit();
        await sleep(320);
        if (token !== this._runToken) return;
        const hit = [];
        let diedNames = [];
        for (const o of hitRivals) {
          this._dealDamage(o, 7, p);
          hit.push(o.name);
          if (o.ko) diedNames.push(o.name);
        }
        if (diedNames.length > 0) {
          this._setBanner(
            `🪦 ${diedNames.join(", ")} zemřel!`,
            `Brokovnice poslala oběť na Hřbitov!`,
            "danger",
            2400
          );
        } else {
          this._setBanner(
            `🔫 BROKOVNICE!`,
            hit.length ? `Zasaženi: ${hit.join(", ")} (-7 HP, klíče na zem!)` : "Nikdo nebyl v dosahu 4 políček!",
            hit.length ? "danger" : "normal"
          );
        }
      } else if (itemId === "wrecking_ball" && target && target.id !== p.id) {
        this._fx({ type: "wrecking_ball", fromId: p.id, toId: target.id, playerId: target.id });
        this._setBanner(`⛓️ BOURACÍ KOULE!`, `${p.name} pouští obří kouli na ${target.name}!`, "danger", 2500);
        this._commit();
        await sleep(780);
        if (token !== this._runToken) return;
        const diedBefore = target.ko;
        const dealt = this._dealDamage(target, 10, p);
        if (dealt && !target.ko && !diedBefore) {
          this._setBanner(`⛓️ ZÁSAH KOULÍ!`, `${target.name} odhozen (-10 HP, zůstává na svém políčku)!`, "danger", 2200);
        }
      } else if (itemId === "rocket" && target && target.id !== p.id) {
        const targets = this._getSplashTargets(p, target, def.splashRadius ?? 2);
        this._fx({ type: "rocket", fromId: p.id, toId: target.id, targetIds: targets.map((t) => t.id) });
        this._setBanner(`🚀 NAVÁDĚNÁ RAKETA!`, `${p.name} pálí na ${targets.map((t) => t.name).join(", ")}!`, "danger");
        this._commit();
        await sleep(680);
        if (token !== this._runToken) return;
        const killed = [];
        for (const t of targets) {
          const wasKo = t.ko;
          this._dealDamage(t, 10, p);
          if (!wasKo && t.ko) killed.push(t.name);
        }
        if (killed.length > 1) {
          this._setBanner(`🪦 ${killed.join(", ")} na Hřbitov!`, `Exploze rakety poslala více soupeřů na Hřbitov!`, "danger", 2500);
        } else if (killed.length === 0) {
          this._setBanner(`🚀 ZÁSAH RAKETOU!`, `Zasaženi: ${targets.map((t) => t.name).join(", ")} (-10 HP, klíče na zem)!`, "danger", 2200);
        }
      } else if (itemId === "beehive" && target && target.id !== p.id) {
        const targets = this._getSplashTargets(p, target, def.splashRadius ?? 2);
        this._fx({ type: "beehive", fromId: p.id, toId: target.id, targetIds: targets.map((t) => t.id) });
        this._setBanner(`🐝 VČELÍ ÚL!`, `${p.name} hází úl na ${targets.map((t) => t.name).join(", ")}!`, "danger");
        this._commit();
        await sleep(550);
        if (token !== this._runToken) return;
        for (const t of targets) {
          t.beeTurns = 3;
          this._fx({ type: "popup", playerId: t.id, text: "🐝 ROJ NA 3 KOLA!", color: "#fde047" });
        }
        this._setBanner(`🐝 VČELÍ ÚL!`, `${targets.map((t) => t.name).join(", ")} mají včelí roj na 3 kola (-4 HP/tah)!`, "danger");
      } else if (itemId === "bomb_aoe") {
        this._fx({ type: "cactus_bomb", playerId: p.id, targetIds: rivals.map((o) => o.id) });
        this._setBanner(`🌵 KAKTUSOVÁ BOMBA!`, `${p.name} odpaluje kaktusovou bombu!`, "danger");
        this._commit();
        await sleep(620);
        if (token !== this._runToken) return;
        const diedNames = [];
        for (const other of rivals) {
          const wasKo = other.ko;
          this._dealDamage(other, 6, p);
          if (!wasKo && other.ko) diedNames.push(other.name);
        }
        if (diedNames.length > 0) {
          this._setBanner(`🪦 ${diedNames.join(", ")} na Hřbitov!`, `Kaktusová bomba si vybrala oběť!`, "danger", 2400);
        } else {
          this._setBanner(`🌵 KAKTUSOVÁ BOMBA!`, `Všichni soupeři dostali -6 HP!`, "danger");
        }
      } else if (itemId === "punch" && target && target.id !== p.id) {
        const targets = this._getSplashTargets(p, target, def.splashRadius ?? 1);
        this._fx({ type: "punch", fromId: p.id, toId: target.id, targetIds: targets.map((t) => t.id) });
        this._setBanner(`${def.icon} RUKAVICE!`, `${p.name} dává smrtící ránu (${targets.map((t) => t.name).join(", ")})!`, "danger");
        this._commit();
        await sleep(480);
        if (token !== this._runToken) return;
        const killed = [];
        for (const t of targets) {
          const wasKo = t.ko;
          this._dealDamage(t, MAX_HP, p);
          if (!wasKo && t.ko) killed.push(t.name);
        }
        if (killed.length > 1) {
          this._setBanner(`🪦 K.O.! ${killed.join(", ")} na Hřbitov!`, `Boxerská rukavice smetla více soupeřů!`, "danger", 2500);
        } else if (killed.length === 0) {
          this._setBanner(`${def.icon} RUKAVICE!`, `Úder byl zablokován štítem!`, "success");
        }
      } else if (itemId === "magnet") {
        const range = def.maxRange || 2;
        const pct = def.stealPct || 0.35;
        const dirs = getMagnetDirections(p.tileId, range);
        const chosenDir = dirs.find((d) => d.dirTileId === Number(dirTileId)) || dirs[0];
        const chosenDirId = chosenDir ? chosenDir.dirTileId : p.tileId;
        const dirTiles = chosenDir ? chosenDir.tileIds : getDirectionalTiles(p.tileId, chosenDirId, range);
        const victims = rivals.filter((o) => dirTiles.includes(o.tileId));

        this._fx({
          type: "magnet",
          fromId: p.id,
          dirTileId: chosenDirId,
          tileIds: dirTiles,
          targetIds: victims.map((v) => v.id),
        });
        this._setBanner(`${def.icon} MAGNET!`, `${p.name} vysává klíče ve zvoleném směru (dosah ${range} pol.)...`);
        this._commit();
        await sleep(580);
        if (token !== this._runToken) return;

        let totalStolen = 0;
        const hits = [];
        for (const v of victims) {
          const steal = v.keys > 0 ? Math.min(v.keys, Math.max(1, Math.round(v.keys * pct))) : 0;
          if (steal > 0) {
            v.keys -= steal;
            totalStolen += steal;
            hits.push(`${v.name} -${steal}`);
            this._fx({ type: "popup", playerId: v.id, text: `-${steal} 🔑`, color: "#fca5a5" });
          }
        }
        if (totalStolen > 0) {
          p.keys += totalStolen;
          this._fx({ type: "popup", playerId: p.id, text: `+${totalStolen} 🔑`, color: "#fde047" });
          this._setBanner(
            `${def.icon} MAGNET (+${totalStolen} 🔑)!`,
            `${p.name} vysál 35 % klíčů: ${hits.join(", ")}!`,
            "success",
            2400
          );
        } else if (victims.length > 0) {
          this._setBanner(`${def.icon} MAGNET!`, `Soupeři v dosahu neměli žádné klíče!`);
        } else {
          this._setBanner(`${def.icon} MAGNET!`, `V zvoleném směru (2 pol.) nebyl žádný soupeř!`);
        }
      } else if (itemId === "swap" && target && target.id !== p.id) {
        const tmp = p.tileId;
        p.tileId = target.tileId;
        target.tileId = tmp;
        this._fx({ type: "swap", fromId: p.id, toId: target.id });
        this._collectDroppedKeysIfAny(p);
        this._collectDroppedKeysIfAny(target);
        this._setBanner(`${def.icon} VÝMĚNA POZIC!`, `${p.name} ↔ ${target.name}`);
      } else if (itemId === "eggplant") {
        this._fx({ type: "eggplant", playerId: p.id });
        this._setBanner(`🍆 CHAOTICKÝ LILEK!`, `Co se stane?!`);
        this._commit();
        await sleep(580);
        if (token !== this._runToken) return;
        const r = Math.random();
        if (r < 0.25) {
          p.keys += 15;
          this._fx({ type: "popup", playerId: p.id, text: "+15 🔑!", color: "#fde047" });
          this._setBanner(`🍆 CHAOTICKÝ LILEK!`, `Štěstí! ${p.name} získává +15 klíčů!`, "success");
        } else if (r < 0.5) {
          this._fx({ type: "explosion", playerId: p.id });
          this._dealDamage(p, 6, null);
          this._setBanner(`🍆 CHAOTICKÝ LILEK!`, `Výbuch do obličeje! ${p.name} dostává -6 HP.`, "danger");
        } else if (r < 0.75) {
          this._fx({ type: "aoe" });
          this._setBanner(`🍆 CHAOTICKÝ LILEK!`, `Všichni dostanou +6 klíčů a -3 HP!`);
          for (const pl of Object.values(this.state.players)) {
            pl.keys += 6;
            if (!pl.ko) this._dealDamage(pl, 3, null);
          }
        } else {
          p.hp = MAX_HP;
          p.shield = true;
          this._fx({ type: "heal", playerId: p.id });
          this._setBanner(`🍆 CHAOTICKÝ LILEK!`, `Zázrak! ${p.name} má plné HP a štít!`, "success");
        }
      } else if (itemId === "lightning") {
        if (rivals.length > 0) {
          const sorted = [...rivals].sort((a, b) => (b.goblets - a.goblets) || (b.keys - a.keys) || (b.hp - a.hp));
          const top = sorted[0];
          const leaders = sorted.filter((o) => o.goblets === top.goblets && o.keys === top.keys);
          this._fx({ type: "lightning", targetIds: leaders.map((l) => l.id) });
          this._setBanner(`⚡ BLESK Z NEBE!`, `Blesk míří na ${leaders.map((l) => l.name).join(", ")}!`, "danger");
          this._commit();
          await sleep(650);
          if (token !== this._runToken) return;
          const killed = [];
          for (const l of leaders) {
            const wasKo = l.ko;
            this._dealDamage(l, 11, p);
            if (!wasKo && l.ko) killed.push(l.name);
          }
          if (killed.length > 1) {
            this._setBanner(`🪦 ${killed.join(", ")} na Hřbitov!`, `Blesk z nebe zničil vedoucí hráče!`, "danger", 2500);
          } else if (killed.length === 0) {
            this._setBanner(`⚡ ZÁSAH BLESKEM!`, `${leaders.map((l) => l.name).join(", ")} dostali -11 HP!`, "danger", 2200);
          }
        } else {
          this._setBanner(`⚡ BLESK Z NEBE!`, `Nikdo není naživu k zasažení!`);
        }
      } else if (itemId === "ufo_abduct" && target && target.id !== p.id) {
        const candidates = [];
        for (const tile of BOARD_TILES) {
          const tid = tile.id;
          if (tid === GRAVEYARD_TILE_ID || tid === target.tileId || tid === this.state.chestTileId) continue;
          candidates.push({ id: tid, dist: shortestDistTo(tid, this.state.chestTileId) });
        }
        candidates.sort((a, b) => b.dist - a.dist);
        const topFar = candidates.slice(0, Math.min(5, candidates.length));
        const dest = topFar[Math.floor(Math.random() * topFar.length)]?.id ?? 0;
        const fromTile = target.tileId;
        this._fx({ type: "ufo_abduct", playerId: target.id, fromTile, toTile: dest });
        this._setBanner(`🛸 ÚNOS UFO!`, `Mimozemšťané unášejí ${target.name}!`, "danger", 2400);
        this._commit();
        await sleep(820);
        if (token !== this._runToken) return;
        const drop = Math.min(target.keys, 4);
        if (drop > 0) {
          target.keys -= drop;
          this._dropKeysOnTile(fromTile, drop, target);
        }
        target.tileId = dest;
        this._collectDroppedKeysIfAny(target);
        this._setBanner(`🛸 ${target.name} unesen!`, `Vysazen daleko od truhly${drop > 0 ? ` • vypadlo ${drop} 🔑` : ""}!`, "danger", 2300);
      } else if (itemId === "freeze_ray" && target && target.id !== p.id) {
        this._fx({ type: "freeze_ray", fromId: p.id, toId: target.id });
        this._setBanner(`❄️ MRAZIVÝ PAPRSEK!`, `${p.name} míří na ${target.name}!`);
        this._commit();
        await sleep(540);
        if (token !== this._runToken) return;
        const dealt = this._dealDamage(target, 4, p);
        if (dealt && !target.ko) {
          target.frozen = true;
          this._fx({ type: "popup", playerId: target.id, text: "❄️ ZMRZLÝ! (1–4)", color: "#67e8f9" });
          this._setBanner(`❄️ ZMRZNUTÍ!`, `${target.name} zmrzl (-4 HP, další hod jen 1–4)!`, "danger", 2200);
        }
      } else if (itemId === "banana") {
        this.state.bananas[String(p.tileId)] = p.id;
        this._fx({ type: "banana_place", playerId: p.id, tileId: p.tileId });
        this._setBanner(`🍌 BANÁNOVÁ SLUPKA!`, `${p.name} ji nastražil na své políčko!`);
      }

      this._commit();
    } finally {
      this.busy = false;
    }
  }

  async _executeRoll(p, diceCount = 1) {
    const isFrozen = Boolean(p.frozen);
    p.frozen = false;
    const maxDie = isFrozen ? 4 : 8;
    let roll = 0;
    for (let i = 0; i < diceCount; i++) roll += 1 + Math.floor(Math.random() * maxDie);
    await this._executeFixedRoll(p, roll, isFrozen);
  }

  async _executeFixedRoll(p, roll, frozen = false) {
    if (this.busy) return;
    this.busy = true;
    const token = this._runToken;

    this.state.phase = "rolling";
    this._fx({ type: "dice", playerId: p.id });
    this._commit();

    await sleep(720);
    if (token !== this._runToken) {
      this.busy = false;
      return;
    }

    this.state.diceValue = roll;
    this.state.stepsLeft = roll;
    this.state.phase = "moving";
    if (frozen) {
      this._setBanner(`❄️ Zmrzlý hod: ${roll}!`, `${p.name} hodil jen 1–4 a vyráží na cestu.`);
    } else {
      this._setBanner(`🎲 Padlo ${roll}!`, `${p.name} vyráží na cestu.`);
    }
    this._commit();

    await sleep(420);
    if (token !== this._runToken) {
      this.busy = false;
      return;
    }
    this.busy = false;

    if (
      !p.ko &&
      p.tileId === this.state.chestTileId &&
      p.keys >= GOBLET_COST &&
      this._skippedChestTile !== p.tileId
    ) {
      this._postTileChest = false;
      this._chestHandledOnTile = p.tileId;
      this.state.phase = "chest_prompt";
      this._setBanner(
        `🏆 Truhla s pohárem!`,
        `${p.name} stojí u truhly a může koupit pohár (-${GOBLET_COST} 🔑)!`,
        "success",
        2400
      );
      this._commit();
      if (p.isBot) {
        await sleep(this._botMs(720));
        if (token !== this._runToken) return;
        await this._resolveChestDecision(p, true);
      }
      return;
    }

    await this._stepMove(p, token);
  }

  async _onStepOntoTile(p, token) {
    // Past / Mina
    const mineOwner = this.state.mines[String(p.tileId)];
    if (mineOwner && mineOwner !== p.id) {
      delete this.state.mines[String(p.tileId)];
      const attacker = this.state.players[mineOwner] || null;
      this._fx({ type: "explosion", playerId: p.id });
      this._dealDamage(p, 7, attacker);
      if (!p.ko) {
        this._setBanner(`🪤 PAST!`, `${p.name} šlápl na minu hráče ${attacker?.name || "soupeře"} (-7 HP)`, "danger");
      }
      this.state.stepsLeft = 0;
      this._commit();
      await sleep(1100);
      return "stop";
    }

    // Banánová slupka!
    const bananaOwner = this.state.bananas?.[String(p.tileId)];
    if (bananaOwner && bananaOwner !== p.id) {
      delete this.state.bananas[String(p.tileId)];
      const attacker = this.state.players[bananaOwner] || null;
      let backTile = p.tileId;
      for (let b = 0; b < 3; b++) backTile = findTileBefore(backTile);
      this._fx({ type: "banana_slip", playerId: p.id });
      this._dealDamage(p, 3, attacker);
      if (!p.ko) {
        p.tileId = backTile;
        this._collectDroppedKeysIfAny(p);
        this._setBanner(`🍌 UKLOUZNUTÍ!`, `${p.name} uklouzl na slupce (-3 HP a -3 políčka zpět)!`, "danger", 2200);
      }
      this.state.stepsLeft = 0;
      this._commit();
      await sleep(1000);
      return "stop";
    }

    // Falešná Mimic truhla!
    if (this.state.mimicTileId !== null && p.tileId === this.state.mimicTileId && !p.ko) {
      this._fx({ type: "mimic", playerId: p.id });
      this._dealDamage(p, 10, null);
      if (!p.ko) {
        this._setBanner(`👹 MIMIC TRUHLA!`, `Byla falešná! Pokousala ${p.name} (-10 HP, klíče na zem!)`, "danger", 2300);
      }
      this.state.mimicTileId = this._pickNewChestTile(this.state.chestTileId);
      this._commit();
      await sleep(1300);
      if (token !== this._runToken) return "stop";
      if (p.ko) {
        this.state.stepsLeft = 0;
        return "stop";
      }
    }

    // Skutečná truhla s pohárem (pouze pohár za 40 klíčů — žádné bonusové klíče ani HP)
    if (p.tileId === this.state.chestTileId && !p.ko && this._skippedChestTile !== p.tileId) {
      this._chestHandledOnTile = p.tileId;
      if (p.keys >= GOBLET_COST) {
        this._postTileChest = false;
        this.state.phase = "chest_prompt";
        this._setBanner(
          `🏆 Truhla s pohárem!`,
          `${p.name} zastavil u truhly — může koupit pohár za ${GOBLET_COST} 🔑!`,
          "success",
          2400
        );
        this._commit();
        if (p.isBot) {
          await sleep(this._botMs(720));
          if (token !== this._runToken) return "pause";
          await this._resolveChestDecision(p, true);
        }
        return "pause";
      }
      const missing = GOBLET_COST - p.keys;
      this.state.phase = "chest_locked";
      this._fx({ type: "popup", playerId: p.id, text: `🔒 ${p.keys}/${GOBLET_COST} 🔑`, color: "#fde047" });
      this._setBanner(
        `🔒 Truhla s pohárem!`,
        `Potřebuješ ${GOBLET_COST} 🔑 (máš ${p.keys} 🔑 — chybí ${missing} 🔑)`,
        "normal",
        1800
      );
      this._commit();
      await sleep(p.isBot ? this._botMs(680) : 1350);
      if (token !== this._runToken) return "pause";
      if (this.state.stepsLeft > 0) {
        this.state.phase = "moving";
        this._commit();
      } else {
        return "stop";
      }
    }

    return "continue";
  }

  async _stepMove(p, token) {
    while (this.state.stepsLeft > 0) {
      if (token !== this._runToken) return;
      const curTile = getTile(p.tileId);

      if (curTile.next.length > 1) {
        this.state.phase = "branch_choice";
        this._commit();
        if (p.isBot) {
          await sleep(this._botMs(680));
          if (token !== this._runToken) return;
          const best = [...curTile.next].sort(
            (a, b) => shortestDistTo(a, this.state.chestTileId) - shortestDistTo(b, this.state.chestTileId)
          )[0];
          await this._continueMove(p, best);
        }
        return;
      }

      const nextId = curTile.next[0];
      p.tileId = nextId;
      this._skippedChestTile = null;
      this._chestHandledOnTile = null;
      this.state.stepsLeft -= 1;
      this._collectDroppedKeysIfAny(p);
      this._commit();
      await sleep(p.isBot ? this._botMs(320) : 320);
      if (token !== this._runToken) return;

      const stepOutcome = await this._onStepOntoTile(p, token);
      if (stepOutcome === "pause") return;
      if (stepOutcome === "stop") break;
    }

    await this._resolveTile(p, token);
  }

  async _continueMove(p, nextTileId) {
    const token = this._runToken;
    const curTile = getTile(p.tileId);
    if (!curTile.next.includes(nextTileId)) return;
    if (token !== this._runToken) return;
    p.tileId = nextTileId;
    this._skippedChestTile = null;
    this._chestHandledOnTile = null;
    this.state.stepsLeft = Math.max(0, this.state.stepsLeft - 1);
    this._collectDroppedKeysIfAny(p);
    this.state.phase = "moving";
    this._commit();
    await sleep(p.isBot ? this._botMs(320) : 320);
    if (token !== this._runToken) return;

    const stepOutcome = await this._onStepOntoTile(p, token);
    if (stepOutcome === "pause") return;
    if (stepOutcome === "stop") {
      await this._resolveTile(p, token);
      return;
    }
    await this._stepMove(p, token);
  }

  async _resolveChestDecision(p, buy) {
    if (!this.state || this.state.phase !== "chest_prompt") return;
    const token = this._runToken;
    const wasPostTile = this._postTileChest;
    this.state.phase = "resolving";

    if (buy && p.keys >= GOBLET_COST) {
      p.keys -= GOBLET_COST;
      p.goblets += 1;
      this._skippedChestTile = null;
      this._fx({ type: "goblet", playerId: p.id });
      this._setBanner(`🏆 ${p.name} ZÍSKAL POHÁR!`, "Skvělá práce!", "success", 1600);
      this._commit();
      await sleep(1100);
      if (token !== this._runToken) return;
      if (this.state.winCondition === "goblets" && p.goblets >= this.state.targetGoblets) {
        this._postTileChest = false;
        this._setBanner(`🏆 ${p.name} DOSÁHL ${this.state.targetGoblets} POHÁRŮ!`, "Konec zápasu!", "success", 2500);
        this._commit();
        await sleep(1400);
        if (token !== this._runToken) return;
        this._finishMatch();
        return;
      }
      this.state.chestTileId = this._pickNewChestTile(this.state.chestTileId);
      this.state.phase = "chest_reveal";
      this._fx({ type: "chest_focus", tileId: this.state.chestTileId, isInitial: false });
      this._setBanner("✨ TRUHLA SE PŘESUNULA!", "Nový pohár čeká na jiném místě ostrova!", "success", 2200);
      this._commit();
      await sleep(2200);
      if (token !== this._runToken) return;
    } else {
      this._skippedChestTile = p.tileId;
      this._setBanner(`${p.name} truhlu minul`, "Třeba příště...");
      this._commit();
      await sleep(550);
      if (token !== this._runToken) return;
    }

    if (wasPostTile) {
      this._postTileChest = false;
      await this._advanceTurn();
      return;
    }
    this.state.phase = "moving";
    await this._stepMove(p, token);
  }

  async _resolveTile(p, token) {
    if (token !== this._runToken) return;
    this.state.phase = "resolving";

    const onHandledChest = !p.ko && (p.tileId === this.state.chestTileId || this._chestHandledOnTile === p.tileId);
    if (onHandledChest) {
      if (
        p.tileId === this.state.chestTileId &&
        this._skippedChestTile !== p.tileId &&
        this._chestHandledOnTile !== p.tileId &&
        p.keys >= GOBLET_COST
      ) {
        this._postTileChest = true;
        this._chestHandledOnTile = p.tileId;
        this.state.phase = "chest_prompt";
        this._setBanner(
          `🏆 Truhla s pohárem!`,
          `Máš dost klíčů (${p.keys} 🔑) — můžeš koupit pohár!`,
          "success",
          2400
        );
        this._commit();
        if (p.isBot) {
          await sleep(this._botMs(720));
          if (token !== this._runToken) return;
          await this._resolveChestDecision(p, true);
        }
        return;
      }
      this._commit();
      await this._advanceTurn();
      return;
    }

    if (!p.ko) {
      const tile = getTile(p.tileId);
      if (tile.type === "keys") {
        p.keys += 5;
        this._fx({ type: "popup", playerId: p.id, text: "+5 🔑", color: "#fde047" });
        this._setBanner(`🔑 +5 klíčů`, `${p.name} našel klíče.`);
      } else if (tile.type === "pain") {
        this._fx({ type: "explosion", playerId: p.id });
        this._dealDamage(p, 6, null);
        if (!p.ko) {
          this._setBanner(`☠️ Nebezpečné políčko!`, `${p.name} dostává -6 HP.`, "danger");
        }
      } else if (tile.type === "heal") {
        const gain = Math.min(MAX_HP - p.hp, 10);
        p.hp += gain;
        this._fx({ type: "heal", playerId: p.id });
        this._fx({ type: "popup", playerId: p.id, text: `+${gain} HP`, color: "#86efac" });
        this._setBanner(`💚 Lékárnička!`, `${p.name} si dobíjí +${gain} HP.`, "success");
      } else if (tile.type === "item") {
        if (p.items.length < MAX_INVENTORY) {
          const itemId = ITEM_IDS[Math.floor(Math.random() * ITEM_IDS.length)];
          p.items.push(itemId);
          this._setBanner(`🎁 ${ITEMS[itemId].icon} ${ITEMS[itemId].name}!`, `${p.name} získal předmět!`, "success");
        } else {
          p.keys += 8;
          this._setBanner(`🎁 Plný inventář!`, `${p.name} místo předmětu bere +8 🔑.`);
        }
      } else if (tile.type === "reaper") {
        const existing = this.state.reapers[String(p.tileId)];
        if (!existing) {
          this.state.phase = "reaper_choice";
          this._commit();
          if (p.isBot) {
            await sleep(750);
            if (token !== this._runToken) return;
            await this._resolveReaperChoice(p, Math.random() < 0.5 ? "blood" : "keys");
          }
          return;
        } else if (existing.ownerId === p.id) {
          p.keys += 3;
          this._fx({ type: "popup", playerId: p.id, text: "+3 🔑", color: "#fde047" });
          this._setBanner(`💀 Tvá Smrtka`, `Přinesla ti +3 klíče!`);
        } else {
          const owner = this.state.players[existing.ownerId];
          this._fx({ type: "reaper", playerId: p.id });
          if (existing.mode === "blood") {
            this._dealDamage(p, 6, owner || null);
            if (owner && !owner.ko) owner.hp = Math.min(MAX_HP, owner.hp + 3);
            if (!p.ko) {
              this._setBanner(`💀 SMRTKA BERE KREV!`, `${p.name} -6 HP → ${owner?.name || "?"} +3 HP`, "danger", 2300);
            }
          } else {
            const steal = Math.min(p.keys, 6);
            p.keys -= steal;
            if (owner) owner.keys += steal;
            this._fx({ type: "popup", playerId: p.id, text: `-${steal} 🔑`, color: "#fca5a5" });
            this._setBanner(`💀 SMRTKA BERE KLÍČE!`, `${p.name} odevzdal ${steal} 🔑 hráči ${owner?.name || "?"}!`, "danger", 2300);
          }
        }
      } else if (tile.type === "cannon" && tile.cannonTarget !== null && tile.cannonTarget !== undefined) {
        if (p.keys >= CANNON_COST) {
          this.state.phase = "cannon_prompt";
          this._setBanner(`🚀 Pirátské dělo!`, `Výstřel na druhou stranu ostrova stojí ${CANNON_COST} 🔑.`);
          this._commit();
          if (p.isBot) {
            await sleep(720);
            if (token !== this._runToken) return;
            const curDist = shortestDistTo(p.tileId, this.state.chestTileId);
            const newDist = shortestDistTo(tile.cannonTarget, this.state.chestTileId);
            const use = (newDist + 3 <= curDist) && !(p.keys >= GOBLET_COST && p.keys - CANNON_COST < GOBLET_COST);
            await this._resolveCannonDecision(p, use);
          }
          return;
        } else {
          this._setBanner(`🚀 Dělo stojí ${CANNON_COST} 🔑`, `${p.name} nemá dost klíčů na výstřel.`);
        }
      } else if (tile.type === "duel") {
        const rivals = Object.values(this.state.players).filter((o) => o.id !== p.id && !o.ko);
        if (rivals.length > 0) {
          const rival = [...rivals].sort((a, b) => b.goblets - a.goblets || b.keys - a.keys)[0];
          const rA = 1 + Math.floor(Math.random() * 10);
          const rB = 1 + Math.floor(Math.random() * 10);
          const winner = rA >= rB ? p : rival;
          const loser = winner.id === p.id ? rival : p;
          this._fx({ type: "punch", fromId: winner.id, toId: loser.id });
          this._dealDamage(loser, 8, winner);
          if (!loser.ko) {
            this._setBanner(`⚔️ SOUBOJ! ${rA} vs ${rB}`, `${winner.name} porazil ${loser.name}! (-8 HP, klíče na zem!)`, winner.id === p.id ? "success" : "danger", 2400);
          }
        }
      } else if (tile.type === "chaos") {
        const roll = Math.random();
        if (roll < 0.35) {
          this._fx({ type: "aoe" });
          this._setBanner(`🌋 ERUPCE SOPKY!`, `Všichni na ostrově dostávají -5 HP!`, "danger");
          for (const pl of Object.values(this.state.players)) {
            if (!pl.ko) this._dealDamage(pl, 5, null);
          }
        } else if (roll < 0.7) {
          this._setBanner(`🎉 Klíčový déšť!`, `Všem hráčům přibývá +5 klíčů!`, "success");
          for (const pl of Object.values(this.state.players)) pl.keys += 5;
        } else {
          const rivals = Object.values(this.state.players).filter((o) => o.id !== p.id);
          if (rivals.length > 0) {
            const victim = rivals[Math.floor(Math.random() * rivals.length)];
            const steal = Math.min(victim.keys, 7);
            victim.keys -= steal;
            p.keys += steal;
            this._setBanner(`🌪️ Vítr chaosu!`, `${p.name} ukradl ${steal} 🔑 hráči ${victim.name}!`);
          }
        }
      }
    }

    if (!p.ko && p.tileId === this.state.chestTileId && this._skippedChestTile !== p.tileId) {
      if (p.keys >= GOBLET_COST) {
        this._commit();
        await sleep(p.isBot ? this._botMs(550) : 700);
        if (token !== this._runToken) return;
        this._postTileChest = true;
        this.state.phase = "chest_prompt";
        this._setBanner(
          `🏆 Truhla s pohárem!`,
          `Máš dost klíčů (${p.keys} 🔑) — můžeš koupit pohár!`,
          "success",
          2400
        );
        this._commit();
        if (p.isBot) {
          await sleep(this._botMs(720));
          if (token !== this._runToken) return;
          await this._resolveChestDecision(p, true);
        }
        return;
      } else {
        const missing = GOBLET_COST - p.keys;
        this.state.phase = "chest_locked";
        this._fx({ type: "popup", playerId: p.id, text: `🔒 ${p.keys}/${GOBLET_COST} 🔑`, color: "#fde047" });
        this._setBanner(
          `🔒 Truhla s pohárem!`,
          `Chybí ${missing} 🔑 (máš ${p.keys}/${GOBLET_COST} 🔑).`,
          "normal",
          1900
        );
        this._commit();
        await sleep(p.isBot ? this._botMs(700) : 1350);
        if (token !== this._runToken) return;
        await this._advanceTurn();
        return;
      }
    }

    this._commit();
    await sleep(1250);
    if (token !== this._runToken) return;
    await this._advanceTurn();
  }

  async _resolveCannonDecision(p, use) {
    const token = this._runToken;
    const tile = getTile(p.tileId);
    if (use && p.keys >= CANNON_COST && tile.cannonTarget !== null && tile.cannonTarget !== undefined) {
      const fromTile = p.tileId;
      const toTile = tile.cannonTarget;
      p.keys -= CANNON_COST;
      this._fx({ type: "cannon", playerId: p.id, fromTile, toTile });
      this._setBanner(`🚀 VÝSTŘEL Z DĚLA!`, `${p.name} zaplatil ${CANNON_COST} 🔑 a přeletěl souostroví!`, "success", 2200);
      this._commit();
      await sleep(820);
      if (token !== this._runToken) return;
      p.tileId = toTile;
      this._collectDroppedKeysIfAny(p);
      this._fx({ type: "popup", playerId: p.id, text: `-${CANNON_COST} 🔑`, color: "#fca5a5" });
    } else {
      this._setBanner(`${p.name} dělo nepoužil`, "Šetří klíče na pohár.");
    }
    this._commit();
    await sleep(850);
    if (token !== this._runToken) return;
    await this._advanceTurn();
  }

  async _resolveReaperChoice(p, mode) {
    const token = this._runToken;
    this.state.reapers[String(p.tileId)] = { ownerId: p.id, mode };
    this._fx({ type: "reaper", playerId: p.id });
    this._setBanner(
      `💀 ${p.name} zabral Smrtku!`,
      mode === "blood" ? "Vetřelcům ukradne Krev (-6 HP)!" : "Vetřelcům ukradne Klíče (-6 🔑)!",
      "success",
      2200
    );
    this._commit();
    await sleep(1050);
    if (token !== this._runToken) return;
    await this._advanceTurn();
  }

  async _advanceTurn() {
    const token = this._runToken;
    this.state.turnIdx += 1;
    if (this.state.turnIdx >= this.state.order.length) {
      if (this.state.mode === "board" && this.state.bejr) {
        if (!this.state.bejr.active && this.state.round >= (this.state.bejr.spawnRound || BEJR_CONFIG.minSpawnRound)) {
          await this._spawnBejrEndOfRound(token);
          if (token !== this._runToken) return;
        } else if (this.state.bejr.active) {
          await this._runBejrTurn(token);
          if (token !== this._runToken) return;
        }
      }
      this.state.turnIdx = 0;
      this.state.activePlayerId = this.state.order[0];
      await this._triggerNextMinigame();
    } else {
      this.state.activePlayerId = this.state.order[this.state.turnIdx];
      this._announceTurn();
    }
  }

  async _spawnBejrEndOfRound(token) {
    const bejr = this.state?.bejr;
    if (!bejr || bejr.active) return;

    const allPlayers = Object.values(this.state.players || {});
    const alive = allPlayers.filter((p) => p && !p.ko && p.hp > 0);
    const refPlayers = alive.length > 0 ? alive : allPlayers;
    const playerPositions = refPlayers.map((p) => {
      const t = getTile(p.tileId);
      return { x: t.x, z: t.z };
    });

    const spawn = pickBejrSpawn(playerPositions);
    let faceX = 0;
    let faceZ = 0;
    let bestD = Infinity;
    for (const pos of playerPositions) {
      const d = Math.hypot(pos.x - spawn.x, pos.z - spawn.z);
      if (d < bestD) {
        bestD = d;
        faceX = pos.x;
        faceZ = pos.z;
      }
    }

    bejr.active = true;
    bejr.spawnAnnounced = true;
    bejr.x = Number(spawn.x.toFixed(2));
    bejr.y = Number(spawn.y.toFixed(2));
    bejr.z = Number(spawn.z.toFixed(2));
    bejr.yaw = Number(Math.atan2(faceX - spawn.x, faceZ - spawn.z).toFixed(2));
    bejr.state = "idle";
    bejr.roll = null;
    bejr.path = null;
    this.state.phase = "bejr_spawn";

    const clipIdx = 0; // Vždy úvodní hláška 0–7s (spawn_01.mp3)
    const voiceEndAt = Date.now() + getBejrClipDurationMs("spawn", clipIdx) + 250;
    this._fx({
      type: "bejr_spawn",
      x: bejr.x,
      y: bejr.y,
      z: bejr.z,
      voice: { category: "spawn", clipIdx },
    });
    this._setBanner(
      "👹 BEJR DORAZIL NA OSTROV!",
      "Pozor! Od příštího kola jde na konci kola lovit!",
      "danger",
      3200
    );
    this._commit();

    // Počkat na kompletní dohrání uvítací hlášky 0–7s před spuštěním minihry
    const remainingVoiceMs = Math.max(0, voiceEndAt - Date.now());
    if (remainingVoiceMs > 0) {
      await sleep(remainingVoiceMs);
      if (token !== this._runToken) return;
    }
    await bejrVoice.waitUntilDone(2500);
    if (token !== this._runToken) return;
    await sleep(250);
  }

  _findNearestAlivePlayerForBejr() {
    const bejr = this.state?.bejr;
    if (!bejr) return null;
    const all = Object.values(this.state.players || {});
    let pool = all.filter((p) => p && !p.ko && p.hp > 0 && p.tileId !== GRAVEYARD_TILE_ID);
    if (pool.length === 0) {
      pool = all.filter((p) => p && !p.ko && p.hp > 0);
    }
    if (pool.length === 0) return null;
    let best = null;
    let bestDist = Infinity;
    for (const p of pool) {
      const t = getTile(p.tileId);
      const d = Math.hypot(t.x - bejr.x, t.z - bejr.z);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  async _runBejrTurn(token) {
    const bejr = this.state?.bejr;
    if (!bejr || !bejr.active) return;
    const target = this._findNearestAlivePlayerForBejr();
    if (!target) return;

    const targetTile = getTile(target.tileId);

    // Vnitřní hod 2..5 a okamžitý rozběh po NavMesh trase bez prodlevy a viditelné kostky
    const roll = BEJR_CONFIG.minRoll + Math.floor(Math.random() * (BEJR_CONFIG.maxRoll - BEJR_CONFIG.minRoll + 1));
    const maxDist = roll * BEJR_CONFIG.stepUnit;
    const rawPath = findBejrPath(bejr.x, bejr.z, targetTile.x, targetTile.z);
    const move = trimPathForBejrTurn(
      rawPath,
      maxDist,
      targetTile.x,
      targetTile.z,
      BEJR_CONFIG.attackRange,
      BEJR_CONFIG.stopOffset
    );
    const moveDur = Number(clamp(move.totalDist / BEJR_CONFIG.runSpeed, 0.65, 4.8).toFixed(2));
    this.state.phase = "bejr_turn";
    bejr.state = "moving";
    bejr.targetId = target.id;
    bejr.roll = null;
    bejr.path = move.path.map((pt) => ({
      x: Number(pt.x.toFixed(2)),
      y: Number(pt.y.toFixed(2)),
      z: Number(pt.z.toFixed(2)),
    }));
    bejr.moveDur = moveDur;
    bejr.moveId = uid("bm");
    bejr.x = Number(move.endX.toFixed(2));
    bejr.y = Number((move.endY ?? getTerrainHeight(move.endX, move.endZ)).toFixed(2));
    bejr.z = Number(move.endZ.toFixed(2));
    bejr.yaw = Number(move.endYaw.toFixed(2));
    const greetIdx = bejrVoice.pickClipIndex("greet");
    let voiceEndAt = Date.now() + getBejrClipDurationMs("greet", greetIdx) + 250;
    this._fx({
      type: "bejr_turn_start",
      targetId: target.id,
      voice: { category: "greet", clipIdx: greetIdx },
    });
    this._setBanner("👹 BEJR VYRÁŽÍ NA LOV!", `Jde po ${target.name}!`, "danger", 1800);
    this._commit();
    await sleep(Math.round(moveDur * 1000) + 180);
    if (token !== this._runToken) return;

    // Krok D: Útok, pokud cíl dohnal
    if (move.caught && !target.ko) {
      bejr.yaw = Number(Math.atan2(targetTile.x - bejr.x, targetTile.z - bejr.z).toFixed(2));
      bejr.state = "attacking";
      bejr.path = null;
      const atkIdx = bejrVoice.pickClipIndex("attack");
      voiceEndAt = Date.now() + getBejrClipDurationMs("attack", atkIdx) + 250;
      this._fx({
        type: "bejr_attack",
        targetId: target.id,
        voice: { category: "attack", clipIdx: atkIdx },
      });
      this._setBanner("🔨 BEJR ÚTOČÍ!", `${target.name} dostal ránu palicí!`, "danger", 1800);
      this._commit();
      await sleep(430);
      if (token !== this._runToken) return;

      const prevTile = target.tileId;
      const wasKo = target.ko;
      const prevHp = target.hp;
      const prevKeys = target.keys;
      const hadShield = target.shield;
      const dealt = this._dealDamage(target, BEJR_CONFIG.damage, null);
      const realDmg = prevHp - target.hp;
      const dropped = prevKeys - target.keys;
      const justKo = !wasKo && target.ko;
      const dx = targetTile.x - bejr.x;
      const dz = targetTile.z - bejr.z;
      const koIdx = justKo ? bejrVoice.pickClipIndex("knockout") : null;
      if (justKo) {
        voiceEndAt = Date.now() + getBejrClipDurationMs("knockout", koIdx) + 250;
      }

      this._fx({
        type: "bejr_hit",
        targetId: target.id,
        dx,
        dz,
        dealt,
        shielded: hadShield && !dealt,
        realDmg,
        dropped,
        justKo,
        fromTile: prevTile,
        voice: justKo ? { category: "knockout", clipIdx: koIdx } : null,
      });

      if (justKo) {
        this._setBanner(`💀 BEJR VYŘADIL ${target.name}!`, "Jde rovnou na Hřbitov!", "danger", 2400);
      } else if (dealt) {
        this._setBanner(`🔨 BEJR ZASÁHL ${target.name}!`, `-${realDmg} HP a silné odhození!`, "danger", 2000);
      }
      this._commit();
      await sleep(this._botMs(justKo ? 1750 : 1250));
      if (token !== this._runToken) return;
    } else {
      await sleep(this._botMs(450));
      if (token !== this._runToken) return;
    }

    // Počkat, až Bejr kompletně domluví (nikdy nezkracovat přes _botMs, aby to sedělo i vzdáleným hráčům)
    const remainingVoiceMs = Math.max(0, voiceEndAt - Date.now());
    if (remainingVoiceMs > 0) {
      await sleep(remainingVoiceMs);
      if (token !== this._runToken) return;
    }
    await bejrVoice.waitUntilDone(2500);
    if (token !== this._runToken) return;
    await sleep(250);
    if (token !== this._runToken) return;

    // Krok E: Čisté ukončení tahu Bejra
    bejr.state = "idle";
    bejr.roll = null;
    bejr.path = null;
    bejr.targetId = null;
    this._commit();
  }

  async _triggerNextMinigame() {
    const allIds = MINIGAMES.map((m) => m.id);
    let mgId = this.state.selectedMinigame;
    if (!mgId || mgId === "all") {
      let pool = allIds.filter((id) => !this.state.usedMinigames.includes(id));
      if (pool.length === 0) {
        this.state.usedMinigames = [];
        pool = [...allIds];
      }
      mgId = pool[Math.floor(Math.random() * pool.length)];
      this.state.usedMinigames.push(mgId);
    }

    this.state.screen = "minigame";
    this.state.phase = "minigame";
    this.state.currentMinigameId = mgId;
    this._commit();
    this.onStartMinigame?.(mgId, this.state.players, this.state.round, this.state.totalRounds);
  }

  finishMinigame(ranking) {
    if (!this.state) return;
    const normScore = (s) => Math.round((Number(s) || 0) * 10) / 10;
    const maxItemRank = Math.min(4, Math.max(1, ranking.length - 1));
    // Pro každou úroveň (1.–4. místo) vybereme 1 náhodný předmět — při remíze dostanou všichni na stejném místě stejný!
    const tierItems = ITEM_TIERS.map((tier) => tier[Math.floor(Math.random() * tier.length)]);

    let prevRank = 1;
    const enriched = ranking.map((row, idx) => {
      const rank = idx > 0 && normScore(row.score) === normScore(ranking[idx - 1].score)
        ? prevRank
        : idx + 1;
      prevRank = rank;

      const reward = MINIGAME_REWARDS[rank - 1] ?? 1;
      const p = this.state.players[row.playerId];
      let bonusItem = null;
      if (p) {
        p.keys += reward;
        if (rank === 1) {
          p.stats.mgWins += 1;
        }
        if (this.state.mode === "board" && rank <= maxItemRank && p.items.length < MAX_INVENTORY) {
          bonusItem = tierItems[rank - 1] || null;
          if (bonusItem) p.items.push(bonusItem);
        }
      }
      return {
        ...row,
        rank,
        reward,
        bonusItem,
        name: p?.name || "?",
        avatar: p?.avatar || "olive_bun",
      };
    });

    const seen = new Set();
    const nextOrder = [];
    for (const id of [
      ...enriched.map((r) => r.playerId),
      ...(this.state.order || []),
      ...Object.keys(this.state.players || {}),
    ]) {
      if (id && this.state.players[id] && !seen.has(id)) {
        seen.add(id);
        nextOrder.push(id);
      }
    }
    this.state.order = nextOrder;

    this.state.lastMinigameResults = enriched;
    this.state.screen = "mg_results";
    this._commit();
  }

  _afterMinigameContinue() {
    if (!this.state) return;
    if (this.state.winCondition === "rounds" || this.state.mode === "tournament") {
      if (this.state.round >= this.state.totalRounds) {
        this._finishMatch();
        return;
      }
    } else {
      const hasWinner = Object.values(this.state.players).some((p) => p.goblets >= this.state.targetGoblets);
      if (hasWinner || this.state.round >= 40) {
        this._finishMatch();
        return;
      }
    }
    this.state.round += 1;
    if (this.state.mode === "tournament") {
      this._triggerNextMinigame();
    } else {
      this.state.screen = "board";
      this.state.turnIdx = 0;
      this.state.activePlayerId = this.state.order[0];
      this._commit();
      this._announceTurn();
    }
  }

  _finishMatch() {
    const list = Object.values(this.state.players);
    const awards = [];

    if (this.state.mode !== "tournament") {
      const pickTop = (key) => [...list].sort((a, b) => (b.stats[key] || 0) - (a.stats[key] || 0))[0];
      const topDmg = pickTop("dmgDealt");
      if (topDmg && topDmg.stats.dmgDealt > 0) {
        topDmg.goblets += 1;
        awards.push({ icon: "🥊", title: "Řezník ostrova", desc: `Nejvíce poškození (${topDmg.stats.dmgDealt} HP)`, winner: topDmg.name });
      }
      const topWins = pickTop("mgWins");
      if (topWins && topWins.stats.mgWins > 0) {
        topWins.goblets += 1;
        awards.push({ icon: "👑", title: "Král miniher", desc: `Vyhraných miniher: ${topWins.stats.mgWins}`, winner: topWins.name });
      }
      const topPain = pickTop("dmgTaken");
      if (topPain && topPain.stats.dmgTaken > 0) {
        topPain.goblets += 1;
        awards.push({ icon: "🧲", title: "Magnet na smůlu", desc: `Utrženo poškození (${topPain.stats.dmgTaken} HP)`, winner: topPain.name });
      }
    }

    if (this.state.bejr?.active) {
      const despawnIdx = bejrVoice.pickClipIndex("despawn");
      this._fx({ type: "bejr_despawn", voice: { category: "despawn", clipIdx: despawnIdx } });
    }
    this.state.bonusAwards = awards;
    this.state.screen = "game_over";
    this._commit();
    this.onGameOver?.(this.state);
  }
}
