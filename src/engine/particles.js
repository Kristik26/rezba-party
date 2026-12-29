import * as THREE from "three";

const MAX_PARTICLES = 180;

export class ParticleSystem {
  constructor(parent) {
    this.group = new THREE.Group();
    parent.add(this.group);

    this.geo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    this.pool = [];

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        life: 0,
        maxLife: 1,
        baseScale: 1,
        gravity: 16,
      });
    }
    this._cursor = 0;
  }

  spawnBurst(pos, colorHex = 0xfacc15, count = 14, speed = 7, scale = 1, gravity = 16) {
    for (let i = 0; i < count; i++) {
      const p = this.pool[this._cursor];
      this._cursor = (this._cursor + 1) % MAX_PARTICLES;
      p.active = true;
      p.mesh.visible = true;
      p.mesh.position.set(pos.x, pos.y, pos.z);
      p.mesh.material.color.setHex(Array.isArray(colorHex) ? colorHex[i % colorHex.length] : colorHex);
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.vx = Math.cos(ang) * spd;
      p.vy = speed * (0.4 + Math.random() * 0.85);
      p.vz = Math.sin(ang) * spd;
      p.rx = (Math.random() - 0.5) * 10;
      p.ry = (Math.random() - 0.5) * 10;
      p.maxLife = 0.45 + Math.random() * 0.45;
      p.life = p.maxLife;
      p.baseScale = scale * (0.65 + Math.random() * 0.7);
      p.gravity = gravity;
      p.mesh.scale.setScalar(p.baseScale);
    }
  }

  update(dt) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      const s = p.baseScale * (p.life / p.maxLife);
      p.mesh.scale.setScalar(Math.max(0.01, s));
    }
  }

  clear() {
    for (const p of this.pool) {
      p.active = false;
      p.mesh.visible = false;
    }
  }
}
