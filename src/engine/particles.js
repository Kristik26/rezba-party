import * as THREE from "three";
import { PALETTE } from "./palette.js";

const MAX_CUBES = 360;
const MAX_SOFT = 180;

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
const _white = new THREE.Color(0xffffff);

/**
 * GPU-instanced částicový systém (pouze 2 draw calls místo 180!).
 * Plně zpětně kompatibilní se spawnBurst(...) a přidává presety:
 * spawnDust, spawnSparks, spawnExplosion, spawnSmoke, spawnSparkle, spawnConfetti.
 */
export class ParticleSystem {
  constructor(parent) {
    this.group = new THREE.Group();
    this.group.name = "gpu-particles";
    parent.add(this.group);

    // 1) Ostré částice: burst, jiskry, konfety, třpytky (1 draw call)
    const cubeGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    const cubeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.cubeMesh = new THREE.InstancedMesh(cubeGeo, cubeMat, MAX_CUBES);
    this.cubeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cubeMesh.frustumCulled = false;
    this.group.add(this.cubeMesh);

    // 2) Měkké částice: prach pod nohama, kouř, exploze obláčky (1 draw call)
    const softGeo = new THREE.IcosahedronGeometry(0.22, 1);
    const softMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.softMesh = new THREE.InstancedMesh(softGeo, softMat, MAX_SOFT);
    this.softMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.softMesh.frustumCulled = false;
    this.group.add(this.softMesh);

    this.cubePool = this._initPool(this.cubeMesh, MAX_CUBES);
    this.softPool = this._initPool(this.softMesh, MAX_SOFT);
    this._cubeCursor = 0;
    this._softCursor = 0;
    this._cubeDirty = false;
    this._softDirty = false;
  }

