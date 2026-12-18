import * as THREE from 'three';
import {
  createBillboardTexture,
  createBuildingTexture,
  createGroundTexture,
  createParkGrassTexture,
  createPlazaTexture,
  createRoseWindowTexture,
  createStripedCanopyTexture,
  createWaterfrontSignTexture,
  createWaterTexture,
} from '../graphics/Textures';
import { AbsorbableItem } from '../game/types';
import {
  LandmarkSharedAssets,
  makeApolloTheater,
  makeBrooklynBridge,
  makeCastleClinton,
  makeCathedralStJohn,
  makeChrysler,
  makeColumbiaLibrary,
  makeColumbusCircle,
  makeEllisIslandMuseum,
  makeEmpireState,
  makeFlatiron,
  makeGeorgeWashingtonBridge,
  makeGrandCentral,
  makeGuggenheim,
  makeIntrepidCarrier,
  makeMadisonSquareGarden,
  makeManhattanBridge,
  makeMetLifeTower,
  makeNaturalHistory,
  makeNYSE,
  makeOneWTC,
  makePlazaHotel,
  makeQueensboroBridge,
  makeRockefeller,
  makeStatueOfLiberty,
  makeTheMet,
  makeTimesSquareTower,
  makeTktsPlaza,
  makeWashingtonSquareArch,
} from './nycLandmarks';

export interface EarthWorldResult {
  group: THREE.Group;
  items: AbsorbableItem[];
  cloudsGroup: THREE.Group;
  waterMesh: THREE.Mesh;
  parkLakeMesh: THREE.Mesh;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  isOverWater: (x: number, z: number) => boolean;
  update: (dt: number, elapsed: number) => void;
}

// Seeded PRNG so Manhattan & Central Park layout is consistently gorgeous every run
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Exact half-width of Manhattan Island at a given world Z (north = -Z, south = +Z).
 * Matches the ExtrudeGeometry island footprint for precise shoreline checks.
 */
function manhattanHalfWidth(z: number): number {
  if (z < -252 || z > 284) return -1;
  if (z < -238) {
    const t = (z + 252) / 14;
    return 152 + t * 28;
  }
  if (z <= 216) return 180;
  if (z <= 246) {
    const t = (z - 216) / 30;
    return 180 - t * 28;
  }
  if (z <= 268) {
    const t = (z - 246) / 22;
    return 152 - t * 46;
  }
  const t = (z - 268) / 16;
  return 106 * Math.sqrt(Math.max(0, 1 - t * t));
}

function isOnManhattan(x: number, z: number, margin = 0): boolean {
  const hw = manhattanHalfWidth(z);
  return hw > 0 && Math.abs(x) <= hw - margin;
}

function isOnIsland(x: number, z: number): boolean {
  if (isOnManhattan(x, z)) return true;
  // Liberty Island
  if (Math.hypot(x + 168, z - 318) <= 28) return true;
  // Ellis Island
  if (Math.abs(x + 258) <= 28 && Math.abs(z - 248) <= 20) return true;
  // Roosevelt Island
  if (Math.abs(x - 258) <= 13 && z >= -88 && z <= 138) return true;
  return false;
}

/**
 * Helper to create a horizontal extruded landmass whose top sits cleanly at `topY`.
 * Maps world (wx, wz) -> shape (wx, -wz) to account for rotateX(-PI/2).
 */
function createLandmassGeometry(pts: Array<[number, number]>, depth: number, topY: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], -pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], -pts[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, topY - depth, 0);
  geo.computeVertexNormals();
  return geo;
}

