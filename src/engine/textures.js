import * as THREE from "three";

const _texCache = new Map();

function makeCanvas(size = 256) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  return { c, ctx: c.getContext("2d") };
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  return tex;
}

function buildGrass() {
  const { c, ctx } = makeCanvas(256);
  ctx.fillStyle = "#22a854";
  ctx.fillRect(0, 0, 256, 256);
  // Měkké skvrny trávy
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 4 + Math.random() * 14;
    ctx.fillStyle = i % 3 === 0 ? "rgba(74, 222, 128, 0.25)" : i % 3 === 1 ? "rgba(21, 128, 61, 0.25)" : "rgba(134, 239, 172, 0.16)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Stebla trávy
  ctx.lineWidth = 2;
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.strokeStyle = i % 2 === 0 ? "rgba(134,239,172,0.4)" : "rgba(20,83,45,0.35)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 6, y - 5 - Math.random() * 7);
    ctx.stroke();
  }
  // Drobné květinky
  for (let i = 0; i < 24; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = i % 3 === 0 ? "#fef08a" : i % 3 === 1 ? "#f8fafc" : "#fb7185";
    ctx.beginPath();
    ctx.arc(x, y, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, 4, 4);
}

function buildSand() {
  const { c, ctx } = makeCanvas(256);
  ctx.fillStyle = "#f2cf7e";
  ctx.fillRect(0, 0, 256, 256);
  // Jemné vlnky písku
  for (let y = 0; y < 256; y += 16) {
    ctx.strokeStyle = "rgba(217, 160, 68, 0.35)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const wy = y + Math.sin((x / 256) * Math.PI * 2 + y * 0.1) * 4;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  // Zrníčka
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,251,235,0.45)" : "rgba(180,120,40,0.28)";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2.2, 2.2);
  }
  return finalizeTexture(c, 4, 4);
}

