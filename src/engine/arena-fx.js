import * as THREE from "three";

let _crackTex = null;

/**
 * Sdílená procedura pro texturu prasklin (použitelné na propadající se dlaždice i praskající led).
 */
export function getCrackTexture() {
  if (_crackTex) return _crackTex;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 256, 256);

  const lines = [
    [[128, 128], [96, 86], [52, 62], [18, 22]],
    [[128, 128], [164, 92], [204, 70], [238, 38]],
    [[128, 128], [110, 174], [84, 212], [62, 244]],
    [[128, 128], [170, 166], [218, 198], [244, 232]],
    [[96, 86], [78, 118], [42, 134]],
    [[164, 92], [188, 128], [228, 124]],
  ];

  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  // Jemná žhavá obruba
  ctx.strokeStyle = "rgba(251, 146, 60, 0.55)";
  ctx.lineWidth = 10;
  for (const pts of lines) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }
  // Ostrá tmavá trhlina uvnitř
  ctx.strokeStyle = "rgba(15, 23, 42, 0.92)";
  ctx.lineWidth = 4.5;
  for (const pts of lines) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.userData = { shared: true };
  _crackTex = tex;
  return tex;
}

/**
 * Sdílený telegraf nebezpečné zóny (dopad meteoritu, výbuch bomby, zničení bunkru).
 * Vrací THREE.Group s vnějším pulzujícím kruhem a vnitřní plnící se výplní.
 */
export function createDangerZone(radius = 2.0, { color = 0xef4444, fillColor = 0xfca5a5 } = {}) {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.88, radius, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = 0.04;

  const fill = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.88, 28),
    new THREE.MeshBasicMaterial({ color: fillColor, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
  );
  fill.rotation.x = -Math.PI / 2;
  fill.position.y = 0.032;
  fill.scale.setScalar(0.06);

  const ticks = new THREE.Group();
  const tickMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const t = new THREE.Mesh(new THREE.PlaneGeometry(radius * 0.22, 0.08), tickMat);
    t.rotation.x = -Math.PI / 2;
    t.rotation.z = -a;
    t.position.set(Math.cos(a) * radius * 0.94, 0.046, Math.sin(a) * radius * 0.94);
    ticks.add(t);
  }

  g.add(fill, outer, ticks);
  g.userData = { fill, outer, ticks, radius };
  return g;
}

export function updateDangerZone(group, progress, elapsed = 0) {
  const u = group?.userData;
  if (!u) return;
  const p = Math.max(0, Math.min(1, progress || 0));
  u.fill.scale.setScalar(Math.max(0.05, p));
  u.fill.material.opacity = 0.16 + p * 0.48;
  const fastPulse = p > 0.72 ? (Math.sin(elapsed * 26) > 0 ? 1.0 : 0.45) : (0.75 + Math.sin(elapsed * 8) * 0.18);
  u.outer.material.opacity = fastPulse;
  u.ticks.rotation.y = elapsed * (1.2 + p * 2.5);
}

/**
 * Sdílený 3D okraj a podstava arény (dává platformě čitelnou siluetu a hloubku).
 */
export function createArenaRim({ shape = "circle", radius = 8.8, halfW = 8.5, halfD = 8.5, color = 0x38bdf8, skirtColor = 0x1e293b, y = 0.04 } = {}) {
  const g = new THREE.Group();
  const rimMat = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.28, emissive: color, emissiveIntensity: 0.18 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: skirtColor, roughness: 0.85, flatShading: true });

  if (shape === "circle") {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.18, 8, 40), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = y;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.05, radius - 0.55, 1.35, 32, 1, true), skirtMat);
    skirt.position.y = y - 0.72;
    g.add(skirt, rim);
  } else {
    const t = 0.34;
    const specs = [
      [0, -halfD, halfW * 2 + t, t],
      [0, halfD, halfW * 2 + t, t],
      [-halfW, 0, t, halfD * 2 + t],
      [halfW, 0, t, halfD * 2 + t],
    ];
    for (const [x, z, w, d] of specs) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), rimMat);
      bar.position.set(x, y, z);
      g.add(bar);
    }
    const baseSkirt = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.3, 1.1, halfD * 2 + 0.3), skirtMat);
    baseSkirt.position.y = y - 0.78;
    g.add(baseSkirt);
  }
  return g;
}

/**
 * Pooled tlakové vlny na podlaze (pro exploze, dopady meteoritů, silné nárazy).
 */
export class ShockwavePool {
  constructor(parent, count = 18) {
    this.group = new THREE.Group();
    this.group.name = "shockwave-pool";
    parent.add(this.group);

    this.geo = new THREE.TorusGeometry(1.0, 0.12, 6, 28);
    this.pool = [];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        mat,
        active: false,
        t: 0,
        dur: 0.38,
        startR: 0.4,
        maxR: 4.2,
      });
    }
    this._cursor = 0;
  }

  spawn(pos, { color = 0xfef08a, startR = 0.4, maxR = 4.2, duration = 0.38 } = {}) {
    const slot = this.pool[this._cursor];
    this._cursor = (this._cursor + 1) % this.pool.length;
    slot.active = true;
    slot.t = 0;
    slot.dur = Math.max(0.12, duration);
    slot.startR = startR;
    slot.maxR = maxR;
    slot.mat.color.setHex(color);
    slot.mat.opacity = 0.92;
    slot.mesh.position.set(pos?.x || 0, (pos?.y || 0) + 0.08, pos?.z || 0);
    slot.mesh.scale.setScalar(startR);
    slot.mesh.visible = true;
  }

  update(dt) {
    for (const s of this.pool) {
      if (!s.active) continue;
      s.t += dt;
      if (s.t >= s.dur) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const p = s.t / s.dur;
      const eased = 1 - Math.pow(1 - p, 2.4);
      const r = s.startR + (s.maxR - s.startR) * eased;
      s.mesh.scale.setScalar(r);
      s.mat.opacity = (1 - p) * 0.9;
    }
  }

  clear() {
    for (const s of this.pool) {
      s.active = false;
      s.mesh.visible = false;
    }
  }
}
