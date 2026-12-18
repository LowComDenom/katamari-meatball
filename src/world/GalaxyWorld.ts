import * as THREE from 'three';
import { createGlowTexture } from '../graphics/Textures';
import { AbsorbableItem } from '../game/types';

export interface GalaxyWorldResult {
  group: THREE.Group;
  items: AbsorbableItem[];
  spiralPoints: THREE.Points;
  coreGlow: THREE.Sprite;
  update: (dt: number, elapsed: number, collapsePull?: number) => void;
}

export interface BlackHoleRemnant {
  group: THREE.Group;
  accretionDisk: THREE.Group;
  photonRing: THREE.Mesh;
  lensRing: THREE.Mesh;
  jets: THREE.Group;
  update: (dt: number, elapsed: number, cameraPos?: THREE.Vector3) => void;
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeGlowSprite(
  inner: string,
  mid: string,
  outer: string,
  size: number
): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    map: createGlowTexture(inner, mid, outer),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(size, size, 1);
  return sp;
}

function makeMiniBlackHole(radius: number, colorHex: number, diskHex: number): THREE.Group {
  const g = new THREE.Group();
  const horizon = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.65, 28, 28),
    new THREE.MeshBasicMaterial({ color: 0x000000 })
  );
  const photon = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.72, radius * 0.06, 10, 48),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
  );
  const disk = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.9, radius * 2.2, 64),
    new THREE.MeshBasicMaterial({
      color: diskHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  disk.rotation.x = Math.PI / 2 - 0.25;
  const lens = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.95, radius * 0.14, 10, 48),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const halo = makeGlowSprite('rgba(255,230,170,0.65)', 'rgba(255,110,20,0.32)', 'rgba(120,0,180,0)', radius * 4.8);
  g.add(horizon, photon, disk, lens, halo);
  return g;
}

function makePulsar(radius: number): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.55, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
  );
  const jetMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const jetTop = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.35, radius * 3.8, 12, 1, true), jetMat);
  jetTop.position.y = radius * 1.9;
  const jetBot = jetTop.clone();
  jetBot.rotation.x = Math.PI;
  jetBot.position.y = -radius * 1.9;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.15, radius * 0.1, 8, 36),
    new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  ring.rotation.x = Math.PI / 2;
  const halo = makeGlowSprite('rgba(220,248,255,0.9)', 'rgba(56,189,248,0.42)', 'rgba(120,40,255,0)', radius * 3.8);
  g.add(core, jetTop, jetBot, ring, halo);
  g.rotation.z = 0.42;
  return g;
}

/**
 * Builds the swirling Milky Way Galaxy playable arena for Level 6!
 */
