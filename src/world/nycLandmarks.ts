import * as THREE from 'three';

export interface LandmarkSharedAssets {
  glassTex: THREE.CanvasTexture;
  artDecoTex: THREE.CanvasTexture;
  brickTex: THREE.CanvasTexture;
  modernTex: THREE.CanvasTexture;
  plazaTex: THREE.CanvasTexture;
  roseWindowTex: THREE.CanvasTexture;
  billboards: THREE.CanvasTexture[];
  beacons: THREE.Mesh[];
}

function addCatenaryCable(
  group: THREE.Group,
  points: THREE.Vector3[],
  radius: number,
  material: THREE.Material
): void {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, 24, radius, 6, false);
  group.add(new THREE.Mesh(geo, material));
}

function setShadowRecursive(obj: THREE.Object3D, cast = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = true;
    }
  });
}

export function makeEmpireState(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ map: a.artDecoTex, color: 0xe6ddd0, roughness: 0.58 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xd6cab9, roughness: 0.5, metalness: 0.15 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.78, roughness: 0.22 });
  const crownGlow = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xff9f1c,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });

  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(28, 0.25, 25),
    new THREE.MeshStandardMaterial({ map: a.plazaTex, roughness: 0.85 })
  );
  plaza.position.y = 0.12;
  const podium = new THREE.Mesh(new THREE.BoxGeometry(24, 14, 21), stone);
  podium.position.y = 7;
  const setback1 = new THREE.Mesh(new THREE.BoxGeometry(19, 12, 16), stone);
  setback1.position.y = 20;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(14.5, 42, 12.5), stone);
  shaft.position.y = 47;
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 34, 8), trim);
  wingL.position.set(-7.6, 40, 0);
  const wingR = wingL.clone();
  wingR.position.x = 7.6;
  const obsDeck = new THREE.Mesh(new THREE.BoxGeometry(11.6, 5, 10.2), trim);
  obsDeck.position.y = 70.5;
  const upper = new THREE.Mesh(new THREE.BoxGeometry(9.2, 14, 8.2), stone);
  upper.position.y = 80;
  const lightBand = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.2, 7.2), crownGlow);
  lightBand.position.y = 88.1;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 3.8, 15, 12), steel);
  mast.position.y = 96.5;
  const mastRing1 = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.28, 6, 16), crownGlow);
  mastRing1.rotation.x = Math.PI / 2;
  mastRing1.position.y = 94.5;
  const mastRing2 = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.22, 6, 16), steel);
  mastRing2.rotation.x = Math.PI / 2;
  mastRing2.position.y = 100.2;
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.9, 20, 8), steel);
  antenna.position.y = 114;
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xff3b30 })
  );
  beacon.position.y = 124.5;
  a.beacons.push(beacon);

  g.add(plaza, podium, setback1, shaft, wingL, wingR, obsDeck, upper, lightBand, mast, mastRing1, mastRing2, antenna, beacon);
  setShadowRecursive(g, true);
  beacon.castShadow = false;
  return g;
}

export function makeChrysler(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ map: a.artDecoTex, color: 0xded8cf, roughness: 0.55 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.88, roughness: 0.16 });
  const darkArch = new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0xfff3b0, emissiveIntensity: 0.55 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(20, 16, 20), stone);
  base.position.y = 8;
  const setback = new THREE.Mesh(new THREE.BoxGeometry(15.5, 16, 15.5), stone);
  setback.position.y = 24;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(12.5, 36, 12.5), stone);
  shaft.position.y = 50;

  // Classic Art Deco terraced steel starburst crown arches
  const tiers = [
    { w: 12.2, h: 4.5, y: 70.2 },
    { w: 10.6, h: 4.2, y: 74.2 },
    { w: 8.8, h: 4.0, y: 78.0 },
    { w: 7.0, h: 3.8, y: 81.6 },
    { w: 5.2, h: 3.5, y: 85.0 },
    { w: 3.6, h: 3.2, y: 88.2 },
  ];
  for (const t of tiers) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(t.w * 0.44, t.w * 0.55, t.h, 4), steel);
    cap.rotation.y = Math.PI / 4;
    cap.position.y = t.y;
    g.add(cap);
    const band = new THREE.Mesh(new THREE.BoxGeometry(t.w * 0.72, 0.85, t.w * 0.72), darkArch);
    band.position.y = t.y + t.h * 0.18;
    g.add(band);
  }
  const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.9, 20, 8), steel);
  needle.position.y = 99;
  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(0.75, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff8cc })
  );
  tip.position.y = 109.2;

  g.add(base, setback, shaft, needle, tip);
  setShadowRecursive(g, true);
  return g;
}

