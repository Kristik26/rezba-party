import * as THREE from "three";
import { getTexture, createCloudCluster } from "./textures.js";
import { createStylizedWaterMaterial, updateWaterMaterial } from "./water-shader.js";
import { AVATARS } from "../config/constants.js";

/**
 * Bohaté tematické 3D okolí pro všech 26 miniher:
 * - Tribuny s fandícími 3D diváky, praporky a pochodněmi / neony (vždy mimo kolizní zónu i mimo výhled kamery!)
 * - Biomové kulisy: sopečné útesy + tekoucí láva, džungle s mayskými sloupy, tropické ostrůvky s palmami a racky,
 *   polární ledovce a polární záře, kyber-stadion s reflektory, kaňon drtiče i živé pódium pod 2D minihrami.
 */

const MG_THEME = {
  // Volcano
  bomb_arena: { kind: "volcano", innerR: 13.5, addBaseLava: false },
  bluff_doors: { kind: "volcano", innerR: 13.5, addBaseLava: false },
  chain_flail: { kind: "volcano", innerR: 12.6, addBaseLava: false },
  crowded_bunker: { kind: "volcano", innerR: 13.2, addBaseLava: true },
  meteor_rain: { kind: "volcano", innerR: 13.2, addBaseLava: false },
  // Sunset / Fortress Stadium
  hot_bomb: { kind: "sunset", innerR: 12.8, addBaseSea: true },
  bounce_dodgeball: { kind: "sunset", innerR: 13.4, addBaseSea: true },
  cannon_dodge: { kind: "sunset", innerR: 13.2, addBaseSea: false },
  meteor_coins: { kind: "sunset", innerR: 13.2, addBaseSea: true },
  tug_timing: { kind: "desert_ring", innerR: 12.2 },
  // Temple / Jungle
  coin_thieves: { kind: "temple", innerR: 12.8, addBaseMoat: true },
  crown_steal: { kind: "temple", innerR: 13.4, addBaseMoat: true },
  // Tropical
  king_hill: { kind: "tropical", innerR: 13.4, addBaseSea: true },
  paint_chaos: { kind: "tropical", innerR: 13.8, addBaseSea: true },
  red_green_boom: { kind: "track_tropical" },
  // Arctic
  ice_sumo: { kind: "arctic", innerR: 13.2 },
  // Night / Cyber Coliseum
  falling_tiles: { kind: "cyber_tower", innerR: 13.8 },
  laser_spin: { kind: "cyber", innerR: 14.2 },
  memory_mines: { kind: "cyber", innerR: 14.2 },
  color_rush: { kind: "cyber", innerR: 13.4 },
  rocket_fingers: { kind: "rocket_stage", innerR: 13.5 },
  neon_trails: { kind: "cyber", innerR: 14.6 },
  // Speciální + 3-minutové minihry
  crusher_escape: { kind: "crusher_canyon" },
  dark_hunt: { kind: "dark_cavern", innerR: 12.4 },
  shooting_gallery: { kind: "carnival_stage" },
  golden_notch: { kind: "starlit_stage" },
  gold_maze: { kind: "temple", innerR: 18.5, addBaseMoat: true },
  tower_conquest: { kind: "sunset", innerR: 19.5, addBaseSea: true },
  zombie_siege: { kind: "graveyard_siege", innerR: 16.5 },
};

function makeMiniPalm(scale = 1) {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65, flatShading: true });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 3.3, 7), trunkMat);
  trunk.position.y = 1.6;
  trunk.rotation.z = -0.1;
  trunk.castShadow = true;
  g.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(0.16, 3.25, 0);
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.46, 2.2, 4), leafMat);
    leaf.rotation.x = Math.PI * 0.42;
    const piv = new THREE.Group();
    piv.rotation.y = (i / 6) * Math.PI * 2;
    leaf.position.set(0, 0.05, 0.95);
    leaf.scale.set(1, 1, 0.32);
    piv.add(leaf);
    crown.add(piv);
  }
  g.add(crown);
  g.scale.setScalar(scale);
  return g;
}

