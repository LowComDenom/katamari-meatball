import * as THREE from 'three';
import {
  createGlowTexture,
  createPlanetTexture,
  createSaturnRingTexture,
  createSolarPanelTexture,
  PlanetStyle,
} from '../graphics/Textures';
import { AbsorbableItem } from '../game/types';

export interface SunEntity {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  coronaSprites: THREE.Sprite[];
  flareRing: THREE.Mesh;
  light: THREE.PointLight;
  radius: number;
  position: THREE.Vector3;
}

export interface SpaceWorldResult {
  group: THREE.Group;
  items: AbsorbableItem[];
  sun: SunEntity;
  starfield: THREE.Points;
  nebulaSprites: THREE.Sprite[];
  update: (dt: number, elapsed: number) => void;
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildSpaceWorld(): SpaceWorldResult {
  const group = new THREE.Group();
  const items: AbsorbableItem[] = [];
  const rand = createRng(424242);
  let idCounter = 0;

  // === 1. DEEP SPACE STARFIELD ===
  const starCount = 3200;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const starPalette = [
    new THREE.Color(0xffffff),
    new THREE.Color(0xbadbff),
    new THREE.Color(0xffe6ba),
    new THREE.Color(0xffc9a8),
    new THREE.Color(0xd2c4ff),
  ];

  for (let i = 0; i < starCount; i++) {
    const r = 900 + rand() * 1400;
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const col = starPalette[Math.floor(rand() * starPalette.length)];
    const bright = 0.65 + rand() * 0.35;
    starColors[i * 3] = col.r * bright;
    starColors[i * 3 + 1] = col.g * bright;
    starColors[i * 3 + 2] = col.b * bright;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({
    size: 7.2,
    map: createGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.6)', 'rgba(255,255,255,0)'),
    alphaTest: 0.01,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    sizeAttenuation: true,
    depthWrite: false,
  });
  const starfield = new THREE.Points(starGeo, starMat);
  group.add(starfield);

  // Subtle distant colorful space nebula clouds
  const nebulaSprites: THREE.Sprite[] = [];
  const nebColors = [
    ['rgba(120,60,255,0.28)', 'rgba(60,20,160,0.12)'],
    ['rgba(30,150,255,0.24)', 'rgba(10,60,180,0.1)'],
    ['rgba(255,70,120,0.22)', 'rgba(140,20,60,0.08)'],
  ];
  for (let i = 0; i < 10; i++) {
    const [inner, mid] = nebColors[i % nebColors.length];
    const tex = createGlowTexture(inner, mid, 'rgba(0,0,0,0)');
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const ang = (i / 10) * Math.PI * 2 + rand() * 0.4;
    const dist = 950 + rand() * 450;
    sp.position.set(Math.cos(ang) * dist, (rand() - 0.5) * 420, Math.sin(ang) * dist);
    const s = 420 + rand() * 380;
    sp.scale.set(s, s * 0.7, 1);
    group.add(sp);
    nebulaSprites.push(sp);
  }

  // === 2. THE BLAZING SUN AT (0, 0, 0) ===
  const sunRadius = 56;
  const sunGroup = new THREE.Group();
  const sunTex = createPlanetTexture('sun');
  const sunCore = new THREE.Mesh(
    new THREE.SphereGeometry(sunRadius, 48, 48),
    new THREE.MeshBasicMaterial({ map: sunTex })
  );
  sunGroup.add(sunCore);

  const coronaSprites: THREE.Sprite[] = [];
  const corona1 = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createGlowTexture('rgba(255,250,200,0.95)', 'rgba(255,150,20,0.55)', 'rgba(255,40,0,0)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  corona1.scale.set(sunRadius * 3.5, sunRadius * 3.5, 1);

  const corona2 = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createGlowTexture('rgba(255,180,60,0.5)', 'rgba(255,70,0,0.22)', 'rgba(180,0,0,0)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  corona2.scale.set(sunRadius * 5.2, sunRadius * 5.2, 1);
  coronaSprites.push(corona1, corona2);
  sunGroup.add(corona1, corona2);

  // Swirling solar flare ring + arching magnetic solar prominence loops
  const flareRing = new THREE.Mesh(
    new THREE.TorusGeometry(sunRadius * 1.18, 2.6, 12, 64),
    new THREE.MeshBasicMaterial({
      color: 0xffaa22,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  flareRing.rotation.x = Math.PI / 2.4;
  const promMat = new THREE.MeshBasicMaterial({
    color: 0xff7b1f,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const loop = new THREE.Mesh(new THREE.TorusGeometry(14, 1.5, 8, 24, Math.PI), promMat);
    loop.position.set(Math.cos(a) * (sunRadius - 2), Math.sin(a * 2) * 14, Math.sin(a) * (sunRadius - 2));
    loop.rotation.y = -a + Math.PI / 2;
    sunGroup.add(loop);
  }
  sunGroup.add(flareRing);

  const sunLight = new THREE.PointLight(0xfff1d6, 3.2, 2200, 0.35);
  sunGroup.add(sunLight);
  group.add(sunGroup);

  const sun: SunEntity = {
    group: sunGroup,
    coreMesh: sunCore,
    coronaSprites,
    flareRing,
    light: sunLight,
    radius: sunRadius,
    position: new THREE.Vector3(0, 0, 0),
  };

  // Helper to draw subtle glowing orbital ring line
  const addOrbitLine = (orbitRadius: number, colorHex: number, opacity = 0.22) => {
    const pts: THREE.Vector3[] = [];
    const segs = 128;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * orbitRadius, 0, Math.sin(a) * orbitRadius));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    group.add(new THREE.Line(geo, mat));
  };

  // === 3. METEORITES, ASTEROIDS, COMETS & SATELLITES (TIER S1) ===
  const rockMat1 = new THREE.MeshStandardMaterial({ color: 0x7a6e65, roughness: 0.92, flatShading: true });
  const rockMat2 = new THREE.MeshStandardMaterial({ color: 0x5c534d, roughness: 0.88, flatShading: true });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x8f8a84, roughness: 0.45, metalness: 0.65, flatShading: true });
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    flatShading: true,
  });

  const makeAsteroidGeometry = (r: number): THREE.BufferGeometry => {
    const geo = new THREE.DodecahedronGeometry(r, 1);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const jitter = 0.74 + Math.abs(Math.sin(v.x * 5.2 + v.y * 3.7 + v.z * 4.1)) * 0.42;
      v.multiplyScalar(jitter);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  };

  // Shared asteroid geometries for speed
  const smallRockGeo = makeAsteroidGeometry(1);
  const cometGlowTex = createGlowTexture('rgba(160,235,255,0.95)', 'rgba(56,189,248,0.45)', 'rgba(0,40,120,0)');

  // 3A. Inviting arc of starter meteorites ahead of player spawn (player spawns at 0,0,268 facing -Z)
  // Spaced cleanly away from exact spawn point so player actively steers to scoop them up!
  for (let i = 0; i < 34; i++) {
    const ang = Math.PI * 0.5 + (rand() - 0.5) * 1.15;
    const dist = 175 + rand() * 58; // safely ahead of z=268!
    const r = 1.6 + rand() * 2.2;
    const mat = i % 5 === 0 ? ironMat : i % 2 === 0 ? rockMat1 : rockMat2;
    const mesh = new THREE.Mesh(smallRockGeo, mat);
    mesh.scale.set(r * (0.85 + rand() * 0.4), r * (0.75 + rand() * 0.45), r * (0.85 + rand() * 0.4));
    const yOff = (rand() - 0.5) * 24;
    mesh.position.set(Math.cos(ang) * dist, yOff, Math.sin(ang) * dist);
    group.add(mesh);

    items.push({
      id: `space_m_${idCounter++}`,
      name: i % 5 === 0 ? 'Iron Meteorite' : 'Space Meteorite',
      mesh,
      zone: 'space_meteor',
      itemRadius: r,
      requiredRadius: 3.4 + r * 0.65,
      growthValue: 0.22 + r * 0.08,
      orbit: {
        center: new THREE.Vector3(0, 0, 0),
        distance: dist,
        angle: ang,
        speed: 0.018 + rand() * 0.02,
        yOffset: yOff,
        spinSpeed: 0.8 + rand() * 1.4,
      },
      absorbed: false,
    });
  }

  // 3B. Full 360-degree Asteroid Belt + scattered inner/outer meteorites + glowing Comets!
  for (let i = 0; i < 125; i++) {
    const ang = rand() * Math.PI * 2;
    const inMainBelt = i < 95;
    const dist = inMainBelt ? 280 + rand() * 75 : 135 + rand() * 340;
    const isComet = i % 11 === 0;
    const r = isComet ? 3.4 + rand() * 1.8 : 1.9 + rand() * 4.4;
    const yOff = (rand() - 0.5) * 44;

    let obj: THREE.Object3D;
    if (isComet) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(smallRockGeo, iceMat);
      core.scale.setScalar(r);
      const tail = new THREE.Mesh(
        new THREE.ConeGeometry(r * 1.25, r * 6.5, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      tail.rotation.x = Math.PI / 2;
      tail.position.z = -r * 3.4;
      const dustTail = new THREE.Mesh(
        new THREE.ConeGeometry(r * 0.85, r * 5.2, 8, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      dustTail.rotation.x = Math.PI / 2 + 0.14;
      dustTail.rotation.z = 0.22;
      dustTail.position.set(r * 0.55, r * 0.2, -r * 2.8);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: cometGlowTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.setScalar(r * 4.2);
      g.add(core, tail, dustTail, halo);
      obj = g;
    } else {
      const mat = i % 4 === 0 ? ironMat : i % 2 === 0 ? rockMat1 : rockMat2;
      const m = new THREE.Mesh(smallRockGeo, mat);
      m.scale.set(r * (0.8 + rand() * 0.45), r * (0.7 + rand() * 0.5), r * (0.8 + rand() * 0.45));
      obj = m;
    }

    obj.position.set(Math.cos(ang) * dist, yOff, Math.sin(ang) * dist);
    group.add(obj);

    items.push({
      id: `space_a_${idCounter++}`,
      name: isComet ? 'Halley-Class Comet' : r > 4.5 ? 'Giant Asteroid' : 'Meteorite',
      mesh: obj,
      zone: 'space_meteor',
      itemRadius: r,
      requiredRadius: Math.max(4.0, r * 1.65),
      growthValue: isComet ? 0.68 : 0.24 + r * 0.09,
      epic: isComet,
      orbit: {
        center: new THREE.Vector3(0, 0, 0),
        distance: dist,
        angle: ang,
        speed: (0.018 + rand() * 0.028) * (260 / dist),
        yOffset: yOff,
        spinSpeed: 0.6 + rand() * 1.5,
      },
      absorbed: false,
    });
  }

  // 3C. Detailed Space Satellites / ISS orbiting near Earth spawn
  const solarTex = createSolarPanelTexture();
  const foilMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.28 });
  const hullMetalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.72, roughness: 0.25 });
  const panelMat = new THREE.MeshStandardMaterial({ map: solarTex, metalness: 0.52, roughness: 0.2 });
  const navRedMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  for (let i = 0; i < 8; i++) {
    const sat = new THREE.Group();
    const isISS = i === 0;
    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(isISS ? 1.05 : 0.9, isISS ? 1.05 : 0.9, isISS ? 5.6 : 3.4, 10),
      isISS ? hullMetalMat : foilMat
    );
    hull.rotation.z = Math.PI / 2;
    const truss = new THREE.Mesh(new THREE.BoxGeometry(isISS ? 10.5 : 5.4, 0.22, 0.22), hullMetalMat);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(isISS ? 2.2 : 1.7, 0.14, isISS ? 9.4 : 7.5), panelMat);
    p1.position.x = isISS ? -3.4 : -1.8;
    const p2 = p1.clone();
    p2.position.x = isISS ? 3.4 : 1.8;
    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.55, 12, 1, true), hullMetalMat);
    dish.rotation.x = Math.PI / 2;
    dish.position.set(0, 0.95, 1.05);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), navRedMat);
    beacon.position.set(0, 1.25, 0);
    sat.add(hull, truss, p1, p2, dish, beacon);
    if (isISS) {
      const mod = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 4.2, 8), hullMetalMat);
      mod.rotation.x = Math.PI / 2;
      sat.add(mod);
    }

    const ang = Math.PI * 0.5 + (i - 3.5) * 0.18;
    const dist = 212 + (i % 3) * 14;
    const yOff = (rand() - 0.5) * 18;
    sat.position.set(Math.cos(ang) * dist, yOff, Math.sin(ang) * dist);
    group.add(sat);

    items.push({
      id: `space_sat_${idCounter++}`,
      name: i === 0 ? 'International Space Station' : 'Orbital Satellite',
      mesh: sat,
      zone: 'space_meteor',
      itemRadius: 2.8,
      requiredRadius: 4.0,
      growthValue: i === 0 ? 0.65 : 0.35,
      epic: i === 0,
      orbit: {
        center: new THREE.Vector3(0, 0, 0),
        distance: dist,
        angle: ang,
        speed: 0.03,
        yOffset: yOff,
        spinSpeed: 0.6,
      },
      absorbed: false,
    });
  }

  // === 4. MOONS, DWARF PLANETS & ALL 8 PLANETS OF THE SOLAR SYSTEM ===
  interface PlanetDef {
    name: string;
    style: PlanetStyle;
    zone: AbsorbableItem['zone'];
    orbitRadius: number;
    angle: number;
    yOffset: number;
    radius: number;
    requiredRadius: number;
    growthValue: number;
    orbitSpeed: number;
    hasRings?: 'saturn' | 'uranus';
    orbitColor: number;
  }

  const celestialBodies: PlanetDef[] = [
    // Moons & Dwarf Planets (absorbable right after meteorites!)
    {
      name: 'The Moon',
      style: 'moon',
      zone: 'space_moon',
      orbitRadius: 255,
      angle: Math.PI * 0.5 + 0.22,
      yOffset: 6,
      radius: 6.2,
      requiredRadius: 7.8,
      growthValue: 2.3,
      orbitSpeed: 0.045,
      orbitColor: 0x94a3b8,
    },
    {
      name: 'Pluto',
      style: 'pluto',
      zone: 'space_moon',
      orbitRadius: 318,
      angle: Math.PI * 0.5 - 0.34,
      yOffset: -10,
      radius: 5.5,
      requiredRadius: 7.4,
      growthValue: 2.2,
      orbitSpeed: 0.025,
      orbitColor: 0xcbd5e1,
    },
    {
      name: 'Europa',
      style: 'moon',
      zone: 'space_moon',
      orbitRadius: 345,
      angle: 0.45,
      yOffset: 12,
      radius: 5.8,
      requiredRadius: 7.6,
      growthValue: 2.2,
      orbitSpeed: 0.034,
      orbitColor: 0x7dd3fc,
    },
    {
      name: 'Titan',
      style: 'venus',
      zone: 'space_moon',
      orbitRadius: 395,
      angle: 2.55,
      yOffset: -8,
      radius: 6.4,
      requiredRadius: 8.2,
      growthValue: 2.4,
      orbitSpeed: 0.028,
      orbitColor: 0xfcd34d,
    },

    // All 8 Major Planets of the Solar System (ALL 8 required to blow up the Sun!)
    {
      name: 'Mercury',
      style: 'mercury',
      zone: 'space_planet',
      orbitRadius: 138,
      angle: 1.05,
      yOffset: 4,
      radius: 7.5,
      requiredRadius: 9.8,
      growthValue: 3.0,
      orbitSpeed: 0.068,
      orbitColor: 0xa8a29e,
    },
    {
      name: 'Mars',
      style: 'mars',
      zone: 'space_planet',
      orbitRadius: 288,
      angle: 2.15,
      yOffset: -4,
      radius: 9.2,
      requiredRadius: 11.6,
      growthValue: 3.4,
      orbitSpeed: 0.038,
      orbitColor: 0xf97316,
    },
    {
      name: 'Venus',
      style: 'venus',
      zone: 'space_planet',
      orbitRadius: 188,
      angle: -0.95,
      yOffset: 6,
      radius: 10.8,
      requiredRadius: 13.2,
      growthValue: 3.8,
      orbitSpeed: 0.052,
      orbitColor: 0xfbbf24,
    },
    {
      name: 'Planet Earth',
      style: 'earth',
      zone: 'space_planet',
      orbitRadius: 245,
      angle: Math.PI * 0.5 - 0.18,
      yOffset: -10,
      radius: 11.8,
      requiredRadius: 14.5,
      growthValue: 4.2,
      orbitSpeed: 0.034,
      orbitColor: 0x38bdf8,
    },

    // Ice & Gas Giants!
    {
      name: 'Uranus',
      style: 'uranus',
      zone: 'space_planet',
      orbitRadius: 438,
      angle: -1.85,
      yOffset: 10,
      radius: 16.5,
      requiredRadius: 18.5,
      growthValue: 4.8,
      orbitSpeed: 0.022,
      hasRings: 'uranus',
      orbitColor: 0x67e8f9,
    },
    {
      name: 'Neptune',
      style: 'neptune',
      zone: 'space_planet',
      orbitRadius: 492,
      angle: 0.92,
      yOffset: -12,
      radius: 17.5,
      requiredRadius: 20.0,
      growthValue: 5.2,
      orbitSpeed: 0.018,
      orbitColor: 0x3b82f6,
    },
    {
      name: 'Saturn',
      style: 'saturn',
      zone: 'space_planet',
      orbitRadius: 382,
      angle: -0.55,
      yOffset: 6,
      radius: 21.5,
      requiredRadius: 23.5,
      growthValue: 6.2,
      orbitSpeed: 0.025,
      hasRings: 'saturn',
      orbitColor: 0xfde68a,
    },
    {
      name: 'Jupiter',
      style: 'jupiter',
      zone: 'space_planet',
      orbitRadius: 336,
      angle: 3.65,
      yOffset: -5,
      radius: 25.5,
      requiredRadius: 27.0,
      growthValue: 7.5,
      orbitSpeed: 0.028,
      orbitColor: 0xfdba74,
    },
  ];

  const saturnRingTex = createSaturnRingTexture();

  for (const def of celestialBodies) {
    if (def.zone === 'space_planet') {
      addOrbitLine(def.orbitRadius, def.orbitColor, 0.2);
    }

    const pGroup = new THREE.Group();
    const tex = createPlanetTexture(def.style);
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(def.radius, 32, 32),
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: def.style === 'earth' ? 0.55 : 0.78,
        metalness: 0.05,
        emissive: def.orbitColor,
        emissiveIntensity: 0.08,
      })
    );
    pGroup.add(sphere);

    // Subtle atmosphere rim glow for planets
    if (def.zone === 'space_planet') {
      const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(def.radius * 1.07, 24, 24),
        new THREE.MeshBasicMaterial({
          color: def.orbitColor,
          transparent: true,
          opacity: 0.14,
          side: THREE.BackSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      pGroup.add(atmo);
    }

    if (def.hasRings === 'saturn') {
      const ringGeo = new THREE.RingGeometry(def.radius * 1.32, def.radius * 2.35, 64);
      // Remap UVs radially so our 1D ring texture wraps around cleanly
      const posAttr = ringGeo.attributes.position;
      const uvAttr = ringGeo.attributes.uv;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const d = Math.hypot(vx, vy);
        const u = (d - def.radius * 1.32) / (def.radius * 1.03);
        uvAttr.setXY(i, u, 0.5);
      }
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshStandardMaterial({
          map: saturnRingTex,
          transparent: true,
          side: THREE.DoubleSide,
          roughness: 0.7,
        })
      );
      ring.rotation.x = Math.PI / 2 - 0.35;
      pGroup.add(ring);
    } else if (def.hasRings === 'uranus') {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(def.radius * 1.35, def.radius * 1.75, 48),
        new THREE.MeshBasicMaterial({
          color: 0xa5f3fc,
          transparent: true,
          opacity: 0.32,
          side: THREE.DoubleSide,
        })
      );
      ring.rotation.y = Math.PI / 2.2;
      pGroup.add(ring);
    }

    pGroup.position.set(
      Math.cos(def.angle) * def.orbitRadius,
      def.yOffset,
      Math.sin(def.angle) * def.orbitRadius
    );
    group.add(pGroup);

    items.push({
      id: `space_p_${idCounter++}`,
      name: def.name,
      mesh: pGroup,
      zone: def.zone,
      itemRadius: def.radius,
      requiredRadius: def.requiredRadius,
      growthValue: def.growthValue,
      epic: true,
      majorPlanet: def.zone === 'space_planet',
      orbit: {
        center: new THREE.Vector3(0, 0, 0),
        distance: def.orbitRadius,
        angle: def.angle,
        speed: def.orbitSpeed,
        yOffset: def.yOffset,
        spinSpeed: 0.35,
      },
      absorbed: false,
    });
  }

  const update = (dt: number, elapsed: number) => {
    // Animate Sun boiling rotation & corona pulse
    sunCore.rotation.y += dt * 0.14;
    sunCore.rotation.x = Math.sin(elapsed * 0.25) * 0.08;
    flareRing.rotation.z += dt * 0.45;
    flareRing.rotation.x = Math.PI / 2.4 + Math.sin(elapsed * 0.7) * 0.18;

    const pulse = 1 + Math.sin(elapsed * 3.1) * 0.06;
    corona1.scale.set(sunRadius * 3.5 * pulse, sunRadius * 3.5 * pulse, 1);
    corona2.scale.set(sunRadius * 5.2 * (2 - pulse), sunRadius * 5.2 * (2 - pulse), 1);

    // Gently orbit unabsorbed space objects
    for (const item of items) {
      if (item.absorbed || !item.orbit) continue;
      item.orbit.angle += item.orbit.speed * dt;
      item.mesh.position.set(
        item.orbit.center.x + Math.cos(item.orbit.angle) * item.orbit.distance,
        item.orbit.yOffset,
        item.orbit.center.z + Math.sin(item.orbit.angle) * item.orbit.distance
      );
      item.mesh.rotation.y += item.orbit.spinSpeed * dt;
      if (item.zone === 'space_meteor') {
        item.mesh.rotation.x += item.orbit.spinSpeed * 0.55 * dt;
      }
    }
  };

  return {
    group,
    items,
    sun,
    starfield,
    nebulaSprites,
    update,
  };
}