export function makeOneWTC(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({
    map: a.glassTex,
    color: 0xaadfff,
    metalness: 0.72,
    roughness: 0.15,
  });
  const podiumMat = new THREE.MeshStandardMaterial({ color: 0x8fa6bd, metalness: 0.55, roughness: 0.3 });
  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(44, 0.24, 27),
    new THREE.MeshStandardMaterial({ map: a.plazaTex, roughness: 0.85 })
  );
  plaza.position.y = 0.12;

  // Main tower positioned on west side of plaza
  const towerOffsetX = -10;
  const base = new THREE.Mesh(new THREE.BoxGeometry(16, 17, 16), podiumMat);
  base.position.set(towerOffsetX, 8.5, 0);
  // Iconic chamfered tapering tower (avoid coplanar cap overlap)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(7.4, 10.8, 76, 8), glass);
  shaft.rotation.y = Math.PI / 8;
  shaft.position.set(towerOffsetX, 55, 0);
  const ribMat = new THREE.MeshStandardMaterial({ color: 0xc8e4fb, metalness: 0.78, roughness: 0.18 });
  const shaftAccent = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 10.3, 75.2, 4), ribMat);
  shaftAccent.rotation.y = Math.PI / 4;
  shaftAccent.position.set(towerOffsetX, 54.8, 0);
  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(6.6, 7.3, 4.2, 16),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.25 })
  );
  ring.position.set(towerOffsetX, 95, 0);
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.95, 28, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x60a5fa, emissiveIntensity: 0.65 })
  );
  spire.position.set(towerOffsetX, 111, 0);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(1.2, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  beacon.position.set(towerOffsetX, 125.5, 0);
  a.beacons.push(beacon);

  // Twin 9/11 Memorial reflecting pools next to the tower
  const borderMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x0f2e4a, roughness: 0.15, metalness: 0.65 });
  for (const pz of [-5.8, 5.8]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.9, 9.6), borderMat);
    rim.position.set(11, 0.45, pz);
    const pool = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.98, 7.8), waterMat);
    pool.position.set(11, 0.48, pz);
    g.add(rim, pool);
  }

  g.add(plaza, base, shaft, shaftAccent, ring, spire, beacon);
  setShadowRecursive(g, true);
  beacon.castShadow = false;
  return g;
}

export function makeFlatiron(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ map: a.artDecoTex, color: 0xe3d3b8, roughness: 0.68 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xcab698, roughness: 0.72 });
  const parkGreen = new THREE.MeshStandardMaterial({ color: 0x4b9342, roughness: 0.9 });

  const plaza = new THREE.Mesh(new THREE.BoxGeometry(26, 0.24, 26), parkGreen);
  plaza.position.y = 0.12;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(9.8, 10.2, 34, 3), stone);
  body.position.set(0, 17, 1.5);
  const cornice = new THREE.Mesh(new THREE.CylinderGeometry(10.7, 10.2, 2.2, 3), trim);
  cornice.position.set(0, 35, 1.5);
  const prow = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.0, 35, 10), stone);
  prow.position.set(0, 17.5, -8.3);
  const penthouse = new THREE.Mesh(new THREE.BoxGeometry(6.5, 4.2, 6.5), trim);
  penthouse.position.set(0, 38.2, 3.0);

  g.add(plaza, body, cornice, prow, penthouse);
  setShadowRecursive(g, true);
  return g;
}

export function makeTimesSquareTower(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ map: a.modernTex, color: 0x262e3d, roughness: 0.45 });
  const tower = new THREE.Mesh(new THREE.BoxGeometry(17, 46, 16), darkMat);
  tower.position.y = 23;
  const topCrown = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 11), darkMat);
  topCrown.position.y = 50;

  const billMats = a.billboards.map(
    (tex) =>
      new THREE.MeshBasicMaterial({
        map: tex,
      })
  );

  // Stacked glowing procedural LED billboards wrapping all 4 faces!
  const b1 = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), billMats[0]);
  b1.position.set(0, 14, 8.15);
  const b2 = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 9.5), billMats[1]);
  b2.position.set(0, 25.5, 8.15);
  const b3 = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 9), billMats[3]);
  b3.position.set(0, 36.5, 8.15);

  const b4 = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 10), billMats[2]);
  b4.rotation.y = Math.PI;
  b4.position.set(0, 18, -8.15);
  const b5 = new THREE.Mesh(new THREE.PlaneGeometry(15, 10), billMats[0]);
  b5.rotation.y = Math.PI / 2;
  b5.position.set(8.65, 22, 0);
  const b6 = new THREE.Mesh(new THREE.PlaneGeometry(15, 10), billMats[1]);
  b6.rotation.y = -Math.PI / 2;
  b6.position.set(-8.65, 22, 0);

  // Famous New Year's Eve Ball Drop mast!
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.55, 16, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.8 })
  );
  mast.position.y = 62;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(2.1, 14, 14),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe066, emissiveIntensity: 1.4 })
  );
  ball.position.y = 67.5;
  a.beacons.push(ball);

  g.add(tower, topCrown, b1, b2, b3, b4, b5, b6, mast, ball);
  setShadowRecursive(g, true);
  ball.castShadow = false;
  return g;
}

