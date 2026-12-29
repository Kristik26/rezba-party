import { sfx } from "./sfx.js";

/**
 * Hlasové hlášky bosse Bejr-Trolla (relativní cesty pro GitHub Pages subpath).
 */
export const BEJR_VOICE_CLIPS = {
  spawn: [
    "./audio/bejr/spawn/spawn_01.mp3",
    "./audio/bejr/spawn/spawn_02.mp3",
    "./audio/bejr/spawn/spawn_03.mp3",
  ],
  greet: [
    "./audio/bejr/greet/greet_01.mp3",
    "./audio/bejr/greet/greet_02.mp3",
    "./audio/bejr/greet/greet_03.mp3",
    "./audio/bejr/greet/greet_04.mp3",
  ],
  attack: [
    "./audio/bejr/attack/attack_01.mp3",
    "./audio/bejr/attack/attack_02.mp3",
    "./audio/bejr/attack/attack_03.mp3",
    "./audio/bejr/attack/attack_04.mp3",
  ],
  knockout: [
    "./audio/bejr/knockout/knockout_01.mp3",
    "./audio/bejr/knockout/knockout_02.mp3",
    "./audio/bejr/knockout/knockout_03.mp3",
  ],
  despawn: [
    "./audio/bejr/despawn/despawn_01.mp3",
    "./audio/bejr/despawn/despawn_02.mp3",
  ],
};

export const BEJR_VOICE_DURATIONS_MS = {
  spawn: [7000, 5900, 8300],
  greet: [2100, 4900, 1950, 2600],
  attack: [1350, 4450, 4200, 3400],
  knockout: [4600, 2550, 2950],
  despawn: [1800, 5800],
};

export function getBejrClipDurationMs(category, idx) {
  const list = BEJR_VOICE_DURATIONS_MS[category];
  if (!list || list.length === 0) return 2500;
  if (Number.isInteger(idx) && idx >= 0 && idx < list.length) return list[idx];
  return Math.max(...list);
}

/**
 * Priorita hlášek: vyšší priorita okamžitě přeruší nižší.
 * KNOCKOUT (4) > ATTACK (3) > SPAWN / DESPAWN (2) > GREET (1)
 */
export const BEJR_VOICE_PRIORITY = {
  greet: 1,
  despawn: 2,
  spawn: 2,
  attack: 3,
  knockout: 4,
};

export const BEJR_VOICE_VOLUME = 0.32;

export class BejrVoiceManager {
  constructor({ isMutedFn = null, createAudioFn = null, volume = BEJR_VOICE_VOLUME } = {}) {
    this._useDefaultSfx = isMutedFn === null;
    this._isMutedFn = isMutedFn || (() => sfx.isMuted());
    this._createAudioFn =
      createAudioFn ||
      ((url) => (typeof Audio !== "undefined" ? new Audio(url) : null));
    this.volume = Math.max(0, Math.min(1, Number(volume) || BEJR_VOICE_VOLUME));
    this._lastIndexByCategory = {};
    this._audioCache = new Map();
    this._currentAudio = null;
    this._currentCategory = null;
    this._currentPriority = 0;
    this._doneWaiters = [];

    if (this._useDefaultSfx && typeof sfx.onStateChange === "function") {
      sfx.onStateChange(({ muted }) => {
        if (muted) this.stop();
      });
    }
  }

  /**
   * Vybere náhodný index klipu v dané kategorii — nikdy stejný dvakrát po sobě.
   */
  pickClipIndex(category) {
    const list = BEJR_VOICE_CLIPS[category];
    if (!list || list.length === 0) return -1;
    if (list.length === 1) {
      this._lastIndexByCategory[category] = 0;
      return 0;
    }
    const prev = this._lastIndexByCategory[category];
    let idx = Math.floor(Math.random() * list.length);
    if (idx === prev) {
      const shift = 1 + Math.floor(Math.random() * (list.length - 1));
      idx = (prev + shift) % list.length;
    }
    this._lastIndexByCategory[category] = idx;
    return idx;
  }

