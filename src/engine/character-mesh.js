import * as THREE from "three";
import { getAvatar } from "../config/constants.js";

// Sdílený FX bus (prach při rozběhu/doskoku, motion trail při dashi) registrovaný z main.js
const _fxBus = { particles: null, trails: null };
export function setCharacterFxBus({ particles = null, trails = null } = {}) {
  if (particles !== undefined) _fxBus.particles = particles;
  if (trails !== undefined) _fxBus.trails = trails;
}

let _contactShadowTex = null;
function getContactShadowTexture() {
  if (_contactShadowTex) return _contactShadowTex;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, "rgba(2, 6, 23, 0.72)");
  g.addColorStop(0.55, "rgba(2, 6, 23, 0.34)");
  g.addColorStop(1, "rgba(2, 6, 23, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.userData = { shared: true };
  _contactShadowTex = tex;
  return tex;
}

let _polkaTex = null;
function getPolkaDotTexture() {
  if (_polkaTex) return _polkaTex;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#93c5fd";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#1e3a8a";
  const step = 32;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      const ox = (row % 2) * (step / 2);
      ctx.beginPath();
      ctx.arc(col * step + ox, row * step, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  _polkaTex = tex;
  return tex;
}

let _splatterTex = null;
function getSplatterShirtTexture() {
  if (_splatterTex) return _splatterTex;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, 128, 128);
  const spots = [
    [62, 54, 10, "#dc2626"],
    [52, 68, 6, "#b91c1c"],
    [76, 62, 5, "#ef4444"],
    [64, 78, 7, "#dc2626"],
    [44, 48, 4, "#ef4444"],
    [82, 46, 3.5, "#b91c1c"],
  ];
  for (const [x, y, r, col] of spots) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  _splatterTex = tex;
  return tex;
}

function buildGlasses(frameHex = 0x18181b, round = true) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: frameHex, roughness: 0.3, metalness: 0.35 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.2,
    roughness: 0.1,
    metalness: 0.2,
  });

  for (const s of [-1, 1]) {
    if (round) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.018, 8, 18), mat);
      rim.position.set(s * 0.148, 1.27, 0.442);
      g.add(rim);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.105, 16), lensMat);
      lens.position.set(s * 0.148, 1.27, 0.438);
      g.add(lens);
    } else {
      const rx = s * 0.148;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.026, 0.028), mat);
      top.position.set(rx, 1.35, 0.442);
      const bot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.024, 0.028), mat);
      bot.position.set(rx, 1.19, 0.442);
      const out = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.185, 0.028), mat);
      out.position.set(rx + s * 0.105, 1.27, 0.442);
      const inn = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.185, 0.028), mat);
      inn.position.set(rx - s * 0.105, 1.27, 0.442);
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.195, 0.145), lensMat);
      lens.position.set(rx, 1.27, 0.436);
      g.add(top, bot, out, inn, lens);
    }
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.022, 0.34), mat);
    temple.position.set(s * 0.32, 1.278, 0.27);
    temple.rotation.y = -s * 0.36;
    g.add(temple);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.026), mat);
  bridge.position.set(0, 1.285, 0.445);
  g.add(bridge);
  return g;
}

function buildCap(capHex = 0x18181b, visorHex = 0x09090b, badgeHex = null) {
  const g = new THREE.Group();
  const capMat = new THREE.MeshStandardMaterial({ color: capHex, roughness: 0.72 });
  const visorMat = new THREE.MeshStandardMaterial({ color: visorHex, roughness: 0.65 });

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.435, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    capMat
  );
  dome.position.y = -0.25;
  dome.rotation.x = -0.18;
  dome.castShadow = true;
  g.add(dome);

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.415, 0.032, 6, 18), visorMat);
  band.rotation.x = Math.PI / 2 - 0.18;
  band.position.y = -0.15;
  g.add(band);

  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.045, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9), visorMat);
  visor.scale.set(1.06, 1, 1.25);
  visor.position.set(0, -0.14, 0.25);
  visor.rotation.x = 0.08;
  visor.castShadow = true;
  g.add(visor);

  const btn = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), visorMat);
  btn.position.y = 0.19;
  g.add(btn);

  if (badgeHex !== null) {
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.045, 0.04),
      new THREE.MeshStandardMaterial({ color: badgeHex, roughness: 0.4 })
    );
    badge.position.set(0, -0.02, 0.415);
    g.add(badge);
  }
  return g;
}

function buildHoodStrings(bodyGroup, hoodHex, stringHex = 0xf1f5f9) {
  const hoodMat = new THREE.MeshStandardMaterial({ color: hoodHex, roughness: 0.78 });
  const strMat = new THREE.MeshStandardMaterial({ color: stringHex, roughness: 0.55 });
  const hoodCollar = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.088, 8, 16), hoodMat);
  hoodCollar.rotation.x = Math.PI / 2;
  hoodCollar.position.set(0, 0.9, -0.03);
  bodyGroup.add(hoodCollar);

  const hoodBack = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), hoodMat);
  hoodBack.scale.set(1.22, 0.72, 0.7);
  hoodBack.position.set(0, 0.84, -0.27);
  bodyGroup.add(hoodBack);

  for (const s of [-1, 1]) {
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 6), strMat);
    str.position.set(s * 0.11, 0.74, 0.355);
    str.rotation.x = -0.14;
    bodyGroup.add(str);
  }
}