export function makeTktsPlaza(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(28, 0.28, 28),
    new THREE.MeshStandardMaterial({ map: a.plazaTex, roughness: 0.8 })
  );
  plaza.position.y = 0.14;

  // Iconic glowing red TKTS glass steps!
  const redStepMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    emissive: 0xbe123c,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.3,
  });
  for (let i = 0; i < 6; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(11, 1.15, 12 - i * 1.7), redStepMat);
    step.position.set(-3.5, 0.6 + i * 1.1, 2 - i * 0.85);
    g.add(step);
  }

  // Adjacent Times Square neon billboard tower
  const tower = new THREE.Mesh(
    new THREE.BoxGeometry(11, 30, 12),
    new THREE.MeshStandardMaterial({ map: a.modernTex, color: 0x202838, roughness: 0.4 })
  );
  tower.position.set(7, 15, -4);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 7),
    new THREE.MeshBasicMaterial({ map: a.billboards[3] })
  );
  screen.position.set(7, 18, 2.15);
  const screen2 = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 7),
    new THREE.MeshBasicMaterial({ map: a.billboards[2] })
  );
  screen2.rotation.y = Math.PI / 2;
  screen2.position.set(12.65, 11, -4);

  g.add(plaza, tower, screen, screen2);
  setShadowRecursive(g, true);
  return g;
}

export function makeGrandCentral(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0xded2bd, roughness: 0.68 });
  const roofGreen = new THREE.MeshStandardMaterial({ color: 0x3b8f7a, roughness: 0.52, metalness: 0.22 });
  const windowGlow = new THREE.MeshStandardMaterial({
    color: 0xffefc2,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.5,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(28, 15, 22), stone);
  body.position.y = 7.5;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(9.8, 14.2, 6.2, 4), roofGreen);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.42, 1, 1.08);
  roof.position.y = 18.1;

  // Triple grand Beaux-Arts arched windows with dark stone framing
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xbcb09b, roughness: 0.7 });
  for (const ox of [-7, 0, 7]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 9.8, 0.45), frameMat);
    frame.position.set(ox, 8.0, 11.05);
    const frameBack = frame.clone();
    frameBack.position.z = -11.05;
    const win = new THREE.Mesh(new THREE.BoxGeometry(4.2, 8.4, 0.55), windowGlow);
    win.position.set(ox, 8.0, 11.12);
    const winBack = win.clone();
    winBack.position.z = -11.12;
    g.add(frame, frameBack, win, winBack);
  }
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(29.4, 1.4, 23.4), frameMat);
  cornice.position.y = 15.1;
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(19.5, 1.2, 6.4), roofGreen);
  ridge.position.y = 21.4;
  g.add(cornice, ridge);
  // Famous Tiffany clock
  const clockRim = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3, 2.3, 0.8, 16),
    new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.5, roughness: 0.35 })
  );
  clockRim.rotation.x = Math.PI / 2;
  clockRim.position.set(0, 14.8, 11.2);
  const clockFace = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 1.75, 0.9, 16),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
  );
  clockFace.rotation.x = Math.PI / 2;
  clockFace.position.set(0, 14.8, 11.35);

  g.add(body, roof, clockRim, clockFace);
  setShadowRecursive(g, true);
  return g;
}

export function makeMetLifeTower(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ map: a.modernTex, color: 0xc2ccd6, roughness: 0.42, metalness: 0.25 });
  // Iconic chamfered octagonal slab straddling Park Avenue
  const body = new THREE.Mesh(new THREE.BoxGeometry(28, 56, 16), mat);
  body.position.y = 28;
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(6, 56, 11), mat);
  sideL.position.set(-14, 28, 0);
  const sideR = sideL.clone();
  sideR.position.x = 14;
  const top = new THREE.Mesh(new THREE.BoxGeometry(22, 4, 12), mat);
  top.position.y = 58;
  g.add(body, sideL, sideR, top);
  setShadowRecursive(g, true);
  return g;
}

export function makeRockefeller(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ map: a.artDecoTex, color: 0xd8cfc2, roughness: 0.62 });
  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(44, 0.25, 29),
    new THREE.MeshStandardMaterial({ map: a.plazaTex, roughness: 0.85 })
  );
  plaza.position.y = 0.12;

  // 30 Rock stepped Art Deco slab on west side
  const lower = new THREE.Mesh(new THREE.BoxGeometry(22, 24, 19), stone);
  lower.position.set(-9, 12, 0);
  const mid = new THREE.Mesh(new THREE.BoxGeometry(16, 26, 13), stone);
  mid.position.set(-9, 37, 0);
  const top = new THREE.Mesh(new THREE.BoxGeometry(12, 18, 9), stone);
  top.position.set(-9, 59, 0);

  // Sunken ice rink & golden Prometheus statue on east plaza!
  const rink = new THREE.Mesh(
    new THREE.BoxGeometry(15, 0.45, 11),
    new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.15, metalness: 0.35 })
  );
  rink.position.set(11, 0.28, 2);
  const gold = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.18 });
  const promBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 2.2), stone);
  promBase.position.set(11, 1.1, -5.5);
  const prom = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.42, 8, 16), gold);
  prom.position.set(11, 4.0, -5.5);

  g.add(plaza, lower, mid, top, rink, promBase, prom);
  setShadowRecursive(g, true);
  return g;
}