function makeBrazier(flameHex = 0xf97316, height = 2.4) {
  const g = new THREE.Group();
  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.44, height, 8),
    new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x475569, roughness: 0.85 })
  );
  pillar.position.y = height * 0.5;
  pillar.castShadow = true;
  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.28, 0.42, 8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.35 })
  );
  bowl.position.y = height + 0.18;
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.95, 7),
    new THREE.MeshBasicMaterial({ color: flameHex })
  );
  flame.position.y = height + 0.72;
  g.add(pillar, bowl, flame);
  g.userData = { flame, baseHex: flameHex };
  return g;
}

function makeSpectatorStand(colorA, colorB, fansOut, seed = 0) {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: getTexture("wood"), roughness: 0.82 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });

  // 3 stupně tribuny
  for (let tier = 0; tier < 3; tier++) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.36, 0.82), woodMat);
    bench.position.set(0, 0.45 + tier * 0.62, -tier * 0.78);
    bench.castShadow = true;
    bench.receiveShadow = true;
    g.add(bench);
  }
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.5, 0.25), frameMat);
  backWall.position.set(0, 1.35, -2.1);
  g.add(backWall);

  // 2 barevné praporky po stranách tribuny
  for (const sx of [-2.45, 2.45]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.8, 6), frameMat);
    pole.position.set(sx, 1.9, -1.95);
    const flag = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 1.15, 3),
      new THREE.MeshBasicMaterial({ color: sx < 0 ? colorA : colorB, side: THREE.DoubleSide })
    );
    flag.rotation.z = -Math.PI / 2;
    flag.position.set(sx + 0.52, 3.45, -1.95);
    g.add(pole, flag);
    fansOut.flags.push({ mesh: flag, phase: seed + sx });
  }

  // Fandící postavičky na tribuně (5 diváků na každou tribunu)
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde2c5, roughness: 0.6 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (let f = 0; f < 5; f++) {
    const tier = f % 3;
    const av = AVATARS[(seed + f * 3) % AVATARS.length];
    const fan = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.24, 0.24, 5, 8),
      new THREE.MeshStandardMaterial({ color: av.color, roughness: 0.45 })
    );
    body.position.y = 0.36;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), skinMat);
    head.position.y = 0.8;
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMat);
    eL.position.set(-0.08, 0.82, 0.21);
    const eR = eL.clone();
    eR.position.x = 0.08;
    // Zvednuté mávající ruce
    const armMat = new THREE.MeshStandardMaterial({ color: av.color, roughness: 0.5 });
    const armL = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), armMat);
    armL.position.set(-0.32, 0.72, 0.08);
    const armR = armL.clone();
    armR.position.x = 0.32;
    fan.add(body, head, eL, eR, armL, armR);

    const fx = (f - 2) * 1.02;
    const fy = 0.64 + tier * 0.62;
    const fz = -tier * 0.78;
    fan.position.set(fx, fy, fz);
    g.add(fan);
    fansOut.spectators.push({ mesh: fan, baseY: fy, armL, armR, phase: seed * 1.7 + f * 1.3 });
  }

  return g;
}