function buildMustache(colorHex = 0x3b2619, y = 1.155, z = 0.405, width = 0.22) {
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.85 });
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const half = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, width * 0.35, 5, 8), mat);
    half.rotation.z = Math.PI / 2 + s * 0.26;
    half.position.set(s * (width * 0.26), y, z);
    g.add(half);
  }
  return g;
}

function buildRollingPinBack() {
  const pin = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.62 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x7c4a1d, roughness: 0.7 });
  const bloodMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.62, 10), woodMat);
  body.castShadow = true;
  pin.add(body);

  for (const s of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.18, 8), handleMat);
    handle.position.y = s * 0.4;
    pin.add(handle);
  }
  const blot = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.18, 10), bloodMat);
  blot.position.y = 0.16;
  pin.add(blot);
  const blot2 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), bloodMat);
  blot2.position.set(0.02, 0.04, -0.04);
  pin.add(blot2);

  pin.position.set(0.04, 0.72, -0.37);
  pin.rotation.z = -0.62;
  return pin;
}

function buildHatAndHair(avatarId, colorHex) {
  const g = new THREE.Group();
  const darkBrownMat = new THREE.MeshStandardMaterial({ color: 0x4a2c1d, roughness: 0.78 });
  const lightBrownMat = new THREE.MeshStandardMaterial({ color: 0x8b5e3c, roughness: 0.75 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.72, roughness: 0.22 });

  switch (avatarId) {
    case "olive_bun": {
      const scalp = new THREE.Mesh(
        new THREE.SphereGeometry(0.425, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        darkBrownMat
      );
      scalp.position.y = -0.32;
      scalp.rotation.x = -0.46;
      scalp.castShadow = true;
      g.add(scalp);
      // High back bun
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.185, 12, 10), darkBrownMat);
      bun.position.set(0, 0.08, -0.3);
      bun.castShadow = true;
      g.add(bun);
      const tie = new THREE.Mesh(
        new THREE.TorusGeometry(0.135, 0.028, 6, 12),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.5 })
      );
      tie.position.set(0, 0.02, -0.24);
      tie.rotation.x = -0.55;
      g.add(tie);
      // Small gold hoop earrings
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 6, 12), goldMat);
        ear.position.set(s * 0.42, -0.42, 0.03);
        ear.rotation.y = Math.PI / 2;
        g.add(ear);
      }
      break;
    }
    case "bangs_glasses": {
      const scalp = new THREE.Mesh(
        new THREE.SphereGeometry(0.43, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        lightBrownMat
      );
      scalp.position.y = -0.32;
      scalp.rotation.x = -0.44;
      scalp.castShadow = true;
      g.add(scalp);
      // Back bob hair
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, 0.24), lightBrownMat);
      back.position.set(0, -0.46, -0.26);
      g.add(back);
      // Front straight bangs (ofina) sitting safely above the eyes
      const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.135, 0.15), lightBrownMat);
      bangs.position.set(0, -0.075, 0.33);
      bangs.rotation.x = 0.22;
      g.add(bangs);
      // Side cheek strands
      for (const s of [-1, 1]) {
        const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.36, 5, 8), lightBrownMat);
        strand.position.set(s * 0.37, -0.35, 0.12);
        strand.rotation.z = s * 0.08;
        g.add(strand);
      }
      // Cute pink hair clips
      const clipMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.3 });
      for (const s of [-1, 1]) {
        const clip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.048, 0.04), clipMat);
        clip.position.set(s * 0.22, -0.02, 0.38);
        clip.rotation.z = -s * 0.22;
        g.add(clip);
      }
      break;
    }
    case "cap_glasses": {
      g.add(buildCap(0x18181b, 0x09090b, 0xef4444));
      for (const s of [-1, 1]) {
        const tuft = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.18), darkBrownMat);
        tuft.position.set(s * 0.39, -0.28, 0.04);
        g.add(tuft);
      }
      break;
    }
    case "grey_hoodie": {
      const buzzMat = new THREE.MeshStandardMaterial({ color: 0x3d271a, roughness: 0.88 });
      const crop = new THREE.Mesh(
        new THREE.SphereGeometry(0.422, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        buzzMat
      );
      crop.position.y = -0.31;
      crop.rotation.x = -0.42;
      crop.castShadow = true;
      g.add(crop);
      break;
    }
    case "cap_baker": {
      g.add(buildCap(0x1f2937, 0x0f172a, null));
      for (const s of [-1, 1]) {
        const tuft = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.18), darkBrownMat);
        tuft.position.set(s * 0.39, -0.28, 0.04);
        g.add(tuft);
      }
      break;
    }
    case "officer": {
      const capOlive = new THREE.MeshStandardMaterial({ color: 0x6b5e3f, roughness: 0.72 });
      const capDark = new THREE.MeshStandardMaterial({ color: 0x3b3523, roughness: 0.65 });
      const visorBlack = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.25, metalness: 0.25 });

      const hair = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: 0x5a3e28, roughness: 0.82 })
      );
      hair.position.y = -0.31;
      hair.rotation.x = -0.48;
      g.add(hair);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.415, 0.405, 0.15, 16), capDark);
      band.position.y = -0.12;
      g.add(band);

      const crownTop = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.41, 0.18, 16), capOlive);
      crownTop.position.set(0, 0.02, -0.02);
      crownTop.rotation.x = -0.08;
      crownTop.castShadow = true;
      g.add(crownTop);

      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.045, 14, 1, false, -Math.PI * 0.45, Math.PI * 0.9), visorBlack);
      visor.position.set(0, -0.185, 0.25);
      visor.rotation.x = 0.14;
      g.add(visor);

      // Gold winged officer badge
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.052, 0.04), goldMat);
      wing.position.set(0, -0.015, 0.43);
      g.add(wing);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.068), goldMat);
      star.position.set(0, -0.01, 0.455);
      g.add(star);
      break;
    }
    case "blonde_dots": {
      const blondeMat = new THREE.MeshStandardMaterial({ color: 0xe2be74, roughness: 0.65 });
      const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.48 });

      const scalp = new THREE.Mesh(
        new THREE.SphereGeometry(0.435, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        blondeMat
      );
      scalp.position.y = -0.31;
      scalp.rotation.x = -0.44;
      scalp.castShadow = true;
      g.add(scalp);

      // Long wavy blonde back hair
      const backHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.44, 6, 12), blondeMat);
      backHair.scale.set(1.22, 1, 0.56);
      backHair.position.set(0, -0.58, -0.25);
      backHair.castShadow = true;
      g.add(backHair);

      // Front wavy side locks
      for (const s of [-1, 1]) {
        const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.52, 6, 10), blondeMat);
        lock.position.set(s * 0.36, -0.48, 0.14);
        lock.rotation.z = s * 0.12;
        g.add(lock);
      }

      // Dark navy bow fascinator on top-left
      const bow = new THREE.Group();
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 6), navyMat);
        wing.rotation.z = s * (Math.PI / 2);
        wing.scale.set(0.9, 1, 0.55);
        wing.position.x = s * 0.12;
        bow.add(wing);
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));
      bow.add(knot);
      bow.position.set(-0.22, 0.12, 0.16);
      bow.rotation.set(0.22, -0.2, 0.36);
      g.add(bow);
      break;
    }
    case "beard_yellow":
    default: {
      const midBrownMat = new THREE.MeshStandardMaterial({ color: 0x936943, roughness: 0.78 });
      const scalp = new THREE.Mesh(
        new THREE.SphereGeometry(0.428, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        midBrownMat
      );
      scalp.position.y = -0.31;
      scalp.rotation.x = -0.46;
      scalp.castShadow = true;
      g.add(scalp);
      // Longer swept-back hair at back/nape
      const nape = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.22, 6, 10), midBrownMat);
      nape.scale.set(1.2, 1, 0.65);
      nape.position.set(0, -0.45, -0.28);
      g.add(nape);
      break;
    }
  }
  return g;
}