export function makePlazaHotel(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const cream = new THREE.MeshStandardMaterial({ map: a.artDecoTex, color: 0xf4efe6, roughness: 0.55 });
  const greenRoof = new THREE.MeshStandardMaterial({ color: 0x2f6f58, roughness: 0.55, metalness: 0.2 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(36, 22, 20), cream);
  body.position.y = 11;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(35.5, 4.8, 19.5), greenRoof);
  roof.position.y = 24.4;
  for (const tx of [-17, 17]) {
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 24, 10), cream);
    turret.position.set(tx, 12, -9);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.8, 6.2, 10), greenRoof);
    cap.position.set(tx, 27.1, -9);
    g.add(turret, cap);
  }
  const fountain = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 4.5, 1.1, 14),
    new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.2 })
  );
  fountain.position.set(0, 0.55, -13);

  g.add(body, roof, fountain);
  setShadowRecursive(g, true);
  return g;
}

export function makeColumbusCircle(): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0xe5e0d6, roughness: 0.7 });
  const green = new THREE.MeshStandardMaterial({ color: 0x3f8f45, roughness: 0.9 });
  const water = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2 });

  const island = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.2, 0.6, 20), stone);
  island.position.y = 0.3;
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.0, 0.72, 20), water);
  pool.position.y = 0.36;
  const lawn = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.84, 16), green);
  lawn.position.y = 0.42;
  const ped = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.2, 2.6), stone);
  ped.position.y = 2.6;
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, 13, 12), stone);
  col.position.y = 11.2;
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 14, 14),
    new THREE.MeshStandardMaterial({ color: 0x60a5fa, metalness: 0.65, roughness: 0.2 })
  );
  globe.position.y = 19.2;

  g.add(island, pool, lawn, ped, col, globe);
  setShadowRecursive(g, true);
  return g;
}

export function makeTheMet(): THREE.Group {
  const g = new THREE.Group();
  const marble = new THREE.MeshStandardMaterial({ color: 0xe7e0d2, roughness: 0.62 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6 });
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(30, 0.4, 34), marble);
  plaza.position.y = 0.2;
  const main = new THREE.Mesh(new THREE.BoxGeometry(22, 13, 28), marble);
  main.position.set(2, 6.5, 0);
  const top = new THREE.Mesh(new THREE.BoxGeometry(19, 2.5, 24), roof);
  top.position.set(2, 14.2, 0);
  // Corinthian colonnade along Fifth Ave face
  for (let i = -10; i <= 10; i += 4) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 11.5, 8), marble);
    col.position.set(-9.6, 5.8, i);
    g.add(col);
  }
  const stairs = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.4, 16), marble);
  stairs.position.set(-11.4, 0.7, 0);
  for (const dz of [-7, 0, 7]) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3.8, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), roof);
    dome.position.set(2, 14.2, dz);
    g.add(dome);
  }

  g.add(plaza, main, top, stairs);
  setShadowRecursive(g, true);
  return g;
}

export function makeGuggenheim(): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf8f6f0, roughness: 0.42 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.15, metalness: 0.45 });
  const annex = new THREE.Mesh(new THREE.BoxGeometry(11, 22, 10), white);
  annex.position.set(8, 11, -7);

  // Iconic stacked widening spiral bands!
  for (let i = 0; i < 4; i++) {
    const rBot = 7.2 + i * 1.4;
    const rTop = 8.4 + i * 1.4;
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 3.6, 24), white);
    tier.position.set(-2, 2.0 + i * 3.8, 2);
    g.add(tier);
  }
  const skylight = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 1.2, 18), glass);
  skylight.position.set(-2, 15.8, 2);

  g.add(annex, skylight);
  setShadowRecursive(g, true);
  return g;
}

export function makeNaturalHistory(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const rose = new THREE.MeshStandardMaterial({ map: a.brickTex, color: 0xb06e5c, roughness: 0.78 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x3f4c59, roughness: 0.65 });
  const main = new THREE.Mesh(new THREE.BoxGeometry(22, 14, 28), rose);
  main.position.set(-2, 7, 0);
  const archTop = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 10, 12), rose);
  archTop.rotation.z = Math.PI / 2;
  archTop.position.set(6, 13, 0);
  const turretL = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 18, 10), rose);
  turretL.position.set(-10, 9, -12);
  const turretR = turretL.clone();
  turretR.position.z = 12;
  const coneL = new THREE.Mesh(new THREE.ConeGeometry(2.9, 5, 10), roof);
  coneL.position.set(-10, 20.5, -12);
  const coneR = coneL.clone();
  coneR.position.z = 12;

  // Hayden Planetarium iconic glass cube & glowing sphere!
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(11, 11, 11),
    new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0.5 })
  );
  cube.position.set(9, 5.5, -8.5);
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(4.1, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x93c5fd, emissiveIntensity: 0.35 })
  );
  sphere.position.set(9, 5.5, -8.5);

  g.add(main, archTop, turretL, turretR, coneL, coneR, cube, sphere);
  setShadowRecursive(g, true);
  return g;
}

