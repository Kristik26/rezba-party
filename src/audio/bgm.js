import { sfx } from "./sfx.js";

const MUSIC_MUTE_KEY = "rezba_music_muted";

const INTENSE_MINIGAMES = new Set([
  "hot_bomb",
  "falling_tiles",
  "zombie_siege",
  "dark_hunt",
  "crusher_escape",
  "meteor_rain",
  "crowded_bunker",
  "gold_maze",
  "laser_spin",
  "bomb_arena",
  "neon_trails",
  "chain_flail",
]);

export function getMinigameMusicTheme(mgId) {
  return INTENSE_MINIGAMES.has(mgId) ? "intense" : "action";
}

// MIDI -> Hz
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Jemné, nevtíravé hudební smyčky (16 osminových kroků na smyčku)
const PATTERNS = {
  lobby: {
    bpm: 104,
    bass: [48, 0, 0, 55, 0, 0, 48, 0, 53, 0, 0, 48, 0, 55, 0, 0],
    mel:  [72, 0, 76, 79, 0, 76, 74, 0, 72, 0, 69, 72, 0, 74, 76, 0],
    pad:  [[60, 64, 67], [65, 69, 72]],
    perc: [1, 0, 0, 0, 2, 0, 1, 0, 1, 0, 0, 0, 2, 0, 0, 2],
  },
  board: {
    bpm: 108,
    bass: [48, 0, 55, 0, 50, 0, 55, 0, 53, 0, 60, 0, 55, 0, 52, 0],
    mel:  [72, 0, 74, 76, 79, 0, 76, 0, 77, 0, 76, 74, 72, 0, 67, 0],
    pad:  [[60, 64, 67, 71], [65, 69, 72]],
    perc: [1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 2, 2, 0],
  },
  action: {
    bpm: 122,
    bass: [43, 0, 43, 0, 47, 0, 50, 0, 48, 0, 48, 0, 50, 0, 55, 0],
    mel:  [71, 74, 0, 79, 76, 0, 74, 71, 72, 76, 0, 79, 78, 0, 74, 0],
    pad:  [[55, 59, 62], [60, 64, 67]],
    perc: [1, 0, 2, 0, 1, 2, 2, 0, 1, 0, 2, 0, 1, 0, 2, 2],
  },
  intense: {
    bpm: 116,
    bass: [38, 0, 38, 45, 38, 0, 41, 0, 34, 0, 34, 41, 36, 0, 43, 0],
    mel:  [69, 0, 72, 74, 72, 0, 69, 67, 65, 0, 69, 72, 70, 0, 67, 64],
    pad:  [[50, 53, 57], [46, 50, 53]],
    perc: [1, 0, 2, 1, 0, 2, 1, 0, 1, 0, 2, 1, 2, 0, 2, 2],
  },
  victory: {
    bpm: 96,
    bass: [48, 0, 0, 0, 53, 0, 0, 0, 55, 0, 0, 0, 48, 0, 0, 0],
    mel:  [72, 0, 76, 0, 79, 0, 84, 0, 79, 0, 76, 0, 72, 0, 0, 0],
    pad:  [[60, 64, 67, 71], [65, 69, 72, 76]],
    perc: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
};

class BackgroundMusic {
  constructor() {
    this.theme = "silent";
    this.musicMuted = localStorage.getItem(MUSIC_MUTE_KEY) === "1";
    this.master = null;
    this.filter = null;
    this.noiseBuf = null;
    this._timer = null;
    this._step = 0;
    this._nextTime = 0;
    this._boundCtx = null;

    sfx.onStateChange(() => this._syncAudioState());
    document.addEventListener("visibilitychange", () => this._syncAudioState());
  }

  isMuted() {
    return this.musicMuted;
  }

  toggleMute() {
    this.musicMuted = !this.musicMuted;
    localStorage.setItem(MUSIC_MUTE_KEY, this.musicMuted ? "1" : "0");
    sfx.unlock();
    this._syncAudioState();
    return this.musicMuted;
  }

  setTheme(theme) {
    if (!theme) theme = "silent";
    if (this.theme === theme) return;
    this.theme = theme;
    this._step = 0;
    this._nextTime = 0;
    this._syncAudioState();
  }

  syncVolume() {
    this._syncAudioState();
  }

  _ensureChain(ctx) {
    if (this._boundCtx === ctx && this.master) return;
    this._boundCtx = ctx;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 1350;
    this.filter.Q.value = 0.7;

    this.master = ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(this.filter);
    this.filter.connect(ctx.destination);

    // Malý šumový buffer pro tiché "brush" perkuse
    const len = Math.floor(ctx.sampleRate * 0.08);
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  }

  _shouldPlay() {
    const ctx = sfx.getContext();
    return (
      ctx &&
      ctx.state === "running" &&
      !document.hidden &&
      !this.musicMuted &&
      !sfx.isMuted() &&
      this.theme !== "silent" &&
      Boolean(PATTERNS[this.theme])
    );
  }

  _syncAudioState() {
    const ctx = sfx.getContext();
    if (!ctx) return;
    this._ensureChain(ctx);

    const play = this._shouldPlay();
    const target = play ? 0.085 : 0.0;
    try {
      this.master.gain.cancelScheduledValues(ctx.currentTime);
      this.master.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
    } catch {
      this.master.gain.value = target;
    }

    if (play) {
      if (!this._timer) {
        this._nextTime = Math.max(this._nextTime, ctx.currentTime + 0.06);
        this._timer = setInterval(() => this._schedule(), 110);
      }
    } else if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  _schedule() {
    if (!this._shouldPlay()) {
      this._syncAudioState();
      return;
    }
    const ctx = sfx.getContext();
    const pat = PATTERNS[this.theme];
    if (!pat) return;

    const stepDur = (60 / pat.bpm) / 2; // osmina
    if (this._nextTime < ctx.currentTime - 0.1) {
      this._nextTime = ctx.currentTime + 0.04;
    }

    while (this._nextTime < ctx.currentTime + 0.25) {
      const i = this._step % 16;
      const t = this._nextTime;

      // Jemný bas (sine)
      const bNote = pat.bass[i];
      if (bNote) this._pluck(ctx, hz(bNote), t, stepDur * 1.4, "sine", 0.36);

      // Marimba / kalimba melodie (triangle)
      const mNote = pat.mel[i];
      if (mNote) this._pluck(ctx, hz(mNote), t, stepDur * 0.92, "triangle", 0.22);

      // Měkký podkresový akord každých 8 kroků
      if (i % 8 === 0) {
        const chord = pat.pad[(i / 8) % pat.pad.length];
        for (const cn of chord) {
          this._padNote(ctx, hz(cn), t, stepDur * 7.6, 0.075);
        }
      }

      // Tiché perkuse (brush)
      const p = pat.perc[i];
      if (p === 1) this._brushKick(ctx, t);
      else if (p === 2) this._brushHat(ctx, t);

      this._step = (this._step + 1) % 32;
      this._nextTime += stepDur;
    }
  }

  _pluck(ctx, freq, t, dur, type, peak) {
    try {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    } catch { /* ignore */ }
  }

  _padNote(ctx, freq, t, dur, peak) {
    try {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.22);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    } catch { /* ignore */ }
  }

  _brushKick(ctx, t) {
    try {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(115, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.09);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.12);
    } catch { /* ignore */ }
  }

  _brushHat(ctx, t) {
    if (!this.noiseBuf) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 3400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.master);
      src.start(t);
    } catch { /* ignore */ }
  }
}

export const bgm = new BackgroundMusic();
