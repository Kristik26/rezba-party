import * as THREE from "three";

/**
 * 3D stylizovaný model bosse Bejr-Trolla podle videa (Aleš Bejr):
 * - Vysoký, nabušený kulturista (~1.42× oproti běžným postavičkám)
 * - Holá hlava, tmavé sportovní sluneční brýle, naštvané obočí a řvoucí úsměv
 * - Bez trička (vyrýsovaný hrudník, břišáky, široká ramena), černé bezprsté rukavice
 * - Modré džíny, kožený pásek, těžké pracovní boty
 * - Žlutá palice / sečka v pravé ruce + rudá bossovská aura pod nohama
 */
export function createBejrMesh() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdfa37c, roughness: 0.62 });
  const stubbleMat = new THREE.MeshStandardMaterial({ color: 0xc68a66, roughness: 0.72 });
  const muscleShadeMat = new THREE.MeshStandardMaterial({ color: 0xd1926a, roughness: 0.66 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: 0x3b6ea5, roughness: 0.78 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.6 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.75, roughness: 0.28 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.75 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.68 });
  const glassFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.4 });
  const glassLensMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.14, metalness: 0.78 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85 });
  const mouthMat = new THREE.MeshBasicMaterial({ color: 0x7f1d1d });
  const teethMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.34 });

  // Kontaktní stín a zářící rudý boss prstenec pod nohama
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.05, 22),
    new THREE.MeshBasicMaterial({ color: 0x090d16, transparent: true, opacity: 0.38, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  const bossRing = new THREE.Mesh(
    new THREE.RingGeometry(1.08, 1.38, 28),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false })
  );
  bossRing.rotation.x = -Math.PI / 2;
  bossRing.position.y = 0.05;
  root.add(bossRing);

  // ===== Nohy (modré džíny + pracovní boty) =====
  const makeLeg = (side) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.28, 0.92, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.88, 0.44), jeansMat);
    thigh.position.y = -0.36;
    thigh.castShadow = true;
    leg.add(thigh);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.62), bootMat);
    boot.position.set(0, -0.78, 0.09);
    boot.castShadow = true;
    leg.add(boot);

    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.48), jeansMat);
    cuff.position.set(0, -0.64, 0);
    leg.add(cuff);
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  bodyGroup.add(legL, legR);

  // ===== Pánev a kožený opasek =====
  const hips = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.34, 0.56), jeansMat);
  hips.position.y = 1.04;
  hips.castShadow = true;
  bodyGroup.add(hips);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.14, 0.6), beltMat);
  belt.position.y = 1.2;
  bodyGroup.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.08), buckleMat);
  buckle.position.set(0, 1.2, 0.31);
  bodyGroup.add(buckle);

  // ===== Vyrýsovaný trup bez trička =====
  const torso = new THREE.Group();
  torso.position.y = 1.26;
  bodyGroup.add(torso);

  const waist = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.54, 0.52), skinMat);
  waist.position.y = 0.28;
  waist.castShadow = true;
  torso.add(waist);

  // 6-pack břišáky
  for (let row = 0; row < 3; row++) {
    for (const sx of [-1, 1]) {
      const ab = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.1), muscleShadeMat);
      ab.position.set(sx * 0.13, 0.14 + row * 0.16, 0.24);
      torso.add(ab);
    }
  }

  // Široký hrudník (lichoběžníkové svalnaté torzo)
  const chest = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.56, 0.66), skinMat);
  chest.position.y = 0.72;
  chest.castShadow = true;
  torso.add(chest);

  // Prsní svaly (pecs)
  for (const sx of [-1, 1]) {
    const pec = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.3, 0.18), muscleShadeMat);
    pec.position.set(sx * 0.29, 0.75, 0.29);
    torso.add(pec);
  }

  // Trapézy a silný krk
  const trap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.48), muscleShadeMat);
  trap.position.y = 1.04;
  torso.add(trap);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.24, 10), skinMat);
  neck.position.y = 1.18;
  torso.add(neck);

  // ===== Holá hlava + sluneční brýle + řev =====
  const head = new THREE.Group();
  head.position.set(0, 1.48, 0.04);
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 14), skinMat);
  skull.scale.set(0.96, 1.08, 0.98);
  skull.castShadow = true;
  head.add(skull);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.48), stubbleMat);
  jaw.position.set(0, -0.18, 0.1);
  head.add(jaw);

  // Uši
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), skinMat);
    ear.position.set(sx * 0.37, 0.02, 0.0);
    head.add(ear);
  }

  // Tmavé sportovní brýle (charakteristické z videa!)
  const browBar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.14), glassFrameMat);
  browBar.position.set(0, 0.14, 0.33);
  head.add(browBar);
  for (const sx of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.17, 0.11), glassLensMat);
    lens.position.set(sx * 0.17, 0.07, 0.35);
    head.add(lens);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.36), glassFrameMat);
    arm.position.set(sx * 0.35, 0.1, 0.16);
    head.add(arm);
  }

  // Naštvané obočí nad brýlemi
  for (const sx of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.08), browMat);
    brow.position.set(sx * 0.17, 0.22, 0.36);
    brow.rotation.z = sx * -0.26;
    head.add(brow);
  }

  // Řvoucí ústa + zuby
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), mouthMat);
  mouth.position.set(0, -0.17, 0.34);
  head.add(mouth);
  const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.085), teethMat);
  teeth.position.set(0, -0.12, 0.345);
  head.add(teeth);

  // ===== Svalnaté paže + černé rukavice =====
  const makeArm = (side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.84, 0.88, 0);

    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.29, 10, 10), skinMat);
    delt.castShadow = true;
    arm.add(delt);

    const bicep = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.34, 6, 10), skinMat);
    bicep.position.set(side * 0.06, -0.32, 0.04);
    bicep.castShadow = true;
    arm.add(bicep);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.32, 6, 10), skinMat);
    forearm.position.set(side * 0.08, -0.7, 0.16);
    forearm.rotation.x = -0.35;
    forearm.castShadow = true;
    arm.add(forearm);

    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.28), gloveMat);
    glove.position.set(side * 0.08, -0.94, 0.28);
    glove.castShadow = true;
    arm.add(glove);

    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  torso.add(armL, armR);

  // ===== Žlutá palice / sečka v pravé ruce =====
  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(0.08, -0.94, 0.3);
  armR.add(hammerPivot);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 2.05, 8), handleMat);
  shaft.position.set(0, 0.56, 0.28);
  shaft.rotation.x = Math.PI * 0.38;
  shaft.castShadow = true;
  hammerPivot.add(shaft);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.48, 8), gripMat);
  grip.position.set(0, -0.05, 0.04);
  grip.rotation.x = Math.PI * 0.38;
  hammerPivot.add(grip);

  const headBlock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.86), steelMat);
  headBlock.position.set(0, 1.0, 1.16);
  headBlock.rotation.x = Math.PI * 0.38;
  headBlock.castShadow = true;
  hammerPivot.add(headBlock);

  const yellowBand = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.14), handleMat);
  yellowBand.position.set(0, 1.0, 1.16);
  yellowBand.rotation.x = Math.PI * 0.38;
  hammerPivot.add(yellowBand);

  // Měřítko celého bosse (~1.42× oproti běžným postavičkám)
  bodyGroup.scale.setScalar(1.06);

  root.userData = {
    bodyGroup,
    torso,
    head,
    armL,
    armR,
    legL,
    legR,
    hammerPivot,
    bossRing,
    shadow,
  };
  return root;
}