export function makeWashingtonSquareArch(): THREE.Group {
  const g = new THREE.Group();
  const park = new THREE.Mesh(
    new THREE.BoxGeometry(30, 0.28, 26),
    new THREE.MeshStandardMaterial({ color: 0x458b3f, roughness: 0.92 })
  );
  park.position.y = 0.14;
  const marble = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.55 });
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(3.8, 12, 4.2), marble);
  pillarL.position.set(-4.6, 6, -4);
  const pillarR = pillarL.clone();
  pillarR.position.x = 4.6;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(14.6, 4.6, 4.8), marble);
  lintel.position.set(0, 14.3, -4);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(15.6, 1.4, 5.4), marble);
  crown.position.set(0, 17.2, -4);
  // Central fountain
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.8, 1.0, 16), marble);
  basin.position.set(0, 0.5, 5.5);
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(4.0, 4.0, 1.08, 16),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.18 })
  );
  water.position.set(0, 0.54, 5.5);

  g.add(park, pillarL, pillarR, lintel, crown, basin, water);
  setShadowRecursive(g, true);
  return g;
}

export function makeMadisonSquareGarden(): THREE.Group {
  const g = new THREE.Group();
  const concrete = new THREE.MeshStandardMaterial({ color: 0xd1cdc6, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65 });
  const neon = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x2563eb, emissiveIntensity: 0.9 });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(13.2, 13.5, 13, 28), concrete);
  drum.position.y = 6.5;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 1.5, 28), neon);
  band.position.y = 10.5;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(11.8, 13.2, 2.2, 28), roofMat);
  roof.position.y = 14.1;
  g.add(drum, band, roof);
  setShadowRecursive(g, true);
  return g;
}

export function makeNYSE(): THREE.Group {
  const g = new THREE.Group();
  const marble = new THREE.MeshStandardMaterial({ color: 0xebe6dc, roughness: 0.58 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.35 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(28, 18, 22), marble);
  body.position.y = 9;
  const pedShape = new THREE.Shape();
  pedShape.moveTo(-13.5, 0);
  pedShape.lineTo(13.5, 0);
  pedShape.lineTo(0, 6.2);
  pedShape.closePath();
  const pediment = new THREE.Mesh(
    new THREE.ExtrudeGeometry(pedShape, { depth: 3.4, bevelEnabled: false }),
    marble
  );
  pediment.position.set(0, 15.6, -12.6);
  for (let x = -9; x <= 9; x += 3.6) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.78, 14.5, 10), marble);
    col.position.set(x, 8.2, -11.4);
    g.add(col);
  }
  const banner = new THREE.Mesh(new THREE.BoxGeometry(10, 4.5, 0.4), gold);
  banner.position.set(0, 9.5, -12.2);
  g.add(body, pediment, banner);
  setShadowRecursive(g, true);
  return g;
}

export function makeCastleClinton(): THREE.Group {
  const g = new THREE.Group();
  const sandstone = new THREE.MeshStandardMaterial({ color: 0xb66a50, roughness: 0.88 });
  const inner = new THREE.MeshStandardMaterial({ color: 0x528f48, roughness: 0.9 });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.9, 4.8, 18), sandstone);
  wall.position.y = 2.4;
  const lawn = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 4.95, 18), inner);
  lawn.position.y = 2.48;
  const gate = new THREE.Mesh(new THREE.BoxGeometry(4.2, 6.0, 2.2), sandstone);
  gate.position.set(0, 3.0, -8.2);
  g.add(wall, lawn, gate);
  setShadowRecursive(g, true);
  return g;
}

export function makeApolloTheater(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const brick = new THREE.MeshStandardMaterial({ map: a.brickTex, color: 0xc26e5a, roughness: 0.8 });
  const neonRed = new THREE.MeshStandardMaterial({ color: 0xff2d55, emissive: 0xff1744, emissiveIntensity: 0.95 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.8 });
  const hall = new THREE.Mesh(new THREE.BoxGeometry(24, 15, 22), brick);
  hall.position.y = 7.5;
  const marquee = new THREE.Mesh(new THREE.BoxGeometry(16, 3.2, 3.8), neonRed);
  marquee.position.set(0, 5.2, 12.2);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(1.4, 14, 3.4), gold);
  blade.position.set(0, 14, 12.4);
  g.add(hall, marquee, blade);
  setShadowRecursive(g, true);
  return g;
}

export function makeColumbiaLibrary(): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.65 });
  const domeMat = new THREE.MeshStandardMaterial({ color: 0x5f7484, roughness: 0.45, metalness: 0.25 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(28, 3.2, 26), stone);
  plinth.position.y = 1.6;
  const hall = new THREE.Mesh(new THREE.BoxGeometry(20, 11, 18), stone);
  hall.position.y = 8.7;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(7.2, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  dome.position.y = 14.2;
  for (let x = -8; x <= 8; x += 3.2) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 10, 8), stone);
    col.position.set(x, 8.2, 9.6);
    g.add(col);
  }
  g.add(plinth, hall, dome);
  setShadowRecursive(g, true);
  return g;
}

