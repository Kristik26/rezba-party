import * as THREE from "three";
import { BOARD_ISLANDS, BOARD_LANDMARKS, BOARD_TILES, CHEST_SPOTS, GRAVEYARD_TILE_ID, TILE_TYPES, getMagnetDirections, getOffsetOnTile, getTile } from "./board-map.js";
import { createCharacterMesh, animateCharacterMesh, flashCharacterHit } from "../engine/character-mesh.js";
import { getTexture, getTileEmblemTexture, createSkyDome, createCloudCluster } from "../engine/textures.js";
import { createStylizedWaterMaterial, updateWaterMaterial } from "../engine/water-shader.js";
import { PALETTE } from "../engine/palette.js";
import { getAvatar } from "../config/constants.js";
import { sfx } from "../audio/sfx.js";
import { createBejrMesh, animateBejrMesh } from "./bejr-mesh.js";
import { getTerrainHeight } from "./bejr-nav.js";
import { bejrVoice } from "../audio/bejr-voice.js";

function distPtToSeg2D(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const l2 = vx * vx + vz * vz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2)) : 0;
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

function isClearOfBoard(x, z, minClear = 2.9, checkLandmarks = true) {
  for (const t of BOARD_TILES) {
    if (Math.hypot(t.x - x, t.z - z) < minClear) return false;
    for (const nid of t.next) {
      const nt = getTile(nid);
      if (distPtToSeg2D(x, z, t.x, t.z, nt.x, nt.z) < Math.max(1.8, minClear - 0.85)) return false;
    }
  }
  if (checkLandmarks) {
    for (const lm of Object.values(BOARD_LANDMARKS)) {
      if (Math.hypot(lm.x - x, lm.z - z) < lm.radius + Math.max(1.2, minClear * 0.45)) return false;
    }
  }
  return true;
}

function createPirateTavern() {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: getTexture("wood"), color: 0xc28a52, roughness: 0.78 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b3e1e, roughness: 0.85 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0xa8b5c4, roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.68, flatShading: true });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.0, 0.45, 10), stoneMat);
  base.position.y = 0.22;
  base.receiveShadow = true;
  g.add(base);

  const body = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.8, 3.2), woodMat);
  body.position.y = 1.8;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.45, 2.4, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.35;
  roof.castShadow = true;
  g.add(roof);

  const tower = new THREE.Mesh(new THREE.BoxGeometry(1.5, 4.6, 1.5), darkWoodMat);
  tower.position.set(1.5, 2.6, -1.0);
  tower.castShadow = true;
  g.add(tower);

  const tRoof = new THREE.Mesh(new THREE.ConeGeometry(1.38, 1.5, 4), roofMat);
  tRoof.rotation.y = Math.PI / 4;
  tRoof.position.set(1.5, 5.6, -1.0);
  g.add(tRoof);

  // Teplá okna a lucerna nad vchodem
  for (const wx of [-0.95, 0.95]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.14), glowMat);
    win.position.set(wx, 1.9, 1.62);
    g.add(win);
  }
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), glowMat);
  lantern.position.set(0, 2.45, 2.05);
  g.add(lantern);

  const light = new THREE.PointLight(0xfbbf24, 2.4, 14);
  light.position.set(0, 2.6, 2.4);
  g.add(light);

  // Sudy a bedna vedle hospody
  for (const [bx, bz] of [[-2.3, 1.2], [-2.1, 0.45]]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.72, 8), darkWoodMat);
    barrel.position.set(bx, 0.78, bz);
    barrel.castShadow = true;
    g.add(barrel);
  }
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.72, 0.75), woodMat);
  crate.position.set(2.35, 0.78, 1.15);
  crate.rotation.y = 0.28;
  crate.castShadow = true;
  g.add(crate);
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 6, 12), new THREE.MeshStandardMaterial({ color: 0xd9b372, roughness: 0.9 }));
  rope.rotation.x = Math.PI / 2;
  rope.position.set(2.25, 0.49, 2.0);
  g.add(rope);
  return g;
}

function createDroppedKeyCluster(colorNum = 0xfacc15, amount = 5) {
  const g = new THREE.Group();
  const keyMat = new THREE.MeshStandardMaterial({
    color: colorNum,
    emissive: colorNum,
    emissiveIntensity: 0.45,
    metalness: 0.65,
    roughness: 0.22,
  });
  const count = Math.min(4, Math.max(2, Math.ceil(amount / 2)));
  const keysGroup = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const k = new THREE.Group();
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.055, 6, 12), keyMat);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.44, 6), keyMat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = 0.28;
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.06), keyMat);
    t1.position.set(0.38, -0.08, 0);
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.06), keyMat);
    t2.position.set(0.48, -0.065, 0);
    k.add(bow, shaft, t1, t2);
    const a = (i / count) * Math.PI * 2;
    k.position.set(Math.cos(a) * 0.48, 0.55 + (i % 2) * 0.15, Math.sin(a) * 0.48);
    k.rotation.y = a + 0.5;
    k.rotation.z = 0.35;
    keysGroup.add(k);
  }
  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.15, 8),
    new THREE.MeshBasicMaterial({ color: colorNum, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.09;
  g.add(glowRing, keysGroup);
  g.userData = { keysGroup, glowRing, amount, colorNum };
  return g;
}

function createReaperMesh(ownerHex = 0xa855f7) {
  const g = new THREE.Group();
  const cloakMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
  const hoodMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  const glowMat = new THREE.MeshBasicMaterial({ color: ownerHex, transparent: true, opacity: 0.85 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });

  const body = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.75, 8), cloakMat);
  body.position.y = 1.1;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), hoodMat);
  head.position.y = 2.0;
  // Kosa
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), new THREE.MeshStandardMaterial({ color: 0x78350f }));
  shaft.position.set(0.55, 1.45, 0.15);
  shaft.rotation.z = -0.2;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.18, 0.05), bladeMat);
  blade.position.set(0.25, 2.4, 0.15);
  blade.rotation.z = 0.28;
  // Základový prstenec podle vlastníka
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.09, 6, 8), glowMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.12;
  g.add(body, head, shaft, blade, ring);
  g.userData = { ring, ownerHex };
  return g;
}

function createPalmTree(scale = 1) {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 });
  const cocoMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 });

  let y = 0;
  let lean = 0;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.2 - i * 0.025, 0.27 - i * 0.025, 1.05, 7), trunkMat);
    seg.position.set(lean, y + 0.48, 0);
    seg.rotation.z = -0.11;
    seg.castShadow = true;
    g.add(seg);
    y += 0.92;
    lean += 0.1;
  }
  const crown = new THREE.Group();
  crown.position.set(lean, y + 0.12, 0);
  g.add(crown);

  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.5, 4), leafMat);
    leaf.rotation.x = Math.PI * 0.42;
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / 7) * Math.PI * 2;
    leaf.position.set(0, 0.08, 1.08);
    leaf.scale.set(1, 1, 0.3);
    leaf.castShadow = true;
    pivot.add(leaf);
    crown.add(pivot);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 7), cocoMat);
    coco.position.set(Math.cos(a) * 0.24, -0.18, Math.sin(a) * 0.24);
    crown.add(coco);
  }
  g.scale.setScalar(scale);
  g.userData = { crown };
  return g;
}

function createPirateShip() {
  const ship = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: getTexture("wood"), roughness: 0.78 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x3b1f0e, roughness: 0.85 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.8, side: THREE.DoubleSide });
  const flagMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.8, 8.2), woodMat);
  hull.position.y = 0.7;
  hull.castShadow = true;
  ship.add(hull);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.0, 4), darkMat);
  bow.rotation.x = -Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.position.set(0, 0.85, 5.4);
  ship.add(bow);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, 7.6), darkMat);
  deck.position.y = 1.68;
  ship.add(deck);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.5, 2.2), woodMat);
  cabin.position.set(0, 2.4, -2.6);
  cabin.castShadow = true;
  ship.add(cabin);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 6.8, 8), darkMat);
  mast.position.set(0, 4.9, 0.8);
  mast.castShadow = true;
  ship.add(mast);

  const sail = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.4, 4, 2), sailMat);
  sail.position.set(0, 5.1, 1.35);
  ship.add(sail);

  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.9), flagMat);
  flag.position.set(0.85, 8.05, 0.8);
  ship.add(flag);

  return ship;
}

function createMayanPyramid() {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0xd6c79c, roughness: 0.82, flatShading: true });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x4d9a55, roughness: 0.86, flatShading: true });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.22, emissive: 0xd97706, emissiveIntensity: 0.32 });
  const tiers = [
    { w: 6.4, h: 1.3 },
    { w: 4.8, h: 1.2 },
    { w: 3.3, h: 1.1 },
    { w: 2.0, h: 1.2 },
  ];
  let y = 0;
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    const b = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.w), stoneMat);
    b.position.y = y + t.h / 2;
    b.castShadow = true;
    b.receiveShadow = true;
    g.add(b);
    if (i < 3) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(t.w + 0.14, 0.14, t.w + 0.14), mossMat);
      trim.position.y = y + t.h;
      g.add(trim);
    }
    y += t.h;
  }
  // Schodiště vpředu (+Z)
  for (let s = 0; s < 5; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.46, 0.7), stoneMat);
    step.position.set(0, 0.28 + s * 0.78, 3.35 - s * 0.56);
    step.castShadow = true;
    g.add(step);
  }
  // Dvě malé zlaté pochodně u schodiště
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
  for (const sx of [-1.25, 1.25]) {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.9, 6), stoneMat);
    ped.position.set(sx, 0.45, 3.55);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 6), flameMat);
    fl.position.set(sx, 1.12, 3.55);
    g.add(ped, fl);
  }
  const idol = new THREE.Mesh(new THREE.OctahedronGeometry(0.75), goldMat);
  idol.position.y = y + 0.95;
  g.add(idol);
  g.userData = { idol };
  return g;
}

function createFortressTower() {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0xb4c2d4, roughness: 0.78, flatShading: true });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 });
  const runeMat = new THREE.MeshBasicMaterial({ color: 0xa78bfa });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.5, 6.2, 8), stoneMat);
  body.position.y = 3.1;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const top = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.2, 1.1, 8), stoneMat);
  top.position.y = 6.5;
  top.castShadow = true;
  g.add(top);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.9, 0.75), stoneMat);
    m.position.set(Math.cos(a) * 2.2, 7.35, Math.sin(a) * 2.2);
    g.add(m);
  }
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6), darkMat);
  flagPole.position.y = 8.4;
  g.add(flagPole);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.0), new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide }));
  banner.position.set(0.9, 9.4, 0);
  g.add(banner);

  // Krystaly u paty věže
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const cr = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.8 + (i % 2) * 0.6, 5), runeMat);
    cr.position.set(Math.cos(a) * 2.8, 0.85, Math.sin(a) * 2.8);
    cr.rotation.z = Math.cos(a) * 0.25;
    g.add(cr);
  }
  return g;
}

function createTikiTorch() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.13, 1.9, 6),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
  );
  pole.position.y = 0.95;
  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.14, 0.35, 7),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5 })
  );
  bowl.position.y = 1.95;
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.58, 6),
    new THREE.MeshBasicMaterial({ color: 0xfb923c })
  );
  flame.position.y = 2.38;
  g.add(pole, bowl, flame);
  g.userData = { flame };
  return g;
}

function createGraveyardProp() {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9aa9bd, roughness: 0.84, flatShading: true });
  const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, flatShading: true });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.35 });
  const woodMat = new THREE.MeshStandardMaterial({ map: getTexture("wood"), color: 0x9b6a3a, roughness: 0.85 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.92 });

  // Kamenná terasa / podstava hřbitova — zesvětlená břidlice pro čitelné low-poly hrany
  const terrace = new THREE.Mesh(
    new THREE.CylinderGeometry(3.7, 4.2, 1.35, 14),
    new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x718399, roughness: 0.88, flatShading: true })
  );
  terrace.position.set(0, -0.68, 0.95);
  terrace.receiveShadow = true;
  terrace.castShadow = true;
  g.add(terrace);

  // Jemná fialovo-modrá strašidelná záře / mlha na zemi
  const mist = new THREE.Mesh(
    new THREE.CircleGeometry(2.85, 20),
    new THREE.MeshBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
  );
  mist.rotation.x = -Math.PI / 2;
  mist.position.y = 0.04;
  g.add(mist);

  // 3 nakloněné kamenné náhrobky
  const tombSpecs = [
    { x: -1.1, z: -0.35, h: 1.45, rz: 0.14, ry: 0.22 },
    { x: 1.05, z: -0.25, h: 1.25, rz: -0.16, ry: -0.28 },
    { x: -1.45, z: 0.45, h: 1.05, rz: 0.12, ry: 0.35 },
  ];
  for (const s of tombSpecs) {
    const t = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.85, s.h, 0.26), stoneMat);
    slab.position.y = s.h * 0.5;
    slab.castShadow = true;
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.425, 0.425, 0.26, 10), stoneMat);
    arch.rotation.x = Math.PI / 2;
    arch.position.y = s.h;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 0.42), darkStoneMat);
    base.position.y = 0.11;
    t.add(base, slab, arch);
    t.position.set(s.x, 0, s.z);
    t.rotation.set(0, s.ry, s.rz);
    g.add(t);
  }

  // Centrální vysoký kamenný kříž
  const cross = new THREE.Group();
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 2.7, 0.3), stoneMat);
  vBar.position.y = 1.35;
  vBar.castShadow = true;
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.36, 0.3), stoneMat);
  hBar.position.y = 1.95;
  hBar.castShadow = true;
  const cBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.32, 0.9), darkStoneMat);
  cBase.position.y = 0.16;
  cross.add(cBase, vBar, hBar);
  cross.position.set(0, 0, -0.55);
  g.add(cross);

  // Kovaný železný plůtek (sloupky + příčky)
  for (const fx of [-1.75, -0.65, 0.65, 1.75]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.25, 6), ironMat);
    post.position.set(fx, 0.62, -1.45);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 4), ironMat);
    tip.position.set(fx, 1.32, -1.45);
    g.add(post, tip);
  }
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 0.08), ironMat);
  railTop.position.set(0, 1.0, -1.45);
  const railBot = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 0.08), ironMat);
  railBot.position.set(0, 0.42, -1.45);
  g.add(railTop, railBot);

  // Fialovo-modrá hřbitovní lucerna na dřevěném sloupku
  const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.55, 6), woodMat);
  lampPost.position.set(1.65, 1.27, 0.72);
  lampPost.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.1), woodMat);
  arm.position.set(1.32, 2.45, 0.72);
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), glowMat);
  lantern.position.set(1.0, 2.1, 0.72);
  const lampLight = new THREE.PointLight(0x8b5cf6, 2.8, 12);
  lampLight.position.set(1.0, 2.2, 0.72);
  g.add(lampPost, arm, lantern, lampLight);

  g.userData = { lantern, mist, lampLight };
  return g;
}

function createWreckingBallPivot() {
  const pivot = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.28 });
  const chainMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 });
  const spikeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.18 });

  // Horní kotva řetězu
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.45, 8), ironMat);
  pivot.add(cap);

  // Řetěz (9 článků dolů)
  for (let i = 0; i < 9; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.065, 6, 10), chainMat);
    link.position.y = -0.8 - i * 1.1;
    link.rotation.y = (i % 2) * (Math.PI / 2);
    pivot.add(link);
  }

  // Obří ocelová koule s ostny
  const ballGroup = new THREE.Group();
  ballGroup.position.y = -11.2;
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 14), ironMat);
  sphere.castShadow = true;
  ballGroup.add(sphere);

  const spikeDirs = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
    [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0],
  ];
  const spikeGeo = new THREE.ConeGeometry(0.2, 0.58, 6);
  for (const [dx, dy, dz] of spikeDirs) {
    const sp = new THREE.Mesh(spikeGeo, spikeMat);
    const v = new THREE.Vector3(dx, dy, dz).normalize();
    sp.position.copy(v).multiplyScalar(1.08);
    sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
    ballGroup.add(sp);
  }
  pivot.add(ballGroup);
  return pivot;
}

function createBoxingGloveMesh() {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.28, metalness: 0.1 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const fist = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 10), redMat);
  fist.scale.set(1.0, 0.9, 1.15);
  const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), redMat);
  thumb.position.set(0.48, -0.1, 0.18);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.42, 10), cuffMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.z = -0.68;
  g.add(fist, thumb, cuff);
  return g;
}

function createRocketMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.26, 1.1, 10),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.25 })
  );
  body.rotation.x = Math.PI / 2;
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.58, 10),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.32 })
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 0.82;
  const finMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.34), finMat);
    const a = (i / 4) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 0.32, Math.sin(a) * 0.32, -0.35);
    fin.rotation.z = a + Math.PI / 2;
    g.add(fin);
  }
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.72, 8),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = -0.88;
  g.add(body, nose, flame);
  return g;
}

