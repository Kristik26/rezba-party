const MUTE_KEY = "rezba_muted";

class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem(MUTE_KEY) === "1";
    this._listeners = [];
    this._unlockBound = () => this.unlock();
    window.addEventListener("pointerdown", this._unlockBound, { passive: true });
    window.addEventListener("keydown", this._unlockBound, { passive: true });
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch {
        return;
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().then(() => this._emitState()).catch(() => {});
    } else if (this.ctx && this.ctx.state === "running") {
      this._emitState();
    }
  }

  getContext() {
    return this.ctx;
  }

  onStateChange(cb) {
    if (typeof cb === "function") this._listeners.push(cb);
  }

  _emitState() {
    for (const cb of this._listeners) {
      try { cb({ ctx: this.ctx, muted: this.muted }); } catch { /* ignore */ }
    }
  }

  isMuted() {
    return this.muted;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
    if (!this.muted) this.playClick();
    this._emitState();
    return this.muted;
  }

  _tone({ type = "sine", f1 = 440, f2 = null, dur = 0.12, gain = 0.14, delay = 0 }) {
    if (this.muted) return;
    if (!this.ctx || this.ctx.state !== "running") return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, t0);
    if (f2 !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(25, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise({ dur = 0.2, gain = 0.18, filterFreq = 800, delay = 0 }) {
    if (this.muted || !this.ctx || this.ctx.state !== "running") return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(filterFreq, t0);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(t0);
  }

  playClick() {
    this._tone({ type: "triangle", f1: 620, f2: 460, dur: 0.06, gain: 0.09 });
  }

  playDiceTick() {
    this._tone({ type: "square", f1: 300 + Math.random() * 260, dur: 0.04, gain: 0.05 });
  }

  playHop() {
    this._tone({ type: "sine", f1: 280, f2: 520, dur: 0.09, gain: 0.1 });
  }

  playCoin() {
    this._tone({ type: "sine", f1: 880, f2: 1180, dur: 0.08, gain: 0.12 });
    this._tone({ type: "sine", f1: 1320, dur: 0.14, gain: 0.1, delay: 0.06 });
  }

  playHit() {
    this._noise({ dur: 0.12, gain: 0.2, filterFreq: 1400 });
    this._tone({ type: "sawtooth", f1: 210, f2: 75, dur: 0.14, gain: 0.14 });
  }

  playExplosion() {
    this._noise({ dur: 0.42, gain: 0.3, filterFreq: 480 });
    this._tone({ type: "sawtooth", f1: 140, f2: 38, dur: 0.38, gain: 0.2 });
  }

  playHeal() {
    this._tone({ type: "sine", f1: 440, f2: 660, dur: 0.12, gain: 0.1 });
    this._tone({ type: "sine", f1: 660, f2: 880, dur: 0.16, gain: 0.1, delay: 0.09 });
  }

  playGoblet() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this._tone({ type: "triangle", f1: f, dur: 0.24, gain: 0.14, delay: i * 0.08 });
    });
  }

  playCountdown(final = false) {
    this._tone({
      type: final ? "triangle" : "sine",
      f1: final ? 880 : 440,
      f2: final ? 1175 : 440,
      dur: final ? 0.28 : 0.13,
      gain: 0.15,
    });
  }

  playBuzzer() {
    this._tone({ type: "sawtooth", f1: 165, f2: 120, dur: 0.26, gain: 0.16 });
    this._tone({ type: "sawtooth", f1: 155, f2: 110, dur: 0.26, gain: 0.12, delay: 0.03 });
  }

  playVictory() {
    const seq = [523.25, 659.25, 783.99, 659.25, 1046.5];
    const delays = [0, 0.11, 0.22, 0.34, 0.46];
    seq.forEach((f, i) => {
      this._tone({ type: "triangle", f1: f, dur: i === 4 ? 0.5 : 0.15, gain: 0.16, delay: delays[i] });
    });
  }
}

export const sfx = new SoundFX();