export function makeCathedralStJohn(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0xc2b8a8, roughness: 0.85 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xd6cdc0, roughness: 0.78 });
  const slate = new THREE.MeshStandardMaterial({ color: 0x3b4958, roughness: 0.65 });
  const nave = new THREE.Mesh(new THREE.BoxGeometry(26, 18, 18), stone);
  nave.position.y = 9;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(16, 8, 4), slate);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.25, 1, 0.85);
  roof.position.y = 22;
  for (const sx of [-9.5, 9.5]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(6.5, 30, 6.5), stone);
    tower.position.set(sx, 15, 7.5);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.6, 7.6), trim);
    collar.position.set(sx, 30.2, 7.5);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(4.3, 13, 4), slate);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(sx, 37.3, 7.5);
    g.add(tower, collar, spire);
  }
  const roseFrame = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.55, 8, 24), trim);
  roseFrame.position.set(0, 14.5, 9.25);
  const roseWin = new THREE.Mesh(
    new THREE.CircleGeometry(4.1, 24),
    new THREE.MeshBasicMaterial({ map: a.roseWindowTex })
  );
  roseWin.position.set(0, 14.5, 9.2);
  g.add(nave, roof, roseFrame, roseWin);
  setShadowRecursive(g, true);
  roseWin.castShadow = false;
  return g;
}

export function makeIntrepidCarrier(): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.65, metalness: 0.35 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 });
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const jetMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.3 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(11, 5.2, 42), hullMat);
  hull.position.y = 2.6;
  const waterline = new THREE.Mesh(
    new THREE.BoxGeometry(11.3, 1.0, 42.2),
    new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 })
  );
  waterline.position.y = 0.7;
  const bow = new THREE.Mesh(new THREE.ConeGeometry(7.7, 10, 4), hullMat);
  bow.rotation.set(Math.PI / 2, Math.PI / 4, 0);
  bow.scale.set(1.0, 1.0, 0.48);
  bow.position.set(0, 2.6, 25.5);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(15.5, 1.1, 46), deckMat);
  deck.position.y = 5.6;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.18, 42), stripeMat);
  stripe.position.set(-1.5, 5.65, 0);
  stripe.rotation.y = 0.08;
  for (let dz = -18; dz <= 18; dz += 6) {
    const dashL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.18, 3.0), stripeMat);
    dashL.position.set(-6.2, 5.65, dz);
    const dashR = dashL.clone();
    dashR.position.x = 6.2;
    g.add(dashL, dashR);
  }
  const island = new THREE.Mesh(new THREE.BoxGeometry(3.8, 9.5, 10), hullMat);
  island.position.set(5.2, 10.6, -2);
  const bridgeWin = new THREE.Mesh(
    new THREE.BoxGeometry(4.0, 1.2, 7.6),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.7 })
  );
  bridgeWin.position.set(5.2, 13.8, -1.6);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 7, 6), hullMat);
  mast.position.set(5.2, 18.8, -2);
  const radar = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.55, 0.7), stripeMat);
  radar.position.set(5.2, 20.6, -2);

  // Detailed deck jets with canopies & twin vertical tails!
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.75 });
  for (const [jx, jz] of [[-4, -14], [-3, -5], [-4.2, 5], [1, 13]]) {
    const fuse = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 3.8), jetMat);
    fuse.position.set(jx, 6.5, jz);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 1.5), jetMat);
    wing.position.set(jx, 6.45, jz + 0.3);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.42, 1.1), canopyMat);
    canopy.position.set(jx, 6.92, jz + 0.6);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.85, 0.85), jetMat);
    tail.position.set(jx, 7.0, jz - 1.35);
    g.add(fuse, wing, canopy, tail);
  }

  g.add(hull, waterline, bow, deck, stripe, island, bridgeWin, mast, radar);
  setShadowRecursive(g, true);
  return g;
}

export function makeStatueOfLiberty(): THREE.Group {
  const g = new THREE.Group();
  const fortStone = new THREE.MeshStandardMaterial({ color: 0xa69c8e, roughness: 0.88 });
  const pedStone = new THREE.MeshStandardMaterial({ color: 0xcabaa0, roughness: 0.8 });
  const copper = new THREE.MeshStandardMaterial({ color: 0x5fb89c, roughness: 0.5, metalness: 0.28 });

  // Octagonal / Star-Fort Wood bastion
  const fort1 = new THREE.Mesh(new THREE.BoxGeometry(20, 4.5, 20), fortStone);
  fort1.position.y = 2.25;
  const fort2 = fort1.clone();
  fort2.rotation.y = Math.PI / 4;
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(11, 16, 11), pedStone);
  pedestal.position.y = 12.5;
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(12.6, 1.6, 12.6), pedStone);
  cornice.position.y = 21.0;

  const robe = new THREE.Mesh(new THREE.ConeGeometry(5.6, 22, 12), copper);
  robe.position.y = 32.5;
  const shoulders = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.0, 5.2, 10), copper);
  shoulders.position.y = 40.5;
  const head = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 12), copper);
  head.position.y = 45.2;

  // Iconic spiked crown rays
  for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * 2.1;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.5, 6), copper);
    spike.position.set(Math.sin(a) * 2.3, 47.0, Math.cos(a) * 1.1 + 1.0);
    spike.rotation.z = -a * 0.55;
    g.add(spike);
  }
  const tablet = new THREE.Mesh(new THREE.BoxGeometry(1.4, 4.2, 3.0), copper);
  tablet.position.set(-3.4, 38.5, 1.4);
  tablet.rotation.z = 0.25;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 12, 8), copper);
  arm.position.set(3.4, 47.2, 0.2);
  arm.rotation.z = -0.22;
  const torch = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 0.7, 2.2, 8), pedStone);
  torch.position.set(4.8, 53.2, 0.2);
  const gallery = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.16, 6, 12), copper);
  gallery.rotation.x = Math.PI / 2;
  gallery.position.set(4.8, 54.4, 0.2);
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(1.6, 4.4, 10),
    new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffaa00, emissiveIntensity: 1.4 })
  );
  flame.position.set(4.8, 56.2, 0.2);

  g.add(fort1, fort2, pedestal, cornice, robe, shoulders, head, tablet, arm, torch, gallery, flame);
  setShadowRecursive(g, true);
  flame.castShadow = false;
  return g;
}