  _isCurrentlyPlaying() {
    const a = this._currentAudio;
    return Boolean(a && !a.paused && !a.ended);
  }

  _getAudio(url) {
    if (this._audioCache.has(url)) return this._audioCache.get(url);
    const audio = this._createAudioFn(url);
    if (audio) {
      audio.preload = "auto";
      this._audioCache.set(url, audio);
    }
    return audio;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number(v)));
    if (this._currentAudio) {
      try { this._currentAudio.volume = this.volume; } catch { /* ignore */ }
    }
  }

  play(category, forcedIdx = null) {
    const list = BEJR_VOICE_CLIPS[category];
    if (!list || list.length === 0) {
      return { played: false, reason: "unknown_category" };
    }
    if (this._isMutedFn()) {
      return { played: false, reason: "muted" };
    }

    const priority = BEJR_VOICE_PRIORITY[category] ?? 1;
    if (this._isCurrentlyPlaying()) {
      if (priority < this._currentPriority) {
        return {
          played: false,
          reason: "lower_priority",
          activeCategory: this._currentCategory,
          activePriority: this._currentPriority,
        };
      }
      // Přerušíme předchozí klip, ale neukončujeme _doneWaiters (čeká se až domluví nový klip)
      this._pauseCurrentOnly();
    }

    let idx;
    if (
      forcedIdx !== null &&
      forcedIdx !== undefined &&
      Number.isInteger(forcedIdx) &&
      forcedIdx >= 0 &&
      forcedIdx < list.length
    ) {
      idx = forcedIdx;
      this._lastIndexByCategory[category] = idx;
    } else {
      idx = this.pickClipIndex(category);
    }

    const url = list[idx];
    const audio = this._getAudio(url);
    if (!audio) {
      return { played: false, reason: "no_audio_backend", category, index: idx, url, priority };
    }

    this._currentAudio = audio;
    this._currentCategory = category;
    this._currentPriority = priority;

    try {
      audio.volume = this.volume;
      audio.currentTime = 0;
    } catch {
      /* ignore seek errors before metadata */
    }

    const clearIfCurrent = () => {
      if (this._currentAudio === audio) {
        this._currentAudio = null;
        this._currentCategory = null;
        this._currentPriority = 0;
        this._resolveWaiters();
      }
    };
    audio.onended = clearIfCurrent;
    audio.onerror = clearIfCurrent;

    try {
      const p = audio.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          clearIfCurrent();
        });
      }
    } catch {
      clearIfCurrent();
      return { played: false, reason: "play_error", category, index: idx, url, priority };
    }

    return { played: true, category, index: idx, url, priority };
  }

  _resolveWaiters() {
    if (!this._doneWaiters || this._doneWaiters.length === 0) return;
    const list = this._doneWaiters.splice(0, this._doneWaiters.length);
    for (const fn of list) {
      try { fn(); } catch { /* ignore */ }
    }
  }

  _pauseCurrentOnly() {
    const a = this._currentAudio;
    this._currentAudio = null;
    this._currentCategory = null;
    this._currentPriority = 0;
    if (!a) return;
    try {
      a.onended = null;
      a.onerror = null;
      a.pause();
      a.currentTime = 0;
    } catch {
      /* ignore */
    }
  }

  /**
   * Vrátí Promise, která se vyřeší, jakmile dohraje aktuální hláška (včetně případného přerušení vyšší prioritou).
   */
  waitUntilDone(maxWaitMs = 9000) {
    if (!this._isCurrentlyPlaying()) return Promise.resolve();
    return new Promise((resolve) => {
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        const idx = this._doneWaiters.indexOf(done);
        if (idx >= 0) this._doneWaiters.splice(idx, 1);
        resolve();
      };
      const timer = setTimeout(done, Math.max(0, maxWaitMs));
      this._doneWaiters.push(done);
    });
  }

  stop() {
    this._pauseCurrentOnly();
    this._resolveWaiters();
  }
}

export const bejrVoice = new BejrVoiceManager();
