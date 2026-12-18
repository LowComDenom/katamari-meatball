import * as THREE from 'three';
import {
  createBuildingTexture,
  createGroundTexture,
  createParkGrassTexture,
} from '../graphics/Textures';
import { AbsorbableItem } from '../game/types';

export interface EarthWorldResult {
  group: THREE.Group;
  items: AbsorbableItem[];
  cloudsGroup: THREE.Group;
  waterMesh: THREE.Mesh;
  parkLakeMesh: THREE.Mesh;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

// Seeded PRNG so Manhattan & Central Park layout is consistently gorgeous every run
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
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

  const roofMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.92, metalness: 0.08 });
  const buildingSideMats = [
    new THREE.MeshStandardMaterial({ map: glassTex, roughness: 0.3, metalness: 0.45 }),
    new THREE.MeshStandardMaterial({ map: artDecoTex, roughness: 0.65, metalness: 0.12 }),
    new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.85, metalness: 0.05 }),
    new THREE.MeshStandardMaterial({ map: modernTex, roughness: 0.45, metalness: 0.35 }),
  ];
  const buildingMats = buildingSideMats.map((side) => [side, side, roofMat, roofMat, side, side]);

  // === 1. OCEAN / HUDSON & EAST RIVERS BASE ===
  const waterGeo = new THREE.PlaneGeometry(4800, 4800);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x246a9e,
    roughness: 0.25,
    metalness: 0.3,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = -0.35;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // === 2. MANHATTAN ISLAND GROUND ===
  const islandGeo = new THREE.BoxGeometry(360, 1.4, 520);
  const groundTex = createGroundTexture();
  const islandMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: 0.9,
    metalness: 0.05,
  });
  const islandMesh = new THREE.Mesh(islandGeo, islandMat);
  islandMesh.position.set(0, -0.7, 0);
  islandMesh.receiveShadow = true;
  group.add(islandMesh);

  // Distant decorative Jersey & Brooklyn shorelines (blended wide into atmospheric fog)
  const shoreMat = new THREE.MeshStandardMaterial({ color: 0x5c6b5e, roughness: 0.95 });
  const njShore = new THREE.Mesh(new THREE.BoxGeometry(1100, 1.2, 3400), shoreMat);
  njShore.position.set(-840, -0.65, 0);
  group.add(njShore);
  const bkShore = new THREE.Mesh(new THREE.BoxGeometry(1100, 1.2, 3400), shoreMat);
  bkShore.position.set(840, -0.65, 0);
  group.add(bkShore);

  // === 3. CENTRAL PARK ===
  // Exact recognizable green rectangle right in the middle of Manhattan!
  const parkW = 112;
  const parkL = 224;
  const parkTex = createParkGrassTexture();
  const parkMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(parkW, parkL),
    new THREE.MeshStandardMaterial({ map: parkTex, roughness: 0.92 })
  );
  parkMesh.rotation.x = -Math.PI / 2;
  parkMesh.position.set(0, 0.04, 0);
  parkMesh.receiveShadow = true;
  group.add(parkMesh);

  // Central Park stone perimeter wall
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xb6aa98, roughness: 0.85 });
  const wallN = new THREE.Mesh(new THREE.BoxGeometry(parkW + 1, 0.9, 1.1), wallMat);
  wallN.position.set(0, 0.45, -parkL / 2);
  const wallS = wallN.clone();
  wallS.position.z = parkL / 2;
  const wallW = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, parkL + 1), wallMat);
  wallW.position.set(-parkW / 2, 0.45, 0);
  const wallE = wallW.clone();
  wallE.position.x = parkW / 2;
  group.add(wallN, wallS, wallW, wallE);

  // Jackie Onassis Reservoir / Central Park Lake (north half of park, like the meme photo!)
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
  parkLakeMesh.position.set(4, 0.08, -56);
  group.add(parkLakeMesh);

  // Central Park Loop Drives & Transverse Roads (paved strips for park cars!)
  const parkRoadMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.88 });
  const parkStripeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const addParkRoad = (x: number, z: number, w: number, l: number, axis: 'x' | 'z') => {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(w, l), parkRoadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(x, 0.055, z);
    road.receiveShadow = true;
    group.add(road);

    const stripe = new THREE.Mesh(
      new THREE.PlaneGeometry(axis === 'z' ? 0.28 : w - 4, axis === 'z' ? l - 4 : 0.28),
      parkStripeMat
    );
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(x, 0.062, z);
    group.add(stripe);
  };

  addParkRoad(-46, 0, 7.6, 206, 'z');   // West Park Drive
  addParkRoad(46, 0, 7.6, 206, 'z');    // East Park Drive
  addParkRoad(0, -100, 99.6, 7.6, 'x'); // North Park Drive
  addParkRoad(0, 100, 99.6, 7.6, 'x');  // South Park Drive
  addParkRoad(0, 18, 110, 6.8, 'x');    // Mid-Park Transverse (72nd St)
  addParkRoad(0, 68, 110, 6.8, 'x');    // Lower-Park Transverse (65th St)

  // Helper to register absorbables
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

  // Shared simple geometries & materials for crisp performance
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.2, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
  const leafColors = [0x2f7d32, 0x3f9142, 0x4da342, 0x27692b, 0x6ba832];
  const leafMats = leafColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 }));
  const leafSphereGeo = new THREE.IcosahedronGeometry(1.7, 1);
  const pineConeGeo = new THREE.ConeGeometry(1.6, 4.2, 7);

  const makeTree = (scale: number, isPine: boolean): THREE.Group => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    g.add(trunk);

    const leafMat = leafMats[Math.floor(rand() * leafMats.length)];
    if (isPine) {
      const c1 = new THREE.Mesh(pineConeGeo, leafMat);
      c1.position.y = 3.2;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(pineConeGeo, leafMat);
      c2.scale.setScalar(0.74);
      c2.position.y = 4.6;
      g.add(c1, c2);
    } else {
      const f1 = new THREE.Mesh(leafSphereGeo, leafMat);
      f1.position.y = 3.1;
      f1.castShadow = true;
      const f2 = new THREE.Mesh(leafSphereGeo, leafMat);
      f2.scale.setScalar(0.72);
      f2.position.set(0.85, 2.7, 0.4);
      const f3 = new THREE.Mesh(leafSphereGeo, leafMat);
      f3.scale.setScalar(0.68);
      f3.position.set(-0.75, 2.8, -0.5);
      g.add(f1, f2, f3);
    }
    g.scale.setScalar(scale);
    return g;
  };

  const makeBench = (): THREE.Group => {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.85 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.5, metalness: 0.6 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 0.9), wood);
    seat.position.y = 0.7;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.8, 0.2), wood);
    back.position.set(0, 1.15, -0.35);
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.8), iron);
    leg1.position.set(-1.05, 0.35, 0);
    const leg2 = leg1.clone();
    leg2.position.x = 1.05;
    g.add(seat, back, leg1, leg2);
    return g;
  };

  const makeHotDogCart = (): THREE.Group => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.3, 1.3),
      new THREE.MeshStandardMaterial({ color: 0xd9e1e8, metalness: 0.55, roughness: 0.35 })
    );
    body.position.y = 0.95;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x444444 })
    );
    pole.position.y = 2.4;
    const umbrella = new THREE.Mesh(
      new THREE.ConeGeometry(2.0, 0.95, 8),
      new THREE.MeshStandardMaterial({ color: rand() > 0.5 ? 0xf59e0b : 0x2563eb, roughness: 0.6 })
    );
    umbrella.position.y = 3.6;
    umbrella.castShadow = true;
    g.add(body, pole, umbrella);
    return g;
  };

  const makeLampPost = (): THREE.Group => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.17, 4.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x1e2c24, metalness: 0.5, roughness: 0.4 })
    );
    pole.position.y = 2.2;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfff5cc, emissive: 0xffd266, emissiveIntensity: 0.7 })
    );
    bulb.position.y = 4.6;
    g.add(pole, bulb);
    return g;
  };

  const makeRowboat = (): THREE.Group => {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.7, 3.6),
      new THREE.MeshStandardMaterial({ color: rand() > 0.5 ? 0xc0392b : 0xe8e2d5, roughness: 0.65 })
    );
    hull.position.y = 0.35;
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.15, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x8d5524 })
    );
    seat.position.y = 0.62;
    g.add(hull, seat);
    return g;
  };

  const carBaseGeo = new THREE.BoxGeometry(2.2, 1.0, 4.6);
  const carCabinGeo = new THREE.BoxGeometry(1.9, 0.88, 2.3);
  const carWindshieldGeo = new THREE.BoxGeometry(1.96, 0.56, 2.1);
  const carWheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 8);
  carWheelGeo.rotateZ(Math.PI / 2);
  const cabSignGeo = new THREE.BoxGeometry(0.85, 0.32, 0.32);

  const busBodyGeo = new THREE.BoxGeometry(3.2, 3.4, 10.2);
  const busStripeGeo = new THREE.BoxGeometry(3.28, 0.75, 10.25);
  const busWinGeo = new THREE.BoxGeometry(3.26, 1.1, 8.8);

  const vanBodyGeo = new THREE.BoxGeometry(2.4, 2.0, 5.4);
  const vanCabGeo = new THREE.BoxGeometry(2.3, 1.2, 1.6);

  const yellowCabMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.25 });
  const cabSignMat = new THREE.MeshStandardMaterial({ color: 0xfff8cc, emissive: 0xffcc00, emissiveIntensity: 0.8 });
  const carGlassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.6 });
  const carWheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const busBodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 });
  const busStripeMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 });

  const sedanMats = [
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.25 }),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.25 }),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.2 }),
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.35, metalness: 0.25 }),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.3 }),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.25 }),
  ];
  const rangerMat = new THREE.MeshStandardMaterial({ color: 0x2f6b3c, roughness: 0.5 });
  const vanMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });

  type VehicleKind = 'cab' | 'sedan' | 'ranger' | 'van' | 'bus';

  const makeVehicle = (kind: VehicleKind): THREE.Group => {
    const g = new THREE.Group();
    if (kind === 'bus') {
      const body = new THREE.Mesh(busBodyGeo, busBodyMat);
      body.position.y = 2.1;
      body.castShadow = true;
      const stripe = new THREE.Mesh(busStripeGeo, busStripeMat);
      stripe.position.y = 1.6;
      const win = new THREE.Mesh(busWinGeo, carGlassMat);
      win.position.y = 2.7;
      g.add(body, stripe, win);
      return g;
    }

    if (kind === 'van') {
      const body = new THREE.Mesh(vanBodyGeo, vanMat);
      body.position.set(0, 1.35, -0.3);
      body.castShadow = true;
      const cab = new THREE.Mesh(vanCabGeo, busStripeMat);
      cab.position.set(0, 1.0, 2.2);
      const win = new THREE.Mesh(carWindshieldGeo, carGlassMat);
      win.position.set(0, 1.65, 1.4);
      g.add(body, cab, win);
    } else {
      const bodyMat =
        kind === 'cab'
          ? yellowCabMat
          : kind === 'ranger'
            ? rangerMat
            : sedanMats[Math.floor(rand() * sedanMats.length)];
      const base = new THREE.Mesh(carBaseGeo, bodyMat);
      base.position.y = 0.82;
      base.castShadow = true;
      const cabin = new THREE.Mesh(carCabinGeo, bodyMat);
      cabin.position.set(0, 1.66, -0.15);
      const glass = new THREE.Mesh(carWindshieldGeo, carGlassMat);
      glass.position.set(0, 1.62, -0.15);
      g.add(base, cabin, glass);
      if (kind === 'cab') {
        const sign = new THREE.Mesh(cabSignGeo, cabSignMat);
        sign.position.set(0, 2.24, -0.1);
        g.add(sign);
      }
    }

    const wheelOffsets: Array<[number, number]> = [
      [-1.08, 1.35],
      [1.08, 1.35],
      [-1.08, -1.35],
      [1.08, -1.35],
    ];
    for (const [wx, wz] of wheelOffsets) {
      const w = new THREE.Mesh(carWheelGeo, carWheelMat);
      w.position.set(wx, 0.42, wz);
      g.add(w);
    }
    return g;
  };

  // === 4. POPULATE CENTRAL PARK (PHASE 1) ===
  // Keep a small clear spawn ring right at (0, 0) where the meatball starts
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

  // 4-0. TONS OF PEOPLE RIGHT AT THE STARTING POINT & THROUGHOUT CENTRAL PARK + NYC!
  // Faithful to the meme ("Blend all 8 billion people on Earth into one giant meatball...")
  const personBodyGeo = new THREE.CylinderGeometry(0.28, 0.34, 1.05, 6);
  const personHeadGeo = new THREE.SphereGeometry(0.28, 7, 7);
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
  const outfitMats = outfitColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })
  );

  const personLabels = [
    'Park Jogger',
    'NYC Tourist',
    'Picnic Goer',
    'Dog Walker',
    'Street Musician',
    'New Yorker',
    'Sightseer',
  ];

  const makePerson = (): THREE.Group => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      personBodyGeo,
      outfitMats[Math.floor(rand() * outfitMats.length)]
    );
    body.position.y = 0.55;
    const head = new THREE.Mesh(
      personHeadGeo,
      skinMats[Math.floor(rand() * skinMats.length)]
    );
    head.position.y = 1.32;
    g.add(body, head);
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

  // Dense festive crowds swarming RIGHT AROUND THE STARTING POINT in Central Park! (240 people)
  for (let i = 0; i < 240; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = 5.5 + Math.pow(rand(), 0.72) * 48;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    if (Math.abs(x) > parkW / 2 - 4 || Math.abs(z) > parkL / 2 - 4 || isInLake(x, z)) continue;
    spawnPerson(x, z, 'park');
  }

  // More people jogging & strolling across the rest of Central Park (220 people)
  for (let i = 0; i < 220; i++) {
    const x = (rand() - 0.5) * (parkW - 10);
    const z = (rand() - 0.5) * (parkL - 12);
    if (isInSpawnClear(x, z) || isInLake(x, z)) continue;
    spawnPerson(x, z, 'park');
  }

  // Pedestrians along NYC Fifth Ave, Central Park West, & Midtown sidewalks (140 people)
  for (let i = 0; i < 140; i++) {
    const side = i % 2 === 0 ? -60 : 60;
    const x = i < 100 ? side + (rand() - 0.5) * 14 : (rand() - 0.5) * 240;
    const z = i < 100 ? (rand() - 0.5) * 280 : 124 + (rand() - 0.5) * 32;
    spawnPerson(x, z, 'nyc', rand() > 0.5 ? 'NYC Commuter' : 'Times Sq Tourist');
  }

  // 4-1. Central Park Loop Drive Cars (running right inside Level 1!)
  interface RoadLane {
    axis: 'x' | 'z';
    fixed: number;
    min: number;
    max: number;
    count: number;
    zone: 'park' | 'nyc';
    allowBus: boolean;
  }

  const spawnVehiclesOnLanes = (lanes: RoadLane[]) => {
    for (const lane of lanes) {
      for (let i = 0; i < lane.count; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const laneOffset = dir * 1.65;
        let kind: VehicleKind;
        if (lane.allowBus && i === 0) {
          kind = 'bus';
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
        const x = lane.axis === 'z' ? lane.fixed + laneOffset : posAlong;
        const z = lane.axis === 'z' ? posAlong : lane.fixed + laneOffset;
        if (lane.axis === 'x') {
          veh.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          veh.rotation.y = dir > 0 ? 0 : Math.PI;
        }

        const spec: Record<VehicleKind, { name: string; r: number; req: number; grow: number; spd: number }> = {
          cab: { name: 'NYC Yellow Cab', r: 2.3, req: 3.4, grow: 0.16, spd: 19 + rand() * 8 },
          sedan: { name: 'City Sedan', r: 2.2, req: 3.4, grow: 0.15, spd: 18 + rand() * 9 },
          ranger: { name: 'Park Ranger SUV', r: 2.5, req: 3.8, grow: 0.18, spd: 16 + rand() * 6 },
          van: { name: 'NYC Delivery Van', r: 3.0, req: 4.5, grow: 0.24, spd: 14 + rand() * 5 },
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
        };
      }
    }
  };

  spawnVehiclesOnLanes([
    { axis: 'z', fixed: -46, min: -96, max: 96, count: 7, zone: 'park', allowBus: false }, // West Park Drive
    { axis: 'z', fixed: 46, min: -96, max: 96, count: 7, zone: 'park', allowBus: false },  // East Park Drive
    { axis: 'x', fixed: -100, min: -44, max: 44, count: 4, zone: 'park', allowBus: false }, // North Park Drive
    { axis: 'x', fixed: 100, min: -44, max: 44, count: 4, zone: 'park', allowBus: false },  // South Park Drive
    { axis: 'x', fixed: 18, min: -50, max: 50, count: 6, zone: 'park', allowBus: false },   // 72nd St Transverse (near start!)
    { axis: 'x', fixed: 68, min: -50, max: 50, count: 6, zone: 'park', allowBus: false },   // 65th St Transverse
  ]);

  // 4A. Park Benches, Hot Dog Carts, Lamp Posts (immediately absorbable!)
  for (let i = 0; i < 34; i++) {
    const x = (rand() - 0.5) * (parkW - 14);
    const z = (rand() - 0.5) * (parkL - 16);
    if (isInSpawnClear(x, z) || isInLake(x, z) || isOnParkRoad(x, z)) continue;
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
      const m = makeLampPost();
      addItem('Central Park Lamp', m, x, 0, z, 'park', 1.8, 2.2, 0.16);
    }
  }

  // 4B. Rowboats on Central Park Lake
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + rand() * 0.4;
    const r = 6 + rand() * 16;
    const x = 4 + Math.cos(ang) * r;
    const z = -56 + Math.sin(ang) * r * 1.25;
    const boat = makeRowboat();
    boat.rotation.y = rand() * Math.PI * 2;
    addItem('Central Park Rowboat', boat, x, 0.08, z, 'park', 1.9, 2.5, 0.22);
  }

  // 4C. Lush Central Park Trees (Small → Medium → Big Canopy Oaks)
  for (let i = 0; i < 130; i++) {
    const x = (rand() - 0.5) * (parkW - 8);
    const z = (rand() - 0.5) * (parkL - 10);
    if (isInSpawnClear(x, z) || isInLake(x, z) || isOnParkRoad(x, z)) continue;
    // Leave baseball meadow relatively open in south-west like the meme!
    if (x < -8 && x > -34 && z > 22 && z < 56) continue;

    const tier = rand();
    if (tier < 0.45) {
      const tree = makeTree(0.9 + rand() * 0.35, rand() > 0.65);
      addItem('Park Sapling', tree, x, 0, z, 'park', 2.2, 2.4, 0.19);
    } else if (tier < 0.82) {
      const tree = makeTree(1.35 + rand() * 0.4, rand() > 0.6);
      addItem('Central Park Oak', tree, x, 0, z, 'park', 3.4, 3.8, 0.26);
    } else {
      const tree = makeTree(1.9 + rand() * 0.45, rand() > 0.5);
      addItem('Giant Elm Tree', tree, x, 0, z, 'park', 4.6, 5.2, 0.34);
    }
  }

  // 4D. Central Park Iconic Landmarks!
  // Bethesda Fountain (center-south of lake)
  {
    const f = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0xd6cab8, roughness: 0.7 });
    const waterM = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2 });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.2, 1.3, 18), stone);
    basin.position.y = 0.65;
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.1, 1.4, 18), waterM);
    pool.position.y = 0.72;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 5.2, 12), stone);
    pillar.position.y = 3.1;
    const angel = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.3, 1),
      new THREE.MeshStandardMaterial({ color: 0x5f8f7b, metalness: 0.45, roughness: 0.35 })
    );
    angel.position.y = 6.2;
    f.add(basin, pool, pillar, angel);
    addItem('Bethesda Fountain', f, 0, 0, -14, 'park', 5.8, 5.2, 0.85, true);
  }

  // Belvedere Castle (west of lake)
  {
    const c = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0x9b958b, roughness: 0.9 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x3c4d5e, roughness: 0.65 });
    const keep = new THREE.Mesh(new THREE.BoxGeometry(8, 7.5, 6), stone);
    keep.position.y = 3.75;
    keep.castShadow = true;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 12.5, 10), stone);
    tower.position.set(2.5, 6.25, 0);
    tower.castShadow = true;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.5, 3.6, 10), roof);
    spire.position.set(2.5, 14.3, 0);
    c.add(keep, tower, spire);
    addItem('Belvedere Castle', c, -34, 0, -28, 'park', 7.2, 6.8, 1.15, true);
  }

  // Central Park Carousel Pavilion
  {
    const p = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(6.5, 6.8, 4.0, 14),
      new THREE.MeshStandardMaterial({ color: 0xd97757, roughness: 0.7 })
    );
    base.position.y = 2.0;
    const dome = new THREE.Mesh(
      new THREE.ConeGeometry(7.2, 3.8, 14),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 })
    );
    dome.position.y = 5.9;
    p.add(base, dome);
    addItem('Central Park Carousel', p, 18, 0, 44, 'park', 6.5, 6.0, 0.95, true);
  }

  // Baseball Stadium Bleachers & Backstop (on the Great Lawn)
  {
    const b = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.4 });
    const fence = new THREE.Mesh(new THREE.BoxGeometry(9, 4.5, 0.6), metal);
    fence.position.y = 2.25;
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(8, 2.5, 3.5),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 })
    );
    stand.position.set(0, 1.25, 4);
    b.add(fence, stand);
    addItem('Great Lawn Baseball Field', b, -22, 0, 40, 'park', 5.5, 5.0, 0.8, true);
  }

  // Central Park Boathouse
  {
    const bh = new THREE.Group();
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(11, 5.2, 6.5),
      new THREE.MeshStandardMaterial({ color: 0xe6d5b8, roughness: 0.75 })
    );
    wall.position.y = 2.6;
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(12, 1.2, 7.4),
      new THREE.MeshStandardMaterial({ color: 0x2f6849, roughness: 0.6 })
    );
    roof.position.y = 5.8;
    bh.add(wall, roof);
    addItem('Loeb Boathouse', bh, 34, 0, -48, 'park', 6.5, 6.4, 1.0, true);
  }

  // === 5. POPULATE NEW YORK CITY (PHASE 2) ===
  // 5A. Patrolling Yellow Cabs, Sedans, Vans & NYC Buses along Fifth Ave, Central Park West, 59th St & Midtown!
  spawnVehiclesOnLanes([
    { axis: 'z', fixed: -64, min: -195, max: 195, count: 9, zone: 'nyc', allowBus: true },  // Central Park West
    { axis: 'z', fixed: 64, min: -195, max: 195, count: 9, zone: 'nyc', allowBus: true },   // Fifth Avenue
    { axis: 'z', fixed: -120, min: -210, max: 210, count: 7, zone: 'nyc', allowBus: true }, // Amsterdam Ave
    { axis: 'z', fixed: 120, min: -210, max: 210, count: 7, zone: 'nyc', allowBus: true },  // Park / Lex Ave
    { axis: 'x', fixed: 122, min: -165, max: 165, count: 8, zone: 'nyc', allowBus: true },  // 59th Street (Central Park South)
    { axis: 'x', fixed: -122, min: -165, max: 165, count: 6, zone: 'nyc', allowBus: true }, // 110th Street
  ]);

  // 5B. Manhattan City Blocks (Upper West Side, Upper East Side, Harlem, Midtown & Downtown!)
  // Reserve spots for iconic hero landmarks
  const landmarkSpots = [
    { x: 0, z: 162, r: 22 },   // Empire State Building
    { x: 88, z: 155, r: 20 },  // Chrysler Building
    { x: -16, z: 225, r: 24 }, // One World Trade Center
    { x: -90, z: 152, r: 18 }, // Times Square Tower
    { x: 35, z: 196, r: 16 },  // Flatiron Building
  ];

  const isInsideParkArea = (x: number, z: number) =>
    Math.abs(x) < parkW / 2 + 13 && Math.abs(z) < parkL / 2 + 13;

  const isNearLandmark = (x: number, z: number) =>
    landmarkSpots.some((s) => Math.hypot(x - s.x, z - s.z) < s.r);

  // Place Manhattan buildings on a crisp grid around the park
  const gridStepX = 24;
  const gridStepZ = 24;
  for (let gx = -156; gx <= 156; gx += gridStepX) {
    for (let gz = -224; gz <= 228; gz += gridStepZ) {
      if (isInsideParkArea(gx, gz)) continue;
      if (isNearLandmark(gx, gz)) continue;
      // Leave avenue gaps open for driving lanes
      if (Math.abs(gx) === 60 || Math.abs(gx) === 120) continue;
      if (Math.abs(gz) === 120) continue;

      const x = gx + (rand() - 0.5) * 4;
      const z = gz + (rand() - 0.5) * 4;

      // Midtown (south of park, z > 115) & Downtown are taller skyscrapers; sides of park are brownstones & classic towers!
      const isMidtown = z > 115;
      const isNearParkEdge = Math.abs(x) < 100 && Math.abs(z) < 135;

      let w: number;
      let d: number;
      let h: number;
      let label: string;
      let reqR: number;
      let growth: number;
      let matIdx: number;

      const roll = rand();
      if (isNearParkEdge && roll < 0.52) {
        // Upper East / West Side Brownstone / Townhouse (absorbable right when entering Phase 2!)
        w = 8.5 + rand() * 4.2;
        d = 8.5 + rand() * 4.2;
        h = 12 + rand() * 11;
        label = rand() > 0.5 ? 'NYC Brownstone' : 'Manhattan Townhouse';
        reqR = 8.8 + (h - 12) * 0.28;
        growth = 0.72;
        matIdx = 2; // brick
      } else if (!isMidtown && roll < 0.85) {
        // Classic Apartment / Pre-war Tower
        w = 10.2 + rand() * 5.0;
        d = 10.2 + rand() * 5.0;
        h = 22 + rand() * 20;
        label = rand() > 0.5 ? 'Fifth Ave Apartment' : 'Upper West Tower';
        reqR = 11.5 + (h - 22) * 0.25;
        growth = 1.05;
        matIdx = rand() > 0.5 ? 1 : 2;
      } else {
        // Midtown / Financial Skyscraper!
        w = 11.0 + rand() * 5.5;
        d = 11.0 + rand() * 5.5;
        h = (isMidtown ? 36 : 28) + rand() * (isMidtown ? 34 : 22);
        label = isMidtown ? 'Midtown Skyscraper' : 'Manhattan High-Rise';
        reqR = 14.5 + (h - 28) * 0.2;
        growth = 1.45;
        matIdx = rand() > 0.4 ? 0 : 3;
      }

      const bGroup = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), buildingMats[matIdx]);
      body.position.y = h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      bGroup.add(body);

      // Rooftop water tower or penthouse crown for iconic NYC skyline silhouette
      if (h < 28 && rand() > 0.45) {
        const wt = new THREE.Mesh(
          new THREE.CylinderGeometry(1.4, 1.4, 2.6, 8),
          new THREE.MeshStandardMaterial({ color: 0x7c5434, roughness: 0.9 })
        );
        wt.position.set(w * 0.2, h + 2.1, d * 0.2);
        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(1.65, 1.1, 8),
          new THREE.MeshStandardMaterial({ color: 0x475569 })
        );
        cap.position.set(w * 0.2, h + 3.9, d * 0.2);
        bGroup.add(wt, cap);
      } else if (h >= 34) {
        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.62, h * 0.16, d * 0.62),
          buildingMats[matIdx]
        );
        crown.position.y = h + h * 0.08;
        bGroup.add(crown);
      }

      addItem(
        label,
        bGroup,
        x,
        0,
        z,
        'nyc',
        Math.max(w, d, h * 0.42) * 0.55,
        reqR,
        growth
      );
    }
  }

  // === 6. ICONIC NYC HERO LANDMARKS ===
  // 6A. Empire State Building
  {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ map: artDecoTex, color: 0xe7dfd3, roughness: 0.6 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(22, 18, 18), mat);
    base.position.y = 9;
    const mid = new THREE.Mesh(new THREE.BoxGeometry(15, 42, 13), mat);
    mid.position.y = 39;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(10, 22, 9), mat);
    upper.position.y = 71;
    const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 4.5, 12, 10), mat);
    spireBase.position.y = 88;
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 1.1, 20, 8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.7, roughness: 0.2 })
    );
    antenna.position.y = 104;
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(1.3, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xff3b30 })
    );
    beacon.position.y = 114;
    g.add(base, mid, upper, spireBase, antenna, beacon);
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    addItem('Empire State Building', g, 0, 0, 162, 'nyc', 18, 20.5, 3.2, true);
  }

  // 6B. Chrysler Building
  {
    const g = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ map: artDecoTex, color: 0xd9d4cc, roughness: 0.55 });
    const steel = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(18, 22, 18), stone);
    base.position.y = 11;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(12, 46, 12), stone);
    shaft.position.y = 45;
    const crown1 = new THREE.Mesh(new THREE.ConeGeometry(7.8, 16, 4), steel);
    crown1.rotation.y = Math.PI / 4;
    crown1.position.y = 76;
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.9, 18, 8), steel);
    needle.position.y = 92;
    g.add(base, shaft, crown1, needle);
    addItem('Chrysler Building', g, 88, 0, 155, 'nyc', 16, 19.5, 2.8, true);
  }

  // 6C. One World Trade Center
  {
    const g = new THREE.Group();
    const glass = new THREE.MeshStandardMaterial({
      map: glassTex,
      color: 0x9ed8ff,
      metalness: 0.65,
      roughness: 0.18,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(20, 18, 20), glass);
    base.position.y = 9;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 13.5, 76, 4), glass);
    tower.rotation.y = Math.PI / 4;
    tower.position.y = 56;
    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 1.0, 26, 8),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x60a5fa, emissiveIntensity: 0.5 })
    );
    spire.position.y = 107;
    g.add(base, tower, spire);
    addItem('One World Trade Center', g, -16, 0, 225, 'nyc', 18, 21.0, 3.4, true);
  }

  // 6D. Flatiron Building (iconic triangular prism!)
  {
    const g = new THREE.Group();
    const tri = new THREE.Mesh(
      new THREE.CylinderGeometry(10, 10, 38, 3),
      new THREE.MeshStandardMaterial({ map: artDecoTex, color: 0xdccbb2, roughness: 0.7 })
    );
    tri.position.y = 19;
    g.add(tri);
    addItem('Flatiron Building', g, 35, 0, 196, 'nyc', 12, 15.5, 2.2, true);
  }

  // 6E. Times Square Neon Tower
  {
    const g = new THREE.Group();
    const tower = new THREE.Mesh(new THREE.BoxGeometry(15, 44, 15), buildingMats[3]);
    tower.position.y = 22;
    const screen1 = new THREE.Mesh(
      new THREE.BoxGeometry(15.6, 12, 11),
      new THREE.MeshStandardMaterial({ color: 0xff2d87, emissive: 0xff2d87, emissiveIntensity: 0.85 })
    );
    screen1.position.y = 16;
    const screen2 = new THREE.Mesh(
      new THREE.BoxGeometry(11, 10, 15.6),
      new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 0.85 })
    );
    screen2.position.y = 29;
    g.add(tower, screen1, screen2);
    addItem('Times Square Billboards', g, -90, 0, 152, 'nyc', 13, 16.0, 2.4, true);
  }

  // 6F. Statue of Liberty (south-west in Upper Bay!)
  {
    const g = new THREE.Group();
    const pedestal = new THREE.Mesh(
      new THREE.BoxGeometry(14, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0xc9b99b, roughness: 0.85 })
    );
    pedestal.position.y = 8;
    const copper = new THREE.MeshStandardMaterial({ color: 0x5fb89c, roughness: 0.55, metalness: 0.25 });
    const robe = new THREE.Mesh(new THREE.ConeGeometry(5.5, 20, 10), copper);
    robe.position.y = 26;
    const head = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 10), copper);
    head.position.y = 37.5;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.0, 11, 8), copper);
    arm.position.set(3.2, 41, 0);
    arm.rotation.z = -0.22;
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(1.6, 4.2, 8),
      new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffaa00, emissiveIntensity: 1.2 })
    );
    flame.position.set(4.5, 48, 0);
    g.add(pedestal, robe, head, arm, flame);
    addItem('Statue of Liberty', g, -110, 0, 275, 'nyc', 14, 17.5, 3.0, true);
  }

  // 6G. Brooklyn Bridge (spanning East River!)
  {
    const g = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0xb9aa96, roughness: 0.85 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.5 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(110, 2.2, 12), steel);
    deck.position.y = 10;
    const tower1 = new THREE.Mesh(new THREE.BoxGeometry(6, 32, 14), stone);
    tower1.position.set(-24, 16, 0);
    const tower2 = tower1.clone();
    tower2.position.x = 24;
    const cable1 = new THREE.Mesh(new THREE.BoxGeometry(105, 0.7, 0.7), steel);
    cable1.position.set(0, 25, 5.5);
    const cable2 = cable1.clone();
    cable2.position.z = -5.5;
    g.add(deck, tower1, tower2, cable1, cable2);
    addItem('Brooklyn Bridge', g, 200, 0, 185, 'nyc', 20, 20.0, 3.2, true);
  }

  // === 7. HIGH-ALTITUDE CLOUDS FOR BLAST-OFF SEQUENCE ===
  const cloudsGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1.0,
    transparent: true,
    opacity: 0.88,
  });
  const puffGeo = new THREE.SphereGeometry(1, 10, 10);
  for (let i = 0; i < 42; i++) {
    const cg = new THREE.Group();
    const y = 135 + rand() * 190;
    const r = 45 + rand() * 260;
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

  return {
    group,
    items,
    cloudsGroup,
    waterMesh,
    parkLakeMesh,
    bounds: { minX: -225, maxX: 225, minZ: -265, maxZ: 295 },
  };
}