export function createArenaEnvironment(mgId, root) {
  const cfg = MG_THEME[mgId] || { kind: "sunset", innerR: 13.5, addBaseSea: true };
  const decor = new THREE.Group();
  decor.name = "arena-decor";
  root.add(decor);

  const anim = {
    spectators: [],
    flags: [],
    flames: [],
    floaters: [],
    beams: [],
    gulls: [],
    clouds: null,
    scrollTex: null,
    waterMats: [],
    scrollSpeedX: 0.025,
    scrollSpeedY: 0.018,
  };

  // Pomocník pro rozmístění tribun v zadním/bočním oblouku (z <= +3.5, nikdy nestíní kameru!)
  const addBackArcStands = (radius, count, colA, colB, baseY = -0.3) => {
    const angles = count === 3
      ? [-Math.PI * 0.85, -Math.PI * 0.5, -Math.PI * 0.15]
      : [-Math.PI * 0.92, -Math.PI * 0.65, -Math.PI * 0.35, -Math.PI * 0.08];
    angles.forEach((a, idx) => {
      const stand = makeSpectatorStand(colA, colB, anim, idx + 1);
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      stand.position.set(x, baseY, z);
      stand.lookAt(0, baseY + 0.8, 0);
      // Kamenný podstavec pod tribunou (zesvětlená břidlice pro lepší čitelnost)
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(3.3, 3.8, 3.6, 8),
        new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x64748b, roughness: 0.86, flatShading: true })
      );
      plinth.position.y = -1.8;
      stand.add(plinth);
      decor.add(stand);
    });
  };

  if (cfg.kind === "volcano") {
    const lavaTex = getTexture("lava_sea");
    anim.scrollTex = lavaTex;
    anim.scrollSpeedX = -0.045;
    anim.scrollSpeedY = 0.03;

    if (cfg.addBaseLava) {
      const lavaSea = new THREE.Mesh(
        new THREE.PlaneGeometry(150, 150),
        new THREE.MeshBasicMaterial({ map: lavaTex })
      );
      lavaSea.rotation.x = -Math.PI / 2;
      lavaSea.position.y = -1.65;
      decor.add(lavaSea);
    }

    // Ostré čedičové útesy a žhavé krystaly kolem arény (zesvětlené pro low-poly kontrast)
    const rockMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x6b6058, roughness: 0.88, flatShading: true });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const R = cfg.innerR;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.18;
      if (Math.sin(a) > 0.72) continue; // Nezakrývat přední pohled kamery!
      const dist = R + 2.5 + (i % 3) * 3.4;
      const h = 3.2 + (i % 4) * 1.9;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(1.5 + (i % 2) * 0.9, h, 6), rockMat);
      spire.position.set(Math.cos(a) * dist, -2.0 + h * 0.45, Math.sin(a) * dist);
      spire.rotation.z = ((i % 3) - 1) * 0.12;
      decor.add(spire);

      if (i % 2 === 0) {
        const cry = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), emberMat);
        cry.position.set(Math.cos(a + 0.08) * (dist - 1.2), -0.4 + (i % 2) * 0.4, Math.sin(a + 0.08) * (dist - 1.2));
        decor.add(cry);
        anim.floaters.push({ mesh: cry, baseY: cry.position.y, phase: i });
      }
    }

    // Ohnivé koše na sloupech kolem arény
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI + (i / 5) * Math.PI; // Zadní půlkruh
      const br = makeBrazier(0xf97316, 2.8);
      br.position.set(Math.cos(a) * (R - 0.6), -1.1, Math.sin(a) * (R - 0.6));
      decor.add(br);
      anim.flames.push(br.userData);
    }

    addBackArcStands(R + 3.2, 3, 0xef4444, 0xfacc15, -0.2);
  } else if (cfg.kind === "sunset" || cfg.kind === "desert_ring") {
    anim.clouds = createCloudCluster(10, 42, 14, 22);
    decor.add(anim.clouds);

    if (cfg.addBaseSea) {
      const seaMat = createStylizedWaterMaterial({
        deepColor: 0x0c4a6e,
        midColor: 0x0e7490,
        shallowColor: 0x22d3ee,
        foamColor: 0xf0f9ff,
        fogColor: 0x1e3a5f,
        fogNear: 38,
        fogFar: 92,
        islands: [{ x: 0, z: 0, rx: cfg.innerR + 0.5, rz: cfg.innerR + 0.5 }],
      });
      anim.waterMats.push(seaMat);
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(160, 160, 20, 20), seaMat);
      sea.rotation.x = -Math.PI / 2;
      sea.position.y = -2.1;
      decor.add(sea);

      // Písečný ostrovní prstenec pod arénou
      const island = new THREE.Mesh(
        new THREE.CylinderGeometry(cfg.innerR + 0.8, cfg.innerR + 3.4, 2.2, 24),
        new THREE.MeshStandardMaterial({ map: getTexture("sand"), color: 0xf3daa0, roughness: 0.88 })
      );
      island.position.y = -1.55;
      decor.add(island);
    }

    const R = cfg.innerR;
    addBackArcStands(R + 2.4, 4, 0xf97316, 0x38bdf8, -0.15);

    // Pevnostní věžičky a pochodně
    const stoneMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x94a3b8, roughness: 0.85 });
    for (const a of [-Math.PI * 0.78, -Math.PI * 0.22]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.6, 5.2, 8), stoneMat);
      tower.position.set(Math.cos(a) * (R + 4.4), 1.2, Math.sin(a) * (R + 4.4));
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.8, 8), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.7 }));
      roof.position.set(tower.position.x, 4.6, tower.position.z);
      decor.add(tower, roof);
    }
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * 0.95 + (i / 5) * Math.PI * 0.9;
      const br = makeBrazier(0xfb923c, 2.3);
      br.position.set(Math.cos(a) * (R + 0.3), -0.4, Math.sin(a) * (R + 0.3));
      decor.add(br);
      anim.flames.push(br.userData);
    }
  } else if (cfg.kind === "temple") {
    const R = cfg.innerR;
    if (cfg.addBaseMoat) {
      const moatMat = createStylizedWaterMaterial({
        deepColor: 0x0f766e,
        midColor: 0x0d9488,
        shallowColor: 0x2dd4bf,
        foamColor: 0xccfbf1,
        fogColor: 0x134e4a,
        fogNear: 36,
        fogFar: 88,
        islands: [{ x: 0, z: 0, rx: cfg.innerR - 0.5, rz: cfg.innerR - 0.5 }],
      });
      anim.waterMats.push(moatMat);
      const moat = new THREE.Mesh(new THREE.PlaneGeometry(150, 150, 18, 18), moatMat);
      moat.rotation.x = -Math.PI / 2;
      moat.position.y = -1.85;
      decor.add(moat);

      const jungleBank = new THREE.Mesh(
        new THREE.RingGeometry(R + 1.5, 48, 28),
        new THREE.MeshStandardMaterial({ map: getTexture("grass"), color: 0x15803d, roughness: 0.88, side: THREE.DoubleSide })
      );
      jungleBank.rotation.x = -Math.PI / 2;
      jungleBank.position.y = -0.85;
      decor.add(jungleBank);
    }

    addBackArcStands(R + 2.8, 3, 0x10b981, 0xfacc15, -0.2);

    // Mayské kamenné totemy, zlaté modly a palmy
    const templeMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x84a98c, roughness: 0.88 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xb45309, emissiveIntensity: 0.35, metalness: 0.75, roughness: 0.2 });
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI * 1.02 + (i / 7) * Math.PI * 1.04;
      const px = Math.cos(a) * (R + 4.8 + (i % 2) * 2.0);
      const pz = Math.sin(a) * (R + 4.8 + (i % 2) * 2.0);
      const palm = makeMiniPalm(1.05 + (i % 3) * 0.18);
      palm.position.set(px, -0.8, pz);
      palm.rotation.y = i * 1.1;
      decor.add(palm);

      if (i % 2 === 0) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.6, 1.3), templeMat);
        col.position.set(Math.cos(a) * (R + 1.2), 0.9, Math.sin(a) * (R + 1.2));
        const idol = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), goldMat);
        idol.position.set(col.position.x, 3.3, col.position.z);
        decor.add(col, idol);
        anim.floaters.push({ mesh: idol, baseY: 3.3, phase: i });
      }
    }
  } else if (cfg.kind === "tropical") {
    const R = cfg.innerR;
    anim.clouds = createCloudCluster(10, 44, 15, 23);
    decor.add(anim.clouds);

    if (cfg.addBaseSea) {
      const oceanMat = createStylizedWaterMaterial({
        deepColor: 0x0c578a,
        midColor: 0x0e80a8,
        shallowColor: 0x22d3ee,
        foamColor: 0xf0f9ff,
        fogColor: 0x0e5e8a,
        fogNear: 38,
        fogFar: 94,
        islands: [{ x: 0, z: 0, rx: cfg.innerR - 1.5, rz: cfg.innerR - 1.5 }],
      });
      anim.waterMats.push(oceanMat);
      const ocean = new THREE.Mesh(new THREE.PlaneGeometry(170, 170, 20, 20), oceanMat);
      ocean.rotation.x = -Math.PI / 2;
      ocean.position.y = -1.75;
      decor.add(ocean);
    }

    addBackArcStands(R + 3.0, 3, 0x06b6d4, 0xfacc15, -0.35);

    // Tropické ostrůvky s palmami kolem arény
    const sandMat = new THREE.MeshStandardMaterial({ map: getTexture("sand"), roughness: 0.9 });
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * 1.05 + (i / 6) * Math.PI * 1.1;
      const dist = R + 6.2 + (i % 2) * 3.2;
      const ix = Math.cos(a) * dist;
      const iz = Math.sin(a) * dist;
      const islet = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.9, 1.3, 10), sandMat);
      islet.position.set(ix, -1.35, iz);
      const palm = makeMiniPalm(1.1);
      palm.position.set(ix, -0.75, iz);
      palm.rotation.y = i * 1.4;
      decor.add(islet, palm);
    }

    // Kroužící racci
    const gullMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const wL = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.28), gullMat);
      wL.rotation.x = -Math.PI / 2; wL.position.x = -0.45;
      const wR = wL.clone(); wR.position.x = 0.45;
      g.add(wL, wR);
      g.userData = { a: (i / 4) * Math.PI * 2, r: R + 3.5, y: 8.5 + (i % 2) * 2, wL, wR };
      decor.add(g);
      anim.gulls.push(g);
    }
  } else if (cfg.kind === "track_tropical") {
    // Červená, zelená... BUM! — obří 96m trať (z = -48..+48): palmy, 4 tribuny a cílová brána
    anim.clouds = createCloudCluster(14, 58, 18, 28);
    decor.add(anim.clouds);
    for (const side of [-1, 1]) {
      for (let z = -44; z <= 44; z += 8.0) {
        const palm = makeMiniPalm(1.1);
        palm.position.set(side * 11.8, -0.1, z);
        palm.rotation.y = z;
        decor.add(palm);
      }
      for (const sz of [30, 6, -18, -40]) {
        const stand = makeSpectatorStand(0x22c55e, 0xef4444, anim, (side > 0 ? 2 : 5) + Math.abs(sz));
        stand.position.set(side * 14.4, -0.05, sz);
        stand.lookAt(0, 0.8, sz);
        decor.add(stand);
      }
    }
    // Slavnostní cílová brána na konci 96m tratě
    const archMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.4, roughness: 0.35 });
    for (const sx of [-9.4, 9.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 6.8, 10), archMat);
      post.position.set(sx, 3.4, -48.0);
      decor.add(post);
    }
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.9, 0.9), archMat);
    crossBar.position.set(0, 6.6, -48.0);
    decor.add(crossBar);
  } else if (cfg.kind === "arctic") {
    const R = cfg.innerR;
    addBackArcStands(R + 3.8, 3, 0x38bdf8, 0xe0f2fe, -0.9);

    // Zářící ledové krystaly přísně mezi tribunami (nikdy do nich nezasahují!)
    const standAngles = [-Math.PI * 0.85, -Math.PI * 0.5, -Math.PI * 0.15];
    const cryMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.55, roughness: 0.18, flatShading: true });
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * 1.02 + (i / 5) * Math.PI * 1.04;
      if (standAngles.some((sa) => Math.abs(sa - a) < 0.28)) continue;
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.9 + (i % 2) * 1.2, 5), cryMat);
      c.position.set(Math.cos(a) * (R + 2.6), -1.1, Math.sin(a) * (R + 2.6));
      c.rotation.z = ((i % 3) - 1) * 0.18;
      decor.add(c);
    }
    const aurora = new THREE.Mesh(
      new THREE.CylinderGeometry(36, 36, 9, 28, 1, true, Math.PI * 0.75, Math.PI * 0.9),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    aurora.position.y = 14;
    decor.add(aurora);
    anim.floaters.push({ mesh: aurora, baseY: 14, phase: 0.5 });
  } else if (cfg.kind === "cyber_tower") {
    // 4-patrová neonová věž pro Propadající se dlaždice (10m rozestupy mezi patry!)
    const R = cfg.innerR;
    addBackArcStands(R + 3.0, 3, 0x22d3ee, 0xe879f9, 24.0);
    addBackArcStands(R + 3.0, 3, 0xc084fc, 0xfacc15, 2.0);
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.25 });
    const floorCols = [0xc084fc, 0xfacc15, 0x4ade80, 0x38bdf8];
    for (let f = 0; f < 4; f++) {
      const fy = f * 10.0;
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(9.6, 0.14, 8, 36),
        new THREE.MeshBasicMaterial({ color: floorCols[f], transparent: true, opacity: 0.34 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = fy - 0.15;
      decor.add(halo);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.2;
      if (Math.sin(a) > 0.72) continue;
      const px = Math.cos(a) * (R - 2.4);
      const pz = Math.sin(a) * (R - 2.4);
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.95, 38.0, 0.95), pylonMat);
      pylon.position.set(px, 14.5, pz);
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 37.0, 1.04),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x22d3ee : 0xe879f9 })
      );
      strip.position.copy(pylon.position);
      decor.add(pylon, strip);
    }
  } else if (cfg.kind === "graveyard_siege") {
    // Měsíční hřbitovní nádvoří pro Pevnost přežití (3:00)
    const R = cfg.innerR;
    const ground = new THREE.Mesh(
      new THREE.RingGeometry(R - 2.6, 46, 30),
      new THREE.MeshStandardMaterial({ map: getTexture("grass"), color: 0x1e293b, roughness: 0.95, side: THREE.DoubleSide })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.55;
    decor.add(ground);
    const stoneMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x7d8ea3, roughness: 0.86, flatShading: true });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.12;
      if (Math.sin(a) > 0.78) continue;
      const dist = R + (i % 2) * 2.4;
      const grave = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.7 + (i % 3) * 0.4, 0.35), stoneMat);
      grave.position.set(Math.cos(a) * dist, 0.3, Math.sin(a) * dist);
      grave.lookAt(0, 0.3, 0);
      decor.add(grave);
      if (i % 4 === 0) {
        const br = makeBrazier(0x4ade80, 2.4);
        br.position.set(Math.cos(a + 0.12) * (R - 1.2), -0.2, Math.sin(a + 0.12) * (R - 1.2));
        decor.add(br);
        anim.flames.push(br.userData);
      }
    }
    addBackArcStands(R + 3.8, 3, 0x22c55e, 0xa855f7, -0.2);
  } else if (cfg.kind === "cyber" || cfg.kind === "rocket_stage") {
    const R = cfg.innerR;
    addBackArcStands(R + 2.6, 4, 0x22d3ee, 0xe879f9, -0.2);

    // Neonové pylony, vznášející se prstence a kužely reflektorů
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.25 });
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI * 1.02 + (i / 7) * Math.PI * 1.04;
      const dist = R + 4.8;
      const col = i % 2 === 0 ? 0x22d3ee : 0xe879f9;
      const px = Math.cos(a) * dist;
      const pz = Math.sin(a) * dist;
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.5 + (i % 3) * 1.8, 1.1), pylonMat);
      pylon.position.set(px, 2.2, pz);
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 5.8 + (i % 3) * 1.5, 1.18),
        new THREE.MeshBasicMaterial({ color: col })
      );
      strip.position.copy(pylon.position);
      decor.add(pylon, strip);

      if (i % 2 === 0) {
        const beam = new THREE.Mesh(
          new THREE.ConeGeometry(2.2, 18, 12, 1, true),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false })
        );
        beam.position.set(px, 9.5, pz);
        beam.rotation.x = Math.PI;
        decor.add(beam);
        anim.beams.push({ mesh: beam, phase: i * 1.2 });
      }
    }
  } else if (cfg.kind === "crusher_canyon") {
    // 125m sopečný kaňon po obou stranách dráhy Útěku před drtičem!
    const lavaTex = getTexture("lava_sea");
    anim.scrollTex = lavaTex;
    const lavaSea = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 170),
      new THREE.MeshBasicMaterial({ map: lavaTex })
    );
    lavaSea.rotation.x = -Math.PI / 2;
    lavaSea.position.set(0, -1.85, -56);
    decor.add(lavaSea);

    const cliffMat = new THREE.MeshStandardMaterial({ map: getTexture("stone"), color: 0x44403c, roughness: 0.92, flatShading: true });
    const archMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 });
    const warnMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    for (let z = 4; z >= -118; z -= 11) {
      for (const side of [-1, 1]) {
        const h = 4.5 + (Math.abs(z) % 4) * 1.4;
        const cliff = new THREE.Mesh(new THREE.ConeGeometry(2.6, h, 6), cliffMat);
        cliff.position.set(side * (10.5 + (Math.abs(z) % 3) * 1.1), -1.2 + h * 0.45, z);
        decor.add(cliff);

        if (Math.abs(z) % 22 < 11) {
          const br = makeBrazier(0xf97316, 2.5);
          br.position.set(side * 7.65, -0.2, z);
          decor.add(br);
          anim.flames.push(br.userData);
        }
      }
      // Industriální brány nad tratí každých 22 m
      if (Math.abs(z) % 22 < 11 && z < -4) {
        const pL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 4.8, 0.7), archMat);
        pL.position.set(-7.1, 2.4, z);
        const pR = pL.clone(); pR.position.x = 7.1;
        const top = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.55, 0.7), archMat);
        top.position.set(0, 4.8, z);
        const beacon = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 0.8), warnMat);
        beacon.position.set(0, 4.8, z);
        decor.add(pL, pR, top, beacon);
      }
    }
  } else if (cfg.kind === "dark_cavern") {
    // Jeskynní krápníky a jemně světélkující bioluminiscenční krystaly po obvodu (bez přidaných světel!)
    const R = cfg.innerR;
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.95, flatShading: true });
    const bioMatA = new THREE.MeshBasicMaterial({ color: 0x0891b2, transparent: true, opacity: 0.45 });
    const bioMatB = new THREE.MeshBasicMaterial({ color: 0x7e22ce, transparent: true, opacity: 0.45 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      if (Math.sin(a) > 0.75) continue;
      const dist = R + (i % 3) * 1.6;
      const h = 3.0 + (i % 4) * 1.3;
      const stal = new THREE.Mesh(new THREE.ConeGeometry(1.1, h, 5), rockMat);
      stal.position.set(Math.cos(a) * dist, h * 0.45 - 0.5, Math.sin(a) * dist);
      decor.add(stal);

      if (i % 2 === 0) {
        const cry = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.1, 5), i % 4 === 0 ? bioMatA : bioMatB);
        cry.position.set(Math.cos(a + 0.08) * (R - 0.6), 0.45, Math.sin(a + 0.08) * (R - 0.6));
        cry.rotation.z = 0.22;
        decor.add(cry);
      }
    }
  } else if (cfg.kind === "carnival_stage" || cfg.kind === "starlit_stage") {
    // Živé 3D pódium v pozadí pro 2D minihry (Střelnice chaosu & Zlatý zásek)!
    const isCarnival = cfg.kind === "carnival_stage";
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 15.5, 1.2, 28),
      new THREE.MeshStandardMaterial({
        map: getTexture(isCarnival ? "wood" : "stone"),
        color: isCarnival ? 0xd97706 : 0x312e81,
        roughness: 0.65,
      })
    );
    floor.position.set(0, -1.1, -3);
    decor.add(floor);

    addBackArcStands(11.5, 3, isCarnival ? 0xef4444 : 0xa855f7, 0xfacc15, -0.5);

    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * 0.92 + (i / 5) * Math.PI * 0.84;
      const br = makeBrazier(isCarnival ? 0xfacc15 : 0x38bdf8, 2.5);
      br.position.set(Math.cos(a) * 9.5, -0.5, Math.sin(a) * 9.5 - 2);
      decor.add(br);
      anim.flames.push(br.userData);
    }

    // Vznášející se lucerny / hvězdy v pozadí
    const lanternMat = new THREE.MeshBasicMaterial({ color: isCarnival ? 0xfef08a : 0xc084fc });
    for (let i = 0; i < 10; i++) {
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), lanternMat);
      orb.position.set((i - 4.5) * 2.8, 5.5 + (i % 3) * 1.6, -8 - (i % 2) * 3);
      decor.add(orb);
      anim.floaters.push({ mesh: orb, baseY: orb.position.y, phase: i * 0.9 });
    }
  }

  return {
    group: decor,
    update(dt, elapsed) {
      if (anim.clouds?.userData?.update) anim.clouds.userData.update(dt, elapsed);
      for (const wm of anim.waterMats) updateWaterMaterial(wm, elapsed);
      if (anim.scrollTex) {
        anim.scrollTex.offset.x += dt * anim.scrollSpeedX;
        anim.scrollTex.offset.y += dt * anim.scrollSpeedY;
      }
      for (const sp of anim.spectators) {
        const jump = Math.max(0, Math.sin(elapsed * 6.5 + sp.phase)) * 0.24;
        sp.mesh.position.y = sp.baseY + jump;
        sp.armL.position.y = 0.72 + Math.sin(elapsed * 10 + sp.phase) * 0.14;
        sp.armR.position.y = 0.72 + Math.cos(elapsed * 10 + sp.phase) * 0.14;
      }
      for (const fl of anim.flags) {
        fl.mesh.rotation.y = Math.sin(elapsed * 5.5 + fl.phase) * 0.28;
      }
      for (let i = 0; i < anim.flames.length; i++) {
        const fm = anim.flames[i];
        const sc = 0.85 + Math.sin(elapsed * 15 + i * 1.7) * 0.2;
        fm.flame.scale.set(1, sc, 1);
      }
      for (const fo of anim.floaters) {
        fo.mesh.position.y = fo.baseY + Math.sin(elapsed * 2.4 + fo.phase) * 0.35;
        fo.mesh.rotation.y += dt * 1.2;
      }
      for (const bm of anim.beams) {
        bm.mesh.rotation.z = Math.sin(elapsed * 1.3 + bm.phase) * 0.26;
      }
      for (const g of anim.gulls) {
        const u = g.userData;
        u.a += dt * 0.35;
        g.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(elapsed * 1.4 + u.a) * 0.4, Math.sin(u.a) * u.r);
        g.rotation.y = -u.a;
        const flap = Math.sin(elapsed * 7 + u.a * 3) * 0.36;
        u.wL.rotation.y = flap;
        u.wR.rotation.y = -flap;
      }
    },
  };
}
