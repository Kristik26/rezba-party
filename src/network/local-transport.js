import { BOT_NAMES, AVATARS, MAX_PLAYERS, randomRoomCode, sanitizeForDb, uid } from "../config/constants.js";

const CHANNEL_NAME = "rezba-party-v1";
const KEY_PREFIX = "rezba_room_";

/**
 * Lokální transport: funguje offline (sólo + boti) i mezi více panely prohlížeče
 * přes BroadcastChannel + localStorage.
 */
export class LocalTransport {
  constructor() {
    this.mode = "local";
    this.roomCode = null;
    this.myId = null;
    this.isHost = false;
    this.listeners = null;
    this.channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL_NAME) : null;
    this._lastSnapAt = 0;
    this._lastInputAt = 0;
    this._inputMap = {};

    this._onMessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg.roomCode !== this.roomCode) return;
      this._handleIncoming(msg);
    };

    if (this.channel) this.channel.addEventListener("message", this._onMessage);
    this._onStorage = (ev) => {
      if (!this.roomCode || ev.key !== KEY_PREFIX + this.roomCode) return;
      const room = this._loadRoom();
      if (room) this._emitRoom(room);
    };
    window.addEventListener("storage", this._onStorage);
  }

  subscribe(callbacks) {
    this.listeners = callbacks;
  }

  _storageKey(code = this.roomCode) {
    return `${KEY_PREFIX}${code}`;
  }

  _loadRoom(code = this.roomCode) {
    try {
      const raw = localStorage.getItem(this._storageKey(code));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  _saveRoom(room) {
    const clean = sanitizeForDb(room);
    try {
      localStorage.setItem(this._storageKey(room.meta.code), JSON.stringify(clean));
    } catch {
      // ignore quota errors
    }
    this._broadcast({ kind: "room_update", roomCode: room.meta.code, room: clean });
    this._emitRoom(clean);
  }

  _broadcast(msg) {
    if (this.channel) {
      try {
        this.channel.postMessage(msg);
      } catch {
        // ignore
      }
    }
  }

  _emitRoom(room) {
    if (!this.listeners || !room) return;
    this.isHost = room.meta?.hostId === this.myId;
    this.listeners.onRoom?.(room);
    if (room.state !== undefined) this.listeners.onState?.(room.state);
  }

  _handleIncoming(msg) {
    if (!this.listeners) return;
    if (msg.kind === "room_update" && msg.room) {
      this._emitRoom(msg.room);
    } else if (msg.kind === "action" && this.isHost) {
      this.listeners.onAction?.(msg.action);
    } else if (msg.kind === "input" && this.isHost) {
      this._inputMap[msg.playerId] = msg.input;
      this.listeners.onInputs?.({ ...this._inputMap });
    } else if (msg.kind === "mg_snap" && !this.isHost) {
      this.listeners.onMinigameSnapshot?.(msg.snap);
    } else if (msg.kind === "player_join" && this.isHost) {
      const room = this._loadRoom();
      if (!room) return;
      room.players = room.players || {};
      if (Object.keys(room.players).length >= MAX_PLAYERS && !room.players[msg.player.id]) return;
      room.players[msg.player.id] = msg.player;
      this._saveRoom(room);
    } else if (msg.kind === "player_leave" && this.isHost) {
      const room = this._loadRoom();
      if (!room || !room.players) return;
      delete room.players[msg.playerId];
      this._saveRoom(room);
    } else if (msg.kind === "player_ready" && this.isHost) {
      const room = this._loadRoom();
      if (!room || !room.players?.[msg.playerId]) return;
      room.players[msg.playerId].ready = Boolean(msg.ready);
      this._saveRoom(room);
    }
  }

  async createRoom(playerProfile, settings) {
    const code = randomRoomCode();
    this.roomCode = code;
    this.myId = playerProfile.id || uid("p");
    this.isHost = true;
    const room = {
      meta: {
        code,
        hostId: this.myId,
        status: "lobby",
        createdAt: Date.now(),
      },
      settings: {
        mode: settings.mode || "board",
        winCondition: settings.winCondition || "rounds",
        targetGoblets: Number(settings.targetGoblets) || 3,
        rounds: Number(settings.rounds) || 10,
        mimicsEnabled: settings.mimicsEnabled !== false,
        selectedMinigame: settings.selectedMinigame || "all",
      },
      players: {
        [this.myId]: {
          id: this.myId,
          name: playerProfile.name,
          avatar: playerProfile.avatar,
          isBot: false,
          ready: false,
          connected: true,
          joinedAt: Date.now(),
        },
      },
      state: null,
    };
    this._saveRoom(room);
    return { code, myId: this.myId, room };
  }

  async joinRoom(code, playerProfile) {
    const cleanCode = String(code || "").trim().toUpperCase();
    const room = this._loadRoom(cleanCode);
    if (!room) {
      throw new Error(`Lokální místnost "${cleanCode}" nebyla nalezena. (Mezi různými telefony použij Online režim Firebase.)`);
    }
    const players = room.players || {};
    if (Object.keys(players).length >= MAX_PLAYERS) {
      throw new Error("Místnost je plná (max. 8 hráčů).");
    }
    this.roomCode = cleanCode;
    this.myId = playerProfile.id || uid("p");
    this.isHost = room.meta?.hostId === this.myId;
    const player = {
      id: this.myId,
      name: playerProfile.name,
      avatar: playerProfile.avatar,
      isBot: false,
      ready: false,
      connected: true,
      joinedAt: Date.now(),
    };
    room.players = { ...players, [this.myId]: player };
    this._saveRoom(room);
    this._broadcast({ kind: "player_join", roomCode: cleanCode, player });
    return { code: cleanCode, myId: this.myId, room };
  }

  async addBot() {
    if (!this.isHost || !this.roomCode) return;
    const room = this._loadRoom();
    if (!room) return;
    const players = room.players || {};
    const count = Object.keys(players).length;
    if (count >= MAX_PLAYERS) return;
    const usedAvatars = new Set(Object.values(players).map((p) => p.avatar));
    const freeAv = AVATARS.find((a) => !usedAvatars.has(a.id)) || AVATARS[count % AVATARS.length];
    const usedNames = new Set(Object.values(players).map((p) => p.name));
    const freeName = BOT_NAMES.find((n) => !usedNames.has(n)) || `Bot ${count + 1}`;
    const id = uid("bot");
    room.players[id] = {
      id,
      name: freeName,
      avatar: freeAv.id,
      isBot: true,
      ready: true,
      connected: true,
      joinedAt: Date.now(),
    };
    this._saveRoom(room);
  }

  async setReady(ready) {
    if (!this.roomCode) return;
    const val = Boolean(ready);
    if (this.isHost) {
      const room = this._loadRoom();
      if (!room || !room.players?.[this.myId]) return;
      room.players[this.myId].ready = val;
      this._saveRoom(room);
    } else {
      this._broadcast({ kind: "player_ready", roomCode: this.roomCode, playerId: this.myId, ready: val });
    }
  }

  async removeBot(botId) {
    if (!this.isHost || !this.roomCode) return;
    const room = this._loadRoom();
    if (!room || !room.players?.[botId]?.isBot) return;
    delete room.players[botId];
    this._saveRoom(room);
  }

  async updateSettings(settings) {
    if (!this.isHost || !this.roomCode) return;
    const room = this._loadRoom();
    if (!room) return;
    room.settings = { ...(room.settings || {}), ...settings };
    this._saveRoom(room);
  }

  async setStatus(status) {
    if (!this.isHost || !this.roomCode) return;
    const room = this._loadRoom();
    if (!room) return;
    room.meta.status = status;
    this._saveRoom(room);
  }

  async setGameState(state) {
    if (!this.isHost || !this.roomCode) return;
    const room = this._loadRoom();
    if (!room) return;
    room.state = sanitizeForDb(state);
    this._saveRoom(room);
  }

  pushAction(action) {
    const payload = sanitizeForDb({
      ...action,
      id: uid("act"),
      playerId: this.myId,
      ts: Date.now(),
    });
    if (this.isHost) {
      this.listeners?.onAction?.(payload);
    } else {
      this._broadcast({ kind: "action", roomCode: this.roomCode, action: payload });
    }
  }

  setMinigameInput(input, force = false) {
    const now = performance.now();
    if (!this.isHost && !force && now - this._lastInputAt < 50) return;
    this._lastInputAt = now;
    const clean = {
      dx: Number((input.dx || 0).toFixed(2)),
      dy: Number((input.dy || 0).toFixed(2)),
      action: Boolean(input.action),
      actionSeq: input.actionSeq || 0,
      altSeq: input.altSeq || 0,
      tapSeq: input.tapSeq || 0,
      tapTargetId: input.tapTargetId || "",
      tapX: Number((input.tapX || 0).toFixed(1)),
      tapY: Number((input.tapY || 0).toFixed(1)),
      introReady: Boolean(input.introReady),
      introKey: String(input.introKey || ""),
      ts: Date.now(),
    };
    this._inputMap[this.myId] = clean;
    if (this.isHost) {
      this.listeners?.onInputs?.({ ...this._inputMap });
    } else {
      this._broadcast({ kind: "input", roomCode: this.roomCode, playerId: this.myId, input: clean });
    }
  }

  setMinigameSnapshot(snap, force = false) {
    const now = performance.now();
    if (!force && now - this._lastSnapAt < 68) return;
    this._lastSnapAt = now;
    this._broadcast({ kind: "mg_snap", roomCode: this.roomCode, snap: sanitizeForDb(snap) });
  }

  async clearMinigameRealtime() {
    this._inputMap = {};
  }

  async leaveRoom() {
    if (!this.roomCode) return;
    if (!this.isHost) {
      this._broadcast({ kind: "player_leave", roomCode: this.roomCode, playerId: this.myId });
    }
    this.roomCode = null;
    this.isHost = false;
    this._inputMap = {};
  }

  destroy() {
    if (this.channel) {
      this.channel.removeEventListener("message", this._onMessage);
      this.channel.close();
      this.channel = null;
    }
    window.removeEventListener("storage", this._onStorage);
  }
}