export function animateBejrMesh(mesh, dt, elapsed, { mode = "idle", speed = 0, attackProgress = 0 } = {}) {
  if (!mesh?.userData) return;
  const { bodyGroup, torso, head, armL, armR, legL, legR, hammerPivot, bossRing } = mesh.userData;

  if (bossRing) {
    const pulse = 1 + Math.sin(elapsed * 4.2) * 0.06;
    bossRing.scale.setScalar(pulse);
    bossRing.material.opacity = mode === "attack" ? 0.96 : (0.62 + Math.sin(elapsed * 3.8) * 0.18);
  }

  if (mode === "attack") {
    const p = Math.max(0, Math.min(1, attackProgress));
    let armRot = -0.3;
    let torsoRot = 0;
    let bodyY = 0;
    if (p < 0.42) {
      // Nápřah palicí vysoko nad hlavu
      const k = p / 0.42;
      const ease = 1 - (1 - k) * (1 - k);
      armRot = THREE.MathUtils.lerp(-0.3, -2.55, ease);
      torsoRot = THREE.MathUtils.lerp(0, -0.26, ease);
      bodyY = ease * 0.22;
      armL.rotation.x = THREE.MathUtils.lerp(0, -1.65, ease);
    } else if (p < 0.62) {
      // Výbušný úder dolů!
      const k = (p - 0.42) / 0.2;
      const ease = k * k;
      armRot = THREE.MathUtils.lerp(-2.55, 0.72, ease);
      torsoRot = THREE.MathUtils.lerp(-0.26, 0.42, ease);
      bodyY = THREE.MathUtils.lerp(0.22, -0.08, ease);
      armL.rotation.x = THREE.MathUtils.lerp(-1.65, 0.45, ease);
    } else {
      // Dokončení švihu a návrat do postoje
      const k = (p - 0.62) / 0.38;
      const ease = 1 - Math.pow(1 - k, 2);
      armRot = THREE.MathUtils.lerp(0.72, -0.2, ease);
      torsoRot = THREE.MathUtils.lerp(0.42, 0, ease);
      bodyY = THREE.MathUtils.lerp(-0.08, 0, ease);
      armL.rotation.x = THREE.MathUtils.lerp(0.45, 0, ease);
    }
    armR.rotation.x = armRot;
    hammerPivot.rotation.x = 0.25;
    torso.rotation.x = torsoRot;
    bodyGroup.position.y = bodyY;
    legL.rotation.x = 0.22;
    legR.rotation.x = -0.22;
    head.rotation.x = -torsoRot * 0.6;
    return;
  }

  if (mode === "run") {
    const freq = Math.max(6.0, 5.0 + speed * 0.45);
    const s = Math.sin(elapsed * freq);
    const c = Math.cos(elapsed * freq);
    legL.rotation.x = s * 0.78;
    legR.rotation.x = -s * 0.78;
    armL.rotation.x = -s * 0.68;
    armR.rotation.x = -0.95 + c * 0.35; // palice zvednutá připravená k úderu
    hammerPivot.rotation.x = 0.15;
    torso.rotation.x = 0.2;
    torso.rotation.y = s * 0.12;
    head.rotation.x = -0.14;
    bodyGroup.position.y = Math.abs(s) * 0.19;
    return;
  }

  // Idle: těžké dýchání, lehké houpání ramen a poklepávání palicí
  const breath = Math.sin(elapsed * 2.4);
  torso.scale.set(1 + breath * 0.025, 1 + breath * 0.02, 1 + breath * 0.03);
  torso.rotation.x = 0;
  torso.rotation.y = Math.sin(elapsed * 1.1) * 0.07;
  head.rotation.x = Math.sin(elapsed * 1.7) * 0.05;
  head.rotation.y = Math.sin(elapsed * 0.9) * 0.16;
  armL.rotation.x = -0.06 + breath * 0.06;
  armR.rotation.x = -0.35 + Math.sin(elapsed * 1.9) * 0.08;
  hammerPivot.rotation.x = 0.08 + Math.sin(elapsed * 1.9) * 0.05;
  legL.rotation.x = 0;
  legR.rotation.x = 0;
  bodyGroup.position.y = Math.max(0, breath * 0.04);
}