export function buildEarthWorld(): EarthWorldResult {
  const group = new THREE.Group();
  const items: AbsorbableItem[] = [];
  const rand = createRng(800000000);
  let idCounter = 0;

  // Shared procedural textures & materials
  const glassTex = createBuildingTexture('glass');
  const artDecoTex = createBuildingTexture('artdeco');
  const brickTex = createBuildingTexture('brick');
  const modernTex = createBuildingTexture('modern');
  const plazaTex = createPlazaTexture();
  const roseWindowTex = createRoseWindowTexture();
  const waterTex = createWaterTexture();
  const billboards = [0, 1, 2, 3].map((i) => createBillboardTexture(i));
  const beacons: THREE.Mesh[] = [];

  const landmarkAssets: LandmarkSharedAssets = {
    glassTex,
    artDecoTex,
    brickTex,
    modernTex,
    plazaTex,
    roseWindowTex,
    billboards,
    beacons,
  };

  const roofMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.92, metalness: 0.08 });
  const buildingSideMats = [
    new THREE.MeshStandardMaterial({ map: glassTex, roughness: 0.28, metalness: 0.48 }),
    new THREE.MeshStandardMaterial({ map: artDecoTex, roughness: 0.65, metalness: 0.12 }),
    new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.85, metalness: 0.05 }),
    new THREE.MeshStandardMaterial({ map: modernTex, roughness: 0.42, metalness: 0.35 }),
  ];
  const buildingMats = buildingSideMats.map((side) => [side, side, roofMat, roofMat, side, side]);

  const addItem = (
    name: string,
    mesh: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    zone: AbsorbableItem['zone'],
    itemRadius: number,
    requiredRadius: number,
    growthValue: number,
    epic = false
  ): AbsorbableItem => {
    mesh.position.set(x, y, z);
    group.add(mesh);
    const item: AbsorbableItem = {
      id: `earth_${idCounter++}`,
      name,
      mesh,
      zone,
      itemRadius,
      requiredRadius,
      growthValue,
      epic,
      absorbed: false,
    };
    items.push(item);
    return item;
  };

  // === 1. OCEAN / HUDSON RIVER / EAST RIVER / UPPER NY BAY ===
  const waterGeo = new THREE.CircleGeometry(4200, 64);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2d84bf,
    map: waterTex,
    roughness: 0.34,
    metalness: 0.22,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = -0.35;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // === 2. MANHATTAN ISLAND POLYGON, SEAWALL & HARBOR ISLANDS ===
  const manhattanOutline: Array<[number, number]> = [
    [-152, -252],
    [152, -252],
    [180, -238],
    [180, 216],
    [152, 246],
    [106, 268],
    [52, 280],
    [0, 284],
    [-52, 280],
    [-106, 268],
    [-152, 246],
    [-180, 216],
    [-180, -238],
  ];
  const groundTex = createGroundTexture();
  const islandGeo = createLandmassGeometry(manhattanOutline, 2.4, 0.0);
  const islandMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: 0.88,
    metalness: 0.04,
  });
  const islandMesh = new THREE.Mesh(islandGeo, islandMat);
  islandMesh.receiveShadow = true;
  group.add(islandMesh);

  // Concrete seawall coping curb hugging Manhattan's Hudson, East River & Battery Park edges
  const seawallMat = new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.82 });
  for (let i = 0; i < manhattanOutline.length; i++) {
    const [ax, az] = manhattanOutline[i];
    const [bx, bz] = manhattanOutline[(i + 1) % manhattanOutline.length];
    const len = Math.hypot(bx - ax, bz - az);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 2.2), seawallMat);
    seg.position.set((ax + bx) / 2, 0.02, (az + bz) / 2);
    seg.rotation.y = -Math.atan2(bz - az, bx - ax);
    seg.receiveShadow = true;
    group.add(seg);
  }

  // Waterfront greenways (Hudson River Park, East River Esplanade, Harlem Edge & Battery Park!)
  const parkGreenMat = new THREE.MeshStandardMaterial({ color: 0x4b8f43, roughness: 0.92 });
  const westEsplanade = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 444), parkGreenMat);
  westEsplanade.rotation.x = -Math.PI / 2;
  westEsplanade.position.set(-174.5, 0.026, -16);
  westEsplanade.receiveShadow = true;
  const eastEsplanade = westEsplanade.clone();
  eastEsplanade.position.x = 174.5;
  group.add(westEsplanade, eastEsplanade);

  // Battery Park lush southern green tip
  const batteryPts: Array<[number, number]> = [
    [-112, 254],
    [112, 254],
    [94, 267],
    [48, 277],
    [0, 281],
    [-48, 277],
    [-94, 267],
  ];
  const batteryLawn = new THREE.Mesh(createLandmassGeometry(batteryPts, 0.06, 0.03), parkGreenMat);
  batteryLawn.receiveShadow = true;
  group.add(batteryLawn);

  // West Side Piers (Pier 86 for USS Intrepid + Chelsea Piers!)
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x8f98a3, roughness: 0.88 });
  const pierShedMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.72 });
  for (const [pz, pLen, shed] of [
    [164, 48, false], // Pier 86 (Intrepid!)
    [104, 34, true],  // Chelsea Pier N
    [60, 34, true],   // Chelsea Pier S
  ] as Array<[number, number, boolean]>) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(pLen, 1.4, 12), pierMat);
    pier.position.set(-180 - pLen / 2 + 4, -0.1, pz);
    pier.receiveShadow = true;
    group.add(pier);
    if (shed) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(pLen - 10, 5.2, 8.2), pierShedMat);
      s.position.set(-180 - pLen / 2 + 4, 3.2, pz);
      s.castShadow = true;
      group.add(s);
    }
  }
  // South Street Seaport wooden pier (east side)
  const seaportPier = new THREE.Mesh(
    new THREE.BoxGeometry(30, 1.3, 13),
    new THREE.MeshStandardMaterial({ color: 0x9c724c, roughness: 0.9 })
  );
  seaportPier.position.set(192, -0.1, 194);
  group.add(seaportPier);

  // Liberty Island (under Statue of Liberty!)
  const libertyIso = new THREE.Mesh(new THREE.CylinderGeometry(28, 30, 2.5, 10), seawallMat);
  libertyIso.position.set(-168, -1.0, 318);
  const libertyLawn = new THREE.Mesh(new THREE.CylinderGeometry(25.5, 25.5, 0.2, 10), parkGreenMat);
  libertyLawn.position.set(-168, 0.28, 318);
  libertyLawn.receiveShadow = true;
  const libPier = new THREE.Mesh(new THREE.BoxGeometry(18, 1.1, 6.5), pierMat);
  libPier.position.set(-138, -0.05, 318);
  group.add(libertyIso, libertyLawn, libPier);

  // Ellis Island (under Immigration Museum!)
  const ellisBase = new THREE.Mesh(new THREE.BoxGeometry(56, 2.4, 40), seawallMat);
  ellisBase.position.set(-258, -1.0, 248);
  const ellisLawn = new THREE.Mesh(new THREE.BoxGeometry(50, 0.2, 34), parkGreenMat);
  ellisLawn.position.set(-258, 0.24, 248);
  ellisLawn.receiveShadow = true;
  group.add(ellisBase, ellisLawn);

  // Roosevelt Island in the East River (under Queensboro Bridge!)
  const roosBase = new THREE.Mesh(new THREE.BoxGeometry(24, 2.4, 224), seawallMat);
  roosBase.position.set(258, -1.0, 25);
  const roosLawn = new THREE.Mesh(new THREE.BoxGeometry(20, 0.22, 218), parkGreenMat);
  roosLawn.position.set(258, 0.25, 25);
  roosLawn.receiveShadow = true;
  // Roosevelt Island north tip lighthouse
  const lhBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 2.1, 13, 10),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6 })
  );
  lhBase.position.set(258, 6.5, -81);
  const lhTop = new THREE.Mesh(
    new THREE.ConeGeometry(1.8, 2.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x334155 })
  );
  lhTop.position.set(258, 14.2, -81);
  group.add(roosBase, roosLawn, lhBase, lhTop);

  // Animated Roosevelt Island Red Tramway Cable & Cabin!
  const tramWire = new THREE.Mesh(
    new THREE.BoxGeometry(82, 0.35, 0.35),
    new THREE.MeshBasicMaterial({ color: 0x334155 })
  );
  tramWire.position.set(214, 21.5, 106);
  const tramTowerM = new THREE.Mesh(new THREE.BoxGeometry(2.6, 22, 3.6), pierShedMat);
  tramTowerM.position.set(176, 11, 106);
  const tramTowerR = tramTowerM.clone();
  tramTowerR.position.x = 252;
  const tramCabin = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 3.4, 3.8),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0x9f1239, emissiveIntensity: 0.35 })
  );
  tramCabin.position.set(214, 19.3, 106);
  group.add(tramWire, tramTowerM, tramTowerR, tramCabin);

  // === 3. OUTER BOROUGH SHORELINES (NEW JERSEY + BROOKLYN / QUEENS + BRONX) ===
  const shoreMat = new THREE.MeshStandardMaterial({ color: 0x6b7768, roughness: 0.95 });
  const njShore = new THREE.Mesh(new THREE.BoxGeometry(2200, 1.8, 3600), shoreMat);
  njShore.position.set(-1445, -0.8, -140);
  njShore.receiveShadow = true;
  const bkShore = new THREE.Mesh(new THREE.BoxGeometry(2200, 1.8, 3600), shoreMat);
  bkShore.position.set(1445, -0.8, -140);
  bkShore.receiveShadow = true;
  // Bronx / Harlem River northern shoreline framed cleanly between NJ and Brooklyn/Queens (zero overlap/z-fighting!)
  const bxShore = new THREE.Mesh(new THREE.BoxGeometry(692, 1.8, 1600), shoreMat);
  bxShore.position.set(0, -0.82, -1112);
  bxShore.receiveShadow = true;
  group.add(njShore, bkShore, bxShore);

  // Brooklyn Bridge Park & Hoboken Waterfront concrete esplanades
  const njProm = new THREE.Mesh(new THREE.BoxGeometry(18, 0.4, 1000), seawallMat);
  njProm.position.set(-353, 0.05, -80);
  const bkProm = new THREE.Mesh(new THREE.BoxGeometry(20, 0.4, 1000), parkGreenMat);
  bkProm.position.set(355, 0.05, -80);
  const bxProm = new THREE.Mesh(new THREE.BoxGeometry(720, 0.4, 24), parkGreenMat);
  bxProm.position.set(0, 0.05, -324);
  group.add(njProm, bkProm, bxProm);

  // Iconic red neon "BROOKLYN" sign by Brooklyn Bridge & "QUEENS" sign across from Roosevelt Island!
  const makeWaterfrontSign = (label: string, color: string, stroke: string, zPos: number) => {
    const signTex = createWaterfrontSignTexture(label, color, stroke);
    const post = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 13.5),
      new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide })
    );
    frame.rotation.y = -Math.PI / 2;
    frame.position.set(0, 16, 0);
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 11, 1.4), pierShedMat);
    leg1.position.set(0.6, 5.5, -18);
    const leg2 = leg1.clone();
    leg2.position.z = 18;
    post.add(frame, leg1, leg2);
    post.position.set(358, 0, zPos);
    group.add(post);
  };
  makeWaterfrontSign('BROOKLYN', '#ff1e38', '#ff6b6b', 194);
  makeWaterfrontSign('QUEENS', '#38bdf8', '#93c5fd', 22);

  // Outer-borough Bronx horizon skyline behind Harlem River
  for (let bx = -320; bx <= 320; bx += 38) {
    const bw = 18 + rand() * 14;
    const bd = 18 + rand() * 14;
    const bh = 12 + rand() * 26;
    const matIdx = Math.floor(rand() * buildingMats.length);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), buildingMats[matIdx]);
    tower.position.set(bx, bh / 2, -356 - rand() * 44);
    group.add(tower);
  }

  // Outer-borough skyline backdrop towers (non-blocking horizon scenery!)
  for (let bz = -360; bz <= 360; bz += 32) {
    // Brooklyn / LIC skyline
    for (let row = 0; row < 2; row++) {
      const bx = 382 + row * 46 + (rand() - 0.5) * 14;
      const bw = 16 + rand() * 14;
      const bd = 16 + rand() * 14;
      const bh = row === 0 ? 12 + rand() * 24 : 20 + rand() * 44;
      const matIdx = bz > 140 && row === 0 ? 2 : Math.floor(rand() * buildingMats.length);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), buildingMats[matIdx]);
      tower.position.set(bx, bh / 2, bz + (rand() - 0.5) * 10);
      group.add(tower);
    }
    // New Jersey / Hoboken / Jersey City skyline
    for (let row = 0; row < 2; row++) {
      const nx = -382 - row * 48 + (rand() - 0.5) * 14;
      const nw = 16 + rand() * 14;
      const nd = 16 + rand() * 14;
      const nh = bz > 60 ? 18 + rand() * 46 : 12 + rand() * 26;
      const matIdx = row === 0 ? Math.floor(rand() * 3) : Math.floor(rand() * buildingMats.length);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(nw, nh, nd), buildingMats[matIdx]);
      tower.position.set(nx, nh / 2, bz + (rand() - 0.5) * 10);
      group.add(tower);
    }
  }

  // Dense low-detail surrounding cityscape (InstancedMesh: ~1,200+ buildings in just 2 draw calls!)
  // Wraps NJ, Brooklyn/Queens, and the Bronx completely around the Level 1 & 2 play area toward the horizon.
  const lowCityLots: Array<{ x: number; z: number; w: number; h: number; d: number; color: number; hasCrown: boolean }> = [];
  const lowCityPalette = [0x94a3b8, 0xa89f91, 0x8d6e63, 0x6b7c8c, 0xb8ad9e, 0x7a8591, 0x9c8f82, 0x5c6f82];

  const pushLowBuilding = (x: number, z: number, step: number, tallBias: number) => {
    const w = step * (0.48 + rand() * 0.34);
    const d = step * (0.48 + rand() * 0.34);
    const baseH = 8 + rand() * 20;
    const h = baseH + Math.pow(rand(), 1.8) * (24 + tallBias * 46);
    lowCityLots.push({
      x: x + (rand() - 0.5) * step * 0.18,
      z: z + (rand() - 0.5) * step * 0.18,
      w,
      h,
      d,
      color: lowCityPalette[Math.floor(rand() * lowCityPalette.length)],
      hasCrown: h > 32 && rand() > 0.42,
    });
  };

  // West (New Jersey) & East (Brooklyn / Queens) sprawling grids + north/south waterfront fill
  const outerStep = 44;
  for (let z = -1010; z <= 900; z += outerStep) {
    for (let x = 378; x <= 1120; x += outerStep) {
      const inDetailedBand = x < 462 && Math.abs(z) <= 385;
      if (inDetailedBand) continue;
      // Gentle height bias: taller near waterfront/midtown latitudes, rolling lower further inland
      const distFactor = Math.max(0, 1 - (x - 378) / 860);
      const latFactor = Math.max(0.15, 1 - Math.abs(z - 120) / 850);
      const bias = distFactor * latFactor;
      if (rand() < 0.88) pushLowBuilding(x, z, outerStep, bias);
      if (rand() < 0.88) pushLowBuilding(-x, z, outerStep, bias);
    }
  }
  // North (The Bronx / Upper Harlem mainland) filling the full horizon behind Harlem River
  for (let z = -428; z >= -1010; z -= outerStep) {
    for (let x = -352; x <= 352; x += outerStep) {
      const distFactor = Math.max(0.1, 1 - (-z - 420) / 720);
      if (rand() < 0.9) pushLowBuilding(x, z, outerStep, distFactor * 0.65);
    }
  }

  const lowBodyGeo = new THREE.BoxGeometry(1, 1, 1);
  const lowBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.08 });
  const lowCityBodies = new THREE.InstancedMesh(lowBodyGeo, lowBodyMat, lowCityLots.length);
  lowCityBodies.receiveShadow = false;
  lowCityBodies.castShadow = false;

  const crownLots = lowCityLots.filter((b) => b.hasCrown);
  const lowCityCrowns = new THREE.InstancedMesh(lowBodyGeo, lowBodyMat, crownLots.length);
  lowCityCrowns.receiveShadow = false;
  lowCityCrowns.castShadow = false;

  const tmpMat4 = new THREE.Matrix4();
  const tmpColor = new THREE.Color();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();

  for (let i = 0; i < lowCityLots.length; i++) {
    const b = lowCityLots[i];
    tmpPos.set(b.x, b.h / 2, b.z);
    tmpScale.set(b.w, b.h, b.d);
    tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
    lowCityBodies.setMatrixAt(i, tmpMat4);
    tmpColor.setHex(b.color);
    lowCityBodies.setColorAt(i, tmpColor);
  }
  lowCityBodies.instanceMatrix.needsUpdate = true;
  if (lowCityBodies.instanceColor) lowCityBodies.instanceColor.needsUpdate = true;

  for (let i = 0; i < crownLots.length; i++) {
    const b = crownLots[i];
    const ch = b.h * 0.16;
    tmpPos.set(b.x, b.h + ch / 2, b.z);
    tmpScale.set(b.w * 0.6, ch, b.d * 0.6);
    tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
    lowCityCrowns.setMatrixAt(i, tmpMat4);
    tmpColor.setHex(b.color).multiplyScalar(0.92);
    lowCityCrowns.setColorAt(i, tmpColor);
  }
  lowCityCrowns.instanceMatrix.needsUpdate = true;
  if (lowCityCrowns.instanceColor) lowCityCrowns.instanceColor.needsUpdate = true;

  group.add(lowCityBodies, lowCityCrowns);

  // === 4. CENTRAL PARK (LEVEL 1) ===
  const parkW = 112;
  const parkL = 224;
  const parkTex = createParkGrassTexture();
  const parkMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(parkW, parkL),
    new THREE.MeshStandardMaterial({ map: parkTex, roughness: 0.92 })
  );
  parkMesh.rotation.x = -Math.PI / 2;
  parkMesh.position.set(0, 0.045, 0);
  parkMesh.receiveShadow = true;
  group.add(parkMesh);

  // Central Park stone perimeter wall with entrance posts
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xb6aa98, roughness: 0.85 });
  const wallN = new THREE.Mesh(new THREE.BoxGeometry(parkW + 1, 0.95, 1.1), wallMat);
  wallN.position.set(0, 0.47, -parkL / 2);
  const wallS = wallN.clone();
  wallS.position.z = parkL / 2;
  const wallW = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, parkL + 1), wallMat);
  wallW.position.set(-parkW / 2, 0.47, 0);
  const wallE = wallW.clone();
  wallE.position.x = parkW / 2;
  group.add(wallN, wallS, wallW, wallE);
  for (const [px, pz] of [[-56, -112], [56, -112], [-56, 112], [56, 112], [0, 112], [0, -112]]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, 2.4), wallMat);
    pillar.position.set(px, 1.4, pz);
    group.add(pillar);
  }

  // Jackie Onassis Reservoir / Central Park Lake
  const lakeShape = new THREE.Shape();
  lakeShape.absellipse(0, 0, 26, 34, 0, Math.PI * 2, false, 0);
  const parkLakeMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(lakeShape, 28),
    new THREE.MeshStandardMaterial({
      color: 0x2c89b8,
      roughness: 0.16,
      metalness: 0.35,
    })
  );
  parkLakeMesh.rotation.x = -Math.PI / 2;
  parkLakeMesh.position.set(4, 0.09, -56);
  group.add(parkLakeMesh);

  // Paved Road Helpers (Central Park + Manhattan Grid!)
  const roadAsphaltMat = new THREE.MeshStandardMaterial({ color: 0x353b44, roughness: 0.88 });
  const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xe5e7eb });

  const addParkRoad = (x: number, z: number, w: number, l: number, axis: 'x' | 'z') => {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(w, l), roadAsphaltMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(x, 0.06, z);
    road.receiveShadow = true;
    group.add(road);

    const stripe = new THREE.Mesh(
      new THREE.PlaneGeometry(axis === 'z' ? 0.28 : w - 4, axis === 'z' ? l - 4 : 0.28),
      yellowLineMat
    );
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(x, 0.068, z);
    group.add(stripe);
  };

  addParkRoad(-46, 0, 7.6, 206, 'z');
  addParkRoad(46, 0, 7.6, 206, 'z');
  addParkRoad(0, -100, 99.6, 7.6, 'x');
  addParkRoad(0, 100, 99.6, 7.6, 'x');
  addParkRoad(0, 18, 110, 6.8, 'x');
  addParkRoad(0, 68, 110, 6.8, 'x');

  // === 5. EXACT MANHATTAN AVENUE & CROSS-STREET GRID ===
  const addNycRoad = (x: number, z: number, w: number, l: number, axis: 'x' | 'z', major: boolean) => {
    const roadY = axis === 'z' ? 0.036 : 0.032;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(w, l), roadAsphaltMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(x, roadY, z);
    road.receiveShadow = true;
    group.add(road);

    if (major) {
      // Double yellow center divider
      for (const off of [-0.34, 0.34]) {
        const line = new THREE.Mesh(
          new THREE.PlaneGeometry(axis === 'z' ? 0.26 : l - 4, axis === 'z' ? l - 4 : 0.26),
          yellowLineMat
        );
        line.rotation.x = -Math.PI / 2;
        if (axis === 'x') line.rotation.z = Math.PI / 2;
        line.position.set(axis === 'z' ? x + off : x, 0.044, axis === 'z' ? z : z + off);
        group.add(line);
      }
      // Dashed lane markings
      const span = axis === 'z' ? l : w;
      const count = Math.floor(span / 16);
      for (let i = 0; i < count; i++) {
        const p = -span / 2 + 8 + i * 16;
        for (const lOff of [-3.2, 3.2]) {
          const dash = new THREE.Mesh(
            new THREE.PlaneGeometry(axis === 'z' ? 0.22 : 5.5, axis === 'z' ? 5.5 : 0.22),
            whiteLineMat
          );
          dash.rotation.x = -Math.PI / 2;
          dash.position.set(axis === 'z' ? x + lOff : x + p, 0.043, axis === 'z' ? z + p : z + lOff);
          group.add(dash);
        }
      }
    }
  };

  // Major North-South Avenues
  const nsAvenues: Array<{ x: number; zMin: number; zMax: number }> = [
    { x: -162, zMin: -236, zMax: 214 }, // West Side Hwy
    { x: -114, zMin: -242, zMax: 248 }, // Amsterdam / Broadway
    { x: -66, zMin: -242, zMax: 256 },  // Central Park West / 7th Ave
    { x: 0, zMin: -242, zMax: -122 },   // Lenox Ave (Harlem)
    { x: 0, zMin: 122, zMax: 252 },     // Lower Fifth Ave / Broadway
    { x: 66, zMin: -242, zMax: 256 },   // Fifth Ave
    { x: 114, zMin: -242, zMax: 248 },  // Park / Lexington Ave
    { x: 162, zMin: -236, zMax: 214 },  // FDR Drive
  ];
  for (const av of nsAvenues) {
    addNycRoad(av.x, (av.zMin + av.zMax) / 2, 12, av.zMax - av.zMin, 'z', true);
  }

  // Major East-West Cross-Streets
  const ewStreets: Array<{ z: number; xMin: number; xMax: number }> = [
    { z: -222, xMin: -168, xMax: 168 }, // 145th St
    { z: -172, xMin: -168, xMax: 168 }, // 125th St
    { z: -122, xMin: -168, xMax: 168 }, // 110th St
    { z: 122, xMin: -168, xMax: 168 },  // 59th St
    { z: 172, xMin: -168, xMax: 168 },  // 42nd St
    { z: 216, xMin: -168, xMax: 168 },  // 14th / Canal St
  ];
  for (const st of ewStreets) {
    addNycRoad((st.xMin + st.xMax) / 2, st.z, st.xMax - st.xMin, 12, 'x', true);
  }

  // Secondary cross-streets flanking Central Park on UWS & UES
  for (const sz of [-72, -22, 28, 78]) {
    addNycRoad(-114, sz, 96, 8.5, 'x', false);
    addNycRoad(114, sz, 96, 8.5, 'x', false);
  }

  // Zebra crosswalks & Columbus Circle traffic apron
  const crosswalkGeo = new THREE.PlaneGeometry(1.1, 3.2);
  const addCrosswalk = (x: number, z: number, rotZ = 0) => {
    for (let s = -4; s <= 4; s += 2) {
      const bar = new THREE.Mesh(crosswalkGeo, whiteLineMat);
      bar.rotation.x = -Math.PI / 2;
      bar.rotation.z = rotZ;
      if (rotZ === 0) {
        bar.position.set(x + s, 0.048, z);
      } else {
        bar.position.set(x, 0.048, z + s);
      }
      group.add(bar);
    }
  };
  for (const ix of [-114, -66, 0, 66, 114]) {
    for (const iz of [-172, -122, 122, 172, 216]) {
      if (ix === 0 && (iz === -122 || iz === 122)) continue;
      if (ix === -66 && iz === 122) continue; // Columbus Circle roundabout!
      addCrosswalk(ix, iz - 7.5, 0);
      addCrosswalk(ix, iz + 7.5, 0);
      addCrosswalk(ix - 7.5, iz, Math.PI / 2);
      addCrosswalk(ix + 7.5, iz, Math.PI / 2);
    }
  }
  const ccApron = new THREE.Mesh(new THREE.CircleGeometry(11.8, 28), roadAsphaltMat);
  ccApron.rotation.x = -Math.PI / 2;
  ccApron.position.set(-66, 0.041, 122);
  const ccRing = new THREE.Mesh(new THREE.RingGeometry(8.5, 9.0, 28), whiteLineMat);
  ccRing.rotation.x = -Math.PI / 2;
  ccRing.position.set(-66, 0.046, 122);
  group.add(ccApron, ccRing);

  // === 6. SHARED PROPS, TREES, VEHICLES, BOATS, HELICOPTERS ===
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 2.3, 6);
  const rootFlareGeo = new THREE.ConeGeometry(0.62, 0.65, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
  const leafColors = [0x2f7d32, 0x3f9142, 0x4da342, 0x27692b, 0x6ba832, 0xd99b26, 0xc85c28];
  const leafMats = leafColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 }));
  const pineMats = [
    new THREE.MeshStandardMaterial({ color: 0x215c2c, roughness: 0.84 }),
    new THREE.MeshStandardMaterial({ color: 0x2b6e34, roughness: 0.84 }),
  ];
  const leafSphereGeo = new THREE.IcosahedronGeometry(1.7, 1);
  const pineConeGeo = new THREE.ConeGeometry(1.65, 3.3, 7);

  const makeTree = (scale: number, isPine: boolean): THREE.Group => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.15;
    trunk.castShadow = true;
    const flare = new THREE.Mesh(rootFlareGeo, trunkMat);
    flare.position.y = 0.32;
    g.add(trunk, flare);

    if (isPine) {
      const leafMat = pineMats[Math.floor(rand() * pineMats.length)];
      const c1 = new THREE.Mesh(pineConeGeo, leafMat);
      c1.position.y = 2.85;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(pineConeGeo, leafMat);
      c2.scale.setScalar(0.76);
      c2.position.y = 4.25;
      const c3 = new THREE.Mesh(pineConeGeo, leafMat);
      c3.scale.setScalar(0.5);
      c3.position.y = 5.45;
      g.add(c1, c2, c3);
    } else {
      const leafMat = leafMats[Math.floor(rand() * leafMats.length)];
      const f1 = new THREE.Mesh(leafSphereGeo, leafMat);
      f1.position.y = 3.35;
      f1.castShadow = true;
      const f2 = new THREE.Mesh(leafSphereGeo, leafMat);
      f2.scale.setScalar(0.72);
      f2.position.set(0.92, 2.75, 0.45);
      const f3 = new THREE.Mesh(leafSphereGeo, leafMat);
      f3.scale.setScalar(0.68);
      f3.position.set(-0.85, 2.85, -0.52);
      const f4 = new THREE.Mesh(leafSphereGeo, leafMat);
      f4.scale.setScalar(0.58);
      f4.position.set(0.15, 4.15, -0.35);
      g.add(f1, f2, f3, f4);
    }
    g.scale.setScalar(scale);
    return g;
  };

  const benchWoodMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.85 });
  const benchIronMat = new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.48, metalness: 0.62 });
  const makeBench = (): THREE.Group => {
    const g = new THREE.Group();
    const slat1 = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.16, 0.36), benchWoodMat);
    slat1.position.set(0, 0.7, 0.22);
    const slat2 = slat1.clone();
    slat2.position.z = -0.2;
    const back1 = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.26, 0.14), benchWoodMat);
    back1.position.set(0, 1.08, -0.38);
    const back2 = back1.clone();
    back2.position.y = 1.4;
    for (const lx of [-1.1, 1.1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.75, 0.85), benchIronMat);
      leg.position.set(lx, 0.37, 0);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.72), benchIronMat);
      arm.position.set(lx, 0.96, 0);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.14), benchIronMat);
      post.position.set(lx, 1.12, -0.38);
      g.add(leg, arm, post);
    }
    g.add(slat1, slat2, back1, back2);
    return g;
  };

  const cartBodyMat = new THREE.MeshStandardMaterial({ color: 0xd9e1e8, metalness: 0.62, roughness: 0.3 });
  const cartPoleMat = new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.5 });
  const stripeAmberMat = new THREE.MeshStandardMaterial({
    map: createStripedCanopyTexture('#f59e0b', '#fef3c7', 10),
    roughness: 0.58,
  });
  const stripeBlueMat = new THREE.MeshStandardMaterial({
    map: createStripedCanopyTexture('#2563eb', '#fef3c7', 10),
    roughness: 0.58,
  });
  const cartWheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.16, 10);
  cartWheelGeo.rotateZ(Math.PI / 2);
  const makeHotDogCart = (): THREE.Group => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.25, 1.3), cartBodyMat);
    body.position.y = 1.05;
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 1.0), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.25 }));
    hood.position.set(-0.2, 1.82, 0);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.2), cartPoleMat);
    handle.position.set(1.38, 1.5, 0);
    const w1 = new THREE.Mesh(cartWheelGeo, benchIronMat);
    w1.position.set(-0.6, 0.45, 0.72);
    const w2 = w1.clone();
    w2.position.z = -0.72;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.35, 6), cartPoleMat);
    pole.position.y = 2.45;
    const umbrella = new THREE.Mesh(new THREE.ConeGeometry(2.15, 0.98, 10), rand() > 0.5 ? stripeAmberMat : stripeBlueMat);
    umbrella.position.y = 3.68;
    umbrella.castShadow = true;
    g.add(body, hood, handle, w1, w2, pole, umbrella);
    return g;
  };

  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x1e2c24, metalness: 0.55, roughness: 0.38 });
  const lampBulbMat = new THREE.MeshStandardMaterial({ color: 0xfff7d6, emissive: 0xffd266, emissiveIntensity: 0.8 });
  const lampBaseGeo = new THREE.CylinderGeometry(0.24, 0.36, 0.75, 8);
  const lampPoleGeo = new THREE.CylinderGeometry(0.1, 0.17, 4.1, 6);
  const lampArmGeo = new THREE.BoxGeometry(1.15, 0.1, 0.1);
  const lampBulbGeo = new THREE.SphereGeometry(0.38, 8, 8);
  const makeLampPost = (): THREE.Group => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(lampBaseGeo, lampPoleMat);
    base.position.y = 0.37;
    const pole = new THREE.Mesh(lampPoleGeo, lampPoleMat);
    pole.position.y = 2.45;
    const arm = new THREE.Mesh(lampArmGeo, lampPoleMat);
    arm.position.y = 4.35;
    const b1 = new THREE.Mesh(lampBulbGeo, lampBulbMat);
    b1.position.set(-0.55, 4.68, 0);
    const b2 = b1.clone();
    b2.position.x = 0.55;
    g.add(base, pole, arm, b1, b2);
    return g;
  };

  const hydrantMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.32 });
  const hydrantCapMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.25 });
  const hydrantBodyGeo = new THREE.CylinderGeometry(0.28, 0.35, 0.9, 8);
  const hydrantDomeGeo = new THREE.SphereGeometry(0.3, 8, 6);
  const hydrantNozzleGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.76, 6);
  hydrantNozzleGeo.rotateZ(Math.PI / 2);
  const makeFireHydrant = (): THREE.Group => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(hydrantBodyGeo, hydrantMat);
    body.position.y = 0.45;
    const cap = new THREE.Mesh(hydrantDomeGeo, hydrantMat);
    cap.position.y = 0.92;
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.18, 6), hydrantCapMat);
    nut.position.y = 1.24;
    const noz = new THREE.Mesh(hydrantNozzleGeo, hydrantCapMat);
    noz.position.y = 0.62;
    g.add(body, cap, nut, noz);
    return g;
  };

  const subwayMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45, metalness: 0.45 });
  const subwaySignMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
  const makeSubwayEntrance = (): THREE.Group => {
    const g = new THREE.Group();
    const stairs = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.6, 5.2), new THREE.MeshStandardMaterial({ color: 0x111827 }));
    stairs.position.y = 0.3;
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.8, 5.4), subwayMat);
    railL.position.set(-1.6, 1.1, 0);
    const railR = railL.clone();
    railR.position.x = 1.6;
    const backBar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.8, 0.24), subwayMat);
    backBar.position.set(0, 1.1, -2.6);
    const header = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.45, 0.38), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    header.position.set(0, 2.75, 2.5);
    const lamp1 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), subwaySignMat);
    lamp1.position.set(-1.6, 3.35, 2.5);
    const lamp2 = lamp1.clone();
    lamp2.position.x = 1.6;
    const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.6, 6), subwayMat);
    post1.position.set(-1.6, 1.9, 2.5);
    const post2 = post1.clone();
    post2.position.x = 1.6;
    g.add(stairs, railL, railR, backBar, header, post1, post2, lamp1, lamp2);
    return g;
  };

  const trafficMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.48, metalness: 0.35 });
  const sigRedMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const sigYelMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const sigGrnMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const makeTrafficLight = (): THREE.Group => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.7, 8), lampPoleMat);
    base.position.y = 0.35;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 6.2, 6), lampPoleMat);
    pole.position.y = 3.1;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 0.22), lampPoleMat);
    arm.position.set(2.0, 6.0, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.9, 0.65), trafficMat);
    box.position.set(3.4, 5.2, 0);
    const lensGeo = new THREE.SphereGeometry(0.2, 8, 8);
    const lr = new THREE.Mesh(lensGeo, sigRedMat);
    lr.position.set(3.4, 5.72, 0.3);
    const ly = new THREE.Mesh(lensGeo, sigYelMat);
    ly.position.set(3.4, 5.2, 0.3);
    const lg = new THREE.Mesh(lensGeo, sigGrnMat);
    lg.position.set(3.4, 4.68, 0.3);
    g.add(base, pole, arm, box, lr, ly, lg);
    return g;
  };

  const makeRowboat = (): THREE.Group => {
    const g = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: rand() > 0.5 ? 0xc0392b : 0xe8e2d5, roughness: 0.6 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.62, 3.0), hullMat);
    hull.position.y = 0.32;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.84, 1.0, 4), hullMat);
    bow.rotation.set(Math.PI / 2, Math.PI / 4, 0);
    bow.scale.set(1.0, 1.0, 0.52);
    bow.position.set(0, 0.32, 1.95);
    const stern = bow.clone();
    stern.rotation.x = -Math.PI / 2;
    stern.position.z = -1.95;
    const seat1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.45), benchWoodMat);
    seat1.position.set(0, 0.58, 0.65);
    const seat2 = seat1.clone();
    seat2.position.z = -0.65;
    const oar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 5), benchWoodMat);
    oar1.rotation.z = Math.PI / 2;
    oar1.rotation.y = 0.28;
    oar1.position.set(0, 0.68, 0.15);
    const oar2 = oar1.clone();
    oar2.rotation.y = -0.28;
    oar2.position.z = -0.2;
    g.add(hull, bow, stern, seat1, seat2, oar1, oar2);
    return g;
  };

  // Vehicles (Cabs, Sedans, Ranger SUVs, Delivery Vans, Buses, NYPD, FDNY!)
  const carBaseGeo = new THREE.BoxGeometry(2.2, 0.96, 4.65);
  const carCabinGeo = new THREE.BoxGeometry(1.88, 0.86, 2.35);
  const carWindshieldGeo = new THREE.BoxGeometry(1.96, 0.56, 2.1);
  const carBumperGeo = new THREE.BoxGeometry(2.28, 0.26, 0.28);
  const carLightGeo = new THREE.BoxGeometry(0.46, 0.22, 0.12);
  const carWheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 10);
  carWheelGeo.rotateZ(Math.PI / 2);
  const carHubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.38, 8);
  carHubGeo.rotateZ(Math.PI / 2);
  const cabSignGeo = new THREE.BoxGeometry(0.92, 0.34, 0.34);

  const busBodyGeo = new THREE.BoxGeometry(3.2, 3.4, 10.4);
  const busStripeGeo = new THREE.BoxGeometry(3.28, 0.72, 10.46);
  const busWinGeo = new THREE.BoxGeometry(3.26, 1.12, 8.9);
  const vanBodyGeo = new THREE.BoxGeometry(2.4, 2.05, 5.4);
  const vanCabGeo = new THREE.BoxGeometry(2.3, 1.2, 1.6);

  const yellowCabMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.28 });
  const cabSignMat = new THREE.MeshStandardMaterial({ color: 0xfff8cc, emissive: 0xffcc00, emissiveIntensity: 0.9 });
  const carGlassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.16, metalness: 0.65 });
  const carWheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.82, roughness: 0.2 });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff8d6 });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
  const busBodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 });
  const busStripeMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 });
  const busLedMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const fdnyMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.28 });
  const nypdMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 });
  const lightRedMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
  const lightBlueMat = new THREE.MeshBasicMaterial({ color: 0x2299ff });

  const sedanMats = [
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.32, metalness: 0.28 }),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.28 }),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.24 }),
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.32, metalness: 0.28 }),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.32, metalness: 0.32 }),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.32, metalness: 0.28 }),
  ];
  const rangerMat = new THREE.MeshStandardMaterial({ color: 0x2f6b3c, roughness: 0.48 });
  const vanMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 });

  const addCarLightsAndBumpers = (g: THREE.Group, halfW: number, halfL: number, yBase: number) => {
    const fB = new THREE.Mesh(carBumperGeo, chromeMat);
    fB.position.set(0, yBase, halfL);
    fB.scale.x = halfW / 1.1;
    const rB = fB.clone();
    rB.position.z = -halfL;
    g.add(fB, rB);
    for (const sx of [-halfW * 0.66, halfW * 0.66]) {
      const hl = new THREE.Mesh(carLightGeo, headlightMat);
      hl.position.set(sx, yBase + 0.34, halfL + 0.02);
      const tl = new THREE.Mesh(carLightGeo, taillightMat);
      tl.position.set(sx, yBase + 0.34, -halfL - 0.02);
      g.add(hl, tl);
    }
  };

  type VehicleKind = 'cab' | 'sedan' | 'ranger' | 'van' | 'bus' | 'nypd' | 'fdny';

  const makeVehicle = (kind: VehicleKind): THREE.Group => {
    const g = new THREE.Group();
    if (kind === 'bus') {
      const body = new THREE.Mesh(busBodyGeo, busBodyMat);
      body.position.y = 2.1;
      body.castShadow = true;
      const stripe = new THREE.Mesh(busStripeGeo, busStripeMat);
      stripe.position.y = 1.55;
      const win = new THREE.Mesh(busWinGeo, carGlassMat);
      win.position.y = 2.7;
      const led = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.36, 0.12), busLedMat);
      led.position.set(0, 3.45, 5.22);
      const ac1 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.36, 2.2), chromeMat);
      ac1.position.set(0, 3.98, 1.8);
      const ac2 = ac1.clone();
      ac2.position.z = -2.2;
      addCarLightsAndBumpers(g, 1.58, 5.22, 0.72);
      for (const [wx, wz] of [[-1.58, 3.1], [1.58, 3.1], [-1.58, -3.1], [1.58, -3.1]] as Array<[number, number]>) {
        const w = new THREE.Mesh(carWheelGeo, carWheelMat);
        w.position.set(wx, 0.44, wz);
        const h = new THREE.Mesh(carHubGeo, chromeMat);
        h.position.set(wx, 0.44, wz);
        g.add(w, h);
      }
      g.add(body, stripe, win, led, ac1, ac2);
      return g;
    }
    if (kind === 'fdny') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.6, 9.2), fdnyMat);
      body.position.y = 1.75;
      body.castShadow = true;
      const cabWin = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.9, 1.9), carGlassMat);
      cabWin.position.set(0, 2.25, 3.72);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.25, 9.25), busBodyMat);
      trim.position.y = 1.45;
      const ladder = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.35, 7.2), chromeMat);
      ladder.position.set(0, 3.25, -0.5);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 0.5), lightRedMat);
      bar.position.set(0, 3.25, 3.5);
      addCarLightsAndBumpers(g, 1.38, 4.66, 0.7);
      for (const [wx, wz] of [[-1.4, 2.7], [1.4, 2.7], [-1.4, -2.7], [1.4, -2.7]] as Array<[number, number]>) {
        const w = new THREE.Mesh(carWheelGeo, carWheelMat);
        w.position.set(wx, 0.46, wz);
        const h = new THREE.Mesh(carHubGeo, chromeMat);
        h.position.set(wx, 0.46, wz);
        g.add(w, h);
      }
      g.add(body, cabWin, trim, ladder, bar);
      return g;
    }
    if (kind === 'van') {
      const body = new THREE.Mesh(vanBodyGeo, vanMat);
      body.position.set(0, 1.38, -0.3);
      body.castShadow = true;
      const cab = new THREE.Mesh(vanCabGeo, busStripeMat);
      cab.position.set(0, 1.0, 2.2);
      const win = new THREE.Mesh(carWindshieldGeo, carGlassMat);
      win.position.set(0, 1.65, 1.4);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 4.2), chromeMat);
      rack.position.set(0, 2.48, -0.4);
      addCarLightsAndBumpers(g, 1.18, 3.02, 0.58);
      g.add(body, cab, win, rack);
    } else {
      const bodyMat =
        kind === 'cab'
          ? yellowCabMat
          : kind === 'ranger'
            ? rangerMat
            : kind === 'nypd'
              ? nypdMat
              : sedanMats[Math.floor(rand() * sedanMats.length)];
      const base = new THREE.Mesh(carBaseGeo, bodyMat);
      base.position.y = 0.82;
      base.castShadow = true;
      const cabin = new THREE.Mesh(carCabinGeo, bodyMat);
      cabin.position.set(0, 1.66, -0.15);
      const glass = new THREE.Mesh(carWindshieldGeo, carGlassMat);
      glass.position.set(0, 1.62, -0.15);
      addCarLightsAndBumpers(g, 1.1, 2.34, 0.52);
      g.add(base, cabin, glass);
      if (kind === 'cab') {
        const sign = new THREE.Mesh(cabSignGeo, cabSignMat);
        sign.position.set(0, 2.24, -0.1);
        const checker = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.18, 4.6), benchIronMat);
        checker.position.y = 0.86;
        g.add(sign, checker);
      } else if (kind === 'nypd') {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.35, 4.65), busStripeMat);
        stripe.position.y = 0.92;
        const barR = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.25, 0.35), lightRedMat);
        barR.position.set(-0.4, 2.24, -0.1);
        const barB = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.25, 0.35), lightBlueMat);
        barB.position.set(0.4, 2.24, -0.1);
        const pushBar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.65, 0.22), benchIronMat);
        pushBar.position.set(0, 0.72, 2.48);
        g.add(stripe, barR, barB, pushBar);
      } else if (kind === 'ranger') {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 1.9), benchIronMat);
        rack.position.set(0, 2.18, -0.15);
        const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 8), carWheelMat);
        spare.rotation.x = Math.PI / 2;
        spare.position.set(0, 1.05, -2.42);
        g.add(rack, spare);
      }
    }

    for (const [wx, wz] of [[-1.08, 1.35], [1.08, 1.35], [-1.08, -1.35], [1.08, -1.35]] as Array<[number, number]>) {
      const w = new THREE.Mesh(carWheelGeo, carWheelMat);
      w.position.set(wx, 0.42, wz);
      const h = new THREE.Mesh(carHubGeo, chromeMat);
      h.position.set(wx, 0.42, wz);
      g.add(w, h);
    }
    return g;
  };

  // Watercraft builders for Hudson River, East River & Upper Bay
  const wakeMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.42, depthWrite: false });
  const makeFerry = (): THREE.Group => {
    const g = new THREE.Group();
    const orange = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const deck1 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.2, 24), orange);
    deck1.position.y = 1.0;
    const win1 = new THREE.Mesh(new THREE.BoxGeometry(8.3, 0.72, 18), carGlassMat);
    win1.position.y = 1.4;
    const deck2 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.0, 20), orange);
    deck2.position.y = 3.1;
    const win2 = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.68, 15.5), carGlassMat);
    win2.position.y = 3.4;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.35, 20.5), white);
    rail.position.y = 4.25;
    const wheel = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.2, 6.2), white);
    wheel.position.set(0, 5.2, 1.5);
    const wheelWin = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.65, 6.3), carGlassMat);
    wheelWin.position.set(0, 5.4, 1.5);
    const stack1 = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 3.2, 8), white);
    stack1.position.set(-1.3, 5.8, -5.2);
    const stack2 = stack1.clone();
    stack2.position.x = 1.3;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 4.5, 6), chromeMat);
    mast.position.set(0, 8.2, 1.5);
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 18), wakeMat);
    wake.rotation.x = -Math.PI / 2;
    wake.position.set(0, 0.08, -19);
    g.add(deck1, win1, deck2, win2, rail, wheel, wheelWin, stack1, stack2, mast, wake);
    return g;
  };

  const makeTugboat = (): THREE.Group => {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.0, 10.2), fdnyMat);
    hull.position.y = 0.8;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(4.75, 0.36, 10.4), busBodyMat);
    trim.position.y = 1.65;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 4.4), busBodyMat);
    cabin.position.set(0, 3.0, 0.6);
    const cabWin = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.72, 4.5), carGlassMat);
    cabWin.position.set(0, 3.45, 0.6);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 2.8, 8), yellowCabMat);
    stack.position.set(0, 4.1, -2.5);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.55, 8), fdnyMat);
    band.position.set(0, 4.85, -2.5);
    const tireGeo = new THREE.TorusGeometry(0.45, 0.16, 6, 10);
    tireGeo.rotateY(Math.PI / 2);
    for (const tz of [-2.4, 0, 2.4]) {
      const tL = new THREE.Mesh(tireGeo, carWheelMat);
      tL.position.set(-2.38, 1.0, tz);
      const tR = tL.clone();
      tR.position.x = 2.38;
      g.add(tL, tR);
    }
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 10), wakeMat);
    wake.rotation.x = -Math.PI / 2;
    wake.position.set(0, 0.08, -9.5);
    g.add(hull, trim, cabin, cabWin, stack, band, wake);
    return g;
  };

  const makeSailboat = (): THREE.Group => {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.15, 7.2), busBodyMat);
    hull.position.y = 0.42;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.25, 7.3), busStripeMat);
    stripe.position.y = 0.78;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.65, 2.8), busBodyMat);
    cabin.position.set(0, 1.25, -0.4);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.32, 2.2, 4), busBodyMat);
    bow.rotation.set(Math.PI / 2, Math.PI / 4, 0);
    bow.scale.set(1, 1, 0.48);
    bow.position.set(0, 0.42, 4.6);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 9.8, 6), cartPoleMat);
    mast.position.set(0, 5.4, 0.2);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 3.8), cartPoleMat);
    boom.position.set(0, 2.0, -1.7);
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, side: THREE.DoubleSide });
    const sail = new THREE.Mesh(new THREE.ConeGeometry(3.4, 8.2, 3), sailMat);
    sail.scale.set(0.08, 1, 1);
    sail.position.set(0, 5.5, -1.6);
    const jib = new THREE.Mesh(new THREE.ConeGeometry(2.2, 6.4, 3), sailMat);
    jib.scale.set(0.08, 1, 1);
    jib.position.set(0, 4.4, 2.0);
    g.add(hull, stripe, cabin, bow, mast, boom, sail, jib);
    return g;
  };

  // === 7. POPULATE CENTRAL PARK (LEVEL 1) ===
  const isInSpawnClear = (x: number, z: number) => x * x + z * z < 8.5 * 8.5;
  const isInLake = (x: number, z: number) => {
    const dx = (x - 4) / 27;
    const dz = (z + 56) / 35;
    return dx * dx + dz * dz < 1.0;
  };
  const isOnParkRoad = (x: number, z: number) =>
    Math.abs(Math.abs(x) - 46) < 4.8 ||
    Math.abs(Math.abs(z) - 100) < 4.8 ||
    Math.abs(z - 18) < 4.2 ||
    Math.abs(z - 68) < 4.2;

  const parkLandmarkClearZones: Array<{ x: number; z: number; r: number }> = [
    { x: 0, z: -14, r: 9.5 },   // Bethesda Fountain
    { x: -34, z: -28, r: 11 },  // Belvedere Castle
    { x: 18, z: 44, r: 10 },    // Carousel
    { x: -22, z: 40, r: 9.5 },  // Great Lawn Baseball Field
    { x: 34, z: -48, r: 10.5 }, // Loeb Boathouse
  ];
  const isInParkLandmark = (x: number, z: number) =>
    parkLandmarkClearZones.some((l) => Math.hypot(x - l.x, z - l.z) < l.r);

  const personLegGeo = new THREE.BoxGeometry(0.18, 0.52, 0.18);
  const personTorsoGeo = new THREE.BoxGeometry(0.48, 0.58, 0.28);
  const personArmGeo = new THREE.BoxGeometry(0.15, 0.48, 0.15);
  const personHeadGeo = new THREE.SphereGeometry(0.24, 8, 8);
  const personHairGeo = new THREE.SphereGeometry(0.255, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const hairMats = [
    new THREE.MeshStandardMaterial({ color: 0x2c1b12, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0x5c3822, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0xb58845, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.72 }), // baseball cap!
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.72 }),
  ];
  const skinMats = [
    new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.75 }),
    new THREE.MeshStandardMaterial({ color: 0xe0ac69, roughness: 0.75 }),
    new THREE.MeshStandardMaterial({ color: 0xc68642, roughness: 0.75 }),
    new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.75 }),
    new THREE.MeshStandardMaterial({ color: 0xffdbac, roughness: 0.75 }),
  ];
  const outfitColors = [
    0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7,
    0xec4899, 0x06b6d4, 0xf97316, 0xe2e8f0, 0x1e293b,
  ];
  const outfitMats = outfitColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
  const personLabels = ['Park Jogger', 'NYC Tourist', 'Picnic Goer', 'Dog Walker', 'Street Musician', 'New Yorker', 'Sightseer'];

  const makePerson = (): THREE.Group => {
    const g = new THREE.Group();
    const shirtMat = outfitMats[Math.floor(rand() * outfitMats.length)];
    const skinMat = skinMats[Math.floor(rand() * skinMats.length)];
    const legL = new THREE.Mesh(personLegGeo, pantsMat);
    legL.position.set(-0.13, 0.26, 0);
    const legR = new THREE.Mesh(personLegGeo, pantsMat);
    legR.position.set(0.13, 0.26, 0);
    const torso = new THREE.Mesh(personTorsoGeo, shirtMat);
    torso.position.y = 0.8;
    const armL = new THREE.Mesh(personArmGeo, shirtMat);
    armL.position.set(-0.32, 0.82, 0);
    const armR = new THREE.Mesh(personArmGeo, shirtMat);
    armR.position.set(0.32, 0.82, 0);
    const head = new THREE.Mesh(personHeadGeo, skinMat);
    head.position.y = 1.32;
    const hair = new THREE.Mesh(personHairGeo, hairMats[Math.floor(rand() * hairMats.length)]);
    hair.position.y = 1.36;
    g.add(legL, legR, torso, armL, armR, head, hair);
    return g;
  };

  const spawnPerson = (x: number, z: number, zone: 'park' | 'nyc', labelOverride?: string) => {
    const pMesh = makePerson();
    const ang = rand() * Math.PI * 2;
    pMesh.rotation.y = ang;
    const item = addItem(
      labelOverride ?? personLabels[Math.floor(rand() * personLabels.length)],
      pMesh,
      x,
      0,
      z,
      zone,
      0.95,
      1.5,
      0.045
    );
    const spd = 2.8 + rand() * 3.8;
    item.person = {
      vx: Math.cos(ang) * spd,
      vz: Math.sin(ang) * spd,
      bobPhase: rand() * Math.PI * 2,
      speed: spd,
    };
  };

  // Dense starting crowds right in Central Park (Level 1!)
  for (let i = 0; i < 240; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = 5.5 + Math.pow(rand(), 0.72) * 48;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    if (Math.abs(x) > parkW / 2 - 4 || Math.abs(z) > parkL / 2 - 4 || isInLake(x, z) || isOnParkRoad(x, z) || isInParkLandmark(x, z)) continue;
    spawnPerson(x, z, 'park');
  }
  for (let i = 0; i < 220; i++) {
    const x = (rand() - 0.5) * (parkW - 10);
    const z = (rand() - 0.5) * (parkL - 12);
    if (isInSpawnClear(x, z) || isInLake(x, z) || isOnParkRoad(x, z) || isInParkLandmark(x, z)) continue;
    spawnPerson(x, z, 'park');
  }

  // Bustling NYC sidewalk crowds along Fifth Ave, CPW, Times Square, Midtown, & Battery Park!
  for (let i = 0; i < 160; i++) {
    let x: number;
    let z: number;
    if (i < 90) {
      const avX = i % 4 === 0 ? -66 : i % 4 === 1 ? 66 : i % 4 === 2 ? -114 : 114;
      x = avX + (rand() > 0.5 ? 7.8 : -7.8) + (rand() - 0.5) * 1.4;
      z = (rand() - 0.5) * 410;
    } else if (i < 130) {
      // Times Square & 42nd St crowds!
      x = -125 + rand() * 210;
      z = 165 + (rand() - 0.5) * 18;
    } else {
      // Battery Park & Lower Manhattan crowds
      x = (rand() - 0.5) * 120;
      z = 258 + rand() * 18;
    }
    if (!isOnManhattan(x, z, 6)) continue;
    spawnPerson(x, z, 'nyc', i >= 90 && i < 130 ? 'Times Sq Tourist' : 'NYC Commuter');
  }

  // Spawn lane traffic helper with right-hand lane centering!
  interface RoadLane {
    axis: 'x' | 'z';
    fixed: number;
    min: number;
    max: number;
    count: number;
    zone: 'park' | 'nyc';
    allowBus: boolean;
    offset?: number;
  }

  const spawnVehiclesOnLanes = (lanes: RoadLane[]) => {
    for (const lane of lanes) {
      const laneOff = lane.offset ?? 2.2;
      for (let i = 0; i < lane.count; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const sideOff = dir * laneOff;
        let kind: VehicleKind;
        if (lane.allowBus && i === 0) {
          kind = 'bus';
        } else if (lane.zone === 'nyc' && i === 3) {
          kind = 'nypd';
        } else if (lane.zone === 'nyc' && lane.allowBus && i === 5) {
          kind = 'fdny';
        } else if (i % 5 === 1) {
          kind = 'van';
        } else if (lane.zone === 'park' && i % 4 === 2) {
          kind = 'ranger';
        } else if (i % 2 === 0) {
          kind = 'cab';
        } else {
          kind = 'sedan';
        }

        const veh = makeVehicle(kind);
        const posAlong = lane.min + ((i + 0.5) / lane.count) * (lane.max - lane.min);
        const x = lane.axis === 'z' ? lane.fixed + sideOff : posAlong;
        const z = lane.axis === 'z' ? posAlong : lane.fixed - sideOff;
        veh.rotation.y = lane.axis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI;

        const spec: Record<VehicleKind, { name: string; r: number; req: number; grow: number; spd: number }> = {
          cab: { name: 'NYC Yellow Cab', r: 2.3, req: 3.4, grow: 0.16, spd: 19 + rand() * 8 },
          sedan: { name: 'City Sedan', r: 2.2, req: 3.4, grow: 0.15, spd: 18 + rand() * 9 },
          ranger: { name: 'Park Ranger SUV', r: 2.5, req: 3.8, grow: 0.18, spd: 16 + rand() * 6 },
          van: { name: 'NYC Delivery Van', r: 3.0, req: 4.5, grow: 0.24, spd: 14 + rand() * 5 },
          nypd: { name: 'NYPD Police Cruiser', r: 2.4, req: 3.8, grow: 0.2, spd: 24 + rand() * 6 },
          fdny: { name: 'FDNY Fire Truck', r: 4.4, req: 6.8, grow: 0.45, spd: 15 + rand() * 4 },
          bus: { name: 'NYC MTA Bus', r: 4.8, req: 7.2, grow: 0.5, spd: 11 + rand() * 3 },
        };
        const s = spec[kind];
        const item = addItem(s.name, veh, x, 0, z, lane.zone, s.r, s.req, s.grow);
        item.patrol = {
          axis: lane.axis,
          min: lane.min,
          max: lane.max,
          speed: s.spd,
          dir,
          laneCenter: lane.fixed,
          laneOffset: laneOff,
        };
      }
    }
  };

  // Central Park Loop & Transverse traffic (Level 1)
  spawnVehiclesOnLanes([
    { axis: 'z', fixed: -46, min: -96, max: 96, count: 7, zone: 'park', allowBus: false, offset: 1.65 },
    { axis: 'z', fixed: 46, min: -96, max: 96, count: 7, zone: 'park', allowBus: false, offset: 1.65 },
    { axis: 'x', fixed: -100, min: -44, max: 44, count: 4, zone: 'park', allowBus: false, offset: 1.65 },
    { axis: 'x', fixed: 100, min: -44, max: 44, count: 4, zone: 'park', allowBus: false, offset: 1.65 },
    { axis: 'x', fixed: 18, min: -50, max: 50, count: 6, zone: 'park', allowBus: false, offset: 1.5 },
    { axis: 'x', fixed: 68, min: -50, max: 50, count: 6, zone: 'park', allowBus: false, offset: 1.5 },
  ]);

  // Park props
  for (let i = 0; i < 34; i++) {
    const x = (rand() - 0.5) * (parkW - 14);
    const z = (rand() - 0.5) * (parkL - 16);
    if (isInSpawnClear(x, z) || isInLake(x, z) || isOnParkRoad(x, z) || isInParkLandmark(x, z)) continue;
    const kind = i % 3;
    if (kind === 0) {
      const m = makeBench();
      m.rotation.y = rand() * Math.PI * 2;
      addItem('Park Bench', m, x, 0, z, 'park', 1.5, 2.0, 0.14);
    } else if (kind === 1) {
      const m = makeHotDogCart();
      m.rotation.y = rand() * Math.PI * 2;
      addItem('NYC Hot Dog Cart', m, x, 0, z, 'park', 2.0, 2.4, 0.22);
    } else {
      addItem('Central Park Lamp', makeLampPost(), x, 0, z, 'park', 1.8, 2.2, 0.16);
    }
  }

  // Rowboats on Central Park Lake
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + rand() * 0.4;
    const r = 6 + rand() * 16;
    const boat = makeRowboat();
    boat.rotation.y = rand() * Math.PI * 2;
    addItem('Central Park Rowboat', boat, 4 + Math.cos(ang) * r, 0.08, -56 + Math.sin(ang) * r * 1.25, 'park', 1.9, 2.5, 0.22);
  }

  // Lush Central Park Trees
  for (let i = 0; i < 130; i++) {
    const x = (rand() - 0.5) * (parkW - 8);
    const z = (rand() - 0.5) * (parkL - 10);
    if (isInSpawnClear(x, z) || isInLake(x, z) || isOnParkRoad(x, z) || isInParkLandmark(x, z)) continue;
    if (x < -8 && x > -34 && z > 22 && z < 56) continue;
    const tier = rand();
    if (tier < 0.45) {
      addItem('Park Sapling', makeTree(0.9 + rand() * 0.35, rand() > 0.65), x, 0, z, 'park', 2.2, 2.4, 0.19);
    } else if (tier < 0.82) {
      addItem('Central Park Oak', makeTree(1.35 + rand() * 0.4, rand() > 0.6), x, 0, z, 'park', 3.4, 3.8, 0.26);
    } else {
      addItem('Giant Elm Tree', makeTree(1.9 + rand() * 0.45, rand() > 0.5), x, 0, z, 'park', 4.6, 5.2, 0.34);
    }
  }

  // Central Park Iconic Landmarks (Level 1)
  {
    const f = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0xd6cab8, roughness: 0.7 });
    const waterM = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.16, metalness: 0.25 });
    const sprayMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.65 });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.4, 1.3, 24), stone);
    basin.position.y = 0.65;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.35, 8, 24), stone);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.3;
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 1.38, 24), waterM);
    pool.position.y = 0.7;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.5, 4.2, 12), stone);
    pillar.position.y = 2.6;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 0.85, 1.1, 16), stone);
    bowl.position.y = 4.6;
    const upperPool = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 0.25, 16), waterM);
    upperPool.position.y = 5.15;
    const spray = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.0, 12, 1, true), sprayMat);
    spray.rotation.x = Math.PI;
    spray.position.y = 5.8;
    const verdigris = new THREE.MeshStandardMaterial({ color: 0x5f8f7b, metalness: 0.45, roughness: 0.35 });
    const angelBody = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.8, 8), verdigris);
    angelBody.position.y = 6.2;
    const angelHead = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), verdigris);
    angelHead.position.y = 7.3;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 0.14), verdigris);
    wingL.position.set(-0.65, 6.6, -0.2);
    wingL.rotation.z = 0.45;
    const wingR = wingL.clone();
    wingR.position.x = 0.65;
    wingR.rotation.z = -0.45;
    f.add(basin, rim, pool, pillar, bowl, upperPool, spray, angelBody, angelHead, wingL, wingR);
    addItem('Bethesda Fountain', f, 0, 0, -14, 'park', 5.8, 5.2, 0.85, true);
  }
  {
    const c = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0x9b958b, roughness: 0.88 });
    const darkWin = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x3c4d5e, roughness: 0.62 });
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.4, 8.2), stone);
    terrace.position.y = 0.7;
    const keep = new THREE.Mesh(new THREE.BoxGeometry(8.2, 7.2, 6.0), stone);
    keep.position.y = 4.9;
    keep.castShadow = true;
    for (const wx of [-2.4, 0, 2.4]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.1, 6.18), darkWin);
      win.position.set(wx, 5.2, 0);
      c.add(win);
    }
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 10.5, 8), stone);
    turret.position.set(-3.4, 5.9, 2.6);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.35, 12.8, 10), stone);
    tower.position.set(2.5, 7.1, 0);
    tower.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.35, 1.1, 10), stone);
    collar.position.set(2.5, 13.6, 0);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.65, 3.8, 10), roof);
    spire.position.set(2.5, 16.0, 0);
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 6), stone);
    flagPole.position.set(2.5, 19.1, 0);
    const pennant = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 0.08), fdnyMat);
    pennant.position.set(3.5, 20.1, 0);
    c.add(terrace, keep, turret, tower, collar, spire, flagPole, pennant);
    addItem('Belvedere Castle', c, -34, 0, -28, 'park', 7.2, 6.8, 1.15, true);
  }
  {
    const p = new THREE.Group();
    const cream = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });
    const tentMat = new THREE.MeshStandardMaterial({
      map: createStripedCanopyTexture('#dc2626', '#fef3c7', 12),
      roughness: 0.52,
    });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.5, 0.7, 20), benchWoodMat);
    deck.position.y = 0.35;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 4.2, 12), cream);
    core.position.y = 2.6;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.2, 6), goldMat);
      post.position.set(Math.cos(a) * 5.8, 2.6, Math.sin(a) * 5.8);
      const horse = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.8, 1.5),
        i % 2 === 0 ? busBodyMat : yellowCabMat
      );
      horse.position.set(Math.cos(a) * 4.7, 1.9 + (i % 2) * 0.45, Math.sin(a) * 4.7);
      horse.rotation.y = -a;
      p.add(post, horse);
    }
    const cornice = new THREE.Mesh(new THREE.CylinderGeometry(7.1, 7.1, 0.7, 20), cream);
    cornice.position.y = 4.9;
    const dome = new THREE.Mesh(new THREE.ConeGeometry(7.6, 4.1, 20), tentMat);
    dome.position.y = 7.3;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), goldMat);
    finial.position.y = 9.6;
    p.add(deck, core, cornice, dome, finial);
    addItem('Central Park Carousel', p, 18, 0, 44, 'park', 6.5, 6.0, 0.95, true);
  }
  {
    const b = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.4 });
    const dirt = new THREE.MeshStandardMaterial({ color: 0xc29361, roughness: 0.95 });
    const diamond = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 8.5), dirt);
    diamond.rotation.x = -Math.PI / 2;
    diamond.rotation.z = Math.PI / 4;
    diamond.position.set(0, 0.08, -2.2);
    const fence = new THREE.Mesh(new THREE.BoxGeometry(9.2, 4.6, 0.3), new THREE.MeshStandardMaterial({ color: 0x64748b, wireframe: true }));
    fence.position.y = 2.3;
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.8, 6), metal);
    postL.position.set(-4.6, 2.4, 0);
    const postR = postL.clone();
    postR.position.x = 4.6;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.24, 0.24), metal);
    topBar.position.y = 4.7;
    for (let s = 0; s < 3; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.8 + s * 0.7, 1.3), benchWoodMat);
      step.position.set(0, (0.8 + s * 0.7) / 2, 2.8 + s * 1.25);
      b.add(step);
    }
    b.add(diamond, fence, postL, postR, topBar);
    addItem('Great Lawn Baseball Field', b, -22, 0, 40, 'park', 5.5, 5.0, 0.8, true);
  }
  {
    const bh = new THREE.Group();
    const cream = new THREE.MeshStandardMaterial({ color: 0xe6d5b8, roughness: 0.72 });
    const green = new THREE.MeshStandardMaterial({ color: 0x2f6849, roughness: 0.58 });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(11, 5.0, 6.2), cream);
    wall.position.y = 2.5;
    for (const wx of [-3.6, -1.2, 1.2, 3.6]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 6.4), carGlassMat);
      win.position.set(wx, 2.6, 0);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.6, 8), cream);
      col.position.set(wx, 2.3, 3.85);
      bh.add(win, col);
    }
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 6.8, 2.6, 4), green);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.38, 1, 0.88);
    roof.position.y = 6.3;
    const dock = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.45, 2.4), benchWoodMat);
    dock.position.set(0, 0.25, 4.1);
    bh.add(wall, roof, dock);
    addItem('Loeb Boathouse', bh, 34, 0, -48, 'park', 6.5, 6.4, 1.0, true);
  }

  // === 8. POPULATE NEW YORK CITY TRAFFIC (STRICTLY ALIGNED ON PAVED AVENUES & STREETS!) ===
  spawnVehiclesOnLanes([
    { axis: 'z', fixed: -162, min: -222, max: 204, count: 6, zone: 'nyc', allowBus: false }, // West Side Hwy
    { axis: 'z', fixed: -114, min: -234, max: 240, count: 8, zone: 'nyc', allowBus: true },  // Amsterdam Ave
    // CPW split cleanly around Columbus Circle roundabout at (-66, 122)
    { axis: 'z', fixed: -66, min: -234, max: 106, count: 6, zone: 'nyc', allowBus: true },
    { axis: 'z', fixed: -66, min: 138, max: 244, count: 4, zone: 'nyc', allowBus: true },
    { axis: 'z', fixed: 0, min: -234, max: -130, count: 3, zone: 'nyc', allowBus: false },  // Lenox Ave (Harlem)
    { axis: 'z', fixed: 0, min: 130, max: 244, count: 4, zone: 'nyc', allowBus: false },    // Lower Fifth Ave
    { axis: 'z', fixed: 66, min: -234, max: 244, count: 9, zone: 'nyc', allowBus: true },    // Fifth Avenue
    { axis: 'z', fixed: 114, min: -234, max: 240, count: 8, zone: 'nyc', allowBus: true },   // Park / Lex Ave
    { axis: 'z', fixed: 162, min: -222, max: 204, count: 6, zone: 'nyc', allowBus: false },  // FDR Drive
    { axis: 'x', fixed: -222, min: -158, max: 158, count: 5, zone: 'nyc', allowBus: false }, // 145th St
    { axis: 'x', fixed: -172, min: -158, max: 158, count: 6, zone: 'nyc', allowBus: true },  // 125th St
    { axis: 'x', fixed: -122, min: -158, max: 158, count: 6, zone: 'nyc', allowBus: true },  // 110th St
    // 59th St split cleanly around Columbus Circle roundabout at (-66, 122)
    { axis: 'x', fixed: 122, min: -158, max: -82, count: 2, zone: 'nyc', allowBus: false },
    { axis: 'x', fixed: 122, min: -50, max: 158, count: 6, zone: 'nyc', allowBus: true },
    { axis: 'x', fixed: 172, min: -158, max: 158, count: 7, zone: 'nyc', allowBus: true },   // 42nd St
    { axis: 'x', fixed: 216, min: -158, max: 158, count: 6, zone: 'nyc', allowBus: true },   // 14th / Canal St
  ]);

  // === 9. ICONIC NYC HERO LANDMARKS (DEDICATED NON-OVERLAPPING LOTS!) ===
  const reservedLots: Array<{ x: number; z: number; r: number }> = [];
  const addLandmark = (
    name: string,
    mesh: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    itemRadius: number,
    requiredRadius: number,
    growthValue: number,
    reserveRadius = 24
  ) => {
    reservedLots.push({ x, z, r: reserveRadius });
    addItem(name, mesh, x, y, z, 'nyc', itemRadius, requiredRadius, growthValue, true);
  };

  // Around Central Park Edge (immediately discoverable exiting Level 1!)
  addLandmark('Columbus Circle', makeColumbusCircle(), -66, 0, 122, 6.2, 12.2, 1.25, 16);
  addLandmark('Guggenheim Museum', makeGuggenheim(), 90, 0, -97, 11.5, 12.8, 1.4, 21);
  addLandmark('The Plaza Hotel', makePlazaHotel(landmarkAssets), 33, 0, 147, 14.5, 13.2, 1.5, 25);
  addLandmark('Museum of Natural History', makeNaturalHistory(landmarkAssets), -90, 0, -47, 13.5, 13.5, 1.55, 22);
  addLandmark('The Metropolitan Museum', makeTheMet(), 90, 0, -47, 14.0, 14.0, 1.65, 22);

  // Harlem & Upper Manhattan
  addLandmark('Apollo Theater', makeApolloTheater(landmarkAssets), -33, 0, -197, 11.8, 12.6, 1.4, 22);
  addLandmark('Columbia Low Library', makeColumbiaLibrary(), -90, 0, -197, 13.2, 13.6, 1.5, 22);
  addLandmark('Cathedral of St. John', makeCathedralStJohn(landmarkAssets), 33, 0, -197, 14.5, 14.2, 1.6, 22);

  // Midtown Manhattan
  addLandmark('Times Square TKTS', makeTktsPlaza(landmarkAssets), -90, 0, 147, 12.5, 13.5, 1.55, 21);
  addLandmark('Grand Central Terminal', makeGrandCentral(landmarkAssets), 90, 0, 147, 14.0, 14.8, 1.75, 21);
  addLandmark('MetLife Tower', makeMetLifeTower(landmarkAssets), 138, 0, 147, 14.2, 17.5, 1.55, 21);
  addLandmark('One Times Square', makeTimesSquareTower(landmarkAssets), -90, 0, 194, 13.0, 16.0, 1.85, 20);
  addLandmark('Flatiron Building', makeFlatiron(landmarkAssets), 90, 0, 194, 11.5, 15.2, 1.65, 20);
  addLandmark('Madison Square Garden', makeMadisonSquareGarden(), -138, 0, 194, 14.0, 15.8, 1.8, 20);
  addLandmark('Rockefeller Center', makeRockefeller(landmarkAssets), -33, 0, 147, 16.5, 16.5, 2.0, 26);
  addLandmark('Chrysler Building', makeChrysler(landmarkAssets), 138, 0, 194, 16.0, 19.5, 2.25, 20);
  addLandmark('Empire State Building', makeEmpireState(landmarkAssets), 33, 0, 194, 18.0, 20.5, 2.5, 26);

  // Downtown, Financial District & Battery Park
  addLandmark('Washington Square Arch', makeWashingtonSquareArch(), -90, 0, 238, 12.0, 12.6, 1.45, 20);
  addLandmark('Castle Clinton', makeCastleClinton(), 0, 0, 266, 9.2, 12.8, 1.3, 18);
  addLandmark('Wall Street NYSE', makeNYSE(), 33, 0, 238, 13.5, 14.5, 1.75, 24);
  addLandmark('One World Trade Center', makeOneWTC(landmarkAssets), -33, 0, 238, 18.5, 21.0, 2.6, 26);

  // Harbor Islands & West Side Pier
  addLandmark('Ellis Island Museum', makeEllisIslandMuseum(landmarkAssets), -258, 0.2, 248, 16.5, 15.0, 1.9, 28);
  addLandmark('USS Intrepid Carrier', makeIntrepidCarrier(), -218, -0.1, 164, 17.5, 16.5, 2.0, 26);
  addLandmark('Statue of Liberty', makeStatueOfLiberty(), -168, 0.25, 318, 15.5, 17.5, 2.35, 30);

  // ALL 4 Iconic NYC Bridges (spanning shoreline-to-shoreline!)
  addLandmark('Queensboro Bridge', makeQueensboroBridge(), 264, -0.1, 122, 22.0, 19.0, 2.2, 18);
  addLandmark('Manhattan Bridge', makeManhattanBridge(), 264, -0.1, 172, 22.0, 19.5, 2.3, 18);
  addLandmark('Brooklyn Bridge', makeBrooklynBridge(), 264, -0.1, 216, 24.0, 20.5, 2.55, 18);
  addLandmark('George Washington Bridge', makeGeorgeWashingtonBridge(), -264, -0.1, -172, 24.0, 21.0, 2.5, 18);

  // === 10. MANHATTAN CITY BLOCK BUILDINGS (EXACT BAY ALIGNMENT — ZERO ROAD OVERLAP!) ===
  const waterTowerWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c5434, roughness: 0.9 });
  const waterTowerCapMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });
  const hvacMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.45, roughness: 0.55 });
  const wtCylGeo = new THREE.CylinderGeometry(1.3, 1.3, 2.4, 8);
  const wtCapGeo = new THREE.ConeGeometry(1.55, 1.0, 8);
  const wtLegGeo = new THREE.BoxGeometry(0.18, 2.0, 0.18);
  const hvacGeo = new THREE.BoxGeometry(2.4, 1.2, 1.8);

  const bayXs = [-138, -90, -33, 33, 90, 138];
  const bayZs = [-197, -147, -97, -47, 3, 53, 100, 147, 194, 238];

  const isBayReserved = (x: number, z: number) =>
    reservedLots.some((l) => Math.hypot(x - l.x, z - l.z) < l.r);

  for (const bx of bayXs) {
    for (const bz of bayZs) {
      // Skip Central Park footprint
      if (Math.abs(bx) < 60 && Math.abs(bz) < 118) continue;
      // Skip dedicated landmark block bays
      if (isBayReserved(bx, bz)) continue;
      // Skip lots outside tapered Lower Manhattan shoreline
      if (!isOnManhattan(bx, bz, 15)) continue;

      const isWideBay = Math.abs(bx) === 33;
      const subPositions: Array<{ x: number; z: number; maxW: number; maxD: number }> = isWideBay
        ? [
            { x: bx - 12, z: bz, maxW: 15, maxD: 21 },
            { x: bx + 12, z: bz, maxW: 15, maxD: 21 },
          ]
        : [
            { x: bx - 7.8, z: bz, maxW: 11.8, maxD: 20 },
            { x: bx + 7.8, z: bz, maxW: 11.8, maxD: 20 },
          ];

      for (const slot of subPositions) {
        if (!isOnManhattan(slot.x, slot.z, 11)) continue;
        const isMidtown = bz >= 122 && bz <= 208;
        const isFidi = bz > 208;
        const isParkEdge = Math.abs(bx) === 90 && Math.abs(bz) <= 110;
        const isHarlem = bz < -122;

        let w: number;
        let d: number;
        let h: number;
        let label: string;
        let reqR: number;
        let growth: number;
        let matIdx: number;

        const roll = rand();
        if (isParkEdge && roll < 0.65) {
          // Moderate-height UWS/UES brownstones & townhouses (absorbable right at start of Phase 2, keeps title camera clean!)
          w = Math.min(slot.maxW, 8.6 + rand() * 3.0);
          d = Math.min(slot.maxD, 11.0 + rand() * 6.5);
          h = 12 + rand() * 11;
          label = rand() > 0.5 ? 'NYC Brownstone' : 'Manhattan Townhouse';
          reqR = 8.4 + (h - 12) * 0.24;
          growth = 0.44;
          matIdx = 2;
        } else if (isHarlem || (!isMidtown && !isFidi && roll < 0.88)) {
          w = Math.min(slot.maxW, 9.6 + rand() * 3.2);
          d = Math.min(slot.maxD, 12.0 + rand() * 6.8);
          h = isHarlem ? 15 + rand() * 14 : 18 + rand() * 16;
          label = isHarlem ? 'Harlem Apartment' : rand() > 0.5 ? 'Fifth Ave Apartment' : 'Upper West Tower';
          reqR = 10.6 + (h - 15) * 0.22;
          growth = 0.58;
          matIdx = rand() > 0.45 ? 1 : 2;
        } else {
          w = Math.min(slot.maxW, 10.4 + rand() * 3.4);
          d = Math.min(slot.maxD, 12.5 + rand() * 7.2);
          h = (isMidtown ? 32 : isFidi ? 36 : 26) + rand() * (isMidtown ? 28 : isFidi ? 32 : 18);
          label = isFidi ? 'Wall St Skyscraper' : isMidtown ? 'Midtown Skyscraper' : 'Manhattan High-Rise';
          reqR = 14.0 + (h - 26) * 0.18;
          growth = 0.82;
          matIdx = rand() > 0.4 ? 0 : 3;
        }

        const bGroup = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), buildingMats[matIdx]);
        body.position.y = h / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        bGroup.add(body);

        // Crisp rooftop parapet lip trim & ground-level cornice band
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.75, d + 0.5), roofMat);
        parapet.position.y = h + 0.35;
        bGroup.add(parapet);

        if (h < 28 && rand() > 0.38) {
          // Iconic NYC wooden water tower standing on 4 steel stilts!
          const wtx = w * 0.2;
          const wtz = d * 0.2;
          for (const [lx, lz] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]] as Array<[number, number]>) {
            const leg = new THREE.Mesh(wtLegGeo, waterTowerCapMat);
            leg.position.set(wtx + lx, h + 1.1, wtz + lz);
            bGroup.add(leg);
          }
          const wt = new THREE.Mesh(wtCylGeo, waterTowerWoodMat);
          wt.position.set(wtx, h + 3.2, wtz);
          const cap = new THREE.Mesh(wtCapGeo, waterTowerCapMat);
          cap.position.set(wtx, h + 4.9, wtz);
          bGroup.add(wt, cap);
          if (rand() > 0.45) {
            const hvac = new THREE.Mesh(hvacGeo, hvacMat);
            hvac.position.set(-w * 0.2, h + 0.9, -d * 0.2);
            bGroup.add(hvac);
          }
        } else if (h >= 30) {
          const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, h * 0.14, d * 0.62), buildingMats[matIdx]);
          crown.position.y = h + h * 0.07;
          crown.castShadow = true;
          const crownCap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.66, 0.6, d * 0.66), roofMat);
          crownCap.position.y = h + h * 0.14 + 0.25;
          bGroup.add(crown, crownCap);
          const hvac = new THREE.Mesh(hvacGeo, hvacMat);
          hvac.position.set(w * 0.32, h + 0.9, 0);
          bGroup.add(hvac);
          if (h > 50 && rand() > 0.52) {
            const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 9.5, 6), chromeMat);
            spire.position.y = h + h * 0.14 + 4.75;
            bGroup.add(spire);
          }
        } else {
          const hvac = new THREE.Mesh(hvacGeo, hvacMat);
          hvac.position.set(0, h + 0.9, 0);
          bGroup.add(hvac);
        }

        addItem(label, bGroup, slot.x, 0, slot.z, 'nyc', Math.max(w, d, h * 0.36) * 0.5, reqR, growth);
      }
    }
  }

  // === 11. NYC SIDEWALK PROPS, SUBWAYS, TRAFFIC LIGHTS, WATERFRONT TREES ===
  // Street lamps & traffic lights at major Manhattan intersections
  for (const ix of [-114, -66, 0, 66, 114]) {
    for (const iz of [-172, -122, 122, 172, 216]) {
      if (ix === 0 && (iz === -122 || iz === 122)) continue;
      if (ix === -66 && iz === 122) continue;
      if (!isOnManhattan(ix + 7.2, iz + 7.2, 6)) continue;
      const tl = makeTrafficLight();
      tl.rotation.y = Math.PI / 2;
      addItem('NYC Traffic Light', tl, ix - 7.0, 0, iz - 7.0, 'nyc', 1.8, 3.0, 0.12);
    }
  }
  // Subway entrances near key hubs
  const subwaySpots: Array<[number, number]> = [
    [-74, 132], [74, 132], [-106, 180], [106, 162], [-26, 180], [26, 164],
    [74, 206], [-74, 226], [74, -130], [-74, -130], [-106, -162], [106, -182],
  ];
  for (const [sx, sz] of subwaySpots) {
    if (!isOnManhattan(sx, sz, 6)) continue;
    addItem('NYC Subway Entrance', makeSubwayEntrance(), sx, 0, sz, 'nyc', 2.4, 4.2, 0.22);
  }
  // Fire hydrants & hot dog carts & sidewalk lamps lining major avenues
  for (const avX of [-114, -66, 66, 114]) {
    for (let z = -205; z <= 220; z += 44) {
      if (!isOnManhattan(avX + 7.8, z, 6)) continue;
      addItem('NYC Fire Hydrant', makeFireHydrant(), avX + 7.6, 0, z, 'nyc', 0.9, 1.5, 0.08);
      if (z % 88 === 0) {
        addItem('Street Hot Dog Cart', makeHotDogCart(), avX - 7.8, 0, z + 8, 'nyc', 2.0, 2.4, 0.18);
      }
      addItem('NYC Street Lamp', makeLampPost(), avX + 7.4, 0, z - 12, 'nyc', 1.8, 2.2, 0.12);
    }
  }
  // Lush trees along waterfront esplanades, Battery Park, Roosevelt Island & Liberty Island!
  for (let z = -215; z <= 195; z += 26) {
    addItem('Hudson Park Tree', makeTree(1.0 + rand() * 0.4, false), -174.5, 0, z, 'nyc', 2.4, 2.8, 0.18);
    addItem('East River Tree', makeTree(1.0 + rand() * 0.4, false), 174.5, 0, z, 'nyc', 2.4, 2.8, 0.18);
  }
  for (const [tx, tz] of [
    [-38, 266], [-22, 272], [22, 272], [38, 266], [-62, 262], [62, 262],
    [-184, 304], [-152, 304], [-186, 330], [-150, 330],
    [258, -60], [258, -30], [258, 0], [258, 35], [258, 70], [258, 102],
  ]) {
    addItem('Waterfront Oak Tree', makeTree(1.1 + rand() * 0.35, false), tx, 0, tz, 'nyc', 2.6, 3.0, 0.18);
  }

  // === 12. HARBOR & RIVER WATERCRAFT (STATEN ISLAND FERRY, TUGBOATS, SAILBOATS!) ===
  const ferryRoutes: Array<{ x: number; min: number; max: number; name: string }> = [
    { x: -232, min: -140, max: 130, name: 'Staten Island Ferry' },
    { x: 214, min: -160, max: 95, name: 'NYC East River Ferry' },
  ];
  for (const r of ferryRoutes) {
    const f = makeFerry();
    const item = addItem(r.name, f, r.x, -0.1, (r.min + r.max) / 2, 'nyc', 9.2, 11.8, 1.05, true);
    item.patrol = { axis: 'z', min: r.min, max: r.max, speed: 12, dir: 1, laneCenter: r.x, laneOffset: 0, isBoat: true, bobPhase: rand() * 6 };
  }
  const tugSpots: Array<{ axis: 'x' | 'z'; fixed: number; min: number; max: number; spd: number }> = [
    { axis: 'z', fixed: -290, min: -210, max: 210, spd: 11 },
    { axis: 'z', fixed: 306, min: -190, max: 245, spd: 10 },
    { axis: 'x', fixed: 300, min: -110, max: 160, spd: 9 },
  ];
  for (const t of tugSpots) {
    const boat = makeTugboat();
    const x = t.axis === 'z' ? t.fixed : (t.min + t.max) / 2;
    const z = t.axis === 'z' ? (t.min + t.max) / 2 : t.fixed;
    boat.rotation.y = t.axis === 'x' ? Math.PI / 2 : 0;
    const item = addItem('Harbor Tugboat', boat, x, -0.1, z, 'nyc', 4.6, 6.2, 0.45);
    item.patrol = { axis: t.axis, min: t.min, max: t.max, speed: t.spd, dir: 1, laneCenter: t.fixed, laneOffset: 0, isBoat: true, bobPhase: rand() * 6 };
  }
  // Sailboats dotting Upper NY Bay near Statue of Liberty & Hudson
  for (let i = 0; i < 8; i++) {
    const sx = i < 5 ? -210 + i * 75 : -245 + (i % 3) * 48;
    const sz = i < 5 ? 320 + (rand() - 0.5) * 40 : -90 + (i - 5) * 65;
    if (isOnIsland(sx, sz)) continue;
    const sb = makeSailboat();
    sb.rotation.y = rand() * Math.PI * 2;
    const item = addItem('Harbor Sailboat', sb, sx, -0.1, sz, 'nyc', 3.4, 4.8, 0.32);
    item.patrol = {
      axis: 'x',
      min: Math.max(-325, sx - 32),
      max: Math.min(325, sx + 32),
      speed: 5.5 + rand() * 3.5,
      dir: i % 2 === 0 ? 1 : -1,
      laneCenter: sz,
      laneOffset: 0,
      isBoat: true,
      bobPhase: rand() * 6,
    };
  }

  // === 13. CIRCLING MIDTOWN & HARBOR HELICOPTERS ===
  const rotors: THREE.Object3D[] = [];
  const tailRotors: THREE.Object3D[] = [];
  const makeHelicopter = (color: number): THREE.Group => {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.45 });
    const fuse = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 4.6), bodyMat);
    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(1.22, 12, 10), carGlassMat);
    cockpit.scale.set(0.95, 0.85, 1.25);
    cockpit.position.set(0, -0.05, 1.9);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.32, 4.65), busBodyMat);
    stripe.position.y = -0.25;
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.5, 5.2, 8), bodyMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0, 0.32, -4.5);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.1, 1.2), bodyMat);
    fin.position.set(0, 1.0, -6.9);
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.72), bodyMat);
    hStab.position.set(0, 0.35, -6.2);
    const tRotor = new THREE.Group();
    tRotor.position.set(0.28, 1.15, -6.9);
    tRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.9, 0.26), carWheelMat));
    tailRotors.push(tRotor);
    const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 8), sigRedMat);
    strobe.position.set(0, -1.08, -1.0);
    beacons.push(strobe);
    for (const sx of [-1.15, 1.15]) {
      const skid = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 5.2), carWheelMat);
      skid.position.set(sx, -1.45, 0.2);
      const strutF = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.75, 0.16), carWheelMat);
      strutF.position.set(sx * 0.85, -1.08, 1.2);
      const strutB = strutF.clone();
      strutB.position.z = -1.0;
      g.add(skid, strutF, strutB);
    }
    const rotorHub = new THREE.Group();
    rotorHub.position.set(0, 1.45, 0);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.6, 8), chromeMat);
    mast.position.y = -0.25;
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.14, 0.52), carWheelMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 9.4), carWheelMat);
    rotorHub.add(mast, blade1, blade2);
    rotors.push(rotorHub);
    g.add(fuse, cockpit, stripe, tail, fin, hStab, tRotor, strobe, rotorHub);
    return g;
  };
  const heliConfigs = [
    { name: 'News Chopper 4', cx: 33, cz: 194, r: 44, y: 38, spd: 0.55, color: 0xef4444, req: 18.5 },
    { name: 'NYPD Air Unit', cx: -33, cz: 238, r: 48, y: 42, spd: -0.45, color: 0x2563eb, req: 19.5 },
    { name: 'Harbor Tour Heli', cx: -168, cz: 318, r: 42, y: 36, spd: 0.5, color: 0xfacc15, req: 18.0 },
  ];
  for (const hc of heliConfigs) {
    const heli = makeHelicopter(hc.color);
    const item = addItem(hc.name, heli, hc.cx + hc.r, hc.y, hc.cz, 'nyc', 4.6, hc.req, 0.9, true);
    item.orbit = {
      center: new THREE.Vector3(hc.cx, 0, hc.cz),
      distance: hc.r,
      angle: rand() * Math.PI * 2,
      speed: hc.spd,
      yOffset: hc.y,
      spinSpeed: 0,
    };
  }

  // === 14. HIGH-ALTITUDE CLOUDS FOR BLAST-OFF ===
  const cloudsGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdbeafe,
    emissiveIntensity: 0.28,
    roughness: 1.0,
    transparent: true,
    opacity: 0.82,
  });
  const puffGeo = new THREE.SphereGeometry(1, 10, 10);
  for (let i = 0; i < 46; i++) {
    const cg = new THREE.Group();
    const y = 265 + rand() * 215;
    const r = 55 + rand() * 310;
    const ang = rand() * Math.PI * 2;
    cg.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    const puffCount = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffCount; p++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const sx = 18 + rand() * 22;
      puff.scale.set(sx, sx * 0.48, sx * 0.8);
      puff.position.set((rand() - 0.5) * 28, (rand() - 0.5) * 6, (rand() - 0.5) * 18);
      cg.add(puff);
    }
    cloudsGroup.add(cg);
  }
  group.add(cloudsGroup);

  const update = (dt: number, elapsed: number) => {
    // Gentle river/harbor wave drift
    waterTex.offset.x += dt * 0.012;
    waterTex.offset.y += dt * 0.022;

    // Gentle cloud drift
    cloudsGroup.rotation.y += dt * 0.008;

    // Roosevelt Island Tramway shuttle!
    tramCabin.position.x = 214 + Math.sin(elapsed * 0.42) * 32;

    // Aviation beacon pulse on Empire State, One WTC & Times Square Ball
    const pulse = 0.65 + 0.55 * Math.sin(elapsed * 4.5);
    for (const b of beacons) {
      b.scale.setScalar(pulse > 0.8 ? 1.25 : 0.85);
    }

    // Helicopters orbit & spin main + tail rotors!
    for (const r of rotors) {
      r.rotation.y += dt * 18;
    }
    for (const tr of tailRotors) {
      tr.rotation.x += dt * 28;
    }
    for (const item of items) {
      if (item.absorbed || !item.orbit) continue;
      item.orbit.angle += item.orbit.speed * dt;
      const ox = item.orbit.center.x + Math.cos(item.orbit.angle) * item.orbit.distance;
      const oz = item.orbit.center.z + Math.sin(item.orbit.angle) * item.orbit.distance;
      item.mesh.position.set(ox, item.orbit.yOffset + Math.sin(elapsed * 2 + item.orbit.angle) * 1.4, oz);
      // Face tangent travel direction
      item.mesh.rotation.y = item.orbit.speed > 0 ? -item.orbit.angle : -item.orbit.angle + Math.PI;
    }
  };

  return {
    group,
    items,
    cloudsGroup,
    waterMesh,
    parkLakeMesh,
    bounds: { minX: -340, maxX: 340, minZ: -280, maxZ: 358 },
    isOverWater: (x: number, z: number) => !isOnIsland(x, z) && Math.abs(x) < 345,
    update,
  };
}