export function makeEllisIslandMuseum(a: LandmarkSharedAssets): THREE.Group {
  const g = new THREE.Group();
  const brick = new THREE.MeshStandardMaterial({ map: a.brickTex, color: 0xb95344, roughness: 0.75 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xebe3d5, roughness: 0.65 });
  const copper = new THREE.MeshStandardMaterial({ color: 0x4b947f, roughness: 0.45, metalness: 0.25 });

  const main = new THREE.Mesh(new THREE.BoxGeometry(34, 10.5, 16), brick);
  main.position.y = 5.25;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(35, 1.4, 17), trim);
  roof.position.y = 11.1;
  const entry = new THREE.Mesh(new THREE.BoxGeometry(10, 13, 18), trim);
  entry.position.y = 6.5;

  for (const [tx, tz] of [[-15, -6], [15, -6], [-15, 6], [15, 6]]) {
    const turret = new THREE.Mesh(new THREE.BoxGeometry(4.2, 15, 4.2), trim);
    turret.position.set(tx, 7.5, tz);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), copper);
    dome.position.set(tx, 15.0, tz);
    g.add(turret, dome);
  }
  g.add(main, roof, entry);
  setShadowRecursive(g, true);
  return g;
}

export function makeBrooklynBridge(): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0xb9aa96, roughness: 0.85 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.45, roughness: 0.55 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.4 });
  const deckY = 10.5;
  const span = 186;

  // Main deck & approach ramps
  const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 2.2, 13), steel);
  deck.position.y = deckY;
  const trussL = new THREE.Mesh(new THREE.BoxGeometry(span, 2.4, 0.8), steel);
  trussL.position.set(0, deckY + 2.0, 6.2);
  const trussR = trussL.clone();
  trussR.position.z = -6.2;
  g.add(deck, trussL, trussR);

  // Manhattan & Brooklyn stone anchorages
  for (const ax of [-span / 2 + 6, span / 2 - 6]) {
    const anch = new THREE.Mesh(new THREE.BoxGeometry(14, 13, 16), stone);
    anch.position.set(ax, 6.5, 0);
    g.add(anch);
  }

  // Twin Gothic double-pointed-arch stone towers
  for (const tx of [-46, 46]) {
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 36, 3.6), stone);
    p1.position.set(tx, 18, -5.6);
    const p2 = p1.clone();
    p2.position.z = 5.6;
    const pMid = new THREE.Mesh(new THREE.BoxGeometry(6.8, 36, 3.0), stone);
    pMid.position.set(tx, 18, 0);
    const crossBot = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.2, 15.2), stone);
    crossBot.position.set(tx, deckY - 0.5, 0);
    const crossTop = new THREE.Mesh(new THREE.BoxGeometry(7.6, 8.2, 15.8), stone);
    crossTop.position.set(tx, 33.5, 0);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.8, 16.6), stone);
    cap.position.set(tx, 38.2, 0);
    // Warm bridge deck beacon lamps flanking the towers
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe4a1 });
    for (const lz of [-6.0, 6.0]) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), lampMat);
      bulb.position.set(tx, deckY + 4.0, lz);
      g.add(bulb);
    }
    g.add(p1, p2, pMid, crossBot, crossTop, cap);
  }
  const deckLampMat = new THREE.MeshBasicMaterial({ color: 0xffefc2 });
  for (let lx = -72; lx <= 72; lx += 24) {
    if (Math.abs(Math.abs(lx) - 46) < 6) continue;
    for (const lz of [-6.2, 6.2]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), deckLampMat);
      b.position.set(lx, deckY + 3.4, lz);
      g.add(b);
    }
  }

  // Sweeping catenary main cables + vertical suspenders!
  for (const cz of [-5.8, 5.8]) {
    addCatenaryCable(
      g,
      [
        new THREE.Vector3(-span / 2 + 5, 13, cz),
        new THREE.Vector3(-70, 22, cz),
        new THREE.Vector3(-46, 36.5, cz),
        new THREE.Vector3(0, 14.5, cz),
        new THREE.Vector3(46, 36.5, cz),
        new THREE.Vector3(70, 22, cz),
        new THREE.Vector3(span / 2 - 5, 13, cz),
      ],
      0.52,
      cableMat
    );
    // Vertical suspender rods across center span
    for (let sx = -40; sx <= 40; sx += 8) {
      const t = sx / 46;
      const topY = 14.5 + t * t * 22;
      const h = Math.max(1, topY - deckY);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, h, 4), cableMat);
      rod.position.set(sx, deckY + h / 2, cz);
      g.add(rod);
    }
  }
  setShadowRecursive(g, true);
  return g;
}

