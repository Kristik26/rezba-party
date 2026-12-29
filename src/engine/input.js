import { clamp } from "../config/constants.js";

/**
 * Mobilní multi-touch ovládání:
 * - "action": virtuální joystick + akční tlačítko (s pointer capture pro hold-to-charge!)
 * - "reflex": jedno obří reflexní tlačítko (Divoký výstřel)
 * - "red_green": hold tlačítko DRŽ = BĚŽ! + tlačítko KAMÍNEK (altSeq)
 * - "rocket": rychlé ťukání PUMPUJ! + vyskakovací tlačítko SABOTÁŽ! (altSeq)
 * Fallback na klávesnici (WASD/šipky + Mezerník + E/Shift).
 */
export class InputController {
  constructor() {
    this.touchWrap = document.getElementById("touch-controls");
    this.joyZone = document.getElementById("joystick-zone");
    this.joyHint = document.getElementById("joystick-hint");
    this.joyBase = document.getElementById("joystick-base");
    this.joyThumb = document.getElementById("joystick-thumb");
    this.actionBtn = document.getElementById("action-btn");
    this.actionIcon = document.getElementById("action-btn-icon");
    this.actionLabel = document.getElementById("action-btn-label");
    this.cooldownCircle = this.actionBtn?.querySelector(".cooldown-ring circle");

    this.altActionBtn = document.getElementById("alt-action-btn");
    this.altActionIcon = document.getElementById("alt-action-icon");
    this.altActionLabel = document.getElementById("alt-action-label");
    this.altActionCooldownCircle = this.altActionBtn?.querySelector(".cooldown-ring circle");

    this.reflexWrap = document.getElementById("reflex-control");
    this.reflexBtn = document.getElementById("reflex-btn");
    this.reflexText = document.getElementById("reflex-btn-text");

    this.rgWrap = document.getElementById("red-green-control");
    this.rgRunBtn = document.getElementById("rg-run-btn");
    this.rgRunText = document.getElementById("rg-run-text");
    this.rgPebbleBtn = document.getElementById("rg-pebble-btn");
    this.rgCooldownCircle = this.rgPebbleBtn?.querySelector(".cooldown-ring circle");

    this.rocketWrap = document.getElementById("rocket-control");
    this.rocketTapBtn = document.getElementById("rocket-tap-btn");
    this.rocketSabotageBtn = document.getElementById("rocket-sabotage-btn");

    this.joyPointerId = null;
    this.actionPointerId = null;
    this.rgPointerId = null;
    this.joyOriginX = 0;
    this.joyOriginY = 0;
    this.joyRadius = 46;
    this.touchDx = 0;
    this.touchDy = 0;

    this.keys = new Set();
    this.actionPressed = false;
    this.actionSeq = 0;
    this.altSeq = 0;
    this.tapSeq = 0;
    this.tapTargetId = "";
    this.tapX = 0;
    this.tapY = 0;
    this.onReflexTap = null;
    this.mode = "none";
    this._wasCooling = false;
    this._wasAltCooling = false;

    this._bindEvents();
  }