function buildStone() {
  const { c, ctx } = makeCanvas(256);
  ctx.fillStyle = "#475569";
  ctx.fillRect(0, 0, 256, 256);
  const rows = 4;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + offset;
      const y = r * rh;
      const shade = 78 + ((r * 17 + col * 31 + 100) % 28);
      ctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 22})`;
      ctx.fillRect(x + 3, y + 3, 58, rh - 6);
      // Světlý horní bevel
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(x + 3, y + 3, 58, 6);
      // Tmavý spodní bevel
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(x + 3, y + rh - 8, 58, 5);
    }
  }
  // Jemné praskliny a zrno
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.12)";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  return finalizeTexture(c, 3, 3);
}

function drawWrapped(ctx, size, fn) {
  for (const ox of [-size, 0, size]) {
    for (const oy of [-size, 0, size]) {
      fn(ox, oy);
    }
  }
}

function buildLava(repeat = 5) {
  const { c, ctx } = makeCanvas(256);
  ctx.fillStyle = "#b91c1c";
  ctx.fillRect(0, 0, 256, 256);
  // Bezešvé žhavé oranžovo-žluté žíly (wrap přes okraje)
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 14 + Math.random() * 28;
    drawWrapped(ctx, 256, (ox, oy) => {
      const grad = ctx.createRadialGradient(x + ox, y + oy, 1, x + ox, y + oy, r);
      grad.addColorStop(0, "rgba(254, 240, 138, 0.92)");
      grad.addColorStop(0.45, "rgba(249, 115, 22, 0.78)");
      grad.addColorStop(1, "rgba(153, 27, 27, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  // Bezešvá tmavá čedičová kůra
  ctx.fillStyle = "rgba(28, 25, 23, 0.5)";
  for (let i = 0; i < 22; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const rx = 10 + Math.random() * 20;
    const ry = 6 + Math.random() * 14;
    const ang = Math.random() * Math.PI;
    drawWrapped(ctx, 256, (ox, oy) => {
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, rx, ry, ang, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  return finalizeTexture(c, repeat, repeat);
}

function buildWater() {
  const { c, ctx } = makeCanvas(256);
  ctx.fillStyle = "#0369a1";
  ctx.fillRect(0, 0, 256, 256);
  // Tyrkysové kaustické buňky
  for (let i = 0; i < 85; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const rx = 14 + Math.random() * 26;
    const ry = 8 + Math.random() * 16;
    ctx.strokeStyle = i % 2 === 0 ? "rgba(125, 211, 252, 0.28)" : "rgba(56, 189, 248, 0.22)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, Math.random() * 0.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Odlesky
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = "rgba(224, 242, 254, 0.2)";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 12 + Math.random() * 16, 2.5);
  }
  return finalizeTexture(c, 8, 8);
}

function buildWood() {
  const { c, ctx } = makeCanvas(256);
  ctx.fillStyle = "#7c4a21";
  ctx.fillRect(0, 0, 256, 256);
  const planks = 6;
  const ph = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * ph;
    ctx.fillStyle = i % 2 === 0 ? "#925828" : "#804920";
    ctx.fillRect(0, y + 2, 256, ph - 4);
    // Letokruhy
    ctx.strokeStyle = "rgba(54, 28, 10, 0.28)";
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      const gy = y + 6 + k * (ph / 5.5);
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(85, gy + (Math.random() - 0.5) * 6, 170, gy + (Math.random() - 0.5) * 6, 256, gy);
      ctx.stroke();
    }
    // Hřebíky
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.arc(16, y + ph * 0.5, 3, 0, Math.PI * 2);
    ctx.arc(240, y + ph * 0.5, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, 2, 2);
}

function buildIce() {
  const { c, ctx } = makeCanvas(256);
  ctx.fillStyle = "#b8ecfc";
  ctx.fillRect(0, 0, 256, 256);

  // Čisté geometrické ledové fazety (bez překrývajících se kruhů!)
  const facets = [
    [[0, 0], [118, 0], [88, 92], [0, 74]],
    [[118, 0], [256, 0], [218, 108], [88, 92]],
    [[0, 74], [88, 92], [112, 198], [0, 184]],
    [[88, 92], [218, 108], [186, 212], [112, 198]],
    [[218, 108], [256, 108], [256, 256], [186, 212]],
    [[0, 184], [112, 198], [94, 256], [0, 256]],
    [[112, 198], [186, 212], [256, 256], [94, 256]],
  ];
  const shades = [
    "rgba(224, 242, 254, 0.55)",
    "rgba(125, 211, 252, 0.34)",
    "rgba(186, 230, 253, 0.48)",
    "rgba(56, 189, 248, 0.18)",
  ];
  facets.forEach((poly, idx) => {
    ctx.fillStyle = shades[idx % shades.length];
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
    ctx.closePath();
    ctx.fill();
  });

  // Ostré krystalické praskliny
  ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
  ctx.lineWidth = 2.2;
  for (const poly of facets) {
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
    ctx.closePath();
    ctx.stroke();
  }

  // Jemný jinovatkový třpyt
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.65)" : "rgba(186,230,253,0.45)";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2.5, 2.5);
  }
  return finalizeTexture(c, 2, 2);
}

function buildCyberMetal() {
  const { c, ctx } = makeCanvas(256);
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const alt = ((x / step) + (y / step)) % 2 === 0;
      ctx.fillStyle = alt ? "#263449" : "#1f2c3f";
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 3, y + 3, step - 6, step - 6);
      // Drobné nýty
      ctx.fillStyle = "rgba(148, 163, 184, 0.45)";
      for (const [rx, ry] of [[8, 8], [step - 8, 8], [8, step - 8], [step - 8, step - 8]]) {
        ctx.beginPath();
        ctx.arc(x + rx, y + ry, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Jemné broušené linky
  ctx.fillStyle = "rgba(255,255,255,0.03)";
  for (let i = 0; i < 64; i++) ctx.fillRect(0, i * 4, 256, 1);
  return finalizeTexture(c, 3, 3);
}

function buildArenaStone() {
  const { c, ctx } = makeCanvas(256);
  ctx.fillStyle = "#a39175";
  ctx.fillRect(0, 0, 256, 256);
  const rows = 4;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + off;
      const y = r * rh;
      const v = 182 + ((r * 13 + col * 23 + 100) % 24);
      ctx.fillStyle = `rgb(${v + 12}, ${v - 2}, ${v - 28})`;
      ctx.fillRect(x + 3, y + 3, 58, rh - 6);
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fillRect(x + 3, y + 3, 58, 5);
      ctx.fillStyle = "rgba(68,51,30,0.18)";
      ctx.fillRect(x + 3, y + rh - 8, 58, 5);
    }
  }
  return finalizeTexture(c, 3, 3);
}

function buildCavernFloor() {
  const { c, ctx } = makeCanvas(256);
  ctx.fillStyle = "#243045";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 200; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(71, 85, 105, 0.25)" : "rgba(15, 23, 42, 0.25)";
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 256, 5 + Math.random() * 12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 60);
    ctx.stroke();
  }
  return finalizeTexture(c, 3, 3);
}

function buildArenaGrid() {
  const { c, ctx } = makeCanvas(128);
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(4, 4, 120, 120);
  ctx.strokeStyle = "rgba(15, 23, 42, 0.14)";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);
  return finalizeTexture(c, 1, 1);
}

function buildDesert() {
  const { c, ctx } = makeCanvas(256);
  ctx.fillStyle = "#e08e36";
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 14) {
    ctx.strokeStyle = y % 28 === 0 ? "rgba(253, 224, 71, 0.25)" : "rgba(154, 52, 18, 0.28)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const wy = y + Math.sin((x / 256) * Math.PI * 4 + y * 0.12) * 3.5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 350; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(254, 243, 199, 0.35)" : "rgba(124, 45, 18, 0.25)";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2.4, 2.4);
  }
  return finalizeTexture(c, 4, 4);
}

function buildDisco() {
  const { c, ctx } = makeCanvas(128);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "rgba(0,0,0,0.22)";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 120);
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 68);
  g.addColorStop(0, "rgba(255,255,255,0.4)");
  g.addColorStop(1, "rgba(0,0,0,0.18)");
  ctx.fillStyle = g;
  ctx.fillRect(8, 8, 112, 112);
  return finalizeTexture(c, 1, 1);
}

const BUILDERS = {
  grass: buildGrass,
  sand: buildSand,
  stone: buildStone,
  lava: () => buildLava(5),
  lava_sea: () => buildLava(16),
  water: buildWater,
  wood: buildWood,
  ice: buildIce,
  desert: buildDesert,
  disco: buildDisco,
  cyber_metal: buildCyberMetal,
  arena_stone: buildArenaStone,
  cavern_floor: buildCavernFloor,
  arena_grid: buildArenaGrid,
};

export function getTexture(kind) {
  if (!_texCache.has(kind)) {
    const fn = BUILDERS[kind] || buildStone;
    _texCache.set(kind, fn());
  }
  return _texCache.get(kind);
}

const _emblemCache = new Map();

function drawKeyIcon(ctx, col) {
  ctx.fillStyle = col;
  ctx.strokeStyle = "#451a03";
  ctx.lineWidth = 8;
  // Ring
  ctx.beginPath();
  ctx.arc(92, 128, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = "#fef9c3";
  ctx.beginPath();
  ctx.arc(92, 128, 15, 0, Math.PI * 2);
  ctx.fill();
  // Shaft + teeth
  ctx.fillStyle = col;
  ctx.fillRect(122, 116, 74, 24);
  ctx.fillRect(160, 138, 14, 28);
  ctx.fillRect(182, 138, 14, 22);
  ctx.strokeRect(122, 116, 74, 24);
}

function drawSkullIcon(ctx, boneColor = "#f8fafc", darkColor = "#0f172a") {
  ctx.fillStyle = boneColor;
  ctx.strokeStyle = darkColor;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(128, 112, 50, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(98, 140, 60, 34);
  ctx.strokeRect(98, 140, 60, 34);
  ctx.fillStyle = darkColor;
  ctx.beginPath();
  ctx.arc(108, 114, 13, 0, Math.PI * 2);
  ctx.arc(148, 114, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(114, 152, 8, 18);
  ctx.fillRect(134, 152, 8, 18);
}

export function getTileEmblemTexture(type) {
  if (_emblemCache.has(type)) return _emblemCache.get(type);
  const { c, ctx } = makeCanvas(256);
  const cx = 128, cy = 128;

  // Jemný kovový vnitřní kroužek medailonu
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.stroke();

  switch (type) {
    case "start": {
      ctx.fillStyle = "#0284c7";
      ctx.fillRect(88, 62, 14, 132);
      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.moveTo(102, 66);
      ctx.lineTo(188, 98);
      ctx.lineTo(102, 130);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "keys": {
      drawKeyIcon(ctx, "#f59e0b");
      break;
    }
    case "bonus": {
      // Zářící diamant
      ctx.fillStyle = "#fef08a";
      ctx.strokeStyle = "#92400e";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(128, 56);
      ctx.lineTo(192, 110);
      ctx.lineTo(128, 198);
      ctx.lineTo(64, 110);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.moveTo(128, 72);
      ctx.lineTo(172, 112);
      ctx.lineTo(128, 178);
      ctx.lineTo(84, 112);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "heal": {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#14532d";
      ctx.lineWidth = 8;
      ctx.fillRect(102, 64, 52, 128);
      ctx.fillRect(64, 102, 128, 52);
      ctx.strokeRect(102, 64, 52, 128);
      ctx.strokeRect(64, 102, 128, 52);
      ctx.fillStyle = "#16a34a";
      ctx.fillRect(108, 70, 40, 116);
      ctx.fillRect(70, 108, 116, 40);
      break;
    }
    case "pain": {
      // X kosti + červená lebka
      ctx.strokeStyle = "#fef2f2";
      ctx.lineWidth = 18;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(74, 182); ctx.lineTo(182, 74);
      ctx.moveTo(74, 74); ctx.lineTo(182, 182);
      ctx.stroke();
      drawSkullIcon(ctx, "#fef2f2", "#450a0a");
      break;
    }
    case "reaper": {
      drawSkullIcon(ctx, "#e9d5ff", "#1e1b4b");
      // Purpurová kosa
      ctx.strokeStyle = "#c084fc";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(64, 186); ctx.lineTo(186, 68);
      ctx.stroke();
      break;
    }
    case "graveyard": {
      // Zelená strašidelná mlha u základny
      const mist = ctx.createRadialGradient(128, 178, 8, 128, 178, 76);
      mist.addColorStop(0, "rgba(74, 222, 128, 0.85)");
      mist.addColorStop(0.55, "rgba(34, 197, 94, 0.35)");
      mist.addColorStop(1, "rgba(34, 197, 94, 0)");
      ctx.fillStyle = mist;
      ctx.beginPath();
      ctx.arc(128, 178, 76, 0, Math.PI * 2);
      ctx.fill();
      // Kamenný náhrobek
      ctx.fillStyle = "#94a3b8";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(82, 184);
      ctx.lineTo(82, 108);
      ctx.arc(128, 108, 46, Math.PI, 0, false);
      ctx.lineTo(174, 184);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Vnitřní světlo a rytý kříž
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(92, 114, 72, 60);
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(128, 88); ctx.lineTo(128, 152);
      ctx.moveTo(106, 112); ctx.lineTo(150, 112);
      ctx.stroke();
      // Základna
      ctx.fillStyle = "#334155";
      ctx.fillRect(68, 178, 120, 18);
      ctx.strokeStyle = "#4ade80";
      ctx.lineWidth = 4;
      ctx.strokeRect(68, 178, 120, 18);
      break;
    }
    case "item": {
      ctx.fillStyle = "#fde047";
      ctx.strokeStyle = "#4c1d95";
      ctx.lineWidth = 8;
      ctx.fillRect(72, 92, 112, 96);
      ctx.strokeRect(72, 92, 112, 96);
      ctx.fillStyle = "#f43f5e";
      ctx.fillRect(116, 92, 24, 96);
      ctx.fillRect(72, 128, 112, 22);
      // Mašle
      ctx.beginPath();
      ctx.arc(108, 78, 18, 0, Math.PI * 2);
      ctx.arc(148, 78, 18, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "duel": {
      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 16;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(76, 178); ctx.lineTo(180, 74);
      ctx.moveTo(180, 178); ctx.lineTo(76, 74);
      ctx.stroke();
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(76, 178); ctx.lineTo(180, 74);
      ctx.moveTo(180, 178); ctx.lineTo(76, 74);
      ctx.stroke();
      break;
    }
    case "cannon": {
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(108, 148, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(108, 148);
      ctx.rotate(-0.65);
      ctx.fillRect(0, -22, 86, 44);
      ctx.restore();
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(182, 92, 18, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "chaos": {
      ctx.fillStyle = "#451a03";
      ctx.beginPath();
      ctx.moveTo(56, 190); ctx.lineTo(106, 98); ctx.lineTo(150, 98); ctx.lineTo(200, 190);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.arc(128, 84, 24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default: {
      // branch compass arrows
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(128, 56); ctx.lineTo(186, 128); ctx.lineTo(148, 128); ctx.lineTo(148, 194);
      ctx.lineTo(108, 194); ctx.lineTo(108, 128); ctx.lineTo(70, 128);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  _emblemCache.set(type, tex);
  return tex;
}

const SKY_THEMES = {
  tropical: { top: "#0369a1", mid: "#38bdf8", bot: "#fef3c7", orb: "#fef08a", orbY: 96, stars: false },
  volcano: { top: "#1c0a0a", mid: "#7f1d1d", bot: "#f97316", orb: "#fdba74", orbY: 140, stars: false },
  sunset: { top: "#312e81", mid: "#be185d", bot: "#fb923c", orb: "#fde047", orbY: 148, stars: true },
  arctic: { top: "#0c4a6e", mid: "#7dd3fc", bot: "#f0f9ff", orb: "#ffffff", orbY: 92, stars: false },
  night: { top: "#020617", mid: "#1e1b4b", bot: "#312e81", orb: "#e2e8f0", orbY: 82, stars: true },
  temple: { top: "#064e3b", mid: "#0f766e", bot: "#fde68a", orb: "#fef08a", orbY: 112, stars: false },
};

export function createSkyDome(theme = "tropical") {
  const t = SKY_THEMES[theme] || SKY_THEMES.tropical;
  const { c, ctx } = makeCanvas(512);
  c.height = 256;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, t.top);
  grad.addColorStop(0.52, t.mid);
  grad.addColorStop(1, t.bot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (t.stars) {
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    for (let i = 0; i < 85; i++) {
      const r = 0.7 + Math.random() * 1.4;
      ctx.beginPath();
      ctx.arc(Math.random() * 512, Math.random() * 110, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Zářící slunce / měsíc
  const orbGrad = ctx.createRadialGradient(256, t.orbY, 6, 256, t.orbY, 52);
  orbGrad.addColorStop(0, t.orb);
  orbGrad.addColorStop(0.35, "rgba(255,255,255,0.45)");
  orbGrad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = orbGrad;
  ctx.beginPath();
  ctx.arc(256, t.orbY, 52, 0, Math.PI * 2);
  ctx.fill();

  // Vzdálená silueta hor a ostrovů na horizontu (aby obzor nepůsobil prázdně)
  const silColor =
    theme === "arctic" ? "rgba(186, 230, 253, 0.55)" :
    theme === "volcano" ? "rgba(28, 10, 10, 0.65)" :
    theme === "night" ? "rgba(15, 23, 42, 0.72)" :
    theme === "temple" ? "rgba(6, 78, 59, 0.55)" :
    "rgba(30, 41, 59, 0.34)";
  ctx.fillStyle = silColor;
  ctx.beginPath();
  ctx.moveTo(0, 256);
  for (let x = 0; x <= 512; x += 16) {
    const a = (x / 512) * Math.PI * 2;
    const h = 152 + Math.sin(a * 3) * 14 + Math.cos(a * 7) * 9 + Math.sin(a * 11) * 5;
    ctx.lineTo(x, h);
  }
  ctx.lineTo(512, 256);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(125, 18, 12),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  return mesh;
}

export function createCloudCluster(count = 10, radius = 38, yMin = 15, yMax = 24) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.95, metalness: 0 });
  const clouds = [];

  for (let i = 0; i < count; i++) {
    const cg = new THREE.Group();
    const puffs = 3 + (i % 3);
    for (let k = 0; k < puffs; k++) {
      const r = 1.4 + Math.random() * 1.3;
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat);
      puff.position.set((k - puffs / 2) * 1.8, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.9);
      puff.scale.set(1.25, 0.72, 0.95);
      cg.add(puff);
    }
    const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const dist = radius * (0.72 + Math.random() * 0.5);
    cg.position.set(Math.cos(ang) * dist, yMin + Math.random() * (yMax - yMin), Math.sin(ang) * dist);
    cg.userData = { angle: ang, dist, speed: 0.015 + Math.random() * 0.025, baseY: cg.position.y, phase: Math.random() * Math.PI * 2 };
    group.add(cg);
    clouds.push(cg);
  }

  group.userData.update = (dt, elapsed) => {
    for (const cg of clouds) {
      cg.userData.angle += dt * cg.userData.speed;
      cg.position.x = Math.cos(cg.userData.angle) * cg.userData.dist;
      cg.position.z = Math.sin(cg.userData.angle) * cg.userData.dist;
      cg.position.y = cg.userData.baseY + Math.sin(elapsed * 0.4 + cg.userData.phase) * 0.45;
    }
  };
  return group;
}
