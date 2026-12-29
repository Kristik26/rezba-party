import * as THREE from "three";

export function disposeObject(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m.map && !m.map.userData?.shared) m.map.dispose();
        if (m.emissiveMap && !m.emissiveMap.userData?.shared) m.emissiveMap.dispose();
        m.dispose();
      }
    }
  });
}

export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c4a6e);
    this.scene.fog = new THREE.FogExp2(0x0c4a6e, 0.011);

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.2, 340);
    this.camera.position.set(0, 18, 22);
    this.camera.lookAt(0, 0, 0);

    // Světla
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff7ed, 1.7);
    this.dirLight.position.set(24, 38, 22);
    this.dirLight.castShadow = true;
    const shadowRes = window.innerWidth > 900 ? 2048 : 1024;
    this.dirLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 240;
    const d = 34;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0004;
    this.dirLight.shadow.normalBias = 0.04;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    this.rimLight.position.set(-16, 12, -16);
    this.scene.add(this.rimLight);

    this.boardRoot = new THREE.Group();
    this.minigameRoot = new THREE.Group();
    this.effectsRoot = new THREE.Group();
    this.scene.add(this.boardRoot);
    this.scene.add(this.minigameRoot);
    this.scene.add(this.effectsRoot);

    this.camPosTarget = new THREE.Vector3(0, 18, 22);
    this.camLookTarget = new THREE.Vector3(0, 0, 0);
    this.camLookCurrent = new THREE.Vector3(0, 0, 0);
    this.camLerpSpeed = 4.2;

    this._shakeAmp = 0;
    this._shakeDur = 0;
    this._shakeLeft = 0;
    this._shakePhase = 0;
    this._projVec = new THREE.Vector3();

    this.width = 1;
    this.height = 1;
    this.resize();
    this._onResize = () => this.resize();
    window.addEventListener("resize", this._onResize);
  }

  resize() {
    const w = Math.max(1, this.canvas.parentElement?.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.parentElement?.clientHeight || window.innerHeight);
    this.width = w;
    this.height = h;
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Na úzkém mobilu na výšku lehce zvětšíme FOV, aby se vešla celá 3D aréna
    this.camera.fov = aspect < 0.85 ? 62 : aspect < 1.1 ? 54 : 48;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  setAtmosphere({ bg = 0x0c4a6e, fogDensity = 0.011, hemiSky = 0xdbeafe, hemiGround = 0x1e293b, hemiIntensity = 0.95, sunColor = 0xfff7ed, sunIntensity = 1.65 } = {}) {
    this.scene.background.setHex(bg);
    this.scene.fog.color.setHex(bg);
    this.scene.fog.density = fogDensity;
    this.hemiLight.color.setHex(hemiSky);
    this.hemiLight.groundColor.setHex(hemiGround);
    this.hemiLight.intensity = hemiIntensity;
    this.dirLight.color.setHex(sunColor);
    this.dirLight.intensity = sunIntensity;
  }

  showBoard() {
    this.hemiLight.color.setHex(0xe0f2fe);
    this.hemiLight.groundColor.setHex(0x4d7c0f);
    this.hemiLight.intensity = 1.05;
    this.boardRoot.visible = true;
    this.minigameRoot.visible = false;
  }

  showMinigame() {
    this.boardRoot.visible = false;
    this.minigameRoot.visible = true;
  }

  clearMinigame() {
    while (this.minigameRoot.children.length > 0) {
      const child = this.minigameRoot.children[0];
      this.minigameRoot.remove(child);
      disposeObject(child);
    }
  }

  setSunShadowFocus(x = 0, z = 0, halfSize = 30) {
    this.dirLight.target.position.set(x, 0, z);
    this.dirLight.position.set(x + halfSize * 0.72, halfSize * 1.15, z + halfSize * 0.68);
    this.dirLight.shadow.camera.left = -halfSize;
    this.dirLight.shadow.camera.right = halfSize;
    this.dirLight.shadow.camera.top = halfSize;
    this.dirLight.shadow.camera.bottom = -halfSize;
    this.dirLight.shadow.camera.updateProjectionMatrix();
  }

  /**
   * Automaticky oddálí kameru na úzkém mobilu na výšku, aby celá 3D aréna zůstala v záběru.
   */
  setArenaCamera(baseY, baseZ, lookY = 0, instant = false) {
    const aspect = this.width / Math.max(1, this.height);
    const scale = aspect < 0.85 ? Math.min(1.52, Math.max(1.0, 0.88 / aspect)) : 1.0;
    this.setCameraTarget({ x: 0, y: baseY * scale, z: baseZ * scale }, { x: 0, y: lookY, z: 0 }, 5, instant);
    this.setSunShadowFocus(0, 0, 18);
  }

  /**
   * 3rd-person / dynamická sledovací kamera za lokálním hráčem (orientace -Z = nahoru zůstává přirozená pro joystick).
   */
  setFollowCamera(target, { height = 8.5, back = 10.5, lookY = 0.6, lookAhead = 2.0, xFactor = 1, zFactor = 1, lerp = 5.0, instant = false, shadowHalf = 20 } = {}) {
    const aspect = this.width / Math.max(1, this.height);
    const mobileScale = aspect < 0.85 ? Math.min(1.36, Math.max(1.0, 0.88 / aspect)) : 1.0;
    const tx = (target?.x || 0) * xFactor;
    const ty = target?.y || 0;
    const tz = (target?.z || 0) * zFactor;
    this.setCameraTarget(
      { x: tx, y: ty + height * mobileScale, z: tz + back * mobileScale },
      { x: tx, y: ty + lookY, z: tz - lookAhead },
      lerp,
      instant
    );
    this.setSunShadowFocus(tx, tz, shadowHalf);
  }

  setCameraTarget(pos, look, lerpSpeed = 4.2, instant = false) {
    this.camPosTarget.set(pos.x, pos.y, pos.z);
    this.camLookTarget.set(look.x, look.y, look.z);
    this.camLerpSpeed = lerpSpeed;
    if (instant) {
      this.camera.position.copy(this.camPosTarget);
      this.camLookCurrent.copy(this.camLookTarget);
      this.camera.lookAt(this.camLookCurrent);
    }
  }

  triggerShake(intensity = 0.4, duration = 0.25) {
    this._shakeAmp = Math.max(this._shakeAmp, intensity);
    this._shakeDur = Math.max(0.05, duration);
    this._shakeLeft = Math.max(this._shakeLeft, duration);
  }

  updateCamera(dt) {
    const k = 1 - Math.exp(-this.camLerpSpeed * dt);
    this.camera.position.lerp(this.camPosTarget, k);
    this.camLookCurrent.lerp(this.camLookTarget, k);

    let sx = 0, sy = 0;
    if (this._shakeLeft > 0) {
      this._shakeLeft = Math.max(0, this._shakeLeft - dt);
      this._shakePhase += dt * 42;
      const decay = this._shakeLeft / this._shakeDur;
      const amp = this._shakeAmp * decay * decay;
      sx = (Math.sin(this._shakePhase * 1.13) + Math.sin(this._shakePhase * 2.41) * 0.45) * amp;
      sy = (Math.cos(this._shakePhase * 1.47) + Math.sin(this._shakePhase * 2.83) * 0.35) * amp;
      if (this._shakeLeft <= 0) this._shakeAmp = 0;
    }

    this.camera.lookAt(this.camLookCurrent.x + sx, this.camLookCurrent.y + sy, this.camLookCurrent.z);
  }

  projectToScreen(x, y, z) {
    this._projVec.set(x, y, z).project(this.camera);
    const visible = this._projVec.z >= -1 && this._projVec.z <= 1;
    return {
      x: (this._projVec.x * 0.5 + 0.5) * this.width,
      y: (-this._projVec.y * 0.5 + 0.5) * this.height,
      visible,
    };
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    window.removeEventListener("resize", this._onResize);
    this.clearMinigame();
    disposeObject(this.boardRoot);
    disposeObject(this.effectsRoot);
    this.renderer.dispose();
  }
}