export function makeManhattanBridge(): THREE.Group {
  const g = new THREE.Group();
  const blueSteel = new THREE.MeshStandardMaterial({ color: 0x2f6fa3, metalness: 0.55, roughness: 0.42 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, metalness: 0.5, roughness: 0.4 });
  const deckY = 11.2;
  const span = 186;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 2.5, 14), deckMat);
  deck.position.y = deckY;
  g.add(deck);

  for (const tx of [-46, 46]) {
    const legL = new THREE.Mesh(new THREE.BoxGeometry(4.4, 38, 3.2), blueSteel);
    legL.position.set(tx, 19, -6.2);
    const legR = legL.clone();
    legR.position.z = 6.2;
    const midBeam = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.2, 15.6), blueSteel);
    midBeam.position.set(tx, 24.5, 0);
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(5.0, 4.0, 16.0), blueSteel);
    topBeam.position.set(tx, 37, 0);
    g.add(legL, legR, midBeam, topBeam);
  }
  for (const cz of [-6.0, 6.0]) {
    addCatenaryCable(
      g,
      [
        new THREE.Vector3(-span / 2 + 4, 13, cz),
        new THREE.Vector3(-46, 38, cz),
        new THREE.Vector3(0, 15.2, cz),
        new THREE.Vector3(46, 38, cz),
        new THREE.Vector3(span / 2 - 4, 13, cz),
      ],
      0.5,
      cableMat
    );
  }
  setShadowRecursive(g, true);
  return g;
}

export function makeQueensboroBridge(): THREE.Group {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xb6bec7, metalness: 0.58, roughness: 0.42 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 });
  const deckY = 12.2;
  const span = 186;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 2.6, 13.5), steel);
  deck.position.y = deckY;
  g.add(deck);

  // Cantilever diamond towers (west, Roosevelt Island pier, east)
  for (const tx of [-54, -8, 16, 62]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(5.6, deckY, 15), stone);
    pier.position.set(tx, deckY / 2, 0);
    const towerL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 24, 2.6), steel);
    towerL.position.set(tx, deckY + 12, -6.2);
    const towerR = towerL.clone();
    towerR.position.z = 6.2;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.4, 15), steel);
    topBar.position.set(tx, deckY + 23.5, 0);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(1.6, 5.2, 4), steel);
    finial.position.set(tx, deckY + 27, -6.2);
    const finial2 = finial.clone();
    finial2.position.z = 6.2;
    g.add(pier, towerL, towerR, topBar, finial, finial2);
  }
  // Upper truss chord curves spanning over deck
  for (const cz of [-6.2, 6.2]) {
    addCatenaryCable(
      g,
      [
        new THREE.Vector3(-span / 2 + 4, deckY + 3, cz),
        new THREE.Vector3(-54, deckY + 22.5, cz),
        new THREE.Vector3(-31, deckY + 11, cz),
        new THREE.Vector3(-8, deckY + 22.5, cz),
        new THREE.Vector3(4, deckY + 16, cz),
        new THREE.Vector3(16, deckY + 22.5, cz),
        new THREE.Vector3(39, deckY + 11, cz),
        new THREE.Vector3(62, deckY + 22.5, cz),
        new THREE.Vector3(span / 2 - 4, deckY + 3, cz),
      ],
      0.7,
      steel
    );
  }
  setShadowRecursive(g, true);
  return g;
}

export function makeGeorgeWashingtonBridge(): THREE.Group {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.72, roughness: 0.32 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65 });
  const deckY = 13.5;
  const span = 186;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 3.0, 15.5), deckMat);
  deck.position.y = deckY;
  g.add(deck);

  // Iconic massive silver X-braced steel lattice towers!
  for (const tx of [-46, 46]) {
    const legL = new THREE.Mesh(new THREE.BoxGeometry(4.8, 52, 4.2), steel);
    legL.position.set(tx, 26, -7.2);
    const legR = legL.clone();
    legR.position.z = 7.2;
    for (const by of [20, 32, 44, 51]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.8, 17.5), steel);
      beam.position.set(tx, by, 0);
      g.add(beam);
    }
    // Cross X-bracing above roadway
    const x1 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 19, 1.8), steel);
    x1.position.set(tx, 34, 0);
    x1.rotation.x = 0.68;
    const x2 = x1.clone();
    x2.rotation.x = -0.68;
    g.add(legL, legR, x1, x2);
  }

  for (const cz of [-7.0, 7.0]) {
    addCatenaryCable(
      g,
      [
        new THREE.Vector3(-span / 2 + 4, 15.5, cz),
        new THREE.Vector3(-46, 51.5, cz),
        new THREE.Vector3(0, 18.5, cz),
        new THREE.Vector3(46, 51.5, cz),
        new THREE.Vector3(span / 2 - 4, 15.5, cz),
      ],
      0.62,
      steel
    );
    for (let sx = -38; sx <= 38; sx += 9.5) {
      const t = sx / 46;
      const topY = 18.5 + t * t * 33;
      const h = Math.max(1, topY - deckY);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, h, 4), steel);
      rod.position.set(sx, deckY + h / 2, cz);
      g.add(rod);
    }
  }
  setShadowRecursive(g, true);
  return g;
}