function createBeehiveMesh() {
  const g = new THREE.Group();
  const yMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 });
  const bMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const tiers = [
    { r: 0.42, y: -0.35, m: yMat },
    { r: 0.56, y: -0.1, m: bMat },
    { r: 0.62, y: 0.15, m: yMat },
    { r: 0.5, y: 0.38, m: bMat },
    { r: 0.34, y: 0.58, m: yMat },
  ];
  for (const t of tiers) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(t.r, 0.16, 6, 12), t.m);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = t.y;
    g.add(ring);
  }
  return g;
}

function createCactusBombMesh() {
  const g = new THREE.Group();
  const cMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 });
  const spMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.9, 6, 10), cMat);
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.55, 6, 8), cMat);
  armL.position.set(-0.55, 0.25, 0);
  armL.rotation.z = 0.6;
  const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.55, 6, 8), cMat);
  armR.position.set(0.55, 0.15, 0);
  armR.rotation.z = -0.6;
  g.add(trunk, armL, armR);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 4), spMat);
    sp.position.set(Math.cos(a) * 0.52, (i % 3 - 1) * 0.32, Math.sin(a) * 0.52);
    sp.rotation.z = -Math.cos(a) * 1.2;
    g.add(sp);
  }
  return g;
}

function createMagnetMesh() {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.25 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.19, 8, 16, Math.PI), redMat);
  const tipL = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.38, 10), tipMat);
  tipL.position.set(-0.58, -0.18, 0);
  const tipR = tipL.clone();
  tipR.position.x = 0.58;
  g.add(arch, tipL, tipR);
  return g;
}

function createEggplantMesh() {
  const g = new THREE.Group();
  const purpMat = new THREE.MeshStandardMaterial({ color: 0x7e22ce, roughness: 0.25, metalness: 0.15, emissive: 0x581c87, emissiveIntensity: 0.25 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.65 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.65, 8, 12), purpMat);
  body.scale.set(1, 1.15, 0.9);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.35, 6), stemMat);
  cap.position.y = 0.68;
  cap.rotation.x = Math.PI;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.35, 6), stemMat);
  stem.position.y = 0.9;
  g.add(body, cap, stem);
  return g;
}

function disposeFxObject(obj) {
  obj.traverse((child) => {
    child.geometry?.dispose?.();
    if (Array.isArray(child.material)) {
      child.material.forEach((m) => m?.dispose?.());
    } else {
      child.material?.dispose?.();
    }
  });
}

function createCannonProp() {
  const g = new THREE.Group();
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.45, 1.45, 10),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.32 })
  );
  barrel.rotation.x = Math.PI * 0.32;
  barrel.position.set(0, 0.75, 0.2);
  barrel.castShadow = true;
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.48, 0.95),
    new THREE.MeshStandardMaterial({ map: getTexture("wood"), roughness: 0.85 })
  );
  base.position.y = 0.24;
  g.add(base, barrel);
  return g;
}

function createChestMesh() {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.72, roughness: 0.2, emissive: 0xd97706, emissiveIntensity: 0.32 });
  const woodMat = new THREE.MeshStandardMaterial({ map: getTexture("wood"), roughness: 0.72 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.24, side: THREE.DoubleSide });

  const box = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 1.0), woodMat);
  box.position.y = 0.45;
  box.castShadow = true;
  g.add(box);

  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.54, 12, 1, false, 0, Math.PI), woodMat);
  lid.rotation.z = Math.PI / 2;
  lid.position.y = 0.88;
  lid.castShadow = true;
  g.add(lid);

  const band1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.0, 1.08), goldMat);
  band1.position.set(-0.44, 0.48, 0);
  const band2 = band1.clone();
  band2.position.x = 0.44;
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.16), goldMat);
  lock.position.set(0, 0.75, 0.54);
  g.add(band1, band2, lock);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.13, 0.54, 12), goldMat);
  cup.position.y = 2.08;
  g.add(cup);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 12), goldMat);
  base.position.y = 1.76;
  g.add(base);

  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.18, 22, 14, 1, true), glowMat);
  beam.position.y = 11;
  g.add(beam);

  const halo = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.75, 14, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false })
  );
  halo.position.y = 7;
  g.add(halo);

  g.userData = { cup, beam, halo };
  return g;
}

function createBranchArrow3D(colorHex = 0x38bdf8) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.6,
    roughness: 0.25,
    metalness: 0.2,
  });
  // Plochý dřík + špička mířící podél +Z
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.95), mat);
  shaft.position.set(0, 0, 0.05);
  shaft.castShadow = true;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.92, 4), mat);
  head.rotation.x = Math.PI / 2;
  head.rotation.z = Math.PI / 4;
  head.scale.set(1.0, 0.36, 1.0);
  head.position.set(0, 0, 0.92);
  head.castShadow = true;
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.85, 18),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.set(0, -0.14, 0.38);
  g.add(halo, shaft, head);
  return g;
}

function createDieMesh() {
  const geo = new THREE.BoxGeometry(1.25, 1.25, 1.25);
  const mats = [];
  const faces = ["1", "6", "2", "5", "3", "4"];
  for (const num of faces) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fef9c3";
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 118, 118);
    ctx.fillStyle = num === "6" || num === "1" ? "#dc2626" : "#0f172a";
    ctx.font = "900 72px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(num, 64, 68);
    const tex = new THREE.CanvasTexture(c);
    mats.push(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }));
  }
  const mesh = new THREE.Mesh(geo, mats);
  mesh.castShadow = true;
  mesh.visible = false;
  return mesh;
}

export class BoardScene {
  constructor(sceneManager, particles, overlayEl) {
    this.sm = sceneManager;
    this.root = sceneManager.boardRoot;
    this.particles = particles;
    this.overlayEl = overlayEl;

    this.pawns = new Map();
    this.mineMeshes = new Map();
    this.bananaMeshes = new Map();
    this.reaperMeshes = new Map();
    this.droppedKeyMeshes = new Map();
    this.tileMeshes = new Map();
    this.trailDots = [];
    this.trailPathPoints = [];
    this.torches = [];
    this.ocean = null;
    this.foamRing = null;
    this.lavaTex = null;
    this.waterTex = null;
    this.lavaPool = null;
    this.waterMaterials = [];
    this.swayingPalms = [];
    this.lilyPads = [];
    this.reeds = [];
    this.clouds = null;
    this.ship = null;
    this.pyramid = null;
    this.gulls = [];
    this.smokeTimer = 0;
    this.chestSparkleTimer = 0;
    this.graveSparkleTimer = 0;

    this.chest = null;
    this.mimicChest = null;
    this.chestBadge = null;
    this.graveyardProp = null;
    this.graveyardBadge = null;
    this.dieMesh = null;
    this.dieSpinning = false;
    this.dieTargetPlayerId = null;
    this.dieTimer = 0;

    this.overviewMode = false;
    this.boardInteractive = false;
    this.freeCamActive = false;
    this.freeCamTarget = new THREE.Vector3(0, 0.5, 4);
    this.freeCamDist = 26;
    this.freeCamYaw = 0;
    this.freeCamPitch = 0.78;
    this.onCameraModeChange = null;
    this._lastPhaseSeen = null;
    this._camKeys = new Set();
    this._camPointers = new Map();
    this._camPinchPrev = null;
    this._camDragButton = 0;
    this._lastFocusPos = new THREE.Vector3(0, 0.5, 4);
    this.activePlayerId = null;
    this.currentChestTile = CHEST_SPOTS[0];
    this._chestPlacedOnce = false;
    this.currentMimicTile = null;
    this.fxCameraFocus = null;
    this.lastGraveyardFx = new Map();
    this.fxQueue = [];
    this.popups = [];

    // Bejr NPC boss
    this.bejrMesh = null;
    this.bejrTagEl = null;
    this.bejrPos = new THREE.Vector3();
    this.bejrYaw = 0;
    this.bejrMode = "idle";
    this.bejrActive = false;
    this.bejrPhaseActive = false;
    this.bejrMoveAnim = null;
    this.bejrAttackAnim = null;
    this.bejrFootstepTimer = 0;
    this._lastBejrMoveId = null;

    // Interaktivní směrové šipky na křižovatkách
    this.branchArrows = [];
    this._branchKey = "";
    this.onChooseBranch = null;
    // Interaktivní míření směrových předmětů (Magnet)
    this.aimArrows = [];
    this.aimTileHighlights = [];
    this._aimConfig = null;
    this.onChooseAimDirection = null;
    this.myId = null;

    this._buildEnvironment();
    this._bindCameraControls();
  }

  _emitCameraMode() {
    this.onCameraModeChange?.({
      freeCam: this.freeCamActive,
      overview: this.overviewMode,
    });
  }

  _ensureFreeCamFromCurrent() {
    if (!this.freeCamActive) {
      this.freeCamActive = true;
      this.overviewMode = false;
      this.freeCamTarget.copy(this.sm.camLookCurrent || this._lastFocusPos);
      const off = this.sm.camera.position.clone().sub(this.freeCamTarget);
      this.freeCamDist = Math.max(13, Math.min(98, off.length() || 26));
      this.freeCamYaw = Math.atan2(off.x, off.z);
      const horiz = Math.hypot(off.x, off.z) || 1;
      this.freeCamPitch = Math.max(0.42, Math.min(1.18, Math.atan2(off.y, horiz)));
      this._emitCameraMode();
    }
  }

  _clampFreeCamTarget() {
    this.freeCamTarget.x = Math.max(-52, Math.min(52, this.freeCamTarget.x));
    this.freeCamTarget.z = Math.max(-44, Math.min(44, this.freeCamTarget.z));
  }

  setBoardInteractive(enabled) {
    this.boardInteractive = Boolean(enabled);
    if (!this.boardInteractive) {
      this._camPointers.clear();
      this._camPinchPrev = null;
      this._camKeys.clear();
    }
  }

  zoomBy(factor = 0.8) {
    this._ensureFreeCamFromCurrent();
    this.freeCamDist = Math.max(13, Math.min(98, this.freeCamDist * factor));
    this._emitCameraMode();
  }

  rotateBy(deltaYaw = Math.PI / 4) {
    this._ensureFreeCamFromCurrent();
    this.freeCamYaw += deltaYaw;
    this._emitCameraMode();
  }

  resetCameraToActive() {
    this.freeCamActive = false;
    this.overviewMode = false;
    this.freeCamYaw = 0;
    this.freeCamPitch = 0.78;
    this.freeCamDist = 26;
    this._emitCameraMode();
  }

