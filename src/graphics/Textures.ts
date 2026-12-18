import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

// Simple deterministic hash for procedural noise
function hash2(x: number, y: number, seed = 1): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number, seed = 1): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x: number, y: number, octaves = 4, seed = 1): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, y * freq, seed + i * 19);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

export interface MeatballTextures {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Rich, craggy, glossy reddish-brown meatball texture inspired by the meme image.
 */
export function createMeatballTextures(): MeatballTextures {
  const size = 512;
  const [albedoC, aCtx] = makeCanvas(size, size);
  const [bumpC, bCtx] = makeCanvas(size, size);
  const [roughC, rCtx] = makeCanvas(size, size);

  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Tile-friendly coordinates via periodic wrap blend
      const u = x / size;
      const v = y / size;
      const n1 = fbm(u * 14, v * 14, 5, 7);
      const n2 = fbm(u * 32, v * 32, 3, 23);
      const crumb = Math.pow(n1 * 0.65 + n2 * 0.35, 1.15);

      // Rich seared meat + tangy marinara glaze palette
      const isHighlight = n2 > 0.64 ? (n2 - 0.64) * 1.4 : 0;
      const isHerb = n2 > 0.81 && n1 < 0.45;
      const isSear = crumb < 0.32 ? (0.32 - crumb) * 1.6 : 0;

      let r = 165 + crumb * 78 - isSear * 75 + isHighlight * 35;
      let g = 46 + crumb * 38 - isSear * 30 + isHighlight * 14;
      let b = 22 + crumb * 18 - isSear * 14 + isHighlight * 8;

      // Occasional tiny parmesan/herb flecks for unmistakable meatball charm
      if (isHerb) {
        r = 68;
        g = 94;
        b = 42;
      }

      const idx = (y * size + x) * 4;
      aImg.data[idx] = Math.max(0, Math.min(255, r));
      aImg.data[idx + 1] = Math.max(0, Math.min(255, g));
      aImg.data[idx + 2] = Math.max(0, Math.min(255, b));
      aImg.data[idx + 3] = 255;

      const bumpVal = Math.max(0, Math.min(255, Math.floor(crumb * 255)));
      bImg.data[idx] = bumpVal;
      bImg.data[idx + 1] = bumpVal;
      bImg.data[idx + 2] = bumpVal;
      bImg.data[idx + 3] = 255;

      // Glossy marinara highlights vs rougher seared meat crevices
      const roughVal = Math.max(45, Math.min(240, Math.floor(195 - crumb * 110)));
      rImg.data[idx] = roughVal;
      rImg.data[idx + 1] = roughVal;
      rImg.data[idx + 2] = roughVal;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);

  return { map, bumpMap, roughnessMap };
}