export function createCrownMesh() {
  const crown = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.4,
    metalness: 0.78,
    roughness: 0.18,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.16, 10), goldMat);
  crown.add(base);
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 5), goldMat);
    spike.position.set(Math.cos(ang) * 0.26, 0.16, Math.sin(ang) * 0.26);
    crown.add(spike);
  }
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.095),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.7 })
  );
  gem.position.set(0, 0.02, 0.28);
  crown.add(gem);
  return crown;
}

function getOutfitColors(avatarId, fallbackHex) {
  switch (avatarId) {
    case "olive_bun": return { torso: 0x3f6212, pants: 0x1e293b, shoe: 0x292524, skin: 0xf9d6bc, cheek: true };
    case "bangs_glasses": return { torso: 0xf1f5f9, pants: 0x2563eb, shoe: 0xf8fafc, skin: 0xfadac2, cheek: true };
    case "cap_glasses": return { torso: 0xe2e8f0, pants: 0x1e293b, shoe: 0x18181b, skin: 0xf4cba8, cheek: false };
    case "grey_hoodie": return { torso: 0x9ca3af, pants: 0x1e293b, shoe: 0x1e293b, skin: 0xf5cda9, cheek: false };
    case "cap_baker": return { torso: 0xf8fafc, pants: 0x2563eb, shoe: 0x0f172a, skin: 0xf6cfa9, cheek: false };
    case "officer": return { torso: 0x5c5339, pants: 0x3f3a27, shoe: 0x1c1917, skin: 0xf7d4b6, cheek: false };
    case "blonde_dots": return { torso: 0x93c5fd, pants: 0x93c5fd, shoe: 0x78350f, skin: 0xfbe0cb, cheek: true };
    case "beard_yellow": return { torso: 0xeab308, pants: 0x57533b, shoe: 0x475569, skin: 0xf4cca6, cheek: false };
    default: return { torso: fallbackHex, pants: 0x1e293b, shoe: 0x0f172a, skin: 0xfde2c5, cheek: true };
  }
}