  _initPool(mesh, count) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, _zeroMat);
      mesh.setColorAt(i, _white);
      arr.push({
        active: false,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        vrx: 0, vry: 0, vrz: 0,
        life: 0, maxLife: 1,
        sx: 1, sy: 1, sz: 1,
        gravity: 16,
        drag: 0,
        grow: 0,
        flutter: 0,
        phase: 0,
      });
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return arr;
  }

  _alloc(kind) {
    if (kind === "soft") {
      const idx = this._softCursor;
      this._softCursor = (this._softCursor + 1) % MAX_SOFT;
      return { idx, p: this.softPool[idx], mesh: this.softMesh };
    }
    const idx = this._cubeCursor;
    this._cubeCursor = (this._cubeCursor + 1) % MAX_CUBES;
    return { idx, p: this.cubePool[idx], mesh: this.cubeMesh };
  }

  _pickColor(colorHex, i) {
    return Array.isArray(colorHex) ? colorHex[i % colorHex.length] : colorHex;
  }

  spawnBurst(pos, colorHex = PALETTE.fx.gold, count = 14, speed = 7, scale = 1, gravity = 16) {
    const px = pos?.x || 0;
    const py = pos?.y || 0;
    const pz = pos?.z || 0;
    for (let i = 0; i < count; i++) {
      const { idx, p, mesh } = this._alloc("cube");
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      const bs = scale * (0.65 + Math.random() * 0.7);
      p.active = true;
      p.x = px; p.y = py; p.z = pz;
      p.vx = Math.cos(ang) * spd;
      p.vy = speed * (0.4 + Math.random() * 0.85);
      p.vz = Math.sin(ang) * spd;
      p.rx = Math.random() * 6; p.ry = Math.random() * 6; p.rz = 0;
      p.vrx = (Math.random() - 0.5) * 10;
      p.vry = (Math.random() - 0.5) * 10;
      p.vrz = 0;
      p.maxLife = 0.45 + Math.random() * 0.45;
      p.life = p.maxLife;
      p.sx = bs; p.sy = bs; p.sz = bs;
      p.gravity = gravity;
      p.drag = 0.5;
      p.grow = 0;
      p.flutter = 0;
      _col.setHex(this._pickColor(colorHex, i));
      mesh.setColorAt(idx, _col);
    }
    this._cubeDirty = true;
    if (this.cubeMesh.instanceColor) this.cubeMesh.instanceColor.needsUpdate = true;
  }

  spawnDust(pos, { count = 3, color = PALETTE.fx.dust, scale = 0.85, dirX = 0, dirZ = 0 } = {}) {
    const px = pos?.x || 0;
    const py = pos?.y || 0;
    const pz = pos?.z || 0;
    for (let i = 0; i < count; i++) {
      const { idx, p, mesh } = this._alloc("soft");
      const ang = Math.random() * Math.PI * 2;
      const spread = 0.4 + Math.random() * 0.8;
      const bs = scale * (0.55 + Math.random() * 0.45);
      p.active = true;
      p.x = px + (Math.random() - 0.5) * 0.35;
      p.y = py + 0.08 + Math.random() * 0.1;
      p.z = pz + (Math.random() - 0.5) * 0.35;
      p.vx = Math.cos(ang) * spread - dirX * 1.4;
      p.vy = 0.65 + Math.random() * 0.9;
      p.vz = Math.sin(ang) * spread - dirZ * 1.4;
      p.rx = 0; p.ry = 0; p.rz = 0;
      p.vrx = 0; p.vry = 0; p.vrz = 0;
      p.maxLife = 0.34 + Math.random() * 0.22;
      p.life = p.maxLife;
      p.sx = bs; p.sy = bs * 0.72; p.sz = bs;
      p.gravity = -0.6;
      p.drag = 3.2;
      p.grow = 1.4;
      p.flutter = 0;
      _col.setHex(this._pickColor(color, i));
      mesh.setColorAt(idx, _col);
    }
    this._softDirty = true;
    if (this.softMesh.instanceColor) this.softMesh.instanceColor.needsUpdate = true;
  }

  spawnSparks(pos, colorHex = PALETTE.fx.spark, count = 10, speed = 10) {
    const px = pos?.x || 0;
    const py = pos?.y || 0;
    const pz = pos?.z || 0;
    for (let i = 0; i < count; i++) {
      const { idx, p, mesh } = this._alloc("cube");
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.55 + Math.random() * 0.65);
      p.active = true;
      p.x = px; p.y = py; p.z = pz;
      p.vx = Math.cos(ang) * spd;
      p.vy = 2.5 + Math.random() * (speed * 0.65);
      p.vz = Math.sin(ang) * spd;
      p.rx = Math.random() * 6; p.ry = ang; p.rz = Math.random() * 6;
      p.vrx = (Math.random() - 0.5) * 18;
      p.vry = (Math.random() - 0.5) * 14;
      p.vrz = (Math.random() - 0.5) * 18;
      p.maxLife = 0.26 + Math.random() * 0.22;
      p.life = p.maxLife;
      p.sx = 0.34; p.sy = 1.25; p.sz = 0.34;
      p.gravity = 18;
      p.drag = 1.2;
      p.grow = 0;
      p.flutter = 0;
      _col.setHex(this._pickColor(colorHex, i));
      mesh.setColorAt(idx, _col);
    }
    this._cubeDirty = true;
    if (this.cubeMesh.instanceColor) this.cubeMesh.instanceColor.needsUpdate = true;
  }

  spawnSmoke(pos, { count = 2, color = PALETTE.fx.smoke, scale = 1.15, rise = 2.6 } = {}) {
    const px = pos?.x || 0;
    const py = pos?.y || 0;
    const pz = pos?.z || 0;
    for (let i = 0; i < count; i++) {
      const { idx, p, mesh } = this._alloc("soft");
      const bs = scale * (0.75 + Math.random() * 0.55);
      p.active = true;
      p.x = px + (Math.random() - 0.5) * 0.6;
      p.y = py + Math.random() * 0.25;
      p.z = pz + (Math.random() - 0.5) * 0.6;
      p.vx = (Math.random() - 0.5) * 0.9;
      p.vy = rise * (0.75 + Math.random() * 0.5);
      p.vz = (Math.random() - 0.5) * 0.9;
      p.rx = 0; p.ry = 0; p.rz = 0;
      p.vrx = 0; p.vry = 0; p.vrz = 0;
      p.maxLife = 0.9 + Math.random() * 0.6;
      p.life = p.maxLife;
      p.sx = bs; p.sy = bs; p.sz = bs;
      p.gravity = -0.35;
      p.drag = 0.8;
      p.grow = 1.65;
      p.flutter = 0;
      _col.setHex(this._pickColor(color, i));
      mesh.setColorAt(idx, _col);
    }
    this._softDirty = true;
    if (this.softMesh.instanceColor) this.softMesh.instanceColor.needsUpdate = true;
  }

  spawnExplosion(pos, { colors = [PALETTE.fx.danger, 0xf97316, PALETTE.fx.goldLight], count = 24, radius = 1 } = {}) {
    this.spawnSparks(pos, colors, Math.max(8, Math.round(count * 0.6)), 9.5 * radius);
    this.spawnBurst(pos, colors, Math.max(6, Math.round(count * 0.4)), 6.5 * radius, 0.95 * radius, 14);
    this.spawnSmoke(pos, { count: Math.max(4, Math.round(count * 0.25)), color: [0x64748b, 0x475569], scale: 1.45 * radius, rise: 2.2 * radius });
  }

  spawnSparkle(pos, { colors = PALETTE.fx.gobletSparkle, count = 4, spread = 0.7, rise = 2.2 } = {}) {
    const px = pos?.x || 0;
    const py = pos?.y || 0;
    const pz = pos?.z || 0;
    for (let i = 0; i < count; i++) {
      const { idx, p, mesh } = this._alloc("cube");
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      const bs = 0.42 + Math.random() * 0.35;
      p.active = true;
      p.x = px + Math.cos(ang) * r;
      p.y = py + (Math.random() - 0.3) * 0.35;
      p.z = pz + Math.sin(ang) * r;
      p.vx = Math.cos(ang) * 0.45;
      p.vy = rise * (0.65 + Math.random() * 0.7);
      p.vz = Math.sin(ang) * 0.45;
      p.rx = Math.PI * 0.25; p.ry = Math.random() * 6; p.rz = Math.PI * 0.25;
      p.vrx = 2.4; p.vry = 5.5; p.vrz = 2.2;
      p.maxLife = 0.65 + Math.random() * 0.45;
      p.life = p.maxLife;
      p.sx = bs; p.sy = bs; p.sz = bs;
      p.gravity = -0.35;
      p.drag = 0.7;
      p.grow = 0;
      p.flutter = 0;
      _col.setHex(this._pickColor(colors, i));
      mesh.setColorAt(idx, _col);
    }
    this._cubeDirty = true;
    if (this.cubeMesh.instanceColor) this.cubeMesh.instanceColor.needsUpdate = true;
  }

  spawnConfetti(pos, { count = 48, spread = 8, height = 7 } = {}) {
    const px = pos?.x || 0;
    const py = pos?.y || 0;
    const pz = pos?.z || 0;
    const colors = PALETTE.fx.confetti;
    for (let i = 0; i < count; i++) {
      const { idx, p, mesh } = this._alloc("cube");
      const ang = Math.random() * Math.PI * 2;
      const spd = spread * (0.25 + Math.random() * 0.85);
      p.active = true;
      p.x = px + (Math.random() - 0.5) * 1.4;
      p.y = py + Math.random() * 0.9;
      p.z = pz + (Math.random() - 0.5) * 1.4;
      p.vx = Math.cos(ang) * spd;
      p.vy = height * (0.55 + Math.random() * 0.75);
      p.vz = Math.sin(ang) * spd;
      p.rx = Math.random() * 6; p.ry = Math.random() * 6; p.rz = Math.random() * 6;
      p.vrx = (Math.random() - 0.5) * 11;
      p.vry = (Math.random() - 0.5) * 11;
      p.vrz = (Math.random() - 0.5) * 9;
      p.maxLife = 1.6 + Math.random() * 1.1;
      p.life = p.maxLife;
      p.sx = 0.95; p.sy = 0.16; p.sz = 0.65;
      p.gravity = 5.4;
      p.drag = 2.0;
      p.grow = 0;
      p.flutter = 2.2;
      p.phase = Math.random() * Math.PI * 2;
      _col.setHex(colors[i % colors.length]);
      mesh.setColorAt(idx, _col);
    }
    this._cubeDirty = true;
    if (this.cubeMesh.instanceColor) this.cubeMesh.instanceColor.needsUpdate = true;
  }

  _stepPool(pool, mesh, dt, now) {
    let anyActive = false;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        mesh.setMatrixAt(i, _zeroMat);
        anyActive = true;
        continue;
      }
      anyActive = true;
      p.vy -= p.gravity * dt;
      if (p.drag > 0) {
        const damp = Math.exp(-p.drag * dt);
        p.vx *= damp;
        p.vz *= damp;
        if (p.flutter > 0) p.vy *= Math.exp(-p.drag * 0.45 * dt);
      }
      const sway = p.flutter > 0 ? Math.sin(now * 6 + p.phase) * p.flutter * dt : 0;
      p.x += p.vx * dt + sway;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;

      const t = p.life / p.maxLife;
      const scaleFactor = p.grow > 0 ? (0.45 + (1 - t) * p.grow) * Math.min(1, t * 2.2) : Math.min(1, t * 1.8);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rx, p.ry, p.rz);
      _dummy.scale.set(
        Math.max(0.001, p.sx * scaleFactor),
        Math.max(0.001, p.sy * scaleFactor),
        Math.max(0.001, p.sz * scaleFactor)
      );
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    return anyActive;
  }

  update(dt) {
    const now = performance.now() * 0.001;
    const cubeChanged = this._stepPool(this.cubePool, this.cubeMesh, dt, now);
    if (cubeChanged || this._cubeDirty) {
      this.cubeMesh.instanceMatrix.needsUpdate = true;
      this._cubeDirty = false;
    }
    const softChanged = this._stepPool(this.softPool, this.softMesh, dt, now);
    if (softChanged || this._softDirty) {
      this.softMesh.instanceMatrix.needsUpdate = true;
      this._softDirty = false;
    }
  }

  clear() {
    for (let i = 0; i < MAX_CUBES; i++) {
      this.cubePool[i].active = false;
      this.cubeMesh.setMatrixAt(i, _zeroMat);
    }
    for (let i = 0; i < MAX_SOFT; i++) {
      this.softPool[i].active = false;
      this.softMesh.setMatrixAt(i, _zeroMat);
    }
    this.cubeMesh.instanceMatrix.needsUpdate = true;
    this.softMesh.instanceMatrix.needsUpdate = true;
    this._cubeDirty = false;
    this._softDirty = false;
  }
}