export function buildGalaxyWorld(): GalaxyWorldResult {
  const group = new THREE.Group();
  const items: AbsorbableItem[] = [];
  const rand = createRng(999111777);
  let idCounter = 0;

  // === 1. SWIRLING 4-ARM LOGARITHMIC SPIRAL GALAXY STARFIELD ===
  const pCount = 4600;
  const positions = new Float32Array(pCount * 3);
  const colors = new Float32Array(pCount * 3);
  const coreColor = new THREE.Color(0xfff1c4);
  const armBlue = new THREE.Color(0x60a5fa);
  const armViolet = new THREE.Color(0xc084fc);
  const armPink = new THREE.Color(0xf472b6);
  const armGold = new THREE.Color(0xfbbf24);
  const tmpCol = new THREE.Color();

  const arms = 4;
  for (let i = 0; i < pCount; i++) {
    const r = Math.pow(rand(), 0.78) * 680;
    const arm = i % arms;
    const armAngle = (arm / arms) * Math.PI * 2;
    const twist = r * 0.0115;
    const spread = (rand() - 0.5) * (0.48 + r * 0.0008);
    const angle = armAngle + twist + spread;
    const y = (rand() - 0.5) * (Math.max(12, 65 - r * 0.075));

    positions[i * 3] = Math.cos(angle) * r;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(angle) * r;

    const t = r / 680;
    if (t < 0.22) {
      tmpCol.lerpColors(coreColor, armGold, t / 0.22);
    } else if (arm % 2 === 0) {
      tmpCol.lerpColors(armBlue, armViolet, (t - 0.22) / 0.78);
    } else {
      tmpCol.lerpColors(armGold, armPink, (t - 0.22) / 0.78);
    }
    const b = 0.72 + rand() * 0.28;
    colors[i * 3] = tmpCol.r * b;
    colors[i * 3 + 1] = tmpCol.g * b;
    colors[i * 3 + 2] = tmpCol.b * b;
  }

  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  spGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const softDotTex = createGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.6)', 'rgba(255,255,255,0)');
  const spMat = new THREE.PointsMaterial({
    size: 7.5,
    map: softDotTex,
    alphaTest: 0.01,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const spiralPoints = new THREE.Points(spGeo, spMat);
  group.add(spiralPoints);

  // Soft warm galactic core bulge glow at (0, 0, 0)
  const coreGlow = makeGlowSprite('rgba(255,248,220,0.92)', 'rgba(255,180,75,0.45)', 'rgba(180,60,255,0)', 260);
  group.add(coreGlow);

  // Shared glow textures for stars & nebulae (keep memory & startup instant!)
  const starTex = createGlowTexture('rgba(255,255,255,1)', 'rgba(255,240,190,0.55)', 'rgba(255,120,20,0)');
  const blueStarTex = createGlowTexture('rgba(235,248,255,1)', 'rgba(96,165,250,0.65)', 'rgba(30,64,175,0)');
  const nebPinkTex = createGlowTexture('rgba(255,180,235,0.65)', 'rgba(236,72,153,0.34)', 'rgba(107,33,168,0)');
  const nebCyanTex = createGlowTexture('rgba(186,230,253,0.65)', 'rgba(56,189,248,0.34)', 'rgba(15,23,42,0)');
  const nebGoldTex = createGlowTexture('rgba(254,240,138,0.65)', 'rgba(249,115,22,0.32)', 'rgba(124,45,18,0)');

  // === 2. ABSORBABLE STARS & BINARY SYSTEMS (TIER G1) ===
  const starPalette = [
    { name: 'Yellow Star', color: 0xfde047, tex: starTex },
    { name: 'Blue Supergiant', color: 0x60a5fa, tex: blueStarTex },
    { name: 'Red Dwarf', color: 0xf97316, tex: starTex },
    { name: 'White Giant', color: 0xf8fafc, tex: blueStarTex },
  ];
  const starGeo = new THREE.SphereGeometry(1, 14, 14);

  // Guarantee inviting starter cluster right ahead of player spawn (0, 0, 390 facing -Z)
  for (let i = 0; i < 95; i++) {
    const isStarter = i < 24;
    const arm = i % arms;
    const dist = isStarter ? 255 + rand() * 105 : 100 + rand() * 440;
    const angle = isStarter
      ? Math.PI * 0.5 + (rand() - 0.5) * 0.72
      : (arm / arms) * Math.PI * 2 + dist * 0.0115 + (rand() - 0.5) * 0.65;
    const yOff = (rand() - 0.5) * (isStarter ? 24 : 52);
    const r = isStarter ? 2.4 + rand() * 2.2 : 2.6 + rand() * 3.8;
    const isBinary = i % 9 === 0;
    const p = starPalette[i % starPalette.length];

    const g = new THREE.Group();
    const core = new THREE.Mesh(starGeo, new THREE.MeshBasicMaterial({ color: p.color }));
    core.scale.setScalar(r);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: p.tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    halo.scale.setScalar(r * 4.2);
    g.add(core, halo);
    if (isBinary) {
      const twin = new THREE.Mesh(starGeo, new THREE.MeshBasicMaterial({ color: 0xfff7ed }));
      twin.scale.setScalar(r * 0.65);
      twin.position.set(r * 1.65, 0, 0);
      g.add(twin);
    }

    g.position.set(Math.cos(angle) * dist, yOff, Math.sin(angle) * dist);
    group.add(g);

    items.push({
      id: `gal_s_${idCounter++}`,
      name: isBinary ? 'Binary Star System' : p.name,
      mesh: g,
      zone: 'galaxy_star',
      itemRadius: r,
      requiredRadius: isStarter ? 4.2 + r * 0.52 : 5.0 + r * 0.85,
      growthValue: isBinary ? 0.56 : 0.34 + r * 0.06,
      orbit: {
        center: new THREE.Vector3(0, 0, 0),
        distance: dist,
        angle,
        speed: 0.014 + (320 / Math.max(120, dist)) * 0.008,
        yOffset: yOff,
        spinSpeed: isBinary ? 1.4 : 0.35,
      },
      absorbed: false,
    });
  }

  // === 3. GLOWING NEBULAE (TIER G2) ===
  const nebTexList = [
    { name: 'Emission Nebula', tex: nebPinkTex },
    { name: 'Ionized Nebula', tex: nebCyanTex },
    { name: 'Stellar Nursery', tex: nebGoldTex },
  ];
  for (let i = 0; i < 26; i++) {
    const arm = i % arms;
    const dist = 140 + rand() * 365;
    const angle = (arm / arms) * Math.PI * 2 + dist * 0.0115 + (rand() - 0.5) * 0.5;
    const yOff = (rand() - 0.5) * 40;
    const r = 6.2 + rand() * 4.2;
    const spec = nebTexList[i % nebTexList.length];

    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: spec.tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      sp.scale.setScalar(r * (2.5 + k * 0.5));
      sp.position.set((rand() - 0.5) * r * 0.9, (rand() - 0.5) * r * 0.5, (rand() - 0.5) * r * 0.9);
      g.add(sp);
    }
    const knot = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r * 0.38, 1),
      new THREE.MeshBasicMaterial({ color: 0xfff7ed, transparent: true, opacity: 0.6 })
    );
    g.add(knot);
    g.position.set(Math.cos(angle) * dist, yOff, Math.sin(angle) * dist);
    group.add(g);

    items.push({
      id: `gal_n_${idCounter++}`,
      name: spec.name,
      mesh: g,
      zone: 'galaxy_nebula',
      itemRadius: r,
      requiredRadius: 7.4 + r * 0.65,
      growthValue: 0.78 + r * 0.08,
      orbit: {
        center: new THREE.Vector3(0, 0, 0),
        distance: dist,
        angle,
        speed: 0.012,
        yOffset: yOff,
        spinSpeed: 0.25,
      },
      absorbed: false,
    });
  }

  // === 4. GLOBULAR STAR CLUSTERS (TIER G3) ===
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + rand() * 0.3;
    const dist = 165 + rand() * 310;
    const yOff = (rand() - 0.5) * 42;
    const r = 9.0 + rand() * 3.5;

    const g = new THREE.Group();
    const cCount = 34;
    const cPos = new Float32Array(cCount * 3);
    for (let j = 0; j < cCount; j++) {
      const cr = Math.pow(rand(), 0.7) * r;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      cPos[j * 3] = cr * Math.sin(ph) * Math.cos(th);
      cPos[j * 3 + 1] = cr * Math.cos(ph);
      cPos[j * 3 + 2] = cr * Math.sin(ph) * Math.sin(th);
    }
    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
    const cPts = new THREE.Points(
      cGeo,
      new THREE.PointsMaterial({
        color: i % 2 === 0 ? 0xfef08a : 0xbae6fd,
        map: softDotTex,
        alphaTest: 0.01,
        size: 5.2,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: i % 2 === 0 ? starTex : blueStarTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.setScalar(r * 2.8);
    g.add(cPts, halo);
    g.position.set(Math.cos(angle) * dist, yOff, Math.sin(angle) * dist);
    group.add(g);

    items.push({
      id: `gal_c_${idCounter++}`,
      name: 'Globular Star Cluster',
      mesh: g,
      zone: 'galaxy_cluster',
      itemRadius: r,
      requiredRadius: 11.2 + (r - 9) * 0.9,
      growthValue: 1.55,
      orbit: {
        center: new THREE.Vector3(0, 0, 0),
        distance: dist,
        angle,
        speed: 0.015,
        yOffset: yOff,
        spinSpeed: 0.45,
      },
      absorbed: false,
    });
  }

  // === 5. SIX MAJOR GALACTIC WONDERS (ALL 6 TRIGGER BLACK HOLE COLLAPSE!) ===
  const majorDefs: Array<{
    name: string;
    dist: number;
    angle: number;
    y: number;
    radius: number;
    req: number;
    grow: number;
    build: () => THREE.Group;
  }> = [
    {
      name: 'Orion Arm',
      dist: 245,
      angle: Math.PI * 0.5 - 0.35,
      y: 6,
      radius: 13.5,
      req: 10.2,
      grow: 3.0,
      build: () => {
        const g = new THREE.Group();
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(10, 1.5, 10, 32),
          new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending })
        );
        ring.rotation.x = Math.PI / 2;
        g.add(ring, makeGlowSprite('rgba(220,245,255,0.95)', 'rgba(96,165,250,0.55)', 'rgba(30,64,175,0)', 44));
        return g;
      },
    },
    {
      name: 'Perseus Arm',
      dist: 340,
      angle: 2.35,
      y: -8,
      radius: 15.5,
      req: 13.5,
      grow: 3.6,
      build: () => {
        const g = new THREE.Group();
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(12, 1.9, 10, 32),
          new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending })
        );
        ring.rotation.x = Math.PI / 2.2;
        g.add(ring, makeGlowSprite('rgba(245,220,255,0.95)', 'rgba(192,132,252,0.55)', 'rgba(88,28,135,0)', 50));
        return g;
      },
    },
    {
      name: 'Carina Nebula',
      dist: 315,
      angle: -0.75,
      y: 10,
      radius: 17.5,
      req: 17.0,
      grow: 4.2,
      build: () => {
        const g = new THREE.Group();
        const pillar = new THREE.Mesh(
          new THREE.ConeGeometry(8.5, 24, 10),
          new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending })
        );
        g.add(pillar, makeGlowSprite('rgba(255,220,240,0.9)', 'rgba(244,114,182,0.58)', 'rgba(245,158,11,0)', 58));
        return g;
      },
    },
    {
      name: 'Crab Pulsar',
      dist: 215,
      angle: 3.85,
      y: -6,
      radius: 18.0,
      req: 21.0,
      grow: 4.8,
      build: () => makePulsar(14),
    },
    {
      name: 'Cygnus X-1',
      dist: 170,
      angle: 0.42,
      y: 8,
      radius: 20.0,
      req: 25.0,
      grow: 5.5,
      build: () => makeMiniBlackHole(16, 0xffaa33, 0xff6b1a),
    },
    {
      name: 'Sagittarius A*',
      dist: 0,
      angle: 0,
      y: 0,
      radius: 28.0,
      req: 30.0,
      grow: 7.0,
      build: () => makeMiniBlackHole(25, 0xffefc2, 0xff8811),
    },
  ];

  for (const def of majorDefs) {
    const mesh = def.build();
    mesh.position.set(Math.cos(def.angle) * def.dist, def.y, Math.sin(def.angle) * def.dist);
    group.add(mesh);

    items.push({
      id: `gal_maj_${idCounter++}`,
      name: def.name,
      mesh,
      zone: 'galaxy_major',
      itemRadius: def.radius,
      requiredRadius: def.req,
      growthValue: def.grow,
      epic: true,
      majorGalaxy: true,
      orbit:
        def.dist > 0
          ? {
              center: new THREE.Vector3(0, 0, 0),
              distance: def.dist,
              angle: def.angle,
              speed: 0.016,
              yOffset: def.y,
              spinSpeed: 0.65,
            }
          : undefined,
      absorbed: false,
    });
  }

  const update = (dt: number, elapsed: number, collapsePull = 0) => {
    spiralPoints.rotation.y += dt * (0.025 + collapsePull * 0.45);
    const pulse = 1 + Math.sin(elapsed * 2.2) * 0.08;
    const coreScale = (260 * pulse) * Math.max(0.25, 1 - collapsePull * 0.72);
    coreGlow.scale.set(coreScale, coreScale, 1);

    if (collapsePull > 0.01) {
      spiralPoints.scale.setScalar(Math.max(0.06, 1 - collapsePull * 0.92));
    }

    for (const item of items) {
      if (item.absorbed) continue;
      if (collapsePull > 0.01) {
        // Dramatic gravitational drain straight into the collapsing meatball at (0, 0, 0)!
        item.mesh.position.multiplyScalar(Math.max(0.02, 1 - dt * (1.8 + collapsePull * 4.5)));
        item.mesh.rotation.y += dt * 4.0;
        continue;
      }
      if (!item.orbit) {
        item.mesh.rotation.y += dt * 0.5;
        continue;
      }
      item.orbit.angle += item.orbit.speed * dt;
      item.mesh.position.set(
        Math.cos(item.orbit.angle) * item.orbit.distance,
        item.orbit.yOffset,
        Math.sin(item.orbit.angle) * item.orbit.distance
      );
      item.mesh.rotation.y += item.orbit.spinSpeed * dt;
    }
  };

  return {
    group,
    items,
    spiralPoints,
    coreGlow,
    update,
  };
}