  _bindCameraControls() {
    const canvas = this.sm?.canvas;
    if (!canvas) return;
    const modalOpen = () => {
      const m = document.getElementById("modal-layer");
      return Boolean(m && !m.classList.contains("hidden"));
    };

    canvas.addEventListener("contextmenu", (e) => {
      if (this.boardInteractive) e.preventDefault();
    });

    canvas.addEventListener("pointerdown", (e) => {
      if (!this.boardInteractive || modalOpen()) return;
      this._camPointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button, alt: e.altKey });
      if (this._camPointers.size === 1) {
        this._camDragButton = e.button;
      } else if (this._camPointers.size === 2) {
        const pts = Array.from(this._camPointers.values());
        this._camPinchPrev = {
          dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1,
          ang: Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x),
        };
      }
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!this.boardInteractive || !this._camPointers.has(e.pointerId)) return;
      const prev = this._camPointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;

      if (this._camPointers.size === 1) {
        if (Math.hypot(dx, dy) < 0.5) return;
        this._ensureFreeCamFromCurrent();
        const isOrbit = prev.button === 2 || prev.alt || e.buttons === 2;
        if (isOrbit) {
          this.freeCamYaw -= dx * 0.008;
          this.freeCamPitch = Math.max(0.42, Math.min(1.18, this.freeCamPitch + dy * 0.006));
        } else {
          const panScale = this.freeCamDist * 0.0021;
          const sinY = Math.sin(this.freeCamYaw);
          const cosY = Math.cos(this.freeCamYaw);
          this.freeCamTarget.x += (-dx * cosY - dy * sinY) * panScale;
          this.freeCamTarget.z += (dx * sinY - dy * cosY) * panScale;
          this._clampFreeCamTarget();
        }
      } else if (this._camPointers.size === 2) {
        const pts = Array.from(this._camPointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
        if (this._camPinchPrev) {
          this._ensureFreeCamFromCurrent();
          const ratio = this._camPinchPrev.dist / dist;
          this.freeCamDist = Math.max(13, Math.min(98, this.freeCamDist * ratio));
          let dAng = ang - this._camPinchPrev.ang;
          while (dAng > Math.PI) dAng -= Math.PI * 2;
          while (dAng < -Math.PI) dAng += Math.PI * 2;
          this.freeCamYaw -= dAng * 0.85;
        }
        this._camPinchPrev = { dist, ang };
      }
    });

    const endPtr = (e) => {
      this._camPointers.delete(e.pointerId);
      if (this._camPointers.size < 2) this._camPinchPrev = null;
    };
    canvas.addEventListener("pointerup", endPtr);
    canvas.addEventListener("pointercancel", endPtr);

    canvas.addEventListener("wheel", (e) => {
      if (!this.boardInteractive || modalOpen()) return;
      e.preventDefault();
      this._ensureFreeCamFromCurrent();
      const factor = e.deltaY > 0 ? 1.12 : 0.89;
      this.freeCamDist = Math.max(13, Math.min(98, this.freeCamDist * factor));
    }, { passive: false });

    window.addEventListener("keydown", (e) => {
      if (!this.boardInteractive || modalOpen()) return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      const k = e.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "q", "e"].includes(k)) {
        this._camKeys.add(k);
        this._ensureFreeCamFromCurrent();
      }
    });
    window.addEventListener("keyup", (e) => {
      this._camKeys.delete(e.key.toLowerCase());
    });
  }

  _buildEnvironment() {
    // Tropická obloha + mraky
    this.root.add(createSkyDome("tropical"));
    this.clouds = createCloudCluster(18, 74, 22, 34);
    this.root.add(this.clouds);

    // Kroužící racci
    const gullMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const wingGeo = new THREE.PlaneGeometry(1.2, 0.34);
      const wL = new THREE.Mesh(wingGeo, gullMat);
      wL.rotation.x = -Math.PI / 2;
      wL.position.x = -0.55;
      const wR = wL.clone();
      wR.position.x = 0.55;
      g.add(wL, wR);
      g.userData = { a: (i / 8) * Math.PI * 2, r: 24 + (i % 3) * 8, y: 15 + (i % 2) * 3.5, wL, wR };
      this.root.add(g);
      this.gulls.push(g);
    }

    // Stylizovaný GLSL oceán s tyrkysovou mělčinou a animovanou bílou pěnou kolem všech ostrovů
    const oceanGeo = new THREE.PlaneGeometry(360, 360, 28, 28);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = createStylizedWaterMaterial({
      deepColor: 0x0c578a,
      midColor: 0x0e80a8,
      shallowColor: 0x22d3ee,
      foamColor: 0xf0f9ff,
      fogColor: 0x0e5e8a,
      fogNear: 78,
      fogFar: 185,
      islands: BOARD_ISLANDS,
    });
    this.waterMaterials.push(oceanMat);
    this.ocean = new THREE.Mesh(oceanGeo, oceanMat);
    this.ocean.position.y = -1.32;
    this.root.add(this.ocean);
    this.foamRing = null;

    // Zesvětlené stylizované povrchy ostrovů (striktně oddělené Y vrstvy proti Z-fightingu)
    const sandBaseMat = new THREE.MeshStandardMaterial({ map: getTexture("sand"), color: 0xf7e1a8, roughness: 0.88 });
    const grassTopMat = new THREE.MeshStandardMaterial({ map: getTexture("grass"), color: 0x5fd170, roughness: 0.84 });
    const stoneTopMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x8294a8, roughness: 0.86, flatShading: true });
    const jungleTopMat = new THREE.MeshStandardMaterial({ map: getTexture("grass"), color: 0x46c96e, roughness: 0.82 });

    for (const isl of BOARD_ISLANDS) {
      const sandMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.12, 2.0, 32), sandBaseMat);
      sandMesh.scale.set(isl.rx + 1.1, 1, isl.rz + 1.1);
      sandMesh.position.set(isl.x, isl.sandTopY - 1.0, isl.z);
      sandMesh.receiveShadow = true;
      this.root.add(sandMesh);

      const topMat = isl.biome === "fortress" ? stoneTopMat : isl.biome === "jungle" ? jungleTopMat : grassTopMat;
      const topMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.5, 32), topMat);
      topMesh.scale.set(isl.rx, 1, isl.rz);
      topMesh.position.set(isl.x, isl.topY - 0.25, isl.z);
      topMesh.receiveShadow = true;
      this.root.add(topMesh);
    }

    // Vzdálené ostrůvky a mořské útesy na horizontu oceánu (R = 72..90)
    const farSandMat = new THREE.MeshStandardMaterial({ map: getTexture("sand"), color: 0xf7e1a8, roughness: 0.88 });
    const farRockMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x7c8ea3, roughness: 0.88, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.3;
      const r = 74 + (i % 3) * 8.0;
      const ox = Math.cos(a) * r;
      const oz = Math.sin(a) * r;
      if (i % 2 === 0) {
        const isl = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 6.4, 1.8, 10), farSandMat);
        isl.position.set(ox, -1.15, oz);
        const palm = createPalmTree(1.45);
        palm.position.set(ox, -0.35, oz);
        palm.rotation.y = i * 1.3;
        this.root.add(isl, palm);
        if (palm.userData?.crown) this.swayingPalms.push({ crown: palm.userData.crown, phase: i * 0.9, amp: 0.045 });
      } else {
        const crag = new THREE.Mesh(new THREE.ConeGeometry(3.8, 7.0 + (i % 3) * 2.4, 6), farRockMat);
        crag.position.set(ox, 1.1, oz);
        this.root.add(crag);
      }
    }

    // Podstavy biomů přesně pod jejich dominantami (čistě nad podkladovým topY, hluboko pod políčky y >= 0.52!)
    const vx = BOARD_LANDMARKS.volcano.x;
    const vz = BOARD_LANDMARKS.volcano.z;
    const volcanoRidge = new THREE.Mesh(
      new THREE.CylinderGeometry(9.6, 11.2, 0.32, 20),
      new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0xb0a191, roughness: 0.86, flatShading: true })
    );
    volcanoRidge.position.set(vx, 0.08, vz);
    volcanoRidge.receiveShadow = true;
    this.root.add(volcanoRidge);

    const fortressBase = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 6.2, 0.28, 14),
      new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0xa8b8cc, roughness: 0.84, flatShading: true })
    );
    fortressBase.position.set(BOARD_LANDMARKS.fortress.x, 0.14, BOARD_LANDMARKS.fortress.z);
    fortressBase.receiveShadow = true;
    this.root.add(fortressBase);

    // Centrální sopečný kráter se zesvětleným low-poly stínováním a nepravidelným hřebenem vrcholu
    this.lavaTex = getTexture("lava");
    const volcMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x9c8b7e, roughness: 0.86, flatShading: true });
    const volcano = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 7.2, 7.6, 14), volcMat);
    volcano.position.set(vx, 3.6, vz);
    volcano.castShadow = true;
    volcano.receiveShadow = true;
    this.root.add(volcano);

    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.15;
      const pkH = 1.05 + (i % 3) * 0.52;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(1.15 + (i % 2) * 0.35, pkH, 5), volcMat);
      peak.position.set(vx + Math.cos(a) * 3.55, 7.25 + pkH * 0.35, vz + Math.sin(a) * 3.55);
      peak.rotation.set(Math.sin(a) * 0.18, a, -Math.cos(a) * 0.18);
      peak.castShadow = true;
      this.root.add(peak);
    }

    this.lavaPool = new THREE.Mesh(
      new THREE.CircleGeometry(3.25, 22),
      new THREE.MeshBasicMaterial({ map: this.lavaTex })
    );
    this.lavaPool.rotation.x = -Math.PI / 2;
    this.lavaPool.position.set(vx, 7.46, vz);
    this.root.add(this.lavaPool);

    const craterLight = new THREE.PointLight(0xff7b2c, 4.2, 32);
    craterLight.position.set(vx, 8.9, vz);
    this.root.add(craterLight);

    // Lávový příkop kolem sopky (y = 0.27 — čistě nad volcanoRidge 0.24 a pod políčky)
    const moat = new THREE.Mesh(
      new THREE.RingGeometry(6.8, 8.8, 28),
      new THREE.MeshBasicMaterial({ map: this.lavaTex, side: THREE.DoubleSide })
    );
    moat.rotation.x = -Math.PI / 2;
    moat.position.set(vx, 0.27, vz);
    this.root.add(moat);

    // ===== VÝRAZNÉ LANDMARKY BIOMŮ (ověřeno v BOARD_LANDMARKS: nulový překryv s políčky i mosty!) =====
    const dock = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.58, 12.2),
      new THREE.MeshStandardMaterial({ map: getTexture("wood"), roughness: 0.85 })
    );
    dock.position.set(BOARD_LANDMARKS.dock.x, -0.35, BOARD_LANDMARKS.dock.z);
    dock.receiveShadow = true;
    this.root.add(dock);

    this.ship = createPirateShip();
    this.ship.position.set(BOARD_LANDMARKS.ship.x, -1.1, BOARD_LANDMARKS.ship.z);
    this.ship.rotation.y = 0.48;
    this.root.add(this.ship);

    // Pirátská hospoda (střed JZ Pirátského poloostrova!)
    const tavern = createPirateTavern();
    tavern.position.set(BOARD_LANDMARKS.tavern.x, 0.07, BOARD_LANDMARKS.tavern.z);
    tavern.lookAt(0, 0.07, 0);
    this.root.add(tavern);

    // Mayská pyramida (střed Východního Chrámového ostrova!)
    this.pyramid = createMayanPyramid();
    this.pyramid.position.set(BOARD_LANDMARKS.pyramid.x, 0.12, BOARD_LANDMARKS.pyramid.z);
    this.pyramid.lookAt(0, 0.12, 0);
    this.root.add(this.pyramid);

    // 3D Středové jezírko (pískovo-kamenitý břeh, shaderová voda, lekníny s lotosy, rákosí)
    const lx = BOARD_LANDMARKS.lagoon.x;
    const lz = BOARD_LANDMARKS.lagoon.z;
    const pondGroup = new THREE.Group();
    pondGroup.position.set(lx, 0, lz);
    const bankRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.15, 0.42, 8, 28),
      new THREE.MeshStandardMaterial({ map: getTexture("sand"), color: 0xf1d696, roughness: 0.88 })
    );
    bankRing.rotation.x = Math.PI / 2;
    bankRing.scale.set(1, 1, 0.45);
    bankRing.position.y = 0.16;
    bankRing.receiveShadow = true;
    pondGroup.add(bankRing);

    const pondStoneMat = new THREE.MeshStandardMaterial({ color: 0x9aa8ba, roughness: 0.85, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.12;
      const peb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (i % 3) * 0.12, 0), pondStoneMat);
      peb.position.set(Math.cos(a) * 4.2, 0.24, Math.sin(a) * 4.2);
      peb.scale.set(1.25, 0.65, 1.0);
      peb.rotation.y = i * 1.4;
      peb.castShadow = true;
      pondGroup.add(peb);
    }

    const pondWaterMat = createStylizedWaterMaterial({
      deepColor: 0x0e7490,
      shallowColor: 0x22d3ee,
      foamColor: 0xe0f2fe,
      pondMode: true,
      pondCenter: { x: lx, z: lz },
      pondRadius: 4.05,
    });
    this.waterMaterials.push(pondWaterMat);
    const lagoon = new THREE.Mesh(new THREE.CircleGeometry(4.05, 28), pondWaterMat);
    lagoon.rotation.x = -Math.PI / 2;
    lagoon.position.y = 0.23;
    pondGroup.add(lagoon);

    const lilyMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.62, side: THREE.DoubleSide });
    const lotusMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.4 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const r = 1.15 + (i % 3) * 0.72;
      const pad = new THREE.Mesh(new THREE.CircleGeometry(0.42 + (i % 2) * 0.1, 10, 0.35, Math.PI * 1.82), lilyMat);
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.z = a;
      pad.position.set(Math.cos(a) * r, 0.265, Math.sin(a) * r);
      pondGroup.add(pad);
      if (i % 3 === 0) {
        const flower = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), lotusMat);
        flower.position.set(0, 0, 0.08);
        pad.add(flower);
      }
      this.lilyPads.push({ mesh: pad, baseY: 0.265, baseRot: a, phase: i * 1.3 });
    }

    const reedMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.75 });
    const cattailMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
    for (let c = 0; c < 5; c++) {
      const a = (c / 5) * Math.PI * 2 + 0.25;
      const cluster = new THREE.Group();
      cluster.position.set(Math.cos(a) * 3.85, 0.18, Math.sin(a) * 3.85);
      for (let k = 0; k < 3; k++) {
        const h = 0.95 + (k % 2) * 0.4;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, h, 5), reedMat);
        stalk.position.set((k - 1) * 0.18, h * 0.5, (k % 2) * 0.12);
        stalk.rotation.z = (k - 1) * 0.12;
        cluster.add(stalk);
        if (k === 1) {
          const head = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.26, 6), cattailMat);
          head.position.set(0, h - 0.12, 0.12);
          cluster.add(head);
        }
      }
      pondGroup.add(cluster);
      this.reeds.push({ mesh: cluster, phase: c * 1.6 });
    }
    this.root.add(pondGroup);

    // Pevnost kostlivců (střed SZ Ostrova pevnosti — čistě nad fortressBase = 0.28)
    const tower = createFortressTower();
    tower.position.set(BOARD_LANDMARKS.fortress.x, 0.28, BOARD_LANDMARKS.fortress.z);
    this.root.add(tower);

    // 3D Hřbitov za samostatným políčkem GRAVEYARD_TILE_ID (75) — vlastní malé skalisko!
    const gt = getTile(GRAVEYARD_TILE_ID);
    const gx = gt.x + 2.2;
    const gz = gt.z - 2.0;
    this.graveyardProp = createGraveyardProp();
    this.graveyardProp.position.set(gx, 0.10, gz);
    this.graveyardProp.lookAt(gt.x, 0.10, gt.z);
    this.root.add(this.graveyardProp);

    // ===== GPU InstancedMesh příroda (trsy trávy, kvítky, keře, pobřežní skály = jen 4 draw calls!) =====
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const dummy = new THREE.Object3D();
    const colorTmp = new THREE.Color();
    const grassData = [];
    const flowerData = [];
    const bushData = [];
    const rockData = [];

    for (const isl of BOARD_ISLANDS) {
      if (isl.id === "grave") continue;
      const isGreen = isl.biome !== "fortress";
      const tuftCount = isl.id === "main" ? 130 : isl.id === "cove" ? 18 : 52;
      const flowerCount = isGreen ? (isl.id === "main" ? 42 : isl.id === "cove" ? 6 : 18) : 0;
      const bushCount = isGreen ? (isl.id === "main" ? 24 : isl.id === "cove" ? 3 : 11) : 4;
      const rockCount = isl.id === "main" ? 28 : isl.id === "cove" ? 10 : 14;

      if (isGreen) {
        for (let i = 0; i < tuftCount; i++) {
          const ang = rand() * Math.PI * 2;
          const rad = Math.sqrt(rand()) * 0.86;
          const x = isl.x + Math.cos(ang) * isl.rx * rad;
          const z = isl.z + Math.sin(ang) * isl.rz * rad;
          if (!isClearOfBoard(x, z, 2.05, true)) continue;
          grassData.push({ x, y: isl.topY + 0.18, z, s: 0.72 + rand() * 0.78, ry: rand() * Math.PI * 2, c: i % 3 === 0 ? 0x4ade80 : i % 3 === 1 ? 0x22c55e : 0x84cc16 });
        }
        const fCols = [0xfef08a, 0xffffff, 0xfb7185, 0x38bdf8];
        for (let i = 0; i < flowerCount; i++) {
          const ang = rand() * Math.PI * 2;
          const rad = Math.sqrt(rand()) * 0.82;
          const x = isl.x + Math.cos(ang) * isl.rx * rad;
          const z = isl.z + Math.sin(ang) * isl.rz * rad;
          if (!isClearOfBoard(x, z, 2.25, true)) continue;
          flowerData.push({ x, y: isl.topY + 0.12, z, s: 0.8 + rand() * 0.55, c: fCols[i % fCols.length] });
        }
      }

      for (let i = 0; i < bushCount; i++) {
        const ang = (i / Math.max(1, bushCount)) * Math.PI * 2 + rand() * 0.4;
        const rad = 0.25 + rand() * 0.6;
        const x = isl.x + Math.cos(ang) * isl.rx * rad;
        const z = isl.z + Math.sin(ang) * isl.rz * rad;
        if (!isClearOfBoard(x, z, 2.95, true)) continue;
        bushData.push({ x, y: isl.topY + 0.34, z, s: 0.75 + rand() * 0.52, ry: rand() * Math.PI, c: i % 2 === 0 ? 0x22a854 : 0x16a34a });
      }

      for (let i = 0; i < rockCount; i++) {
        const ang = (i / Math.max(1, rockCount)) * Math.PI * 2 + rand() * 0.25;
        const coastal = i % 4 !== 0;
        const rad = coastal ? 0.96 + rand() * 0.11 : 0.3 + rand() * 0.52;
        const x = isl.x + Math.cos(ang) * isl.rx * rad;
        const z = isl.z + Math.sin(ang) * isl.rz * rad;
        if (!isClearOfBoard(x, z, coastal ? 2.55 : 3.1, true)) continue;
        const ryBase = coastal ? isl.sandTopY - 0.1 : isl.topY + 0.12;
        rockData.push({ x, y: ryBase, z, s: 0.65 + rand() * (coastal ? 0.95 : 0.55), ry: rand() * Math.PI, c: i % 2 === 0 ? 0x94a3b8 : 0xa8a29e });
      }
    }

    const buildInst = (geo, mat, items, castSh = false) => {
      if (items.length === 0) return;
      const im = new THREE.InstancedMesh(geo, mat, items.length);
      im.frustumCulled = false;
      im.castShadow = castSh;
      im.receiveShadow = true;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(0, it.ry || 0, 0);
        dummy.scale.setScalar(it.s);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        colorTmp.setHex(it.c);
        im.setColorAt(i, colorTmp);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      this.root.add(im);
    };

    buildInst(new THREE.ConeGeometry(0.16, 0.52, 4), new THREE.MeshStandardMaterial({ roughness: 0.78, flatShading: true }), grassData, false);
    buildInst(new THREE.DodecahedronGeometry(0.13, 0), new THREE.MeshStandardMaterial({ roughness: 0.45, flatShading: true }), flowerData, false);
    buildInst(new THREE.DodecahedronGeometry(0.68, 0), new THREE.MeshStandardMaterial({ roughness: 0.82, flatShading: true }), bushData, true);
    buildInst(new THREE.DodecahedronGeometry(0.65, 0), new THREE.MeshStandardMaterial({ roughness: 0.88, flatShading: true }), rockData, true);

    // Kývající se palmy kolem všech hlavních ostrovů (s různým náklonem a výškou)
    for (const isl of BOARD_ISLANDS) {
      if (isl.id === "grave" || isl.id === "cove") continue;
      const count = isl.id === "main" ? 16 : 9;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + 0.16;
        const px = isl.x + Math.cos(ang) * (isl.rx * 0.82);
        const pz = isl.z + Math.sin(ang) * (isl.rz * 0.82);
        if (isClearOfBoard(px, pz, 3.05, true)) {
          const palm = createPalmTree(0.84 + (i % 3) * 0.19);
          palm.position.set(px, isl.topY - 0.04, pz);
          palm.rotation.y = i * 1.15;
          palm.rotation.z = ((i % 3) - 1) * 0.08;
          this.root.add(palm);
          if (palm.userData?.crown) this.swayingPalms.push({ crown: palm.userData.crown, phase: i * 1.1 + isl.x * 0.1, amp: 0.055 });
        }
      }
    }

    // ZKRÁCENÉ cesty a dřevěné mosty se zábradlím (TRIM = 1.32 na každém konci -> NIKDY neproleze do políčka!)
    const pathMat = new THREE.MeshStandardMaterial({ map: getTexture("sand"), color: 0xe7c88d, roughness: 0.92 });
    const graveyardPathMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x475569, roughness: 0.9 });
    const bridgeMat = new THREE.MeshStandardMaterial({ map: getTexture("wood"), roughness: 0.82 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x5c3415, roughness: 0.9 });
    const TRIM = 1.32;

    for (const tile of BOARD_TILES) {
      for (const nextId of tile.next) {
        const nt = getTile(nextId);
        const dx = nt.x - tile.x;
        const dy = nt.y - tile.y;
        const dz = nt.z - tile.z;
        const len = Math.hypot(dx, dy, dz);
        const segLen = Math.max(0.25, len - TRIM * 2);
        const isBr = tile.isBridge || nt.isBridge;
        const isGraveExit = tile.type === "graveyard";
        const midX = (tile.x + nt.x) / 2;
        const midY = (tile.y + nt.y) / 2 - 0.24;
        const midZ = (tile.z + nt.z) / 2;

        const connGroup = new THREE.Group();
        connGroup.position.set(midX, midY, midZ);
        connGroup.lookAt(nt.x, nt.y - 0.24, nt.z);

        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(isBr ? 1.18 : 0.86, 0.16, segLen),
          isBr ? bridgeMat : isGraveExit ? graveyardPathMat : pathMat
        );
        bar.receiveShadow = true;
        bar.castShadow = isBr;
        connGroup.add(bar);

        if (isBr && segLen > 0.7) {
          // Dřevěné zábradlí po stranách mostu!
          for (const sx of [-0.56, 0.56]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, segLen), railMat);
            rail.position.set(sx, 0.34, 0);
            connGroup.add(rail);
            for (const sz of [-segLen * 0.42, segLen * 0.42]) {
              const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.11), railMat);
              post.position.set(sx, 0.18, sz);
              connGroup.add(post);
            }
          }
        }
        this.root.add(connGroup);
      }
    }

    // Zkosená 3D osmiúhelníková políčka s podkladovým stínem (1 InstancedMesh draw call)
    const padGeo = new THREE.CylinderGeometry(1.24, 1.38, 0.34, 8);
    const bevelGeo = new THREE.CylinderGeometry(1.34, 1.48, 0.14, 8);
    const bevelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55, metalness: 0.1 });
    const rimGeo = new THREE.TorusGeometry(1.24, 0.095, 6, 8);
    const tileShadowIm = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1.56, 10),
      new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.3, depthWrite: false }),
      BOARD_TILES.length
    );
    tileShadowIm.frustumCulled = false;
    const shDummy = new THREE.Object3D();

    for (let ti = 0; ti < BOARD_TILES.length; ti++) {
      const tile = BOARD_TILES[ti];
      const info = TILE_TYPES[tile.type] || TILE_TYPES.keys;
      const g = new THREE.Group();
      g.position.set(tile.x, tile.y - 0.17, tile.z);

      shDummy.position.set(tile.x, tile.y - 0.33, tile.z);
      shDummy.rotation.set(-Math.PI / 2, 0, 0);
      shDummy.scale.setScalar(1);
      shDummy.updateMatrix();
      tileShadowIm.setMatrixAt(ti, shDummy.matrix);

      const bevel = new THREE.Mesh(bevelGeo, bevelMat);
      bevel.position.y = -0.14;
      bevel.receiveShadow = true;
      g.add(bevel);

      const pad = new THREE.Mesh(
        padGeo,
        new THREE.MeshStandardMaterial({ color: info.color, roughness: 0.36, metalness: 0.14 })
      );
      pad.receiveShadow = true;
      pad.castShadow = true;
      g.add(pad);

      const rim = new THREE.Mesh(rimGeo, new THREE.MeshStandardMaterial({ color: info.rim, roughness: 0.3, metalness: 0.25 }));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.16;
      g.add(rim);

      const emblemTex = getTileEmblemTexture(tile.type);
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(0.95, 16),
        new THREE.MeshBasicMaterial({
          map: emblemTex,
          transparent: true,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.195;
      g.add(disc);

      this.root.add(g);
      this.tileMeshes.set(tile.id, g);

      // Speciální 3D dekorace pouze pokud jsou čistě mimo jiná políčka
      const outLen = Math.hypot(tile.x, tile.z) || 1;
      const ox = tile.x + (tile.x / outLen) * 2.4;
      const oz = tile.z + (tile.z / outLen) * 2.4;
      if (tile.type === "branch" && isClearOfBoard(ox, oz, 2.3, true)) {
        const torch = createTikiTorch();
        torch.position.set(ox, tile.y - 0.1, oz);
        this.root.add(torch);
        this.torches.push(torch);
      } else if (tile.type === "cannon" && isClearOfBoard(ox, oz, 2.3, true)) {
        const cannon = createCannonProp();
        cannon.position.set(ox, tile.y - 0.1, oz);
        cannon.lookAt(0, tile.y + 0.5, 0);
        this.root.add(cannon);
      }
    }
    tileShadowIm.instanceMatrix.needsUpdate = true;
    this.root.add(tileShadowIm);

    // Truhla s pohárem
    this.chest = createChestMesh();
    this.root.add(this.chest);
    this._placeChest(this.currentChestTile);

    // Falešná Mimic truhla (vypadá stejně dokud nekousne!)
    this.mimicChest = createChestMesh();
    this.mimicChest.visible = false;
    this.root.add(this.mimicChest);

    // Zlatá tečkovaná cesta k truhle (breadcrumb trail)
    const dotGeo = new THREE.SphereGeometry(0.18, 8, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 });
    for (let i = 0; i < 44; i++) {
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.visible = false;
      this.root.add(dot);
      this.trailDots.push(dot);
    }

    // 3D Kostka
    this.dieMesh = createDieMesh();
    this.root.add(this.dieMesh);
  }

  _placeChest(tileId) {
    this.currentChestTile = tileId;
    const t = getTile(tileId);
    if (this.chest) {
      this.chest.position.set(t.x, t.y + 0.05, t.z);
    }
  }

  _ensureOverlayBadge() {
    if (!this.chestBadge) {
      const el = document.createElement("div");
      el.className = "world-chest-badge";
      el.textContent = "🏆 POHÁR (40 🔑)";
      this.overlayEl.appendChild(el);
      this.chestBadge = el;
    }
    if (!this.graveyardBadge) {
      const gel = document.createElement("div");
      gel.className = "world-chest-badge";
      gel.style.background = "rgba(15, 23, 42, 0.88)";
      gel.style.borderColor = "#4ade80";
      gel.style.color = "#86efac";
      gel.textContent = "🪦 HŘBITOV";
      this.overlayEl.appendChild(gel);
      this.graveyardBadge = gel;
    }
  }

  focusCameraOn(x, y, z, duration = 1.55) {
    this.fxCameraFocus = {
      target: new THREE.Vector3(x, y, z),
      timer: duration,
    };
  }

  triggerPawnKnockback(playerId, power = 1.0, dirX = null, dirZ = null) {
    const rec = this.pawns.get(playerId);
    if (!rec) return;
    let dx = dirX;
    let dz = dirZ;
    if (dx === null || dz === null) {
      const len = Math.hypot(rec.pos.x, rec.pos.z) || 1;
      dx = rec.pos.x / len;
      dz = rec.pos.z / len;
    } else {
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
    }
    rec.knockback = {
      t: 0,
      dur: 0.62,
      dx: dx * 1.75 * power,
      dz: dz * 1.75 * power,
      height: 2.35 * power,
    };
    flashCharacterHit(rec.mesh, 0.42);
  }

  _spawnGraveyardSoul(fromTileId, toTileId = GRAVEYARD_TILE_ID) {
    const ft = getTile(fromTileId);
    const tt = getTile(toTileId);
    const orb = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.92 })
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.88, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.42 })
    );
    orb.add(core, halo);
    orb.position.set(ft.x, ft.y + 1.2, ft.z);
    this.root.add(orb);
    this.focusCameraOn(tt.x, tt.y + 1.2, tt.z, 1.9);
    this.particles.spawnBurst({ x: ft.x, y: ft.y + 1.2, z: ft.z }, [0x4ade80, 0xc084fc, 0xffffff], 22, 8, 1.1);
    sfx.playBuzzer();
    this.fxQueue.push({
      mesh: orb,
      start: new THREE.Vector3(ft.x, ft.y + 1.4, ft.z),
      end: new THREE.Vector3(tt.x, tt.y + 1.4, tt.z),
      arcH: 11,
      t: 0,
      dur: 1.05,
      onDone: () => {
        this.particles.spawnBurst({ x: tt.x, y: tt.y + 1.3, z: tt.z }, [0x4ade80, 0x86efac, 0xc084fc], 28, 10, 1.25);
        this.sm.triggerShake(0.45, 0.25);
      },
    });
  }

  syncState(state, myId = null) {
    if (!state || !state.players) return;
    if (myId) this.myId = myId;
    if (this._lastPhaseSeen === "pre_roll" && state.phase === "rolling" && this._camPointers.size === 0 && this.freeCamActive) {
      this.resetCameraToActive();
    }
    this._lastPhaseSeen = state.phase;
    this.bejrPhaseActive = state.phase === "bejr_turn" || state.phase === "bejr_spawn";
    if (this.bejrPhaseActive && this.freeCamActive && this._camPointers.size === 0) {
      this.resetCameraToActive();
    }
    this.activePlayerId = state.activePlayerId || null;
    if (state.chestTileId !== undefined && state.chestTileId !== this.currentChestTile) {
      this._placeChest(state.chestTileId);
      const t = getTile(state.chestTileId);
      this.particles.spawnBurst({ x: t.x, y: t.y + 1.2, z: t.z }, [0xfacc15, 0xfef08a, 0xffffff], 24, 9, 1.15);
      if (this._chestPlacedOnce) {
        this.focusCameraOn(t.x, t.y + 1.4, t.z, 2.35);
      }
    }
    this._chestPlacedOnce = true;
    if (this.mimicChest) {
      if (state.mimicTileId !== null && state.mimicTileId !== undefined) {
        this.currentMimicTile = state.mimicTileId;
        const mt = getTile(state.mimicTileId);
        this.mimicChest.position.set(mt.x, mt.y + 0.05, mt.z);
        this.mimicChest.visible = true;
      } else {
        this.mimicChest.visible = false;
      }
    }
    this.trailPathPoints = [];

    const byTile = new Map();
    const ids = Object.keys(state.players);
    for (const id of ids) {
      const p = state.players[id];
      const list = byTile.get(p.tileId) || [];
      list.push(id);
      byTile.set(p.tileId, list);
    }

    for (const [id, rec] of this.pawns.entries()) {
      if (!state.players[id]) {
        this.root.remove(rec.mesh);
        rec.labelEl?.remove();
        this.pawns.delete(id);
      }
    }

    for (const id of ids) {
      const p = state.players[id];
      const groupList = byTile.get(p.tileId) || [id];
      const idx = groupList.indexOf(id);
      const off = getOffsetOnTile(p.tileId, idx, groupList.length);
      if (state.chestTileId !== undefined && p.tileId === state.chestTileId) {
        off.z += 0.68;
      }

      let rec = this.pawns.get(id);
      if (!rec) {
        const mesh = createCharacterMesh(p.avatar);
        mesh.position.set(off.x, off.y, off.z);
        // Bublina štítu
        const shieldBubble = new THREE.Mesh(
          new THREE.SphereGeometry(0.95, 14, 12),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, wireframe: false })
        );
        shieldBubble.position.y = 0.95;
        shieldBubble.visible = false;
        mesh.add(shieldBubble);
        // Včelí roj kolem postavy
        const beeGroup = new THREE.Group();
        const beeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
        for (let bi = 0; bi < 4; bi++) {
          const bee = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.22), beeMat);
          const ba = (bi / 4) * Math.PI * 2;
          bee.position.set(Math.cos(ba) * 0.85, 1.55 + (bi % 2) * 0.22, Math.sin(ba) * 0.85);
          beeGroup.add(bee);
        }
        beeGroup.visible = false;
        mesh.add(beeGroup);
        // Ledová kostka (zmrazení)
        const iceCube = new THREE.Mesh(
          new THREE.BoxGeometry(1.38, 1.85, 1.38),
          new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 0.3, transparent: true, opacity: 0.42, roughness: 0.1 })
        );
        iceCube.position.y = 0.92;
        iceCube.visible = false;
        mesh.add(iceCube);
        mesh.userData.shieldBubble = shieldBubble;
        mesh.userData.beeGroup = beeGroup;
        mesh.userData.iceCube = iceCube;
        this.root.add(mesh);

        const labelEl = document.createElement("div");
        labelEl.className = "world-label";
        labelEl.innerHTML = `<div class="world-tag"><span class="dot"></span><span class="nm"></span></div><div class="world-hp-mini"><i></i></div>`;
        this.overlayEl.appendChild(labelEl);

        rec = {
          mesh,
          pos: new THREE.Vector3(off.x, off.y, off.z),
          targetPos: new THREE.Vector3(off.x, off.y, off.z),
          hopProgress: 1,
          labelEl,
          tagEl: labelEl.querySelector(".world-tag"),
          nameEl: labelEl.querySelector(".nm"),
          dotEl: labelEl.querySelector(".dot"),
          hpBarEl: labelEl.querySelector(".world-hp-mini > i"),
          lastTileId: p.tileId,
          ko: false,
          knockback: null,
        };
        rec.nameEl.textContent = p.name;
        rec.dotEl.style.background = mesh.userData.colorHex ? `#${mesh.userData.colorHex.toString(16).padStart(6, "0")}` : "#fff";
        this.pawns.set(id, rec);
      }

      const prevTileId = rec.lastTileId;
      const wasKo = rec.ko;
      if (rec.lastTileId !== p.tileId) {
        rec.lastTileId = p.tileId;
        rec.hopProgress = 0;
        sfx.playHop();
      }
      rec.targetPos.set(off.x, off.y, off.z);
      rec.ko = Boolean(p.ko);
      // Záložní detekce smrti na Hřbitov (např. při vícenásobné smrti z kaktusové bomby)
      if (!wasKo && rec.ko && p.tileId === GRAVEYARD_TILE_ID) {
        const lastTs = this.lastGraveyardFx.get(id) || 0;
        if (performance.now() - lastTs > 600) {
          this.lastGraveyardFx.set(id, performance.now());
          this._spawnGraveyardSoul(prevTileId, GRAVEYARD_TILE_ID);
        }
      }
      if (rec.mesh.userData.shieldBubble) rec.mesh.userData.shieldBubble.visible = Boolean(p.shield && !p.ko);
      if (rec.mesh.userData.beeGroup) rec.mesh.userData.beeGroup.visible = Boolean(p.beeTurns > 0 && !p.ko);
      if (rec.mesh.userData.iceCube) rec.mesh.userData.iceCube.visible = Boolean(p.frozen && !p.ko);
      rec.hpBarEl.style.width = `${Math.max(0, Math.min(100, (p.hp / 30) * 100))}%`;
      rec.tagEl.classList.toggle("active-turn", id === this.activePlayerId);
    }

    // Smrtky (Reaper ghosts) na zabraných políčkách
    const reapers = state.reapers || {};
    for (const [tidStr, mesh] of this.reaperMeshes.entries()) {
      if (!reapers[tidStr]) {
        this.root.remove(mesh);
        this.reaperMeshes.delete(tidStr);
      }
    }
    for (const [tidStr, info] of Object.entries(reapers)) {
      if (!info || !info.ownerId) continue;
      if (!this.reaperMeshes.has(tidStr)) {
        const owner = state.players[info.ownerId];
        const col = owner ? getAvatar(owner.avatar).color : 0xa855f7;
        const rm = createReaperMesh(col);
        const t = getTile(Number(tidStr));
        rm.position.set(t.x, t.y + 0.05, t.z);
        this.root.add(rm);
        this.reaperMeshes.set(tidStr, rm);
      }
    }

    const mines = state.mines || {};
    for (const [tidStr, mesh] of this.mineMeshes.entries()) {
      if (!mines[tidStr]) {
        this.root.remove(mesh);
        this.mineMeshes.delete(tidStr);
      }
    }
    for (const [tidStr, ownerId] of Object.entries(mines)) {
      if (!ownerId) continue;
      if (!this.mineMeshes.has(tidStr)) {
        const t = getTile(Number(tidStr));
        const mineG = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.35 })
        );
        body.position.y = 0.28;
        const led = new THREE.Mesh(
          new THREE.SphereGeometry(0.15, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        led.position.y = 0.68;
        mineG.add(body, led);
        mineG.position.set(t.x + 0.58, t.y, t.z - 0.48);
        mineG.userData = { led };
        this.root.add(mineG);
        this.mineMeshes.set(tidStr, mineG);
      }
    }

    // Banánové slupky na mapě
    const bananas = state.bananas || {};
    for (const [tidStr, mesh] of this.bananaMeshes.entries()) {
      if (!bananas[tidStr]) {
        this.root.remove(mesh);
        this.bananaMeshes.delete(tidStr);
      }
    }
    for (const [tidStr, ownerId] of Object.entries(bananas)) {
      if (!ownerId) continue;
      if (!this.bananaMeshes.has(tidStr)) {
        const t = getTile(Number(tidStr));
        const bg = new THREE.Group();
        const peelMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.25, roughness: 0.35 });
        const tipMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 });
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2;
          const petal = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.56, 6), peelMat);
          petal.position.set(Math.cos(a) * 0.22, 0.16, Math.sin(a) * 0.22);
          petal.rotation.z = Math.cos(a) * -1.05;
          petal.rotation.x = Math.sin(a) * 1.05;
          bg.add(petal);
        }
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.24, 6), tipMat);
        stem.position.y = 0.36;
        bg.add(stem);
        bg.position.set(t.x - 0.45, t.y + 0.04, t.z + 0.42);
        this.root.add(bg);
        this.bananaMeshes.set(tidStr, bg);
      }
    }

    // Spadlé barevné 3D klíče pod zasaženými hráči!
    const dropped = state.droppedKeys || {};
    for (const [tidStr, rec] of this.droppedKeyMeshes.entries()) {
      if (!dropped[tidStr] || dropped[tidStr].amount <= 0) {
        this.root.remove(rec.mesh);
        rec.badge?.remove();
        this.droppedKeyMeshes.delete(tidStr);
      }
    }
    for (const [tidStr, pile] of Object.entries(dropped)) {
      if (!pile || pile.amount <= 0) continue;
      let rec = this.droppedKeyMeshes.get(tidStr);
      if (!rec || rec.colorNum !== pile.colorNum) {
        if (rec) {
          this.root.remove(rec.mesh);
          rec.badge?.remove();
        }
        const mesh = createDroppedKeyCluster(pile.colorNum || 0xfacc15, pile.amount);
        const t = getTile(Number(tidStr));
        mesh.position.set(t.x, t.y + 0.04, t.z);
        this.root.add(mesh);

        const badge = document.createElement("div");
        badge.className = "world-chest-badge";
        badge.style.background = pile.colorHex || "#facc15";
        badge.style.borderColor = "#fff";
        badge.style.color = "#fff";
        badge.textContent = `🔑 ${pile.amount}`;
        this.overlayEl.appendChild(badge);
        rec = { mesh, badge, colorNum: pile.colorNum, tileId: Number(tidStr) };
        this.droppedKeyMeshes.set(tidStr, rec);
      } else {
        rec.badge.textContent = `🔑 ${pile.amount}`;
      }
    }

    this._syncBejr(state.bejr);
    this._syncBranchArrows(state, this.myId);
    if (this._aimConfig && (state.phase !== "pre_roll" || state.activePlayerId !== this._aimConfig.playerId)) {
      this.clearAimArrows();
    }

    if (state.lastFx && state.lastFx.id !== this._lastFxId) {
      this._lastFxId = state.lastFx.id;
      this.playFx(state.lastFx);
    }
  }

  _clearBranchArrows() {
    for (const ba of this.branchArrows) {
      if (ba.mesh3D) {
        this.root.remove(ba.mesh3D);
        disposeFxObject(ba.mesh3D);
      }
      ba.btnEl?.remove();
    }
    this.branchArrows = [];
    this._branchKey = "";
  }

  _syncBranchArrows(state, myId) {
    if (state.phase !== "branch_choice" || !state.activePlayerId) {
      this._clearBranchArrows();
      return;
    }
    const activeP = state.players[state.activePlayerId];
    if (!activeP) {
      this._clearBranchArrows();
      return;
    }
    const curTile = getTile(activeP.tileId);
    if (!curTile?.next || curTile.next.length < 2) {
      this._clearBranchArrows();
      return;
    }
    const isMyChoice = Boolean(myId && state.activePlayerId === myId && !activeP.isBot);
    const key = `${curTile.id}:${isMyChoice ? 1 : 0}`;
    if (key === this._branchKey) return;

    this._clearBranchArrows();
    this._branchKey = key;

    if (isMyChoice && this.freeCamActive && this._camPointers.size === 0) {
      this.resetCameraToActive();
    }

    curTile.next.forEach((nid, idx) => {
      const nt = getTile(nid);
      const dx = nt.x - curTile.x;
      const dz = nt.z - curTile.z;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len;
      const uz = dz / len;
      const colorHex = 0x38bdf8;

      const mesh3D = createBranchArrow3D(colorHex);
      mesh3D.rotation.y = Math.atan2(ux, uz);
      mesh3D.position.set(curTile.x + ux * 2.2, Math.max(curTile.y, nt.y) + 0.65, curTile.z + uz * 2.2);
      this.root.add(mesh3D);

      let btnEl = null;
      let rotEl = null;
      if (isMyChoice) {
        btnEl = document.createElement("button");
        btnEl.type = "button";
        btnEl.className = "world-branch-arrow alt";
        btnEl.title = curTile.branchLabels?.[idx] || `Směr ${idx + 1}`;
        btnEl.setAttribute("aria-label", curTile.branchLabels?.[idx] || `Směr ${idx + 1}`);
        btnEl.innerHTML = `
          <span class="wba-rot">
            <svg viewBox="0 0 64 64" width="38" height="38" aria-hidden="true">
              <path d="M10 24 H34 V12 L56 32 L34 52 V40 H10 Z" fill="currentColor" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
            </svg>
          </span>
        `;
        rotEl = btnEl.querySelector(".wba-rot");
        btnEl.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
        });
        btnEl.addEventListener("click", (e) => {
          e.stopPropagation();
          sfx.playClick();
          this._clearBranchArrows();
          this.onChooseBranch?.(nid);
        });
        this.overlayEl.appendChild(btnEl);
      }

      this.branchArrows.push({ nextTileId: nid, curTile, nt, ux, uz, mesh3D, btnEl, rotEl });
    });
  }

  clearAimArrows() {
    for (const aa of this.aimArrows) {
      if (aa.mesh3D) {
        this.root.remove(aa.mesh3D);
        disposeFxObject(aa.mesh3D);
      }
      aa.btnEl?.remove();
    }
    this.aimArrows = [];
    for (const hl of this.aimTileHighlights) {
      this.root.remove(hl.mesh);
      disposeFxObject(hl.mesh);
    }
    this.aimTileHighlights = [];
    this._aimConfig = null;
  }

  setAimArrows({ itemId, playerId, tileId, range = 2, state }) {
    this.clearAimArrows();
    const curTile = getTile(tileId);
    if (!curTile || !state?.players) return;

    if (this.freeCamActive && this._camPointers.size === 0) {
      this.resetCameraToActive();
    }

    const dirs = getMagnetDirections(tileId, range);
    if (dirs.length === 0) return;

    this._aimConfig = { itemId, playerId, tileId, range };
    const rivals = Object.values(state.players).filter((o) => o && !o.ko && o.id !== playerId);
    const highlightedTiles = new Set();

    for (const dir of dirs) {
      const nt = getTile(dir.dirTileId);
      const dx = nt.x - curTile.x;
      const dz = nt.z - curTile.z;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len;
      const uz = dz / len;
      const hits = rivals.filter((o) => dir.tileIds.includes(o.tileId));
      const hitCount = hits.length;
      const colorHex = hitCount > 0 ? 0xfacc15 : 0xf43f5e;

      const mesh3D = createBranchArrow3D(colorHex);
      mesh3D.rotation.y = Math.atan2(ux, uz);
      mesh3D.position.set(curTile.x + ux * 2.2, Math.max(curTile.y, nt.y) + 0.65, curTile.z + uz * 2.2);
      this.root.add(mesh3D);

      for (const tid of dir.tileIds) {
        if (highlightedTiles.has(tid)) continue;
        highlightedTiles.add(tid);
        const ht = getTile(tid);
        const hasRivalOnTile = rivals.some((o) => o.tileId === tid);
        const ringColor = hasRivalOnTile ? 0xfacc15 : 0xf43f5e;
        const ringMat = new THREE.MeshBasicMaterial({
          color: ringColor,
          transparent: true,
          opacity: hasRivalOnTile ? 0.85 : 0.6,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.32, 24), ringMat);
        ringMesh.rotation.x = -Math.PI / 2;
        ringMesh.position.set(ht.x, ht.y + 0.24, ht.z);
        this.root.add(ringMesh);
        this.aimTileHighlights.push({ mesh: ringMesh, mat: ringMat, baseOpacity: hasRivalOnTile ? 0.85 : 0.6 });
      }

      const btnEl = document.createElement("button");
      btnEl.type = "button";
      btnEl.className = `world-branch-arrow magnet-dir${hitCount > 0 ? " has-targets" : ""}`;
      btnEl.title = hitCount > 0 ? `Vysát klíče (${hitCount} soupeř)` : "Vysát klíče tímto směrem";
      btnEl.setAttribute("aria-label", hitCount > 0 ? `Směr magnetu (${hitCount} cílů)` : "Směr magnetu");
      btnEl.innerHTML = `
        <span class="wba-rot">
          <svg viewBox="0 0 64 64" width="38" height="38" aria-hidden="true">
            <path d="M10 24 H34 V12 L56 32 L34 52 V40 H10 Z" fill="currentColor" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>
          </svg>
        </span>
        ${hitCount > 0 ? `<span class="wba-badge">👥${hitCount}</span>` : ""}
      `;
      const rotEl = btnEl.querySelector(".wba-rot");
      btnEl.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
      });
      btnEl.addEventListener("click", (e) => {
        e.stopPropagation();
        sfx.playClick();
        const chosenDirId = dir.dirTileId;
        this.clearAimArrows();
        this.onChooseAimDirection?.({ itemId, dirTileId: chosenDirId });
      });
      this.overlayEl.appendChild(btnEl);

      this.aimArrows.push({ dirTileId: dir.dirTileId, curTile, nt, ux, uz, mesh3D, btnEl, rotEl });
    }
  }

  _syncBejr(b) {
    if (!b || !b.active) {
      this.bejrActive = false;
      this.bejrMoveAnim = null;
      this.bejrAttackAnim = null;
      if (this.bejrMesh) this.bejrMesh.visible = false;
      if (this.bejrTagEl) this.bejrTagEl.style.display = "none";
      return;
    }

    if (!this.bejrMesh) {
      this.bejrMesh = createBejrMesh();
      this.root.add(this.bejrMesh);
    }
    if (!this.bejrTagEl) {
      const tag = document.createElement("div");
      tag.className = "bejr-tag";
      tag.textContent = "👹 BEJR";
      this.overlayEl.appendChild(tag);
      this.bejrTagEl = tag;
    }

    if (!this.bejrActive) {
      this.bejrPos.set(b.x, b.y ?? getTerrainHeight(b.x, b.z), b.z);
      this.bejrYaw = b.yaw || 0;
    }
    this.bejrActive = true;
    this.bejrMesh.visible = true;

    if (b.state === "moving" && b.moveId && b.moveId !== this._lastBejrMoveId) {
      this._lastBejrMoveId = b.moveId;
      const rawPts = Array.isArray(b.path) ? b.path : Object.values(b.path || {});
      if (rawPts.length >= 2) {
        const pts = rawPts.map((pt) => ({ x: pt.x, y: pt.y ?? getTerrainHeight(pt.x, pt.z), z: pt.z }));
        const segLens = [];
        let totalLen = 0;
        for (let i = 1; i < pts.length; i++) {
          const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
          segLens.push(l);
          totalLen += l;
        }
        if (totalLen > 0.05) {
          this.bejrMoveAnim = {
            moveId: b.moveId,
            path: pts,
            segLens,
            totalLen,
            t: 0,
            dur: Math.max(0.25, b.moveDur || 1.1),
          };
        } else {
          this.bejrPos.set(b.x, b.y ?? getTerrainHeight(b.x, b.z), b.z);
          this.bejrYaw = b.yaw ?? this.bejrYaw;
        }
      }
    } else if (b.state !== "moving" && !this.bejrMoveAnim) {
      this.bejrPos.lerp(new THREE.Vector3(b.x, b.y ?? getTerrainHeight(b.x, b.z), b.z), 0.35);
      if (typeof b.yaw === "number") this.bejrYaw = b.yaw;
    }
  }

  playFx(fx) {
    if (!fx) return;
    if (fx.voice?.category) {
      bejrVoice.play(fx.voice.category, fx.voice.clipIdx);
    }
    if (fx.type === "bejr_spawn") {
      this.focusCameraOn(fx.x, (fx.y ?? 0.2) + 1.4, fx.z, 7.6);
      this.particles.spawnBurst({ x: fx.x, y: (fx.y ?? 0.2) + 0.9, z: fx.z }, [0xef4444, 0xfacc15, 0xffffff], 28, 10, 1.25);
      this.sm.triggerShake(0.55, 0.35);
      return;
    }
    if (fx.type === "bejr_turn_start") {
      this.fxCameraFocus = null;
      this.particles.spawnBurst({ x: this.bejrPos.x, y: this.bejrPos.y + 0.8, z: this.bejrPos.z }, [0xef4444, 0xf97316], 18, 7, 0.9);
      return;
    }
    if (fx.type === "bejr_attack") {
      this.bejrAttackAnim = { t: 0, dur: 0.95 };
      const tRec = fx.targetId ? this.pawns.get(fx.targetId) : null;
      if (tRec) {
        const mx = (this.bejrPos.x + tRec.pos.x) * 0.5;
        const mz = (this.bejrPos.z + tRec.pos.z) * 0.5;
        this.focusCameraOn(mx, this.bejrPos.y + 1.2, mz, 1.9);
      } else {
        this.focusCameraOn(this.bejrPos.x, this.bejrPos.y + 1.2, this.bejrPos.z, 1.8);
      }
      return;
    }
    if (fx.type === "bejr_hit") {
      const tRec = fx.targetId ? this.pawns.get(fx.targetId) : null;
      if (tRec) {
        if (fx.shielded) {
          this.particles.spawnBurst(tRec.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), [0x67e8f9, 0xe0f2fe, 0xffffff], 22, 9, 1.0);
          this.spawnPopup(tRec.pos.x, tRec.pos.y + 2.4, tRec.pos.z, "🛡️ ZABLOKOVÁNO!", "#67e8f9");
          sfx.playHeal();
        } else if (fx.dealt) {
          this.triggerPawnKnockback(fx.targetId, 1.55, fx.dx, fx.dz);
          const hitPos = tRec.pos.clone().add(new THREE.Vector3(0, 0.9, 0));
          this.particles.spawnBurst(hitPos, [0xef4444, 0xf97316, 0xfacc15, 0xffffff], 36, 13, 1.35);
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.95, 0.28, 8, 24),
            new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.95 })
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.copy(hitPos);
          this.root.add(ring);
          this.fxQueue.push({ mesh: ring, type: "shockwave", t: 0, dur: 0.52 });
          this.sm.triggerShake(0.9, 0.45);
          sfx.playExplosion();
          const txt = fx.dropped > 0 ? `-${fx.realDmg} HP • -${fx.dropped} 🔑` : `-${fx.realDmg} HP`;
          this.spawnPopup(tRec.pos.x, tRec.pos.y + 2.45, tRec.pos.z, txt, "#fca5a5");
          if (fx.justKo) {
            this.lastGraveyardFx.set(fx.targetId, performance.now());
            this._spawnGraveyardSoul(fx.fromTile, GRAVEYARD_TILE_ID);
          }
        }
      }
      return;
    }
    if (fx.type === "bejr_despawn") {
      return;
    }
    if (fx.type === "chest_focus" && fx.tileId !== undefined) {
      const t = getTile(fx.tileId);
      this.focusCameraOn(t.x, t.y + 1.4, t.z, 2.35);
      this.particles.spawnBurst({ x: t.x, y: t.y + 1.35, z: t.z }, [0xfacc15, 0xfef08a, 0xffffff], 28, 10, 1.25);
      if (fx.isInitial) sfx.playGoblet();
      else sfx.playCoin();
      return;
    }
    if (fx.type === "dice") {
      this.dieSpinning = true;
      this.dieTargetPlayerId = fx.playerId;
      this.dieTimer = 0.9;
      this.dieMesh.visible = true;
    } else if (fx.type === "popup" && fx.playerId) {
      const rec = this.pawns.get(fx.playerId);
      if (rec) this.spawnPopup(rec.pos.x, rec.pos.y + 2.35, rec.pos.z, fx.text, fx.color || "#fef08a");
    } else if (fx.type === "punch") {
      const from = this.pawns.get(fx.fromId);
      const to = this.pawns.get(fx.toId);
      if (from && to) {
        const glove = createBoxingGloveMesh();
        const start = from.pos.clone().add(new THREE.Vector3(0, 1.25, 0));
        const end = to.pos.clone().add(new THREE.Vector3(0, 1.2, 0));
        glove.position.copy(start);
        glove.lookAt(end);
        this.root.add(glove);
        this.focusCameraOn(to.pos.x, to.pos.y + 1.0, to.pos.z, 1.45);
        this.fxQueue.push({
          mesh: glove,
          start,
          end,
          arcH: 0.9,
          t: 0,
          dur: 0.48,
          onDone: () => {
            const hitIds = fx.targetIds && fx.targetIds.length ? fx.targetIds : [fx.toId];
            for (const tid of hitIds) {
              const tRec = this.pawns.get(tid);
              if (tRec) {
                const dx = tRec.pos.x - from.pos.x;
                const dz = tRec.pos.z - from.pos.z;
                this.triggerPawnKnockback(tid, 1.35, dx, dz);
                this.particles.spawnBurst(tRec.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), [0xef4444, 0xfacc15, 0xffffff], 20, 11, 1.15);
              }
            }
            const ring = new THREE.Mesh(
              new THREE.TorusGeometry(0.85, 0.28, 8, 22),
              new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.92 })
            );
            ring.rotation.x = Math.PI / 2;
            ring.position.copy(end);
            this.root.add(ring);
            this.fxQueue.push({ mesh: ring, type: "shockwave", t: 0, dur: 0.45 });
            this.sm.triggerShake(0.65, 0.35);
            sfx.playHit();
          },
        });
      }
    } else if (fx.type === "cannon" && fx.fromTile !== undefined && fx.toTile !== undefined) {
      const ft = getTile(fx.fromTile);
      const tt = getTile(fx.toTile);
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.65, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      this.root.add(ball);
      this.focusCameraOn(tt.x, tt.y + 1.2, tt.z, 1.55);
      this.particles.spawnBurst({ x: ft.x, y: ft.y + 1, z: ft.z }, [0xf97316, 0x94a3b8, 0xfef08a], 22, 9, 1.1);
      sfx.playExplosion();
      this.fxQueue.push({
        mesh: ball,
        start: new THREE.Vector3(ft.x, ft.y + 1.2, ft.z),
        end: new THREE.Vector3(tt.x, tt.y + 1.2, tt.z),
        arcH: 10,
        t: 0,
        dur: 0.85,
        onDone: () => {
          this.particles.spawnBurst({ x: tt.x, y: tt.y + 1, z: tt.z }, [0x38bdf8, 0xfacc15], 24, 9, 1.15);
          this.sm.triggerShake(0.5, 0.28);
        },
      });
    } else if (fx.type === "wrecking_ball" && (fx.toId || fx.playerId)) {
      const targetId = fx.toId || fx.playerId;
      const rec = this.pawns.get(targetId);
      if (rec) {
        const pivot = createWreckingBallPivot();
        pivot.position.set(rec.pos.x, rec.pos.y + 12.2, rec.pos.z);
        pivot.rotation.y = Math.atan2(rec.pos.z, rec.pos.x) + Math.PI * 0.5;
        pivot.rotation.z = -1.15;
        this.root.add(pivot);
        this.focusCameraOn(rec.pos.x, rec.pos.y + 1.5, rec.pos.z, 1.85);
        this.fxQueue.push({
          mesh: pivot,
          type: "pendulum",
          targetId,
          targetPos: rec.pos.clone(),
          impacted: false,
          t: 0,
          dur: 0.96,
        });
      }
    } else if (fx.type === "drop_keys" && fx.tileId !== undefined) {
      const t = getTile(fx.tileId);
      this.particles.spawnBurst({ x: t.x, y: t.y + 1.0, z: t.z }, [fx.colorNum || 0xfacc15, 0xfef08a], 18, 7, 0.95);
      sfx.playCoin();
    } else if (fx.type === "shield" && fx.playerId) {
      const rec = this.pawns.get(fx.playerId);
      if (rec) {
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.95, 16, 12),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65, wireframe: true })
        );
        dome.position.set(rec.pos.x, rec.pos.y + 1.0, rec.pos.z);
        this.root.add(dome);
        this.fxQueue.push({ mesh: dome, type: "pulse_fade", t: 0, dur: 0.55 });
        this.particles.spawnBurst(rec.pos.clone().add(new THREE.Vector3(0, 1, 0)), [0x38bdf8, 0x67e8f9, 0xffffff], 18, 6, 0.85, -2);
        sfx.playHeal();
      }
    } else if (fx.type === "mine_place" && fx.tileId !== undefined) {
      const t = getTile(fx.tileId);
      this.particles.spawnBurst({ x: t.x, y: t.y + 0.5, z: t.z }, [0xef4444, 0x475569, 0xfacc15], 14, 5, 0.8);
      sfx.playHit();
    } else if (fx.type === "beehive" && fx.fromId && fx.toId) {
      const from = this.pawns.get(fx.fromId);
      const to = this.pawns.get(fx.toId);
      if (from && to) {
        const hive = createBeehiveMesh();
        const start = from.pos.clone().add(new THREE.Vector3(0, 1.5, 0));
        const end = to.pos.clone().add(new THREE.Vector3(0, 1.4, 0));
        hive.position.copy(start);
        this.root.add(hive);
        this.focusCameraOn(to.pos.x, to.pos.y + 1.2, to.pos.z, 1.5);
        this.fxQueue.push({
          mesh: hive,
          start,
          end,
          arcH: 5.5,
          spin: true,
          t: 0,
          dur: 0.58,
          onDone: () => {
            const hitIds = fx.targetIds && fx.targetIds.length ? fx.targetIds : [fx.toId];
            for (const tid of hitIds) {
              const tRec = this.pawns.get(tid);
              if (tRec) {
                this.particles.spawnBurst(tRec.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), [0xfacc15, 0x1e293b, 0xfde047], 20, 8, 1.1, -1.5);
                flashCharacterHit(tRec.mesh, 0.28);
              }
            }
            sfx.playBuzzer();
          },
        });
      }
    } else if (fx.type === "cactus_bomb" && fx.playerId) {
      const rec = this.pawns.get(fx.playerId);
      if (rec) {
        const cactus = createCactusBombMesh();
        cactus.position.set(rec.pos.x, rec.pos.y + 1.4, rec.pos.z);
        this.root.add(cactus);
        this.focusCameraOn(rec.pos.x, rec.pos.y + 1.5, rec.pos.z, 1.6);
        this.fxQueue.push({
          mesh: cactus,
          type: "cactus_charge",
          basePos: rec.pos.clone().add(new THREE.Vector3(0, 1.2, 0)),
          targetIds: fx.targetIds || [],
          t: 0,
          dur: 0.62,
        });
      }
    } else if (fx.type === "magnet" && fx.fromId) {
      const from = this.pawns.get(fx.fromId);
      if (from) {
        let dirVec = new THREE.Vector3(0, 0, 1);
        let focusPt = from.pos.clone();
        const pullStarts = [];

        if (fx.dirTileId !== undefined && fx.dirTileId !== null) {
          const dtTile = getTile(Number(fx.dirTileId));
          dirVec.set(dtTile.x - from.pos.x, 0, dtTile.z - from.pos.z);
          if (dirVec.lengthSq() > 0.001) dirVec.normalize();
          focusPt = from.pos.clone().addScaledVector(dirVec, 3.0);
        } else if (fx.toId) {
          const to = this.pawns.get(fx.toId);
          if (to) {
            dirVec.set(to.pos.x - from.pos.x, 0, to.pos.z - from.pos.z);
            if (dirVec.lengthSq() > 0.001) dirVec.normalize();
            focusPt = from.pos.clone().lerp(to.pos, 0.5);
            pullStarts.push(to.pos.clone().add(new THREE.Vector3(0, 1.2, 0)));
          }
        }

        if (Array.isArray(fx.targetIds) && fx.targetIds.length > 0) {
          for (const tid of fx.targetIds) {
            const tp = this.pawns.get(tid);
            if (tp) pullStarts.push(tp.pos.clone().add(new THREE.Vector3(0, 1.2, 0)));
          }
        } else if (pullStarts.length === 0 && Array.isArray(fx.tileIds) && fx.tileIds.length > 0) {
          const farTile = getTile(Number(fx.tileIds[fx.tileIds.length - 1]));
          pullStarts.push(new THREE.Vector3(farTile.x, farTile.y + 1.2, farTile.z));
        }

        const magPos = from.pos.clone().addScaledVector(dirVec, 2.2).add(new THREE.Vector3(0, 2.5, 0));
        const mag = createMagnetMesh();
        mag.position.copy(magPos);
        mag.rotation.y = Math.atan2(dirVec.x, dirVec.z);
        this.root.add(mag);
        this.focusCameraOn(focusPt.x, focusPt.y + 1.0, focusPt.z, 1.45);
        this.fxQueue.push({
          mesh: mag,
          type: "magnet_pull",
          starts: pullStarts,
          end: from.pos.clone().add(new THREE.Vector3(0, 1.2, 0)),
          mid: magPos,
          sparkT: 0,
          t: 0,
          dur: 0.62,
          onDone: () => {
            if (pullStarts.length > 0) {
              this.particles.spawnBurst(from.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), [0xfacc15, 0xfef08a], 22, 8, 1.05);
              sfx.playCoin();
            }
          },
        });
      }
    } else if (fx.type === "eggplant" && fx.playerId) {
      const rec = this.pawns.get(fx.playerId);
      if (rec) {
        const egg = createEggplantMesh();
        egg.position.set(rec.pos.x, rec.pos.y + 1.4, rec.pos.z);
        this.root.add(egg);
        this.focusCameraOn(rec.pos.x, rec.pos.y + 1.6, rec.pos.z, 1.5);
        this.fxQueue.push({
          mesh: egg,
          type: "eggplant_spin",
          basePos: rec.pos.clone().add(new THREE.Vector3(0, 1.2, 0)),
          t: 0,
          dur: 0.6,
          onDone: () => {
            this.particles.spawnBurst(rec.pos.clone().add(new THREE.Vector3(0, 2.1, 0)), [0xa855f7, 0xfacc15, 0x38bdf8, 0xf43f5e, 0x4ade80], 34, 11, 1.2);
            this.sm.triggerShake(0.4, 0.25);
            sfx.playGoblet();
          },
        });
      }
    } else if (fx.type === "graveyard_send" && fx.fromTile !== undefined) {
      if (fx.playerId) this.lastGraveyardFx.set(fx.playerId, performance.now());
      this._spawnGraveyardSoul(fx.fromTile, fx.toTile ?? GRAVEYARD_TILE_ID);
    } else if (fx.type === "explosion" && fx.playerId) {
      const rec = this.pawns.get(fx.playerId);
      if (rec) {
        this.particles.spawnBurst(rec.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), [0xef4444, 0xf97316, 0xfacc15], 26, 10, 1.25);
        this.triggerPawnKnockback(fx.playerId, 0.85);
        this.sm.triggerShake(0.55, 0.35);
        sfx.playExplosion();
      }
    } else if (fx.type === "heal" && fx.playerId) {
      const rec = this.pawns.get(fx.playerId);
      if (rec) {
        this.particles.spawnBurst(rec.pos.clone().add(new THREE.Vector3(0, 1, 0)), [0x4ade80, 0x86efac, 0xffffff], 18, 5, 0.9, -4);
        sfx.playHeal();
      }
    } else if (fx.type === "swap" && fx.fromId && fx.toId) {
      const a = this.pawns.get(fx.fromId);
      const b = this.pawns.get(fx.toId);
      if (a && b) {
        this.particles.spawnBurst(a.pos.clone().add(new THREE.Vector3(0, 1, 0)), [0x22d3ee, 0xa855f7], 18, 6, 1.0);
        this.particles.spawnBurst(b.pos.clone().add(new THREE.Vector3(0, 1, 0)), [0x22d3ee, 0xa855f7], 18, 6, 1.0);
        sfx.playGoblet();
      }
    } else if (fx.type === "goblet" && fx.playerId) {
      const rec = this.pawns.get(fx.playerId);
      if (rec) {
        this.particles.spawnConfetti({ x: rec.pos.x, y: rec.pos.y + 1.8, z: rec.pos.z }, { count: 44, spread: 7, height: 6 });
        this.particles.spawnSparkle({ x: rec.pos.x, y: rec.pos.y + 1.8, z: rec.pos.z }, { count: 12, spread: 1.2, rise: 3.2 });
        this.spawnPopup(rec.pos.x, rec.pos.y + 2.45, rec.pos.z, "+1 POHÁR! 🏆", "#fde047");
        this.sm.triggerShake(0.32, 0.25);
        sfx.playGoblet();
      }
    } else if (fx.type === "rocket" && fx.fromId && fx.toId) {
      const from = this.pawns.get(fx.fromId);
      const to = this.pawns.get(fx.toId);
      if (from && to) {
        const rkt = createRocketMesh();
        const start = from.pos.clone().add(new THREE.Vector3(0, 1.4, 0));
        const end = to.pos.clone().add(new THREE.Vector3(0, 1.2, 0));
        this.root.add(rkt);
        this.focusCameraOn(to.pos.x, to.pos.y + 1.2, to.pos.z, 1.65);
        sfx.playExplosion();
        this.fxQueue.push({
          mesh: rkt,
          start,
          end,
          arcH: 9.0,
          orientToPath: true,
          t: 0,
          dur: 0.68,
          onDone: () => {
            const hitIds = fx.targetIds && fx.targetIds.length ? fx.targetIds : [fx.toId];
            for (const tid of hitIds) {
              const tRec = this.pawns.get(tid);
              if (tRec) {
                const dx = tRec.pos.x - to.pos.x || (tRec.pos.x - from.pos.x);
                const dz = tRec.pos.z - to.pos.z || (tRec.pos.z - from.pos.z);
                this.triggerPawnKnockback(tid, 1.2, dx, dz);
                this.particles.spawnBurst(tRec.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), [0xef4444, 0xf97316, 0xfacc15], 24, 12, 1.25);
              }
            }
            const ring = new THREE.Mesh(
              new THREE.TorusGeometry(0.95, 0.3, 8, 26),
              new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.94 })
            );
            ring.rotation.x = Math.PI / 2;
            ring.position.copy(end);
            this.root.add(ring);
            this.fxQueue.push({ mesh: ring, type: "shockwave", t: 0, dur: 0.55 });
            this.sm.triggerShake(0.72, 0.4);
            sfx.playExplosion();
          },
        });
      }
    } else if (fx.type === "shotgun" && fx.playerId) {
      const rec = this.pawns.get(fx.playerId);
      if (rec) {
        this.focusCameraOn(rec.pos.x, rec.pos.y + 1.2, rec.pos.z, 1.3);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.8, 0.28, 8, 22),
          new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.copy(rec.pos).add(new THREE.Vector3(0, 1.0, 0));
        this.root.add(ring);
        this.fxQueue.push({ mesh: ring, type: "shockwave", t: 0, dur: 0.45 });
        this.particles.spawnBurst(rec.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), [0xfde047, 0xf97316, 0xffffff], 22, 10, 1.05);
        for (const tid of fx.targetIds || []) {
          const tRec = this.pawns.get(tid);
          if (tRec) {
            this.triggerPawnKnockback(tid, 0.95, tRec.pos.x - rec.pos.x, tRec.pos.z - rec.pos.z);
          }
        }
        this.sm.triggerShake(0.5, 0.28);
        sfx.playExplosion();
      }
    } else if (fx.type === "mimic" && fx.playerId) {
      const rec = this.pawns.get(fx.playerId);
      if (rec) {
        this.particles.spawnBurst(rec.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), [0xef4444, 0xa855f7, 0xfacc15], 26, 10, 1.2);
        this.triggerPawnKnockback(fx.playerId, 1.1);
        this.sm.triggerShake(0.55, 0.3);
        sfx.playBuzzer();
      }
    } else if (fx.type === "reaper" && fx.playerId) {
      const rec = this.pawns.get(fx.playerId);
      if (rec) {
        this.particles.spawnBurst(rec.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), [0xa855f7, 0xef4444, 0xf8fafc], 22, 8, 1.1);
        flashCharacterHit(rec.mesh, 0.35);
        this.sm.triggerShake(0.45, 0.25);
        sfx.playHit();
      }
    } else if (fx.type === "lightning" && Array.isArray(fx.targetIds)) {
      const boltMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const cloudMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
      fx.targetIds.forEach((tid, idx) => {
        const rec = this.pawns.get(tid);
        if (!rec) return;
        if (idx === 0) this.focusCameraOn(rec.pos.x, rec.pos.y + 2.2, rec.pos.z, 1.85);
        const lg = new THREE.Group();
        const cloud = new THREE.Mesh(new THREE.DodecahedronGeometry(1.7, 0), cloudMat);
        cloud.scale.set(1.5, 0.6, 1.2);
        cloud.position.y = 11.2;
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), boltMat);
        b1.position.set(-0.35, 8.2, 0); b1.rotation.z = -0.18;
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 6.2, 0.38), boltMat);
        b2.position.set(0.25, 3.6, 0); b2.rotation.z = 0.14;
        lg.add(cloud, b1, b2);
        lg.position.set(rec.pos.x, rec.pos.y, rec.pos.z);
        this.root.add(lg);
        this.fxQueue.push({
          mesh: lg,
          type: "bolt_flash",
          targetId: tid,
          targetPos: rec.pos.clone(),
          impacted: false,
          t: 0,
          dur: 0.72,
        });
      });
    } else if (fx.type === "ufo_abduct" && fx.playerId) {
      const rec = this.pawns.get(fx.playerId);
      const tt = fx.toTile !== undefined ? getTile(fx.toTile) : null;
      if (rec) {
        this.focusCameraOn(rec.pos.x, rec.pos.y + 2.2, rec.pos.z, 1.9);
        const ug = new THREE.Group();
        const saucer = new THREE.Mesh(
          new THREE.CylinderGeometry(0.85, 1.85, 0.55, 16),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 })
        );
        saucer.position.y = 5.4;
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.82, 12, 10),
          new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.82 })
        );
        dome.position.y = 5.75;
        const beam = new THREE.Mesh(
          new THREE.ConeGeometry(1.9, 5.4, 16, 1, true),
          new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.34, side: THREE.DoubleSide })
        );
        beam.position.y = 2.7;
        ug.add(saucer, dome, beam);
        ug.position.set(rec.pos.x, rec.pos.y, rec.pos.z);
        this.root.add(ug);
        sfx.playGoblet();
        this.fxQueue.push({
          mesh: ug,
          type: "ufo_lift",
          basePos: rec.pos.clone(),
          destPos: tt ? new THREE.Vector3(tt.x, tt.y, tt.z) : null,
          t: 0,
          dur: 0.9,
          onDone: () => {
            this.particles.spawnBurst(rec.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), [0x4ade80, 0x38bdf8, 0xffffff], 22, 9, 1.1);
            if (tt) {
              this.particles.spawnBurst({ x: tt.x, y: tt.y + 1.2, z: tt.z }, [0x4ade80, 0xa855f7], 22, 9, 1.1);
            }
          },
        });
      }
    } else if (fx.type === "freeze_ray" && fx.fromId && fx.toId) {
      const from = this.pawns.get(fx.fromId);
      const to = this.pawns.get(fx.toId);
      if (from && to) {
        const shard = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.48, 0),
          new THREE.MeshBasicMaterial({ color: 0x67e8f9 })
        );
        const start = from.pos.clone().add(new THREE.Vector3(0, 1.25, 0));
        const end = to.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
        shard.position.copy(start);
        this.root.add(shard);
        this.focusCameraOn(to.pos.x, to.pos.y + 1.1, to.pos.z, 1.5);
        this.fxQueue.push({
          mesh: shard,
          start,
          end,
          arcH: 1.6,
          spin: true,
          t: 0,
          dur: 0.52,
          onDone: () => {
            this.particles.spawnBurst(end, [0x67e8f9, 0xe0f2fe, 0xffffff], 26, 9, 1.15);
            flashCharacterHit(to.mesh, 0.35);
            this.sm.triggerShake(0.32, 0.2);
            sfx.playHeal();
          },
        });
      }
    } else if (fx.type === "banana_place" && fx.tileId !== undefined) {
      const t = getTile(fx.tileId);
      this.particles.spawnBurst({ x: t.x, y: t.y + 0.5, z: t.z }, [0xfacc15, 0xfef08a], 10, 4, 0.7);
      sfx.playHop();
    } else if (fx.type === "banana_slip" && fx.playerId) {
      const rec = this.pawns.get(fx.playerId);
      if (rec) {
        this.particles.spawnBurst(rec.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), [0xfacc15, 0xffffff, 0xf97316], 20, 9, 1.05);
        this.triggerPawnKnockback(fx.playerId, 1.0);
        this.sm.triggerShake(0.38, 0.22);
        sfx.playBuzzer();
      }
    } else if (fx.type === "aoe") {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.3, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.92 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 1.8, 0);
      this.root.add(ring);
      this.fxQueue.push({ mesh: ring, type: "shockwave", t: 0, dur: 0.72 });
      this.sm.triggerShake(0.65, 0.42);
      sfx.playExplosion();
    }
  }

  spawnPopup(x, y, z, text, color = "#fef08a") {
    const el = document.createElement("div");
    el.className = "world-popup";
    el.textContent = text;
    el.style.color = color;
    this.overlayEl.appendChild(el);
    this.popups.push({ x, y, z, el, age: 0 });
  }

  setOverview(enabled) {
    this.overviewMode = Boolean(enabled);
    if (this.overviewMode) {
      this.freeCamActive = false;
    }
    this._emitCameraMode();
  }

  setOverlayVisible(visible) {
    this.overlayEl.classList.toggle("hidden", !visible);
  }

  update(dt, elapsed, isLobby = false) {
    if (!this.root.visible) return;

    this.clouds?.userData?.update(dt, elapsed);

    for (const wm of this.waterMaterials) updateWaterMaterial(wm, elapsed);
    if (this.lavaTex) {
      this.lavaTex.offset.x -= dt * 0.04;
      this.lavaTex.offset.y += dt * 0.025;
    }
    for (const p of this.swayingPalms) {
      p.crown.rotation.z = Math.sin(elapsed * 1.45 + p.phase) * p.amp;
      p.crown.rotation.x = Math.cos(elapsed * 1.05 + p.phase) * (p.amp * 0.65);
    }
    for (const lp of this.lilyPads) {
      lp.mesh.position.y = lp.baseY + Math.sin(elapsed * 1.8 + lp.phase) * 0.02;
      lp.mesh.rotation.z = lp.baseRot + Math.sin(elapsed * 0.7 + lp.phase) * 0.06;
    }
    for (const rd of this.reeds) {
      rd.mesh.rotation.z = Math.sin(elapsed * 1.9 + rd.phase) * 0.075;
    }
    if (this.ship) {
      this.ship.position.y = -1.1 + Math.sin(elapsed * 1.6) * 0.18;
      this.ship.rotation.z = Math.sin(elapsed * 1.1) * 0.05;
    }
    if (this.pyramid?.userData?.idol) {
      this.pyramid.userData.idol.rotation.y += dt * 1.4;
      this.pyramid.userData.idol.position.y = 5.75 + Math.sin(elapsed * 2.5) * 0.18;
    }

    // Racci
    for (const g of this.gulls) {
      const u = g.userData;
      u.a += dt * 0.32;
      g.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(elapsed * 1.2 + u.a) * 0.4, Math.sin(u.a) * u.r);
      g.rotation.y = -u.a;
      const flap = Math.sin(elapsed * 6.5 + u.a * 4) * 0.35;
      u.wL.rotation.y = flap;
      u.wR.rotation.y = -flap;
    }

    // Kouř a jiskry ze správného vrcholu sopky (vx, 7.6, vz)
    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0) {
      this.smokeTimer = 0.45;
      const vx = BOARD_LANDMARKS.volcano.x;
      const vz = BOARD_LANDMARKS.volcano.z;
      this.particles.spawnSmoke({ x: vx, y: 7.7, z: vz }, { count: 2, color: [0x64748b, 0x94a3b8], scale: 1.55, rise: 2.9 });
      if (Math.random() < 0.7) {
        this.particles.spawnSparks({ x: vx, y: 7.55, z: vz }, [0xf97316, 0xfef08a], 2, 4.2);
      }
    }

    // Stoupající zlaté třpytky nad aktivní Truhlou s pohárem
    this.chestSparkleTimer -= dt;
    if (!isLobby && this.chest && this.chestSparkleTimer <= 0) {
      this.chestSparkleTimer = 0.36;
      this.particles.spawnSparkle({ x: this.chest.position.x, y: this.chest.position.y + 1.15, z: this.chest.position.z }, { count: 3, spread: 0.9, rise: 2.8 });
    }

    // Jemná fialovo-modrá magická záře nad Hřbitovem
    this.graveSparkleTimer -= dt;
    if (!isLobby && this.graveyardProp && this.graveSparkleTimer <= 0) {
      this.graveSparkleTimer = 0.65;
      this.particles.spawnSparkle({ x: this.graveyardProp.position.x, y: this.graveyardProp.position.y + 0.6, z: this.graveyardProp.position.z }, { colors: [0xa78bfa, 0x818cf8, 0x38bdf8], count: 2, spread: 1.5, rise: 1.9 });
    }

    // Plameny pochodní
    for (let i = 0; i < this.torches.length; i++) {
      const fl = this.torches[i].userData.flame;
      const sc = 0.9 + Math.sin(elapsed * 14 + i) * 0.18;
      fl.scale.set(1, sc, 1);
      fl.material.color.setHex(Math.sin(elapsed * 18 + i) > 0 ? 0xfb923c : 0xfde047);
    }

    // Truhla & Mimic truhla
    if (this.chest?.userData?.cup) {
      this.chest.userData.cup.rotation.y += dt * 1.8;
      this.chest.userData.cup.position.y = 2.05 + Math.sin(elapsed * 3.2) * 0.18;
      this.chest.userData.beam.rotation.y -= dt * 0.5;
    }
    if (this.mimicChest?.visible && this.mimicChest.userData?.cup) {
      this.mimicChest.userData.cup.rotation.y += dt * 1.8;
      this.mimicChest.userData.cup.position.y = 2.05 + Math.sin(elapsed * 3.2 + 1) * 0.18;
      this.mimicChest.userData.beam.rotation.y -= dt * 0.5;
    }

    // Zlatá tečkovaná cesta k truhle (breadcrumb trail)
    const pts = this.trailPathPoints || [];
    for (let i = 0; i < this.trailDots.length; i++) {
      const dot = this.trailDots[i];
      if (!isLobby && pts.length > 0 && i < pts.length) {
        dot.visible = true;
        const p = pts[i];
        dot.position.set(p.x, p.y + Math.sin(elapsed * 5 - i * 0.7) * 0.12, p.z);
        const pulse = 0.75 + Math.max(0, Math.sin(elapsed * 6 - i * 0.6)) * 0.45;
        dot.scale.setScalar(pulse);
      } else {
        dot.visible = false;
      }
    }

    // Animace Smrtek & spadlých 3D klíčů
    for (const rm of this.reaperMeshes.values()) {
      rm.position.y = Math.sin(elapsed * 2.5) * 0.18 + 0.35;
      rm.rotation.y += dt * 0.6;
    }
    for (const rec of this.droppedKeyMeshes.values()) {
      rec.mesh.userData.keysGroup.rotation.y += dt * 2.4;
      rec.mesh.userData.keysGroup.position.y = Math.sin(elapsed * 4) * 0.12;
      const kp = this.sm.projectToScreen(rec.mesh.position.x, rec.mesh.position.y + 1.55, rec.mesh.position.z);
      if (rec.badge) {
        rec.badge.style.display = !isLobby && kp.visible ? "block" : "none";
        rec.badge.style.left = `${kp.x}px`;
        rec.badge.style.top = `${kp.y}px`;
      }
    }

    for (const mine of this.mineMeshes.values()) {
      const blink = Math.sin(elapsed * 9) > 0;
      mine.userData.led.material.color.setHex(blink ? 0xff2222 : 0x550000);
    }
    for (const bn of this.bananaMeshes.values()) {
      bn.rotation.y += dt * 1.4;
      bn.position.y = Math.sin(elapsed * 3.5) * 0.05 + 0.04;
    }

    if (this.dieSpinning && this.dieMesh) {
      this.dieTimer -= dt;
      const rec = this.pawns.get(this.dieTargetPlayerId);
      if (rec) {
        this.dieMesh.position.set(rec.pos.x, rec.pos.y + 3.4 + Math.sin(elapsed * 14) * 0.25, rec.pos.z);
      }
      this.dieMesh.rotation.x += dt * 14;
      this.dieMesh.rotation.y += dt * 18;
      if (this.dieTimer <= 0) {
        this.dieSpinning = false;
        this.dieMesh.visible = false;
      }
    }

    // Animace lucerny na Hřbitově
    if (this.graveyardProp?.userData?.lantern) {
      const { lantern, mist, lampLight } = this.graveyardProp.userData;
      const pulse = 0.85 + Math.sin(elapsed * 3.8) * 0.22;
      lantern.scale.setScalar(pulse);
      lampLight.intensity = 2.0 + Math.sin(elapsed * 4.2) * 0.6;
      mist.material.opacity = 0.18 + Math.sin(elapsed * 2.1) * 0.08;
    }

    for (let i = this.fxQueue.length - 1; i >= 0; i--) {
      const f = this.fxQueue[i];
      f.t += dt;
      const p = Math.min(1, f.t / f.dur);
      if (f.type === "shockwave") {
        f.mesh.scale.setScalar(1 + p * 26);
        f.mesh.material.opacity = 1 - p;
      } else if (f.type === "pulse_fade") {
        f.mesh.scale.setScalar(1 + p * 0.9);
        f.mesh.material.opacity = (1 - p) * 0.72;
      } else if (f.type === "bolt_flash") {
        f.mesh.visible = p < 0.25 || (p > 0.36 && p < 0.78);
        if (!f.impacted && p >= 0.48) {
          f.impacted = true;
          const hp = f.targetPos.clone().add(new THREE.Vector3(0, 0.9, 0));
          this.triggerPawnKnockback(f.targetId, 1.3);
          this.particles.spawnBurst(hp, [0xfef08a, 0x38bdf8, 0xffffff], 32, 13, 1.3);
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.9, 0.26, 8, 24),
            new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.94 })
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.copy(hp);
          this.root.add(ring);
          this.fxQueue.push({ mesh: ring, type: "shockwave", t: 0, dur: 0.5 });
          this.sm.triggerShake(0.8, 0.42);
          sfx.playExplosion();
        }
      } else if (f.type === "ufo_lift") {
        f.mesh.rotation.y += dt * 7;
        const bob = p < 0.45 ? 0 : (p - 0.45) * 14;
        f.mesh.position.set(f.basePos.x, f.basePos.y + bob, f.basePos.z);
      } else if (f.type === "pendulum") {
        // Zrychlený kyvadlový švih obří koule přes oběť!
        const ease = p < 0.78 ? Math.pow(p / 0.78, 2.2) : 0.78 + (p - 0.78) / 0.22 * 0.22;
        const angle = THREE.MathUtils.lerp(-1.15, 0.25, Math.min(1, ease));
        f.mesh.rotation.z = angle;
        if (!f.impacted && p >= 0.76) {
          f.impacted = true;
          const hitPos = f.targetPos.clone().add(new THREE.Vector3(0, 1.0, 0));
          this.triggerPawnKnockback(f.targetId, 1.35);
          this.particles.spawnBurst(hitPos, [0xef4444, 0xf97316, 0xfacc15, 0x94a3b8], 34, 13, 1.35);
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.9, 0.28, 8, 24),
            new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.92 })
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.copy(hitPos);
          this.root.add(ring);
          this.fxQueue.push({ mesh: ring, type: "shockwave", t: 0, dur: 0.48 });
          this.sm.triggerShake(0.85, 0.45);
          sfx.playExplosion();
        }
      } else if (f.type === "cactus_charge") {
        f.mesh.position.set(f.basePos.x, f.basePos.y + p * 2.2, f.basePos.z);
        f.mesh.rotation.y += dt * 10;
        const sc = 0.8 + p * 0.85 + Math.sin(p * 32) * 0.14;
        f.mesh.scale.setScalar(sc);
        if (p >= 1) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(1, 0.32, 8, 32),
            new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.95 })
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.copy(f.basePos);
          this.root.add(ring);
          this.fxQueue.push({ mesh: ring, type: "shockwave", t: 0, dur: 0.65 });
          this.particles.spawnBurst(f.mesh.position.clone(), [0x22c55e, 0xfef08a, 0xf97316], 34, 12, 1.3);
          for (const tid of f.targetIds) this.triggerPawnKnockback(tid, 1.0);
          this.sm.triggerShake(0.68, 0.4);
          sfx.playExplosion();
        }
      } else if (f.type === "magnet_pull") {
        f.mesh.position.set(f.mid.x, f.mid.y + Math.sin(p * Math.PI * 3) * 0.25, f.mid.z);
        f.mesh.rotation.y += dt * 4.5;
        f.sparkT -= dt;
        if (f.sparkT <= 0 && Array.isArray(f.starts) && f.starts.length > 0) {
          f.sparkT = 0.09;
          for (const st of f.starts) {
            const sp = st.clone().lerp(f.end, p);
            sp.y += Math.sin(p * Math.PI) * 1.4;
            this.particles.spawnBurst(sp, [0xfacc15, 0xfef08a], 3, 2.5, 0.55);
          }
        }
      } else if (f.type === "eggplant_spin") {
        f.mesh.position.set(f.basePos.x, f.basePos.y + Math.sin(p * Math.PI) * 2.8 + p * 0.6, f.basePos.z);
        f.mesh.rotation.x += dt * 16;
        f.mesh.rotation.y += dt * 19;
        f.mesh.scale.setScalar(1 + Math.sin(p * Math.PI) * 0.65);
      } else {
        f.mesh.position.lerpVectors(f.start, f.end, p);
        f.mesh.position.y += Math.sin(p * Math.PI) * (f.arcH || 2.8);
        if (f.orientToPath && p < 0.98) {
          const pn = Math.min(1, p + 0.04);
          const next = new THREE.Vector3().lerpVectors(f.start, f.end, pn);
          next.y += Math.sin(pn * Math.PI) * (f.arcH || 2.8);
          f.mesh.lookAt(next);
        }
        if (f.spin) {
          f.mesh.rotation.x += dt * 9;
          f.mesh.rotation.y += dt * 11;
        }
      }
      if (p >= 1) {
        f.onDone?.();
        this.root.remove(f.mesh);
        disposeFxObject(f.mesh);
        this.fxQueue.splice(i, 1);
      }
    }

    const focusTarget = new THREE.Vector3(0, 0.5, 0);
    for (const [id, rec] of this.pawns.entries()) {
      rec.pos.lerp(rec.targetPos, 1 - Math.exp(-9 * dt));
      const dist = rec.pos.distanceTo(rec.targetPos);
      let hopY = 0;
      if (rec.hopProgress < 1) {
        rec.hopProgress = Math.min(1, rec.hopProgress + dt * 3.8);
        hopY = Math.sin(rec.hopProgress * Math.PI) * 0.9;
      }

      let kbX = 0;
      let kbZ = 0;
      let kbY = 0;
      let kbSpin = null;
      if (rec.knockback) {
        rec.knockback.t += dt;
        const kp = Math.min(1, rec.knockback.t / rec.knockback.dur);
        const arc = Math.sin(kp * Math.PI);
        kbX = rec.knockback.dx * arc;
        kbZ = rec.knockback.dz * arc;
        kbY = rec.knockback.height * arc;
        kbSpin = kp * Math.PI * 2;
        if (kp >= 1) {
          rec.knockback = null;
          if (rec.mesh.userData?.bodyGroup) rec.mesh.userData.bodyGroup.rotation.x = 0;
        }
      }

      rec.mesh.position.set(rec.pos.x + kbX, rec.pos.y, rec.pos.z + kbZ);

      if (dist > 0.08 && !rec.knockback) {
        rec.mesh.rotation.y = Math.atan2(rec.targetPos.x - rec.pos.x, rec.targetPos.z - rec.pos.z);
      }

      if (rec.mesh.userData.beeGroup?.visible) {
        rec.mesh.userData.beeGroup.rotation.y += dt * 7.5;
      }
      animateCharacterMesh(rec.mesh, dt, elapsed, {
        speed: dist * 4,
        ko: rec.ko && !rec.knockback,
        active: id === this.activePlayerId && !isLobby,
        hopY: hopY + kbY,
        showAim: false,
        isBoard: true,
      });
      if (kbSpin !== null && rec.mesh.userData?.bodyGroup) {
        rec.mesh.userData.bodyGroup.rotation.x = kbSpin;
      }

      if (id === this.activePlayerId) {
        focusTarget.copy(rec.pos);
      }

      const proj = this.sm.projectToScreen(rec.pos.x + kbX, rec.pos.y + kbY + 2.25, rec.pos.z + kbZ);
      if (proj.visible && !isLobby) {
        rec.labelEl.style.display = "flex";
        rec.labelEl.style.left = `${proj.x}px`;
        rec.labelEl.style.top = `${proj.y}px`;
      } else {
        rec.labelEl.style.display = "none";
      }
    }

    // Aktualizace a animace Bejr-Trolla po NavMesh trase
    if (this.bejrActive && this.bejrMesh) {
      let bejrSpeed = 0;
      if (this.bejrMoveAnim) {
        const ma = this.bejrMoveAnim;
        ma.t += dt;
        const p = Math.min(1, ma.t / ma.dur);
        const targetDist = p * ma.totalLen;
        let acc = 0;
        let cx = ma.path[ma.path.length - 1].x;
        let cz = ma.path[ma.path.length - 1].z;
        for (let i = 0; i < ma.segLens.length; i++) {
          const sl = ma.segLens[i];
          if (acc + sl >= targetDist || i === ma.segLens.length - 1) {
            const k = sl > 0.0001 ? Math.max(0, Math.min(1, (targetDist - acc) / sl)) : 1;
            const a = ma.path[i];
            const b = ma.path[i + 1];
            cx = a.x + (b.x - a.x) * k;
            cz = a.z + (b.z - a.z) * k;
            if (sl > 0.01) {
              this.bejrYaw = Math.atan2(b.x - a.x, b.z - a.z);
            }
            break;
          }
          acc += sl;
        }
        const cy = getTerrainHeight(cx, cz);
        this.bejrPos.set(cx, cy, cz);
        bejrSpeed = ma.totalLen / ma.dur;
        this.bejrFootstepTimer -= dt;
        if (this.bejrFootstepTimer <= 0) {
          this.bejrFootstepTimer = 0.26;
          this.particles.spawnDust({ x: cx, y: cy + 0.08, z: cz }, { count: 2, scale: 0.72 });
        }
        if (p >= 1) {
          this.bejrMoveAnim = null;
        }
      }

      let atkProgress = 0;
      if (this.bejrAttackAnim) {
        this.bejrAttackAnim.t += dt;
        atkProgress = Math.min(1, this.bejrAttackAnim.t / this.bejrAttackAnim.dur);
        if (atkProgress >= 1) this.bejrAttackAnim = null;
      }

      this.bejrMode = this.bejrAttackAnim ? "attack" : (this.bejrMoveAnim ? "run" : "idle");
      this.bejrMesh.position.copy(this.bejrPos);
      // Plynulé otočení podle směru běhu/cíle
      let dYaw = this.bejrYaw - this.bejrMesh.rotation.y;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      this.bejrMesh.rotation.y += dYaw * Math.min(1, dt * 12);

      animateBejrMesh(this.bejrMesh, dt, elapsed, {
        mode: this.bejrMode,
        speed: bejrSpeed,
        attackProgress: atkProgress,
      });

      if (this.bejrTagEl) {
        const bp = this.sm.projectToScreen(this.bejrPos.x, this.bejrPos.y + 3.05, this.bejrPos.z);
        this.bejrTagEl.style.display = !isLobby && bp.visible ? "block" : "none";
        this.bejrTagEl.style.left = `${bp.x}px`;
        this.bejrTagEl.style.top = `${bp.y}px`;
      }

      if (this.bejrPhaseActive && !isLobby) {
        focusTarget.copy(this.bejrPos);
      }
    } else {
      if (this.bejrTagEl) this.bejrTagEl.style.display = "none";
    }

    if (!isLobby && this.chest) {
      this._ensureOverlayBadge();
      const cp = this.sm.projectToScreen(this.chest.position.x, this.chest.position.y + 2.9, this.chest.position.z);
      this.chestBadge.style.display = cp.visible ? "block" : "none";
      this.chestBadge.style.left = `${cp.x}px`;
      this.chestBadge.style.top = `${cp.y}px`;
      if (this.graveyardBadge && this.graveyardProp) {
        const gp = this.sm.projectToScreen(this.graveyardProp.position.x, this.graveyardProp.position.y + 3.1, this.graveyardProp.position.z);
        this.graveyardBadge.style.display = gp.visible ? "block" : "none";
        this.graveyardBadge.style.left = `${gp.x}px`;
        this.graveyardBadge.style.top = `${gp.y}px`;
      }
    } else {
      if (this.chestBadge) this.chestBadge.style.display = "none";
      if (this.graveyardBadge) this.graveyardBadge.style.display = "none";
    }

    // Aktualizace 3D i klikatelných směrových šipek na křižovatkách
    if (this.branchArrows.length > 0) {
      const bob = Math.sin(elapsed * 5.2) * 0.32;
      for (const ba of this.branchArrows) {
        const dist3D = 2.3 + bob;
        ba.mesh3D.visible = !isLobby;
        ba.mesh3D.position.set(
          ba.curTile.x + ba.ux * dist3D,
          Math.max(ba.curTile.y, ba.nt.y) + 0.68,
          ba.curTile.z + ba.uz * dist3D
        );
        if (ba.btnEl) {
          const p0 = this.sm.projectToScreen(ba.curTile.x, ba.curTile.y + 0.85, ba.curTile.z);
          const p1 = this.sm.projectToScreen(
            ba.curTile.x + ba.ux * 3.3,
            Math.max(ba.curTile.y, ba.nt.y) + 0.85,
            ba.curTile.z + ba.uz * 3.3
          );
          if (isLobby || !p1.visible) {
            ba.btnEl.style.display = "none";
          } else {
            const vx = p1.x - p0.x;
            const vy = p1.y - p0.y;
            const sDist = Math.hypot(vx, vy) || 1;
            const angleDeg = Math.atan2(vy, vx) * (180 / Math.PI);
            const push = Math.max(68, Math.min(108, sDist + 14));
            const rawX = p0.x + (vx / sDist) * push;
            const rawY = p0.y + (vy / sDist) * push;
            const bx = Math.max(50, Math.min(this.sm.width - 50, rawX));
            const by = Math.max(82, Math.min(this.sm.height - 102, rawY));
            ba.btnEl.style.display = "grid";
            ba.btnEl.style.left = `${bx}px`;
            ba.btnEl.style.top = `${by}px`;
            if (ba.rotEl) {
              ba.rotEl.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`;
            }
          }
        }
      }
    }

    // Aktualizace 3D i klikatelných šipek pro míření magnetu
    if (this.aimArrows.length > 0) {
      const bob = Math.sin(elapsed * 5.6) * 0.32;
      for (const aa of this.aimArrows) {
        const dist3D = 2.3 + bob;
        aa.mesh3D.visible = !isLobby;
        aa.mesh3D.position.set(
          aa.curTile.x + aa.ux * dist3D,
          Math.max(aa.curTile.y, aa.nt.y) + 0.68,
          aa.curTile.z + aa.uz * dist3D
        );
        if (aa.btnEl) {
          const p0 = this.sm.projectToScreen(aa.curTile.x, aa.curTile.y + 0.85, aa.curTile.z);
          const p1 = this.sm.projectToScreen(
            aa.curTile.x + aa.ux * 3.3,
            Math.max(aa.curTile.y, aa.nt.y) + 0.85,
            aa.curTile.z + aa.uz * 3.3
          );
          if (isLobby || !p1.visible) {
            aa.btnEl.style.display = "none";
          } else {
            const vx = p1.x - p0.x;
            const vy = p1.y - p0.y;
            const sDist = Math.hypot(vx, vy) || 1;
            const angleDeg = Math.atan2(vy, vx) * (180 / Math.PI);
            const push = Math.max(68, Math.min(108, sDist + 14));
            const rawX = p0.x + (vx / sDist) * push;
            const rawY = p0.y + (vy / sDist) * push;
            const bx = Math.max(50, Math.min(this.sm.width - 50, rawX));
            const by = Math.max(82, Math.min(this.sm.height - 102, rawY));
            aa.btnEl.style.display = "grid";
            aa.btnEl.style.left = `${bx}px`;
            aa.btnEl.style.top = `${by}px`;
            if (aa.rotEl) {
              aa.rotEl.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`;
            }
          }
        }
      }
    }
    if (this.aimTileHighlights.length > 0) {
      const pulse = 0.86 + Math.sin(elapsed * 6.0) * 0.18;
      for (const hl of this.aimTileHighlights) {
        hl.mesh.visible = !isLobby;
        hl.mesh.scale.setScalar(1 + Math.sin(elapsed * 5.0) * 0.08);
        hl.mat.opacity = Math.max(0.25, Math.min(0.95, hl.baseOpacity * pulse));
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age += dt;
      if (pop.age > 1.25) {
        pop.el.remove();
        this.popups.splice(i, 1);
        continue;
      }
      const proj = this.sm.projectToScreen(pop.x, pop.y + pop.age * 1.1, pop.z);
      pop.el.style.left = `${proj.x}px`;
      pop.el.style.top = `${proj.y}px`;
    }

    if (this.fxCameraFocus) {
      this.fxCameraFocus.timer -= dt;
      if (this.fxCameraFocus.timer <= 0) {
        this.fxCameraFocus = null;
      }
    }

    this._lastFocusPos.copy(focusTarget);

    // Klávesnicové posouvání kamery (WASD / šipky / Q / E)
    if (this.boardInteractive && this.freeCamActive && this._camKeys.size > 0) {
      const panSpd = this.freeCamDist * 1.15 * dt;
      const sinY = Math.sin(this.freeCamYaw);
      const cosY = Math.cos(this.freeCamYaw);
      let mx = 0, mz = 0;
      if (this._camKeys.has("a") || this._camKeys.has("arrowleft")) mx -= 1;
      if (this._camKeys.has("d") || this._camKeys.has("arrowright")) mx += 1;
      if (this._camKeys.has("w") || this._camKeys.has("arrowup")) mz -= 1;
      if (this._camKeys.has("s") || this._camKeys.has("arrowdown")) mz += 1;
      if (mx !== 0 || mz !== 0) {
        const len = Math.hypot(mx, mz) || 1;
        mx /= len; mz /= len;
        this.freeCamTarget.x += (mx * cosY + mz * sinY) * panSpd;
        this.freeCamTarget.z += (-mx * sinY + mz * cosY) * panSpd;
        this._clampFreeCamTarget();
      }
      if (this._camKeys.has("q")) this.freeCamYaw -= dt * 1.5;
      if (this._camKeys.has("e")) this.freeCamYaw += dt * 1.5;
    }

    if (isLobby) {
      const a = elapsed * 0.11;
      this.sm.setCameraTarget(
        { x: Math.cos(a) * 76, y: 40, z: Math.sin(a) * 76 + 4 },
        { x: 0, y: 1.5, z: 4 },
        3.0
      );
      this.sm.setSunShadowFocus(0, 4, 62);
    } else if (this.fxCameraFocus) {
      const ft = this.fxCameraFocus.target;
      this.sm.setCameraTarget(
        { x: ft.x * 0.88, y: 16.0, z: ft.z * 0.88 + 15.2 },
        { x: ft.x, y: ft.y + 0.4, z: ft.z },
        6.0
      );
      this.sm.setSunShadowFocus(ft.x, ft.z, 26);
    } else if (this.freeCamActive) {
      const ch = Math.cos(this.freeCamPitch) * this.freeCamDist;
      const cy = Math.sin(this.freeCamPitch) * this.freeCamDist;
      this.sm.setCameraTarget(
        {
          x: this.freeCamTarget.x + Math.sin(this.freeCamYaw) * ch,
          y: Math.max(4, this.freeCamTarget.y + cy),
          z: this.freeCamTarget.z + Math.cos(this.freeCamYaw) * ch,
        },
        { x: this.freeCamTarget.x, y: this.freeCamTarget.y, z: this.freeCamTarget.z },
        8.5
      );
      this.sm.setSunShadowFocus(this.freeCamTarget.x, this.freeCamTarget.z, Math.max(26, Math.min(68, this.freeCamDist * 0.72)));
    } else if (this.overviewMode) {
      const aspect = this.sm.width / Math.max(1, this.sm.height);
      const scale = aspect < 0.85 ? Math.min(1.65, 1.02 / aspect) : 1.0;
      this.sm.setCameraTarget(
        { x: 0, y: 86 * scale, z: 66 * scale + 6 },
        { x: 0, y: 0.5, z: 4.5 },
        4.0
      );
      this.sm.setSunShadowFocus(0, 4, 68);
    } else {
      this.sm.setCameraTarget(
        { x: focusTarget.x * 0.88, y: 18.0, z: focusTarget.z * 0.88 + 16.5 },
        { x: focusTarget.x, y: 0.7, z: focusTarget.z },
        4.2
      );
      this.sm.setSunShadowFocus(focusTarget.x, focusTarget.z, 28);
    }
  }

  hideLabels() {
    for (const rec of this.pawns.values()) {
      rec.labelEl.style.display = "none";
    }
    for (const rec of this.droppedKeyMeshes.values()) {
      if (rec.badge) rec.badge.style.display = "none";
    }
    if (this.chestBadge) this.chestBadge.style.display = "none";
    if (this.graveyardBadge) this.graveyardBadge.style.display = "none";
    if (this.bejrTagEl) this.bejrTagEl.style.display = "none";
    this._clearBranchArrows();
    this.clearAimArrows();
  }
}
