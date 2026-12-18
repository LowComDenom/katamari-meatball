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

function valueNoisePeriodic(x: number, y: number, periodX: number, periodY: number, seed = 1): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const mod = (n: number, m: number) => ((n % m) + m) % m;
  const x0 = mod(xi, periodX);
  const x1 = mod(xi + 1, periodX);
  const y0 = mod(yi, periodY);
  const y1 = mod(yi + 1, periodY);
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbmPeriodic(u: number, v: number, basePeriod: number, octaves = 4, seed = 1): number {
  let val = 0;
  let amp = 0.5;
  let period = basePeriod;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoisePeriodic(u * period, v * period, period, period, seed + i * 19);
    norm += amp;
    period *= 2;
    amp *= 0.5;
  }
  return val / norm;
}

export interface MeatballTextures {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Rich, craggy, seamlessly tileable reddish-brown meatball texture inspired by the meme image.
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
      // Strictly periodic fBM eliminates every UV wrap seam across the sphere!
      const u = x / size;
      const v = y / size;
      const n1 = fbmPeriodic(u, v, 8, 5, 7);
      const n2 = fbmPeriodic(u, v, 24, 3, 23);
      const crumb = Math.pow(n1 * 0.62 + n2 * 0.38, 1.18);

      // Rich seared meat + tangy marinara glaze palette matching the meme photo
      const isHighlight = n2 > 0.64 ? (n2 - 0.64) * 1.4 : 0;
      const isHerb = n2 > 0.80 && n1 < 0.44;
      const isSear = crumb < 0.38 ? (0.38 - crumb) * 1.9 : 0;

      let r = 172 + crumb * 78 - isSear * 92 + isHighlight * 30;
      let g = 52 + crumb * 42 - isSear * 38 + isHighlight * 16;
      let b = 24 + crumb * 20 - isSear * 18 + isHighlight * 8;

      // Occasional tiny parmesan/herb flecks for unmistakable meatball charm
      if (isHerb) {
        r = 68;
        g = 96;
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

      // Natural textured meatball sheen (craggy matte crevices, soft savory glints)
      const roughVal = Math.max(115, Math.min(248, Math.floor(235 - crumb * 105)));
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
  const [c, ctx] = makeCanvas(512, 512);

  // Clean NYC concrete/sidewalk block base (actual paved avenues & crosswalks are placed cleanly on top)
  ctx.fillStyle = '#9aa1aa';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle concrete tile variation and paving slabs
  for (let i = 0; i < 600; i++) {
    const x = hash2(i, 1, 9) * 512;
    const y = hash2(i, 2, 13) * 512;
    const s = 12 + hash2(i, 3, 17) * 28;
    ctx.fillStyle = hash2(i, 4, 21) > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(40,46,56,0.07)';
    ctx.fillRect(x, y, s, s);
  }

  ctx.strokeStyle = 'rgba(70, 76, 86, 0.22)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.035, 0.035);
  return tex;
}

export function createPlazaTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#d3cbbd';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 16) {
      const shade = Math.floor((hash2(x, y, 5) - 0.5) * 18);
      ctx.fillStyle = `rgb(${210 + shade}, ${202 + shade}, ${188 + shade})`;
      ctx.fillRect(x + 1, y + 1, 14, 14);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

export function createWaterTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#1e6396';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = hash2(i, 1, 41) * 256;
    const y = hash2(i, 2, 43) * 256;
    const w = 10 + hash2(i, 3, 47) * 26;
    const bright = hash2(i, 4, 53) > 0.45;
    ctx.fillStyle = bright ? 'rgba(120, 205, 255, 0.14)' : 'rgba(10, 45, 78, 0.18)';
    ctx.fillRect(x, y, w, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  return tex;
}

export function createBillboardTexture(variant: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 160);
  const palettes = [
    { bg1: '#ff006e', bg2: '#3a0ca3', accent: '#ffbe0b', line1: 'TIMES SQ', line2: 'NYC 24/7' },
    { bg1: '#00b4d8', bg2: '#03045e', accent: '#90e0ef', line1: 'BROADWAY', line2: 'LIVE TONIGHT' },
    { bg1: '#f77f00', bg2: '#9e2a2b', accent: '#fff3b0', line1: 'HOT PIZZA', line2: '$1 SLICE!' },
    { bg1: '#7209b7', bg2: '#f72585', accent: '#4cc9f0', line1: 'MEATBALL', line2: 'WORLD TOUR' },
  ];
  const p = palettes[variant % palettes.length];
  const grad = ctx.createLinearGradient(0, 0, 256, 160);
  grad.addColorStop(0, p.bg1);
  grad.addColorStop(1, p.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 160);

  // Diagonal neon stripes
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(0, 120);
  ctx.lineTo(140, 0);
  ctx.lineTo(185, 0);
  ctx.lineTo(35, 160);
  ctx.closePath();
  ctx.fill();

  // Crisp border frame
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 152);

  // Bold sign text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText(p.line1, 128, 62);
  ctx.fillStyle = p.accent;
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(p.line2, 128, 112);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWaterfrontSignTexture(label = 'BROOKLYN', color = '#ff1e38', stroke = '#ff6b6b'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.clearRect(0, 0, 512, 128);
  ctx.font = 'bold 74px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = stroke;
  ctx.strokeText(label, 256, 66);
  ctx.fillStyle = color;
  ctx.fillText(label, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFlameTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  // Smooth alpha fade at BOTH top rim (near meatball) and tip — eliminates hard horizontal cut!
  grad.addColorStop(0.0, 'rgba(255, 255, 220, 0.0)');
  grad.addColorStop(0.18, 'rgba(255, 235, 160, 0.95)');
  grad.addColorStop(0.55, 'rgba(255, 140, 30, 0.85)');
  grad.addColorStop(0.88, 'rgba(255, 65, 10, 0.35)');
  grad.addColorStop(1.0, 'rgba(200, 20, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRoseWindowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 256);
  const cx = 128;
  const cy = 128;
  const colors = ['#38bdf8', '#fbbf24', '#f43f5e', '#a855f7', '#60a5fa', '#34d399'];
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * Math.PI * 2;
    const a1 = ((i + 1) / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 114, a0, a1);
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#334155';
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.fillStyle = '#fef08a';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#334155';
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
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

export function createSolarPanelTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#0f2d6e';
  ctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 16) {
    for (let x = 0; x < 256; x += 32) {
      const sheen = hash2(x, y, 19) > 0.5 ? '#1e4ea8' : '#163c88';
      ctx.fillStyle = sheen;
      ctx.fillRect(x + 2, y + 2, 28, 12);
    }
  }
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  for (let y = 0; y <= 128; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStripedCanopyTexture(colorA: string, colorB: string, stripes = 12): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  const w = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * w, 0, w + 1, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}
