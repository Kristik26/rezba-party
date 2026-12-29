import * as THREE from "three";

const MAX_TRAILS = 240;

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
const _white = new THREE.Color(0xffffff);

/**
 * GPU-instanced systém pohybových stop (motion trails) — 1 draw call pro míče, rakety, koule a dashující hráče.
 */
export class TrailSystem {
  constructor(parent) {
    this.group = new THREE.Group();
    this.group.name = "gpu-trails";
    parent.add(this.group);

    const geo = new THREE.SphereGeometry(0.22, 8, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_TRAILS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);

    this.pool = [];
    for (let i = 0; i < MAX_TRAILS; i++) {
      this.mesh.setMatrixAt(i, _zeroMat);
      this.mesh.setColorAt(i, _white);
      this.pool.push({
        active: false,
        x: 0, y: 0, z: 0,
        scale: 1,
        life: 0,
        maxLife: 0.24,
      });
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this._cursor = 0;
    this._dirty = false;
  }

  emit(pos, { color = 0xfef08a, scale = 1, life = 0.24 } = {}) {
    if (!pos) return;
    const idx = this._cursor;
    this._cursor = (this._cursor + 1) % MAX_TRAILS;
    const slot = this.pool[idx];
    slot.active = true;
    slot.x = pos.x || 0;
    slot.y = pos.y || 0;
    slot.z = pos.z || 0;
    slot.scale = scale;
    slot.maxLife = Math.max(0.05, life);
    slot.life = slot.maxLife;
    _col.setHex(color);
    this.mesh.setColorAt(idx, _col);
    this._dirty = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  emitDashTrail(pos, colorHex = 0x7dd3fc, speed = 11) {
    const s = Math.min(1.65, 0.78 + Math.max(0, speed - 9) * 0.06);
    this.emit({ x: pos.x, y: (pos.y || 0) + 0.55, z: pos.z }, { color: colorHex, scale: s, life: 0.22 });
  }

  update(dt) {
    let anyActive = false;
    for (let i = 0; i < MAX_TRAILS; i++) {
      const slot = this.pool[i];
      if (!slot.active) continue;
      slot.life -= dt;
      if (slot.life <= 0) {
        slot.active = false;
        this.mesh.setMatrixAt(i, _zeroMat);
        anyActive = true;
        continue;
      }
      anyActive = true;
      const t = slot.life / slot.maxLife;
      const s = Math.max(0.001, slot.scale * t);
      _dummy.position.set(slot.x, slot.y, slot.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anyActive || this._dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this._dirty = false;
    }
  }

  clear() {
    for (let i = 0; i < MAX_TRAILS; i++) {
      this.pool[i].active = false;
      this.mesh.setMatrixAt(i, _zeroMat);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this._dirty = false;
  }
}