export function createBuildingTexture(style: 'glass' | 'artdeco' | 'brick' | 'modern'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);

  if (style === 'glass') {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#5a8bb5');
    grad.addColorStop(0.5, '#3b648a');
    grad.addColorStop(1, '#26435e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);
    // Horizontal mullions & shimmering windows
    for (let row = 0; row < 32; row++) {
      for (let col = 0; col < 10; col++) {
        const lit = hash2(col, row, 11) > 0.45;
        ctx.fillStyle = lit ? 'rgba(255, 236, 179, 0.58)' : 'rgba(155, 210, 250, 0.25)';
        ctx.fillRect(col * 25 + 4, row * 16 + 3, 18, 10);
      }
    }
  } else if (style === 'artdeco') {
    ctx.fillStyle = '#cfc3b0';
    ctx.fillRect(0, 0, 256, 512);
    // Vertical limestone ribs
    ctx.fillStyle = '#e0d6c5';
    for (let col = 0; col < 8; col++) {
      ctx.fillRect(col * 32, 0, 6, 512);
    }
    for (let row = 0; row < 28; row++) {
      for (let col = 0; col < 8; col++) {
        const lit = hash2(col, row, 31) > 0.52;
        ctx.fillStyle = lit ? '#ffdf99' : '#3a4654';
        ctx.fillRect(col * 32 + 9, row * 18 + 4, 18, 11);
      }
    }
  } else if (style === 'brick') {
    ctx.fillStyle = '#8b4a3a';
    ctx.fillRect(0, 0, 256, 512);
    // Subtle brick texture variation
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = hash2(i, 2, 5) > 0.5 ? 'rgba(60,20,10,0.18)' : 'rgba(210,120,90,0.14)';
      ctx.fillRect(hash2(i, 3, 7) * 256, hash2(i, 4, 9) * 512, 16, 6);
    }
    for (let row = 0; row < 20; row++) {
      for (let col = 0; col < 6; col++) {
        const lit = hash2(col, row, 47) > 0.5;
        ctx.fillStyle = '#e8dcc8';
        ctx.fillRect(col * 42 + 8, row * 25 + 5, 26, 17);
        ctx.fillStyle = lit ? '#ffe59c' : '#2e3842';
        ctx.fillRect(col * 42 + 11, row * 25 + 8, 20, 12);
      }
    }
  } else {
    ctx.fillStyle = '#48525e';
    ctx.fillRect(0, 0, 256, 512);
    for (let row = 0; row < 30; row++) {
      ctx.fillStyle = '#6b7785';
      ctx.fillRect(0, row * 17, 256, 3);
      for (let col = 0; col < 9; col++) {
        const lit = hash2(col, row, 71) > 0.42;
        ctx.fillStyle = lit ? '#d8ecff' : '#25313d';
        ctx.fillRect(col * 28 + 4, row * 17 + 5, 21, 10);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createGlowTexture(innerColor = 'rgba(255,255,255,1)', midColor = 'rgba(255,190,80,0.55)', outerColor = 'rgba(255,80,0,0)'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.32, midColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGroundTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 1024);

  // Asphalt NYC city base
  ctx.fillStyle = '#3b4048';
  ctx.fillRect(0, 0, 1024, 1024);

  // Manhattan Avenue & Street Grid lines
  ctx.strokeStyle = '#4e5560';
  ctx.lineWidth = 5;
  for (let i = 0; i <= 1024; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Yellow dashed road centerlines
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 8]);
  for (let i = 16; i < 1024; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Sidewalk blocks subtle tint
  ctx.fillStyle = 'rgba(180, 185, 192, 0.14)';
  for (let x = 4; x < 1024; x += 32) {
    for (let y = 4; y < 1024; y += 32) {
      ctx.fillRect(x, y, 24, 24);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export function createParkGrassTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const img = ctx.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n = fbm((x / 512) * 16, (y / 512) * 16, 4, 13);
      const idx = (y * 512 + x) * 4;
      img.data[idx] = Math.floor(62 + n * 48);
      img.data[idx + 1] = Math.floor(124 + n * 58);
      img.data[idx + 2] = Math.floor(46 + n * 28);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Winding Central Park pedestrian paths
  ctx.strokeStyle = '#c8beaa';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.bezierCurveTo(180, 140, 340, 340, 256, 512);
  ctx.stroke();

  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, 240);
  ctx.bezierCurveTo(180, 200, 340, 290, 512, 230);
  ctx.stroke();

  // Great Lawn baseball diamond accents
  ctx.fillStyle = '#c9a67a';
  ctx.beginPath();
  ctx.arc(170, 340, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4e913a';
  ctx.beginPath();
  ctx.arc(170, 340, 17, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export type PlanetStyle =
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'moon'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'pluto'
  | 'sun';

export function createPlanetTexture(style: PlanetStyle): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const lat = Math.abs(v - 0.5) * 2; // 0 equator -> 1 poles
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const n1 = fbm(u * 8, v * 4, 4, style.length * 13);
      const n2 = fbm(u * 18, v * 9, 3, style.charCodeAt(0));
      let r = 128;
      let g = 128;
      let b = 128;

      switch (style) {
        case 'mercury':
        case 'moon': {
          const base = 130 + n1 * 70 - (n2 > 0.65 ? 36 : 0);
          r = base;
          g = base * 0.98;
          b = base * 0.95;
          break;
        }
        case 'venus': {
          const swirl = Math.sin(v * 20 + n1 * 5) * 0.5 + 0.5;
          r = 215 + swirl * 35;
          g = 170 + swirl * 42;
          b = 92 + swirl * 30;
          break;
        }
        case 'earth': {
          const land = n1 * 0.75 + n2 * 0.25;
          const cloud = fbm(u * 10 + 3, v * 6 + 2, 3, 99);
          if (lat > 0.84) {
            r = 235;
            g = 244;
            b = 255;
          } else if (land > 0.54) {
            r = 56 + n2 * 78;
            g = 125 + n1 * 65;
            b = 48 + n2 * 25;
          } else {
            r = 22 + n2 * 24;
            g = 86 + n1 * 55;
            b = 175 + n1 * 55;
          }
          if (cloud > 0.64) {
            const blend = Math.min(1, (cloud - 0.64) * 3.5);
            r = r * (1 - blend) + 245 * blend;
            g = g * (1 - blend) + 248 * blend;
            b = b * (1 - blend) + 255 * blend;
          }
          break;
        }
        case 'mars': {
          if (lat > 0.88) {
            r = 240;
            g = 236;
            b = 232;
          } else {
            r = 185 + n1 * 62;
            g = 76 + n1 * 48;
            b = 42 + n2 * 30;
          }
          break;
        }
        case 'jupiter': {
          const band = Math.sin(v * 34 + n1 * 2.5) * 0.5 + 0.5;
          const band2 = Math.cos(v * 18 - n2 * 2) * 0.5 + 0.5;
          r = 188 + band * 56 - band2 * 22;
          g = 142 + band * 52 - band2 * 18;
          b = 104 + band * 35;
          // Great Red Spot
          const dx = (u - 0.58) / 0.08;
          const dy = (v - 0.62) / 0.065;
          const spot = dx * dx + dy * dy;
          if (spot < 1) {
            const k = 1 - spot;
            r = r * (1 - k) + 215 * k;
            g = g * (1 - k) + 72 * k;
            b = b * (1 - k) + 46 * k;
          }
          break;
        }
        case 'saturn': {
          const band = Math.sin(v * 26 + n1 * 1.4) * 0.5 + 0.5;
          r = 212 + band * 34;
          g = 186 + band * 36;
          b = 128 + band * 36;
          break;
        }
        case 'uranus': {
          const band = Math.sin(v * 12 + n1) * 0.5 + 0.5;
          r = 120 + band * 34;
          g = 212 + band * 30;
          b = 228 + band * 22;
          break;
        }
        case 'neptune': {
          const band = Math.sin(v * 20 + n1 * 2.2) * 0.5 + 0.5;
          r = 38 + band * 34;
          g = 78 + band * 56;
          b = 198 + band * 52;
          break;
        }
        case 'pluto': {
          r = 170 + n1 * 55;
          g = 145 + n1 * 48;
          b = 128 + n2 * 42;
          break;
        }
        case 'sun': {
          const plasma = fbm(u * 12, v * 8, 4, 77);
          const hot = fbm(u * 26, v * 16, 3, 55);
          r = 255;
          g = 145 + plasma * 105;
          b = 20 + hot * 95;
          break;
        }
      }

      const idx = (y * w + x) * 4;
      img.data[idx] = Math.max(0, Math.min(255, r));
      img.data[idx + 1] = Math.max(0, Math.min(255, g));
      img.data[idx + 2] = Math.max(0, Math.min(255, b));
      img.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function createSaturnRingTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 32);
  for (let x = 0; x < 512; x++) {
    const t = x / 512;
    const gap = Math.abs(t - 0.62) < 0.045;
    const alpha = gap
      ? 0.06
      : Math.sin(t * Math.PI) * (0.45 + 0.4 * Math.sin(t * 95) * Math.sin(t * 23));
    const bright = 190 + Math.floor(Math.sin(t * 50) * 35);
    ctx.fillStyle = `rgba(${bright}, ${Math.floor(bright * 0.88)}, ${Math.floor(bright * 0.66)}, ${Math.max(0, Math.min(0.92, alpha))})`;
    ctx.fillRect(x, 0, 1, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