export function createCharacterMesh(avatarId, opts = {}) {
  const av = getAvatar(avatarId);
  const outfit = getOutfitColors(av.id, av.color);
  const root = new THREE.Group();

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bodyMat = av.id === "blonde_dots"
    ? new THREE.MeshStandardMaterial({ map: getPolkaDotTexture(), roughness: 0.52 })
    : av.id === "cap_baker"
    ? new THREE.MeshStandardMaterial({ map: getSplatterShirtTexture(), roughness: 0.6 })
    : new THREE.MeshStandardMaterial({ color: outfit.torso, roughness: 0.55, metalness: 0.05 });

  const skinMat = new THREE.MeshStandardMaterial({ color: opts.skinColor || outfit.skin, roughness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: outfit.shoe, roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: outfit.pants, roughness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: av.color, roughness: 0.45 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.72, roughness: 0.22 });

  // Měkký radiální kontaktní stín na zemi (zůstává na podlaze při skoku)
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.64, 18),
    new THREE.MeshBasicMaterial({ map: getContactShadowTexture(), transparent: true, opacity: 0.54, depthWrite: false })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.022;
  root.add(contactShadow);

  // Kontrastní podložka + výrazný barevný kroužek hráče pod postavou (čitelnost na malém displeji)
  const baseRingBack = new THREE.Mesh(
    new THREE.RingGeometry(0.43, 0.62, 24),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide, transparent: true, opacity: 0.36, depthWrite: false })
  );
  baseRingBack.rotation.x = -Math.PI / 2;
  baseRingBack.position.y = 0.032;
  root.add(baseRingBack);

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.47, 0.58, 24),
    new THREE.MeshBasicMaterial({ color: av.color, side: THREE.DoubleSide, transparent: true, opacity: 0.88, depthWrite: false })
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.04;
  root.add(baseRing);

  // Směrová šipka vpřed (+Z) pro snadné míření v minihrách (na desce se skryje)
  const aimArrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.34, 3),
    new THREE.MeshBasicMaterial({ color: av.color, transparent: true, opacity: 0.92, depthWrite: false })
  );
  aimArrow.rotation.x = Math.PI / 2;
  aimArrow.position.set(0, 0.055, 0.76);
  aimArrow.scale.set(1, 1, 0.25);
  aimArrow.visible = false;
  root.add(aimArrow);

  // Ukazatel nabíjení útoku (např. Ledové sumo) — roste dopředu + mění barvu žlutá→oranžová→červená
  const chargeArrow = new THREE.Group();
  chargeArrow.position.set(0, 0.06, 0.66);
  const chargeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.88, depthWrite: false });
  const chargeStem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 1.0), chargeMat);
  chargeStem.position.z = 0.5;
  const chargeTip = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.42, 4), chargeMat);
  chargeTip.rotation.x = Math.PI / 2;
  chargeTip.position.z = 1.15;
  chargeTip.scale.set(1, 1, 0.28);
  chargeArrow.add(chargeStem, chargeTip);
  chargeArrow.visible = false;
  root.add(chargeArrow);

  // Nohy / boty s jemným barevným lemem
  const footGeo = new THREE.SphereGeometry(0.16, 10, 8);
  const footL = new THREE.Mesh(footGeo, shoeMat);
  const footR = new THREE.Mesh(footGeo, shoeMat);
  footL.scale.set(1, 0.65, 1.38);
  footR.scale.set(1, 0.65, 1.38);
  footL.position.set(-0.2, 0.1, 0.04);
  footR.position.set(0.2, 0.1, 0.04);
  footL.castShadow = true;
  footR.castShadow = true;
  bodyGroup.add(footL, footR);

  // Kalhoty / lem sukně
  if (av.id === "blonde_dots") {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.49, 0.36, 16), bodyMat);
    skirt.position.y = 0.34;
    skirt.castShadow = true;
    bodyGroup.add(skirt);
  } else {
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.115, 0.24, 10), pantsMat);
      leg.position.set(s * 0.17, 0.24, 0.01);
      bodyGroup.add(leg);
    }
  }

  // Tělo (baculatá kapsle)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.365, 0.32, 8, 14), bodyMat);
  torso.position.y = 0.58;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Límeček v barvě hráče nebo outfitu
  const collarHex = av.id === "olive_bun" ? 0x2c450d
    : av.id === "officer" ? 0x3f3a27
    : av.id === "cap_glasses" ? 0xef4444
    : av.id === "blonde_dots" ? 0x60a5fa
    : av.id === "beard_yellow" ? 0xca8a04
    : av.color;
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.275, 0.056, 8, 16),
    new THREE.MeshStandardMaterial({ color: collarHex, roughness: 0.55 })
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.9;
  bodyGroup.add(collar);

  // Speciální 3D detaily outfitu pro každou z 8 postav
  if (av.id === "cap_glasses") {
    buildHoodStrings(bodyGroup, 0xcbd5e1, 0xef4444);
  } else if (av.id === "grey_hoodie") {
    buildHoodStrings(bodyGroup, 0x6b7280, 0xf3f4f6);
  } else if (av.id === "beard_yellow") {
    buildHoodStrings(bodyGroup, 0xca8a04, 0xfef08a);
    // Open grey/sky-blue jacket flanks
    const jMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.72 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.5 });
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.48), jMat);
      side.position.set(s * 0.32, 0.58, -0.02);
      bodyGroup.add(side);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.11, 0.5), stripeMat);
      stripe.position.set(s * 0.32, 0.56, -0.02);
      bodyGroup.add(stripe);
    }
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.04), new THREE.MeshStandardMaterial({ color: 0x92400e }));
    patch.position.set(0, 0.62, 0.36);
    bodyGroup.add(patch);
  } else if (av.id === "cap_baker") {
    // Open black jacket sides + rolling pin strapped diagonally across the back
    const jMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.68 });
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.56, 0.5), jMat);
      side.position.set(s * 0.31, 0.58, -0.03);
      bodyGroup.add(side);
    }
    const jBack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.18), jMat);
    jBack.position.set(0, 0.58, -0.25);
    bodyGroup.add(jBack);
    bodyGroup.add(buildRollingPinBack());
  } else if (av.id === "officer") {
    // Tie, brass buttons, pockets & belt
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.04), new THREE.MeshStandardMaterial({ color: 0x3b3523 }));
    tie.position.set(0, 0.72, 0.355);
    bodyGroup.add(tie);
    for (let i = 0; i < 3; i++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), goldMat);
      btn.position.set(0, 0.44 + i * 0.13, 0.37);
      bodyGroup.add(btn);
    }
    for (const s of [-1, 1]) {
      const pkt = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 0.04), new THREE.MeshStandardMaterial({ color: 0x4b432d }));
      pkt.position.set(s * 0.17, 0.68, 0.34);
      bodyGroup.add(pkt);
      const epau = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.05, 0.16), new THREE.MeshStandardMaterial({ color: 0x4b432d }));
      epau.position.set(s * 0.28, 0.87, 0);
      bodyGroup.add(epau);
    }
  } else if (av.id === "bangs_glasses") {
    // Light denim side trim / strap accents
    const denimMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.7 });
    for (const s of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), denimMat);
      sleeve.scale.set(0.8, 0.9, 1.1);
      sleeve.position.set(s * 0.36, 0.68, 0.02);
      bodyGroup.add(sleeve);
    }
  }

  // Pásek + přezka (jen pokud nejde o šaty s puntíky)
  if (av.id !== "blonde_dots") {
    const beltMat = av.id === "olive_bun" || av.id === "grey_hoodie" ? accentMat : darkMat;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.375, 0.375, 0.085, 14), beltMat);
    belt.position.y = 0.43;
    bodyGroup.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.07), goldMat);
    buckle.position.set(0, 0.43, 0.355);
    bodyGroup.add(buckle);
  } else {
    const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.345, 0.345, 0.075, 14), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.5 }));
    sash.position.y = 0.48;
    bodyGroup.add(sash);
  }

  // Ruce (+ puff rukávky pro šaty Puntíky)
  const handGeo = new THREE.SphereGeometry(0.14, 10, 8);
  const handL = new THREE.Mesh(handGeo, skinMat);
  const handR = new THREE.Mesh(handGeo, skinMat);
  handL.position.set(-0.47, 0.62, 0.06);
  handR.position.set(0.47, 0.62, 0.06);
  handL.castShadow = true;
  handR.castShadow = true;
  bodyGroup.add(handL, handR);
  if (av.id === "blonde_dots") {
    for (const s of [-1, 1]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), bodyMat);
      puff.position.set(s * 0.39, 0.78, 0.02);
      bodyGroup.add(puff);
    }
  }

  // Hlava
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.41, 16, 14), skinMat);
  head.position.y = 1.24;
  head.castShadow = true;
  bodyGroup.add(head);

  // Tvářičky
  if (outfit.cheek) {
    const cheekMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.42 });
    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.072, 10), cheekMat);
      cheek.position.set(s * 0.24, 1.17, 0.34);
      cheek.rotation.y = s * 0.55;
      bodyGroup.add(cheek);
    }
  }

  // Pusa / úsměv
  const mouthColor = av.id === "olive_bun" || av.id === "bangs_glasses" || av.id === "blonde_dots" || av.id === "beard_yellow" ? 0xffffff : 0x3b2316;
  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(av.id === "officer" ? 0.13 : 0.17, 0.036, 0.035),
    new THREE.MeshStandardMaterial({ color: mouthColor, roughness: 0.4 })
  );
  mouth.position.set(0, 1.11, av.id === "beard_yellow" ? 0.42 : 0.388);
  mouth.rotation.z = av.id === "officer" ? 0.04 : 0.0;
  bodyGroup.add(mouth);

  // Vousy / knír podle fotek
  if (av.id === "cap_glasses") {
    bodyGroup.add(buildMustache(0x3b2619, 1.155, 0.405, 0.22));
    const goatee = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), new THREE.MeshStandardMaterial({ color: 0x3b2619, roughness: 0.85 }));
    goatee.scale.set(1.0, 0.85, 0.55);
    goatee.position.set(0, 1.025, 0.365);
    bodyGroup.add(goatee);
  } else if (av.id === "grey_hoodie") {
    bodyGroup.add(buildMustache(0x472d1e, 1.155, 0.405, 0.21));
    const stubble = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 6), new THREE.MeshStandardMaterial({ color: 0x5c3d2a, transparent: true, opacity: 0.4, roughness: 0.9 }));
    stubble.scale.set(1.2, 0.55, 0.5);
    stubble.position.set(0, 1.025, 0.34);
    bodyGroup.add(stubble);
  } else if (av.id === "cap_baker") {
    bodyGroup.add(buildMustache(0x4b301f, 1.155, 0.405, 0.22));
  } else if (av.id === "beard_yellow") {
    const beardMat = new THREE.MeshStandardMaterial({ color: 0x6e472b, roughness: 0.88 });
    bodyGroup.add(buildMustache(0x59361e, 1.155, 0.415, 0.26));
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), beardMat);
    beard.scale.set(1.0, 0.52, 0.72);
    beard.position.set(0, 0.99, 0.19);
    beard.castShadow = true;
    bodyGroup.add(beard);
  }

  // Oči + zorničky + odlesk + obočí
  const eyeGeo = new THREE.SphereGeometry(0.084, 10, 8);
  const pupilGeo = new THREE.SphereGeometry(0.044, 8, 8);
  const glintGeo = new THREE.SphereGeometry(0.019, 6, 6);
  const browHex = av.id === "blonde_dots" ? 0xa17b43 : av.id === "officer" ? 0x4a3322 : 0x311f15;
  const browMat = new THREE.MeshStandardMaterial({ color: browHex, roughness: 0.7 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, whiteMat);
    eye.position.set(s * 0.145, 1.27, 0.34);
    bodyGroup.add(eye);
    const pupil = new THREE.Mesh(pupilGeo, darkMat);
    pupil.position.set(s * 0.145, 1.27, 0.402);
    bodyGroup.add(pupil);
    const glint = new THREE.Mesh(glintGeo, whiteMat);
    glint.position.set(s * 0.132, 1.288, 0.425);
    bodyGroup.add(glint);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.042, 0.045), browMat);
    brow.position.set(s * 0.15, 1.38, 0.355);
    brow.rotation.z = s * 0.1;
    bodyGroup.add(brow);
  }

  // Brýle podle fotek
  if (av.id === "olive_bun" || av.id === "bangs_glasses" || av.id === "beard_yellow") {
    bodyGroup.add(buildGlasses(0x1f2937, true));
  } else if (av.id === "cap_glasses") {
    bodyGroup.add(buildGlasses(0x111827, false));
  }

  // Vlasy / čepice podle konkrétního kamaráda
  const hat = buildHatAndHair(av.id, av.color);
  hat.position.y = 1.56;
  bodyGroup.add(hat);

  // Volitelná zlatá koruna (Krádež koruny)
  const crown = createCrownMesh();
  crown.position.y = 2.05;
  crown.visible = false;
  bodyGroup.add(crown);

  // Kroužek + plovoucí šipka pro zobrazení aktivního tahu / vlastního hráče
  const glowRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.065, 8, 26),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.95 })
  );
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.08;
  glowRing.visible = false;
  root.add(glowRing);

  const pointerMarker = new THREE.Mesh(
    new THREE.ConeGeometry(0.17, 0.34, 4),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  pointerMarker.rotation.x = Math.PI;
  pointerMarker.position.y = 2.42;
  pointerMarker.visible = false;
  root.add(pointerMarker);

  // Točící se zlaté hvězdičky při omráčení (STUN)
  const stunGroup = new THREE.Group();
  stunGroup.position.y = 2.02;
  const starGeo = new THREE.OctahedronGeometry(0.11, 0);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  for (let si = 0; si < 3; si++) {
    const star = new THREE.Mesh(starGeo, starMat);
    const sa = (si / 3) * Math.PI * 2;
    star.position.set(Math.cos(sa) * 0.46, 0, Math.sin(sa) * 0.46);
    stunGroup.add(star);
  }
  stunGroup.visible = false;
  root.add(stunGroup);

  // Průhledná štítová bublina při krátké nesmrtelnosti (INVULN)
  const invulnBubble = new THREE.Mesh(
    new THREE.SphereGeometry(0.92, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.24, depthWrite: false })
  );
  invulnBubble.position.y = 0.96;
  invulnBubble.visible = false;
  root.add(invulnBubble);

  root.userData = {
    avatarId: av.id,
    colorHex: av.color,
    bodyGroup,
    handL,
    handR,
    footL,
    footR,
    hat,
    crown,
    glowRing,
    pointerMarker,
    contactShadow,
    baseRing,
    baseRingBack,
    aimArrow,
    chargeArrow,
    chargeMat,
    stunGroup,
    invulnBubble,
    phase: Math.random() * Math.PI * 2,
    walkPhase: Math.random() * Math.PI * 2,
    hitFlash: 0,
    torsoMat: bodyMat,
    flashMats: [bodyMat, skinMat],
    baseScale: { x: 1, y: 1, z: 1 },
    squash: 0,
    wasAirborne: false,
    dustCd: 0,
    trailCd: 0,
  };

  return root;
}

