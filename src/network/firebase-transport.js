import { BOT_NAMES, AVATARS, MAX_PLAYERS, randomRoomCode, sanitizeForDb, uid } from "../config/constants.js";

const FB_VERSION = "11.1.0";
let _fbCache = null;

async function loadFirebaseSdk(config) {
  if (_fbCache && _fbCache.configKey === `${config.projectId}|${config.databaseURL}`) {
    return _fbCache;
  }
  const [appMod, dbMod] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-database.js`),
  ]);
  const appName = `rezba_${config.projectId}`;
  const existing = appMod.getApps().find((a) => a.name === appName);
  const app = existing || appMod.initializeApp(config, appName);
  const db = dbMod.getDatabase(app, config.databaseURL);
  _fbCache = {
    configKey: `${config.projectId}|${config.databaseURL}`,
    app,
    db,
    ...dbMod,
  };
  return _fbCache;
}

/**
 * Online transport využívající Firebase Realtime Database.
 * Host-authoritative: host zapisuje canonical `state` a `mgSnap`,
 * ostatní posílají `actions` a `inputs/{playerId}`.
 */
export class FirebaseTransport {
  constructor(config) {
    this.mode = "firebase";
    this.config = config;
    this.fb = null;
    this.roomCode = null;
    this.myId = null;
    this.isHost = false;
    this.listeners = null;
    this._unsubs = [];
    this._roomCache = null;
    this._lastSnapAt = 0;
    this._lastInputAt = 0;
    this._remoteInputs = {};
    this._localInput = null;
  }

  _emitMergedInputs() {
    const merged = { ...(this._remoteInputs || {}) };
    if (this._localInput && this.myId) {
      merged[this.myId] = this._localInput;
    }
    this.listeners?.onInputs?.(merged);
  }

  subscribe(callbacks) {
    this.listeners = callbacks;
  }

  async _ensureSdk() {
    if (!this.fb) {
      this.fb = await loadFirebaseSdk(this.config);
    }
    return this.fb;
  }

  _roomPath(sub = "") {
    return sub ? `rooms/${this.roomCode}/${sub}` : `rooms/${this.roomCode}`;
  }

  _clearSubs() {
    for (const u of this._unsubs) {
      try {
        u();
      } catch {
        // ignore
      }
    }
    this._unsubs = [];
  }

  _attachListeners() {
    this._clearSubs();
    const { db, ref, onValue, onChildAdded, remove } = this.fb;

    const metaUnsub = onValue(ref(db, this._roomPath("meta")), (snap) => {
      const meta = snap.val();
      if (!meta) return;
      this._roomCache = { ...(this._roomCache || {}), meta };
      this.isHost = meta.hostId === this.myId;
      this.listeners?.onRoom?.(this._roomCache);
    });

    const playersUnsub = onValue(ref(db, this._roomPath("players")), (snap) => {
      const players = snap.val() || {};
      this._roomCache = { ...(this._roomCache || {}), players };
      this.listeners?.onRoom?.(this._roomCache);

      // Jednoduchá migrace hostitele, pokud předchozí host zmizí
      const hostId = this._roomCache?.meta?.hostId;
      if (hostId && !players[hostId]) {
        const humans = Object.values(players)
          .filter((p) => p && !p.isBot && p.connected !== false)
          .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
        if (humans[0] && humans[0].id === this.myId) {
          this.fb.set(ref(db, this._roomPath("meta/hostId")), this.myId).catch(() => {});
        }
      }
    });

    const settingsUnsub = onValue(ref(db, this._roomPath("settings")), (snap) => {
      const settings = snap.val() || {};
      this._roomCache = { ...(this._roomCache || {}), settings };
      this.listeners?.onRoom?.(this._roomCache);
    });

    const stateUnsub = onValue(ref(db, this._roomPath("state")), (snap) => {
      const state = snap.val();
      this._roomCache = { ...(this._roomCache || {}), state };
      this.listeners?.onState?.(state);
    });

    const actionsUnsub = onChildAdded(ref(db, this._roomPath("actions")), (snap) => {
      if (!this.isHost) return;
      const action = snap.val();
      if (action) {
        this.listeners?.onAction?.(action);
      }
      remove(snap.ref).catch(() => {});
    });

    const inputsUnsub = onValue(ref(db, this._roomPath("inputs")), (snap) => {
      if (!this.isHost) return;
      this._remoteInputs = snap.val() || {};
      this._emitMergedInputs();
    });

    const mgSnapUnsub = onValue(ref(db, this._roomPath("mgSnap")), (snap) => {
      if (this.isHost) return;
      const data = snap.val();
      if (data) this.listeners?.onMinigameSnapshot?.(data);
    });

    this._unsubs.push(metaUnsub, playersUnsub, settingsUnsub, stateUnsub, actionsUnsub, inputsUnsub, mgSnapUnsub);
  }

  async createRoom(playerProfile, settings) {
    const fb = await this._ensureSdk();
    const { db, ref, get, set, onDisconnect } = fb;

    let code = randomRoomCode();
    for (let i = 0; i < 6; i++) {
      const existsSnap = await get(ref(db, `rooms/${code}/meta`));
      if (!existsSnap.exists()) break;
      code = randomRoomCode();
    }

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
          name: String(playerProfile.name || "Hráč").slice(0, 20),
          avatar: playerProfile.avatar,
          isBot: false,
          ready: false,
          connected: true,
          joinedAt: Date.now(),
        },
      },
      state: null,
    };

    await set(ref(db, `rooms/${code}`), sanitizeForDb(room));
    try {
      onDisconnect(ref(db, `rooms/${code}/players/${this.myId}/connected`)).set(false);
    } catch {
      // ignore
    }
    this._roomCache = room;
    this._attachListeners();
    return { code, myId: this.myId, room };
  }

  async joinRoom(code, playerProfile) {
    const fb = await this._ensureSdk();
    const { db, ref, get, set, onDisconnect } = fb;
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(cleanCode)) {
      throw new Error("Kód místnosti musí mít přesně 4 znaky.");
    }

    const snap = await get(ref(db, `rooms/${cleanCode}`));
    if (!snap.exists()) {
      throw new Error(`Online místnost "${cleanCode}" neexistuje.`);
    }
    const room = snap.val();
    const players = room.players || {};
    if (Object.keys(players).length >= MAX_PLAYERS) {
      throw new Error("Místnost je plná (max. 8 hráčů).");
    }

    this.roomCode = cleanCode;
    this.myId = playerProfile.id || uid("p");
    this.isHost = room.meta?.hostId === this.myId;

    const player = {
      id: this.myId,
      name: String(playerProfile.name || "Hráč").slice(0, 20),
      avatar: playerProfile.avatar,
      isBot: false,
      ready: false,
      connected: true,
      joinedAt: Date.now(),
    };
    await set(ref(db, `rooms/${cleanCode}/players/${this.myId}`), sanitizeForDb(player));
    try {
      onDisconnect(ref(db, `rooms/${cleanCode}/players/${this.myId}/connected`)).set(false);
    } catch {
      // ignore
    }

    room.players = { ...players, [this.myId]: player };
    this._roomCache = room;
    this._attachListeners();
    return { code: cleanCode, myId: this.myId, room };
  }

  async addBot() {
    if (!this.isHost || !this.roomCode || !this.fb) return;
    const players = this._roomCache?.players || {};
    const count = Object.keys(players).length;
    if (count >= MAX_PLAYERS) return;
    const usedAvatars = new Set(Object.values(players).map((p) => p.avatar));
    const freeAv = AVATARS.find((a) => !usedAvatars.has(a.id)) || AVATARS[count % AVATARS.length];
    const usedNames = new Set(Object.values(players).map((p) => p.name));
    const freeName = BOT_NAMES.find((n) => !usedNames.has(n)) || `Bot ${count + 1}`;
    const id = uid("bot");
    const bot = {
      id,
      name: freeName,
      avatar: freeAv.id,
      isBot: true,
      ready: true,
      connected: true,
      joinedAt: Date.now(),
    };
    await this.fb.set(this.fb.ref(this.fb.db, this._roomPath(`players/${id}`)), sanitizeForDb(bot));
  }

  async setReady(ready) {
    if (!this.roomCode || !this.fb) return;
    await this.fb.set(this.fb.ref(this.fb.db, this._roomPath(`players/${this.myId}/ready`)), Boolean(ready));
  }

  async removeBot(botId) {
    if (!this.isHost || !this.roomCode || !this.fb) return;
    if (!this._roomCache?.players?.[botId]?.isBot) return;
    await this.fb.remove(this.fb.ref(this.fb.db, this._roomPath(`players/${botId}`)));
  }

  async updateSettings(settings) {
    if (!this.isHost || !this.roomCode || !this.fb) return;
    const merged = { ...(this._roomCache?.settings || {}), ...settings };
    await this.fb.set(this.fb.ref(this.fb.db, this._roomPath("settings")), sanitizeForDb(merged));
  }

  async setStatus(status) {
    if (!this.isHost || !this.roomCode || !this.fb) return;
    await this.fb.set(this.fb.ref(this.fb.db, this._roomPath("meta/status")), String(status));
  }

  async setGameState(state) {
    if (!this.isHost || !this.roomCode || !this.fb) return;
    await this.fb.set(this.fb.ref(this.fb.db, this._roomPath("state")), sanitizeForDb(state));
  }

  pushAction(action) {
    if (!this.roomCode) return;
    const payload = sanitizeForDb({
      ...action,
      id: uid("act"),
      playerId: this.myId,
      ts: Date.now(),
    });
    if (this.isHost) {
      this.listeners?.onAction?.(payload);
    } else if (this.fb) {
      this.fb.push(this.fb.ref(this.fb.db, this._roomPath("actions")), payload).catch(() => {});
    }
  }

  setMinigameInput(input, force = false) {
    const now = performance.now();
    if (!this.isHost && !force && now - this._lastInputAt < 55) return;
    this._lastInputAt = now;
    const clean = sanitizeForDb({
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
    });
    if (this.isHost) {
      this._localInput = clean;
      this._emitMergedInputs();
    } else if (this.fb) {
      this.fb.set(this.fb.ref(this.fb.db, this._roomPath(`inputs/${this.myId}`)), clean).catch(() => {});
    }
  }

  setMinigameSnapshot(snap, force = false) {
    if (!this.isHost || !this.roomCode || !this.fb) return;
    const now = performance.now();
    if (!force && now - this._lastSnapAt < 72) return;
    this._lastSnapAt = now;
    this.fb.set(this.fb.ref(this.fb.db, this._roomPath("mgSnap")), sanitizeForDb(snap)).catch(() => {});
  }

  async clearMinigameRealtime() {
    this._remoteInputs = {};
    this._localInput = null;
    if (!this.isHost || !this.roomCode || !this.fb) return;
    await Promise.all([
      this.fb.remove(this.fb.ref(this.fb.db, this._roomPath("inputs"))).catch(() => {}),
      this.fb.remove(this.fb.ref(this.fb.db, this._roomPath("mgSnap"))).catch(() => {}),
    ]);
  }

  async leaveRoom() {
    const code = this.roomCode;
    const id = this.myId;
    this._clearSubs();
    if (this.fb && code && id) {
      try {
        await this.fb.remove(this.fb.ref(this.fb.db, `rooms/${code}/players/${id}`));
      } catch {
        // ignore
      }
    }
    this.roomCode = null;
    this.isHost = false;
    this._roomCache = null;
    this._remoteInputs = {};
    this._localInput = null;
  }

  destroy() {
    this._clearSubs();
  }
}