/**
 * Grand finale Interstellar-style Meatball Black Hole remnant!
 */
export function buildBlackHoleRemnant(): BlackHoleRemnant {
  const group = new THREE.Group();

  // Pitch-black Event Horizon sphere
  const horizon = new THREE.Mesh(
    new THREE.SphereGeometry(28, 48, 48),
    new THREE.MeshBasicMaterial({ color: 0x000000 })
  );
  group.add(horizon);

  // Razor-sharp white-gold photon ring
  const photonRing = new THREE.Mesh(
    new THREE.TorusGeometry(29.8, 1.4, 16, 96),
    new THREE.MeshBasicMaterial({ color: 0xfff7d6 })
  );
  group.add(photonRing);

  // Warped Einstein gravitational lensing halo ring (vertical glowing arch!)
  const lensRing = new THREE.Mesh(
    new THREE.TorusGeometry(42, 4.6, 16, 96),
    new THREE.MeshBasicMaterial({
      color: 0xffaa33,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  group.add(lensRing);

  // Blazing layered swirling accretion disk (custom GLSL radial plasma gradient!)
  const accretionDisk = new THREE.Group();
  accretionDisk.rotation.x = Math.PI / 2 - 0.18;
  accretionDisk.rotation.z = 0.12;

  const diskMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() {
        vPos = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vPos;
      void main() {
        float r = length(vPos);
        float t = clamp((r - 30.0) / 122.0, 0.0, 1.0);
        float angle = atan(vPos.y, vPos.x);

        float swirl1 = 0.5 + 0.5 * sin(angle * 4.0 + r * 0.11 - uTime * 1.8);
        float swirl2 = 0.5 + 0.5 * cos(angle * 7.0 - r * 0.065 - uTime * 2.5);
        float bands = 0.58 + 0.42 * (swirl1 * 0.65 + swirl2 * 0.35);

        vec3 innerCol = vec3(1.0, 0.96, 0.78);
        vec3 midCol = vec3(1.0, 0.48, 0.12);
        vec3 outerCol = vec3(0.66, 0.14, 0.82);

        vec3 col = t < 0.32
          ? mix(innerCol, midCol, t / 0.32)
          : mix(midCol, outerCol, (t - 0.32) / 0.68);

        float innerFade = smoothstep(30.0, 38.0, r);
        float outerFade = 1.0 - smoothstep(105.0, 152.0, r);
        float alpha = innerFade * outerFade * (0.95 - t * 0.35) * bands;
        gl_FragColor = vec4(col * (1.15 - t * 0.35), alpha);
      }
    `,
  });
  const swirlDisk = new THREE.Mesh(new THREE.RingGeometry(30, 152, 96, 8), diskMat);
  accretionDisk.add(swirlDisk);

  // Soft round captured star embers spiraling around the disk
  const softEmberTex = createGlowTexture('rgba(255,250,230,1)', 'rgba(255,190,100,0.65)', 'rgba(255,80,180,0)');
  const eCount = 320;
  const ePos = new Float32Array(eCount * 3);
  const rand = createRng(1337);
  for (let i = 0; i < eCount; i++) {
    const er = 36 + rand() * 116;
    const ea = rand() * Math.PI * 2;
    ePos[i * 3] = Math.cos(ea) * er;
    ePos[i * 3 + 1] = Math.sin(ea) * er;
    ePos[i * 3 + 2] = (rand() - 0.5) * 4;
  }
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  const embers = new THREE.Points(
    eGeo,
    new THREE.PointsMaterial({
      color: 0xffe4a1,
      map: softEmberTex,
      alphaTest: 0.01,
      size: 6.2,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  accretionDisk.add(embers);
  group.add(accretionDisk);

  // Twin feathered relativistic cyan-violet polar jets
  const jets = new THREE.Group();
  const jetMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        float fadeTop = smoothstep(0.0, 0.25, vUv.y);
        float fadeTip = 1.0 - smoothstep(0.25, 1.0, vUv.y);
        float alpha = fadeTop * fadeTip * 0.58;
        vec3 col = mix(vec3(0.75, 0.94, 1.0), vec3(0.42, 0.35, 1.0), vUv.y);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const jetTop = new THREE.Mesh(new THREE.ConeGeometry(16, 220, 20, 1, true), jetMat);
  jetTop.rotation.x = Math.PI;
  jetTop.position.y = 128;
  const jetBot = new THREE.Mesh(new THREE.ConeGeometry(16, 220, 20, 1, true), jetMat);
  jetBot.position.y = -128;
  jets.add(jetTop, jetBot);
  group.add(jets);

  const halo = makeGlowSprite('rgba(255,210,120,0.45)', 'rgba(200,40,180,0.22)', 'rgba(0,0,0,0)', 340);
  group.add(halo);

  const update = (dt: number, elapsed: number, cameraPos?: THREE.Vector3) => {
    diskMat.uniforms.uTime.value = elapsed;
    accretionDisk.rotation.z += dt * 0.42;
    embers.rotation.z += dt * 0.65;
    const pulse = 1 + Math.sin(elapsed * 3.0) * 0.04;
    lensRing.scale.setScalar(pulse);
    if (cameraPos) {
      photonRing.lookAt(cameraPos);
      lensRing.lookAt(cameraPos);
    }
    jets.rotation.y += dt * 0.8;
  };

  return { group, accretionDisk, photonRing, lensRing, jets, update };
}