export function animateCharacterMesh(mesh, dt, t, {
  speed = 0,
  stunned = false,
  ko = false,
  active = false,
  hasCrown = false,
  hopY = 0,
  inAir = false,
  showAim = true,
  invuln = false,
  charge = 0,
  isBoard = false,
} = {}) {
  const u = mesh.userData;
  if (!u || !u.bodyGroup) return;
  const g = u.bodyGroup;
  const smooth = 1 - Math.exp(-16 * dt);
  const airborne = inAir || hopY > 0.08;
  const bs = u.baseScale || (u.baseScale = { x: 1, y: 1, z: 1 });

  // Plynulé tlumení otočení postavy po nejkratším oblouku (zamezí trhanému překlápění 180°)
  if (u.lastWrittenYaw === undefined || Math.abs(mesh.rotation.y - u.lastWrittenYaw) > 1e-4) {
    u.targetYaw = mesh.rotation.y;
  }
  if (u.visualYaw === undefined) {
    u.visualYaw = u.targetYaw;
  } else {
    let diff = u.targetYaw - u.visualYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    u.visualYaw += diff * (1 - Math.exp(-14 * dt));
  }
  mesh.rotation.y = u.visualYaw;
  u.lastWrittenYaw = u.visualYaw;

  // Měkký kontaktní stín se zmenšuje s výškou skoku
  if (u.contactShadow) {
    const h = Math.max(0, hopY);
    const shScale = Math.max(0.42, 1 - h * 0.16);
    u.contactShadow.scale.set(shScale, shScale, 1);
    u.contactShadow.material.opacity = Math.max(0.16, 0.54 - h * 0.11);
  }
  if (u.aimArrow) {
    u.aimArrow.visible = showAim && !ko;
  }
  if (u.chargeArrow) {
    const ch = Math.max(0, Math.min(1, charge || 0));
    u.chargeArrow.visible = ch > 0.02 && !ko;
    if (u.chargeArrow.visible) {
      u.chargeArrow.scale.set(0.85 + ch * 0.35, 1, 0.55 + ch * 1.45);
      u.chargeMat.color.setHex(ch < 0.45 ? 0xfacc15 : ch < 0.8 ? 0xf97316 : 0xef4444);
    }
  }
  if (u.stunGroup) {
    u.stunGroup.visible = stunned && !ko;
    if (u.stunGroup.visible) {
      u.stunGroup.rotation.y = t * 5.8;
      u.stunGroup.position.y = 2.02 + hopY + Math.sin(t * 9) * 0.06;
    }
  }
  if (u.invulnBubble) {
    u.invulnBubble.visible = invuln && !ko;
    if (u.invulnBubble.visible) {
      const bp = 1 + Math.sin(t * 14) * 0.06;
      u.invulnBubble.scale.setScalar(bp);
      u.invulnBubble.position.y = 0.96 + hopY;
    }
  }

  // Pružný squash & stretch při odrazu / dopadu + automatický prach a dash motion trail
  const onStage = mesh.visible && mesh.position.y > -1.5;
  if (!u.wasAirborne && airborne && !ko) {
    u.squash = 0.26;
    if (onStage && !isBoard && _fxBus.particles?.spawnDust) {
      _fxBus.particles.spawnDust(mesh.position, { count: 3, scale: 0.78 });
    }
  } else if (u.wasAirborne && !airborne && !ko) {
    u.squash = -0.32;
    if (onStage && !isBoard && _fxBus.particles?.spawnDust) {
      _fxBus.particles.spawnDust(mesh.position, { count: 4, scale: 0.95 });
    }
  }
  u.wasAirborne = airborne;
  u.squash = (u.squash || 0) * Math.exp(-14 * dt);

  u.dustCd = Math.max(0, (u.dustCd || 0) - dt);
  u.trailCd = Math.max(0, (u.trailCd || 0) - dt);
  if (onStage && !isBoard && !ko && !stunned) {
    if (speed > 4.2 && !airborne && u.dustCd <= 0 && _fxBus.particles?.spawnDust) {
      u.dustCd = 0.17;
      _fxBus.particles.spawnDust(mesh.position, {
        count: 2,
        scale: 0.68,
        dirX: Math.sin(u.visualYaw),
        dirZ: Math.cos(u.visualYaw),
      });
    }
    if (speed > 10.5 && u.trailCd <= 0 && _fxBus.trails?.emitDashTrail) {
      u.trailCd = 0.045;
      _fxBus.trails.emitDashTrail(mesh.position, u.colorHex, speed);
    }
  }

  u.glowRing.visible = active;
  if (u.pointerMarker) {
    u.pointerMarker.visible = active;
    if (active) {
      u.pointerMarker.position.y = 2.38 + hopY + Math.sin(t * 7) * 0.12;
      u.pointerMarker.rotation.y = t * 2.6;
    }
  }
  if (active) {
    const s = 1 + Math.sin(t * 6) * 0.08;
    u.glowRing.scale.set(s, s, 1);
  }

  u.crown.visible = hasCrown;
  if (hasCrown) {
    u.crown.rotation.y += dt * 2.2;
    u.crown.position.y = 2.08 + Math.sin(t * 5) * 0.08;
  }

  if (ko) {
    g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, Math.PI * 0.48, 0.16);
    g.position.y = THREE.MathUtils.lerp(g.position.y, -0.1, 0.16);
    bs.x = 1.05; bs.y = 0.85; bs.z = 1.05;
    g.scale.set(bs.x, bs.y, bs.z);
    return;
  }

  g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, 0, smooth);

  if (stunned) {
    g.position.y = THREE.MathUtils.lerp(g.position.y, hopY + Math.abs(Math.sin(t * 14)) * 0.15, smooth);
    g.rotation.y = Math.sin(t * 22) * 0.35;
    bs.x = 1.08; bs.y = 0.9; bs.z = 1.08;
  } else if (airborne) {
    // Klidná letová póza bez běžeckého poskakování a bez chvění
    g.position.y = THREE.MathUtils.lerp(g.position.y, hopY, smooth);
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, Math.min(0.22, speed * 0.025), smooth);
    g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, 0, smooth);
    bs.x = THREE.MathUtils.lerp(bs.x, 0.95, smooth);
    bs.y = THREE.MathUtils.lerp(bs.y, 1.07, smooth);
    bs.z = THREE.MathUtils.lerp(bs.z, 0.95, smooth);
    u.footL.position.z = THREE.MathUtils.lerp(u.footL.position.z, 0.12, smooth);
    u.footR.position.z = THREE.MathUtils.lerp(u.footR.position.z, -0.08, smooth);
    u.handL.position.z = THREE.MathUtils.lerp(u.handL.position.z, 0.16, smooth);
    u.handR.position.z = THREE.MathUtils.lerp(u.handR.position.z, 0.16, smooth);
  } else {
    // Plynulý přechod mezi stáním a během (bez skokového prahu při rozběhu a brzdění!)
    const runBlend = Math.min(1, Math.max(0, (speed - 0.15) / 3.5));
    if (runBlend > 0.01) {
      const freq = 8 + Math.min(7, speed * 0.95);
      u.walkPhase = (u.walkPhase ?? u.phase) + dt * freq;
    }
    const wp = u.walkPhase ?? u.phase;
    const bounce = Math.abs(Math.sin(wp)) * runBlend;
    const bob = Math.sin(t * 3.2 + u.phase) * 0.05 * (1 - runBlend);
    const targetY = hopY + bounce * 0.18 + bob;
    const swing = Math.sin(wp) * 0.2 * runBlend;

    g.position.y = THREE.MathUtils.lerp(g.position.y, targetY, smooth);
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, 0.22 * runBlend, smooth);
    g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, 0, smooth);
    u.footL.position.z = THREE.MathUtils.lerp(u.footL.position.z, 0.04 + swing, smooth);
    u.footR.position.z = THREE.MathUtils.lerp(u.footR.position.z, 0.04 - swing, smooth);
    u.handL.position.z = THREE.MathUtils.lerp(u.handL.position.z, 0.06 - swing, smooth);
    u.handR.position.z = THREE.MathUtils.lerp(u.handR.position.z, 0.06 + swing, smooth);
    bs.x = THREE.MathUtils.lerp(bs.x, 1 - 0.05 * bounce, smooth);
    bs.y = THREE.MathUtils.lerp(bs.y, 1 + 0.07 * bounce + bob * 0.5, smooth);
    bs.z = THREE.MathUtils.lerp(bs.z, 1 - 0.05 * bounce, smooth);
  }

  const sq = u.squash || 0;
  const sqXZ = Math.max(0.7, 1 - sq * 0.65);
  const sqY = Math.max(0.68, 1 + sq);
  g.scale.set(bs.x * sqXZ, bs.y * sqY, bs.z * sqXZ);

  // Hit-flash + jemné blikání při nesmrtelnosti (INVULN)
  const flashMats = u.flashMats || (u.torsoMat ? [u.torsoMat] : []);
  if (u.hitFlash > 0) {
    u.hitFlash = Math.max(0, u.hitFlash - dt);
    const ei = Math.min(2.2, u.hitFlash * 5.0);
    for (const fm of flashMats) {
      fm.emissive.setHex(0xffffff);
      fm.emissiveIntensity = ei;
    }
  } else if (invuln) {
    const blink = Math.sin(t * 24) > 0 ? 0.35 : 0.06;
    for (const fm of flashMats) {
      fm.emissive.setHex(0x67e8f9);
      fm.emissiveIntensity = blink;
    }
  } else {
    for (const fm of flashMats) {
      fm.emissive.setHex(0x000000);
      fm.emissiveIntensity = 0;
    }
  }
}

export function flashCharacterHit(mesh, dur = 0.24) {
  if (mesh?.userData) {
    mesh.userData.hitFlash = dur;
    mesh.userData.squash = -0.26;
  }
}