  _bindEvents() {
    this.joyZone.addEventListener("pointerdown", (e) => {
      if (this.joyPointerId !== null) return;
      e.preventDefault();
      this.joyPointerId = e.pointerId;
      this.joyZone.setPointerCapture?.(e.pointerId);
      const rect = this.joyZone.getBoundingClientRect();
      this.joyOriginX = e.clientX;
      this.joyOriginY = e.clientY;
      this.joyBase.style.left = `${e.clientX - rect.left}px`;
      this.joyBase.style.top = `${e.clientY - rect.top}px`;
      this.joyBase.classList.remove("hidden");
      this.joyBase.classList.add("active");
      this.joyHint?.classList.add("hidden");
      this.joyThumb.style.transform = `translate(0px, 0px)`;
      this.touchDx = 0;
      this.touchDy = 0;
    });

    this.joyZone.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      const rawX = e.clientX - this.joyOriginX;
      const rawY = e.clientY - this.joyOriginY;
      const dist = Math.hypot(rawX, rawY);
      const max = this.joyRadius;
      const scale = dist > max ? max / dist : 1;
      const cx = rawX * scale;
      const cy = rawY * scale;
      this.joyThumb.style.transform = `translate(${cx}px, ${cy}px)`;
      this.joyBase.style.setProperty("--jx", `${(cx / max).toFixed(2)}`);
      this.joyBase.style.setProperty("--jy", `${(cy / max).toFixed(2)}`);
      this.touchDx = clamp(cx / max, -1, 1);
      this.touchDy = clamp(cy / max, -1, 1);
    });

    const endJoy = (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.touchDx = 0;
      this.touchDy = 0;
      this.joyBase.classList.add("hidden");
      this.joyBase.classList.remove("active");
      this.joyHint?.classList.remove("hidden");
      this.joyThumb.style.transform = `translate(0px, 0px)`;
    };
    this.joyZone.addEventListener("pointerup", endJoy);
    this.joyZone.addEventListener("pointercancel", endJoy);

    // Akční tlačítko s pointerCapture pro spolehlivé hold-to-charge
    this.actionBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.actionPointerId = e.pointerId;
      this.actionBtn.setPointerCapture?.(e.pointerId);
      this.actionPressed = true;
      this.actionSeq += 1;
      this.actionBtn.classList.add("pressed");
    });
    const endAction = (e) => {
      if (this.actionPointerId !== null && e.pointerId !== this.actionPointerId) return;
      this.actionPointerId = null;
      this.actionPressed = false;
      this.actionBtn.classList.remove("pressed");
    };
    this.actionBtn.addEventListener("pointerup", endAction);
    this.actionBtn.addEventListener("pointercancel", endAction);

    // Sekundární tlačítko RÁNA (melee úder v arénách)
    this.altActionBtn?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.altActionBtn.setPointerCapture?.(e.pointerId);
      this.altSeq += 1;
      this.altActionBtn.classList.add("pressed");
    });
    const endAltAction = () => {
      this.altActionBtn?.classList.remove("pressed");
    };
    this.altActionBtn?.addEventListener("pointerup", endAltAction);
    this.altActionBtn?.addEventListener("pointercancel", endAltAction);

    // Reflex tlačítko
    this.reflexBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.actionSeq += 1;
      this.onReflexTap?.();
    });

    // Červená, zelená... BUM!
    this.rgRunBtn?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.rgPointerId = e.pointerId;
      this.rgRunBtn.setPointerCapture?.(e.pointerId);
      this.actionPressed = true;
      this.actionSeq += 1;
      this.rgRunBtn.classList.add("pressed");
    });
    const endRg = (e) => {
      if (this.rgPointerId !== null && e.pointerId !== this.rgPointerId) return;
      this.rgPointerId = null;
      this.actionPressed = false;
      this.rgRunBtn.classList.remove("pressed");
    };
    this.rgRunBtn?.addEventListener("pointerup", endRg);
    this.rgRunBtn?.addEventListener("pointercancel", endRg);

    this.rgPebbleBtn?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.altSeq += 1;
    });

    // Raketové prsty
    this.rocketTapBtn?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.actionSeq += 1;
    });
    this.rocketSabotageBtn?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.altSeq += 1;
      this.rocketSabotageBtn.classList.add("hidden");
    });

    // Klávesnice fallback
    window.addEventListener("keydown", (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
        if (this.mode !== "none") e.preventDefault();
      }
      if (!this.keys.has(k) && (k === " " || k === "enter" || k === "w" || k === "arrowup")) {
        if (k === " " || k === "enter" || this.mode === "red_green") {
          this.actionPressed = true;
          this.actionSeq += 1;
          this.actionBtn?.classList.add("pressed");
          if (this.mode === "reflex") this.onReflexTap?.();
        }
      }
      if (!this.keys.has(k) && (k === "e" || k === "shift")) {
        this.altSeq += 1;
        this.altActionBtn?.classList.add("pressed");
      }
      this.keys.add(k);
    });

    window.addEventListener("keyup", (e) => {
      const k = e.key.toLowerCase();
      this.keys.delete(k);
      if (k === " " || k === "enter" || (this.mode === "red_green" && (k === "w" || k === "arrowup"))) {
        this.actionPressed = false;
        this.actionBtn?.classList.remove("pressed");
      }
      if (k === "e" || k === "shift") {
        this.altActionBtn?.classList.remove("pressed");
      }
    });
  }

  reportTap(targetId = "", xPct = 50, yPct = 50) {
    this.tapSeq += 1;
    this.tapTargetId = String(targetId);
    this.tapX = Number(xPct);
    this.tapY = Number(yPct);
  }

  triggerActionTap() {
    this.actionSeq += 1;
  }

  setMode(mode, opts = {}) {
    this.mode = mode;
    this.touchWrap.classList.toggle("hidden", mode !== "action");
    this.reflexWrap.classList.toggle("hidden", mode !== "reflex");
    this.rgWrap?.classList.toggle("hidden", mode !== "red_green");
    this.rocketWrap?.classList.toggle("hidden", mode !== "rocket");
    this.actionPressed = false;
    this.actionPointerId = null;
    this.rgPointerId = null;

    if (mode === "action") {
      this.actionLabel.textContent = opts.actionLabel || "ŠŤOUCH";
      this.actionIcon.textContent = opts.actionIcon || "💥";
      this.setCooldown(0);
      if (this.altActionBtn) {
        const hasAlt = Boolean(opts.altLabel);
        this.altActionBtn.classList.toggle("hidden", !hasAlt);
        if (hasAlt) {
          this.altActionLabel.textContent = opts.altLabel;
          this.altActionIcon.textContent = opts.altIcon || "👊";
          this.setAltCooldown(0);
        }
      }
    } else if (this.altActionBtn) {
      this.altActionBtn.classList.add("hidden");
    }
    if (mode === "rocket") {
      this.setRocketSabotage(false);
    }
    if (mode === "red_green") {
      this.setAltCooldown(0);
      this.setRedGreenLabel("", "DRŽ = BĚŽ!");
    }
    if (mode !== "action") {
      this.joyPointerId = null;
      this.touchDx = 0;
      this.touchDy = 0;
      this.joyBase.classList.add("hidden");
      this.joyBase.classList.remove("active");
      this.joyHint?.classList.remove("hidden");
    }
  }

  setCooldown(fraction) {
    if (!this.cooldownCircle) return;
    const f = clamp(fraction, 0, 1);
    const circ = 283;
    this.cooldownCircle.style.strokeDashoffset = String(circ * f);
    const cooling = f > 0.05;
    if (this._wasCooling && !cooling) {
      this.actionBtn.classList.remove("ready-pop");
      void this.actionBtn.offsetWidth;
      this.actionBtn.classList.add("ready-pop");
    }
    this._wasCooling = cooling;
    this.actionBtn.classList.toggle("cooling", cooling);
  }

  setAltCooldown(fraction) {
    const f = clamp(fraction, 0, 1);
    const offset = String(283 * f);
    const cooling = f > 0.05;
    if (this.rgCooldownCircle && this.rgPebbleBtn) {
      this.rgCooldownCircle.style.strokeDashoffset = offset;
      this.rgPebbleBtn.classList.toggle("cooling", cooling);
    }
    if (this.altActionCooldownCircle && this.altActionBtn) {
      this.altActionCooldownCircle.style.strokeDashoffset = offset;
      if (this._wasAltCooling && !cooling) {
        this.altActionBtn.classList.remove("ready-pop");
        void this.altActionBtn.offsetWidth;
        this.altActionBtn.classList.add("ready-pop");
      }
      this._wasAltCooling = cooling;
      this.altActionBtn.classList.toggle("cooling", cooling);
    }
  }

  setRedGreenLabel(cls, text) {
    if (!this.rgRunBtn || !this.rgRunText) return;
    this.rgRunBtn.className = `rg-run-btn ${cls}${this.actionPressed ? " pressed" : ""}`;
    this.rgRunText.textContent = text;
  }

  setRocketSabotage(visible, xPct = 50, yPct = 42) {
    if (!this.rocketSabotageBtn) return;
    this.rocketSabotageBtn.classList.toggle("hidden", !visible);
    if (visible) {
      this.rocketSabotageBtn.style.left = `${xPct}%`;
      this.rocketSabotageBtn.style.top = `${yPct}%`;
    }
  }

  setReflexState(cls, text) {
    this.reflexBtn.className = `reflex-btn ${cls}`;
    this.reflexText.textContent = text;
  }

  getState() {
    let kx = 0;
    let ky = 0;
    if (this.keys.has("a") || this.keys.has("arrowleft")) kx -= 1;
    if (this.keys.has("d") || this.keys.has("arrowright")) kx += 1;
    if (this.keys.has("w") || this.keys.has("arrowup")) ky -= 1;
    if (this.keys.has("s") || this.keys.has("arrowdown")) ky += 1;
    if (kx !== 0 && ky !== 0) {
      const inv = 1 / Math.SQRT2;
      kx *= inv;
      ky *= inv;
    }
    const dx = Math.abs(this.touchDx) > 0.08 ? this.touchDx : kx;
    const dy = Math.abs(this.touchDy) > 0.08 ? this.touchDy : ky;
    return {
      dx: clamp(dx, -1, 1),
      dy: clamp(dy, -1, 1),
      action: this.actionPressed,
      actionSeq: this.actionSeq,
      altSeq: this.altSeq,
      tapSeq: this.tapSeq,
      tapTargetId: this.tapTargetId,
      tapX: this.tapX,
      tapY: this.tapY,
    };
  }
}
