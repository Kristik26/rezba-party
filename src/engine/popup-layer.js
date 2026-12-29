import { PALETTE } from "./palette.js";

const MAX_POPUPS = 28;

/**
 * Sdílený pool vyskakujících textů (+1, -10 HP, STUN!) pro herní desku i všechny minihry.
 * Žádné vytváření/mazání DOM uzlů v průběhu akce — nulový GC lag na mobilech.
 */
export class WorldPopupSystem {
  constructor(sceneManager, containerEl) {
    this.sm = sceneManager;
    this.el = containerEl;
    this.pool = [];
    this._cursor = 0;

    if (this.el) {
      for (let i = 0; i < MAX_POPUPS; i++) {
        const node = document.createElement("div");
        node.className = "world-popup pooled-popup";
        node.style.display = "none";
        this.el.appendChild(node);
        this.pool.push({
          node,
          active: false,
          x: 0, y: 0, z: 0,
          age: 0,
          life: 1.05,
          rise: 1.85,
          scale: 1,
        });
      }
    }
  }

  spawn(x, y, z, text, { color = PALETTE.ui.gain, scale = 1, rise = 1.85, life = 1.05 } = {}) {
    if (!this.pool.length) return;
    const slot = this.pool[this._cursor];
    this._cursor = (this._cursor + 1) % MAX_POPUPS;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.age = 0;
    slot.life = Math.max(0.25, life);
    slot.rise = rise;
    slot.scale = scale;
    slot.node.textContent = text;
    slot.node.style.color = color;
    slot.node.style.display = "block";
    slot.node.style.opacity = "1";
  }

  spawnAtMesh(mesh, text, opts = {}) {
    if (!mesh) return;
    this.spawn(mesh.position.x, mesh.position.y + 2.25, mesh.position.z, text, opts);
  }

  update(dt) {
    for (let i = 0; i < this.pool.length; i++) {
      const s = this.pool[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        s.node.style.display = "none";
        continue;
      }
      const p = s.age / s.life;
      const easedRise = (1 - Math.pow(1 - p, 2.2)) * s.rise;
      const proj = this.sm.projectToScreen(s.x, s.y + easedRise, s.z);
      if (!proj.visible) {
        s.node.style.display = "none";
        continue;
      }
      // Pružný pop-in na začátku
      const pop = p < 0.16 ? 0.55 + Math.sin((p / 0.16) * Math.PI * 0.5) * 0.7 : Math.max(0.92, 1.25 - (p - 0.16) * 0.4);
      s.node.style.display = "block";
      s.node.style.left = `${proj.x}px`;
      s.node.style.top = `${proj.y}px`;
      s.node.style.opacity = String(p > 0.65 ? Math.max(0, 1 - (p - 0.65) / 0.35) : 1);
      s.node.style.transform = `translate(-50%, -50%) scale(${(pop * s.scale).toFixed(2)})`;
    }
  }

  clear() {
    for (const s of this.pool) {
      s.active = false;
      s.node.style.display = "none";
    }
  }
}
