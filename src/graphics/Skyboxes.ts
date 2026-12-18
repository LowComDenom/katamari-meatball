import * as THREE from 'three';

export interface EarthSkyDome {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setDayAmount: (dayAmount: number) => void;
  setSkylineStrength: (strength: number) => void;
  update: (elapsed: number) => void;
}

export interface SpaceSkyDome {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  update: (elapsed: number) => void;
}

/**
 * Stylized golden-hour Manhattan sky dome matching the vibrant game palette.
 * Smoothly morphs from sunlit golden-blue day -> cobalt stratosphere -> starry space twilight during Blast Off.
 */
export function createEarthSkyDome(sunDirection: THREE.Vector3): EarthSkyDome {
  const geo = new THREE.SphereGeometry(3800, 36, 24);
  const sunDir = sunDirection.clone().normalize();

  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: sunDir },
      uDayAmount: { value: 1.0 },
      uSkylineStrength: { value: 1.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform float uDayAmount;
      uniform float uSkylineStrength;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      // Seamless 360-degree periodic city skyline silhouette with Art Deco setbacks & spires
      float skylineLayer(float azNorm, float y, float count, float seed, float baseH, float maxH, float spireChance) {
        float x = azNorm * count;
        float idx = mod(floor(x), count);
        float lx = fract(x);
        float r1 = hash21(vec2(idx, seed));
        float r2 = hash21(vec2(idx + 31.7, seed + 5.3));
        float r3 = hash21(vec2(idx + 71.1, seed + 13.9));

        // Rhythmic downtown/midtown skyline clusters around the horizon
        float cluster = 0.55 + 0.45 * sin(azNorm * 6.2831853 * 3.0 + seed * 1.7);
        float bh = baseH + pow(r1, 1.35) * maxH * cluster;

        float pad = 0.03 + r2 * 0.14;
        float inside = step(pad, lx) * step(lx, 1.0 - pad);
        float body = inside * step(y, bh);

        float crown = 0.0;
        if (r2 > 0.52) {
          float cw = 0.22 + r3 * 0.08;
          float ch = bh + 0.014 + r3 * 0.026;
          crown = step(cw, lx) * step(lx, 1.0 - cw) * step(y, ch);
        }

        float spire = 0.0;
        if (r3 > (1.0 - spireChance) && r1 > 0.42) {
          float sh = bh + 0.036 + r2 * 0.044;
          spire = step(0.47, lx) * step(lx, 0.53) * step(y, sh);
        }

        return max(body, max(crown, spire));
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, -0.25, 1.0);
        float up = clamp(d.y, 0.0, 1.0);

        // Day palette: vibrant golden-hour blue zenith -> bright sky blue -> warm peach/cream horizon
        vec3 dayZenith = vec3(0.18, 0.52, 0.88);
        vec3 dayMid = vec3(0.42, 0.74, 0.96);
        vec3 dayHorizon = vec3(0.84, 0.92, 0.96);
        vec3 dayWarm = vec3(1.0, 0.84, 0.64);

        vec3 dayCol = mix(dayHorizon, dayMid, smoothstep(0.0, 0.28, up));
        dayCol = mix(dayCol, dayZenith, smoothstep(0.24, 0.88, up));

        // Subtle warm golden-hour rim near sun azimuth along the horizon
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float horizonMask = exp(-abs(d.y) * 5.2);
        dayCol = mix(dayCol, dayWarm, pow(sunDot, 2.6) * horizonMask * 0.58);

        // Stylized crisp-soft sun disc & golden halo
        float sunGlow = pow(sunDot, 12.0) * 0.42 + pow(sunDot, 96.0) * 0.65;
        float sunDisc = smoothstep(0.9965, 0.9985, sunDot);
        dayCol += vec3(1.0, 0.92, 0.72) * sunGlow;
        dayCol = mix(dayCol, vec3(1.0, 0.98, 0.88), sunDisc);

        // Soft stylized painted cloud bands hugging the mid-sky horizon (seamless azimuth wrap)
        float cloudBand = smoothstep(0.02, 0.14, up) * (1.0 - smoothstep(0.24, 0.58, up));
        if (cloudBand > 0.01) {
          vec2 domeUV = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, up * 3.2);
          // Blend periodic wrap on seam
          vec2 cuv1 = vec2(domeUV.x * 6.0 + uTime * 0.008, domeUV.y * 1.45);
          float n = fbm(cuv1);
          float seamFade = smoothstep(0.0, 0.08, domeUV.x) * smoothstep(1.0, 0.92, domeUV.x);
          float cMask = smoothstep(0.50, 0.76, n) * cloudBand * (0.45 + 0.55 * seamFade);
          vec3 cloudShadow = vec3(0.68, 0.78, 0.91);
          vec3 cloudLit = mix(vec3(1.0, 0.98, 0.94), vec3(1.0, 0.88, 0.72), pow(sunDot, 2.0) * 0.7);
          vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.45, 0.75, n + 0.12));
          dayCol = mix(dayCol, cloudCol, cMask * 0.72);
        }

        // Below-horizon soft ocean haze so edges always blend gently
        if (h < 0.0) {
          dayCol = mix(dayHorizon * 0.88, vec3(0.24, 0.50, 0.72), smoothstep(0.0, -0.25, h));
        }

        // Layered painted NYC skyline silhouette wrapping 360° around the Earth skybox horizon!
        float skyFade = uSkylineStrength * smoothstep(0.28, 0.82, uDayAmount);
        if (skyFade > 0.01 && d.y > -0.08 && d.y < 0.22) {
          float azNorm = fract(atan(d.z, d.x) / 6.2831853 + 1.0);
          float backSil = skylineLayer(azNorm, d.y, 76.0, 2.3, 0.018, 0.115, 0.28);
          float frontSil = skylineLayer(azNorm, d.y, 112.0, 9.7, -0.004, 0.078, 0.18);

          vec3 backBase = vec3(0.54, 0.67, 0.82);
          vec3 backWarm = vec3(0.84, 0.74, 0.69);
          vec3 backCol = mix(backBase, backWarm, pow(sunDot, 2.2) * 0.55);

          vec3 frontBase = vec3(0.35, 0.48, 0.66);
          vec3 frontWarm = vec3(0.68, 0.56, 0.54);
          vec3 frontCol = mix(frontBase, frontWarm, pow(sunDot, 2.4) * 0.45);

          // Subtle tiny warm sunlit/lit window glints on the closer skyline band
          float winGrid = step(0.62, fract(azNorm * 112.0 * 4.0)) * step(0.58, fract(d.y * 220.0));
          float winSeed = hash21(vec2(floor(azNorm * 112.0 * 4.0), floor(d.y * 220.0)));
          float winLit = winGrid * step(0.80, winSeed) * smoothstep(-0.01, 0.015, d.y) * frontSil;
          frontCol += vec3(0.95, 0.82, 0.56) * winLit * 0.35;

          // Fade bottom cleanly into the misty horizon base
          float hFade = smoothstep(-0.08, -0.005, d.y);
          float topBackBlend = 1.0 - smoothstep(0.08, 0.19, d.y);
          dayCol = mix(dayCol, backCol, backSil * hFade * skyFade * 0.68 * (0.65 + 0.35 * topBackBlend));
          dayCol = mix(dayCol, frontCol, frontSil * hFade * skyFade * 0.80);
        }

        // Stratosphere & Deep Space twilight transition palette for Blast Off
        vec3 stratZenith = vec3(0.04, 0.09, 0.24);
        vec3 stratHorizon = vec3(0.14, 0.28, 0.52);
        vec3 stratCol = mix(stratHorizon, stratZenith, smoothstep(0.0, 0.65, up));
        vec3 spaceCol = vec3(0.02, 0.03, 0.09);

        // Crisp round twinkling stars emerging in stratosphere / space
        float starMask = 1.0 - smoothstep(0.12, 0.52, uDayAmount);
        if (starMask > 0.01 && d.y > -0.1) {
          vec3 sg = d * 125.0;
          vec3 sc = floor(sg);
          vec3 sf = fract(sg) - 0.5;
          float sr = hash21(sc.xy + sc.z * 17.3);
          if (sr > 0.988) {
            float dotDist = length(sf);
            float core = smoothstep(0.28, 0.05, dotDist);
            float tw = 0.65 + 0.35 * sin(uTime * 3.5 + sr * 120.0);
            spaceCol += vec3(0.95, 0.97, 1.0) * core * tw * starMask;
            stratCol += vec3(0.9, 0.95, 1.0) * core * tw * starMask * 0.7;
          }
        }

        vec3 finalCol;
        if (uDayAmount > 0.5) {
          finalCol = mix(stratCol, dayCol, (uDayAmount - 0.5) * 2.0);
        } else {
          finalCol = mix(spaceCol, stratCol, uDayAmount * 2.0);
        }

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;

  return {
    mesh,
    material,
    setDayAmount: (dayAmount: number) => {
      material.uniforms.uDayAmount.value = Math.max(0, Math.min(1, dayAmount));
    },
    setSkylineStrength: (strength: number) => {
      material.uniforms.uSkylineStrength.value = Math.max(0, Math.min(1, strength));
    },
    update: (elapsed: number) => {
      material.uniforms.uTime.value = elapsed;
    },
  };
}

/**
 * Stylized cosmic Space sky dome with painted Milky Way band, warm cosmic dust,
 * and subtle cool teal/violet nebula gradients matching the game's lively palette.
 */
export function createSpaceSkyDome(): SpaceSkyDome {
  const geo = new THREE.SphereGeometry(2800, 36, 24);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vDir;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(
            mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
            mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x),
            f.y
          ),
          mix(
            mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
            mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x),
            f.y
          ),
          f.z
        );
      }

      float fbm3(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise3(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);

        // Deep cosmic indigo-navy base (richer and warmer than flat pure black)
        vec3 deepZenith = vec3(0.015, 0.022, 0.068);
        vec3 midBand = vec3(0.045, 0.042, 0.125);
        vec3 col = mix(midBand, deepZenith, abs(d.y));

        // Tilted galactic Milky Way ribbon across the sky
        vec3 tiltAxis = normalize(vec3(0.32, 0.88, -0.35));
        float bandDist = abs(dot(d, tiltAxis));
        float band = exp(-bandDist * bandDist * 14.0);

        float neb1 = fbm3(d * 3.8 + vec3(1.2, 0.4, 2.1));
        float neb2 = fbm3(d * 7.2 - vec3(0.8, 1.5, 0.3));
        float dust = smoothstep(0.42, 0.78, neb1);

        vec3 violet = vec3(0.28, 0.12, 0.44);
        vec3 cyan = vec3(0.06, 0.30, 0.48);
        vec3 warmGold = vec3(0.55, 0.26, 0.14);

        vec3 bandCol = mix(violet, cyan, smoothstep(0.35, 0.7, neb2));
        bandCol = mix(bandCol, warmGold, smoothstep(0.55, 0.88, neb1 * neb2 * 1.9) * 0.65);
        col += bandCol * band * (0.28 + dust * 0.48);

        // Subtle outer nebula wisps away from the main band
        col += vec3(0.10, 0.06, 0.22) * smoothstep(0.55, 0.85, neb1) * 0.28;
        col += vec3(0.04, 0.12, 0.24) * smoothstep(0.58, 0.88, neb2) * 0.22;

        // Crisp round twinkling micro-stars baked seamlessly onto the sky sphere
        vec3 sg = d * 190.0;
        vec3 cell = floor(sg);
        vec3 sf = fract(sg) - 0.5;
        float sr = hash31(cell);
        if (sr > 0.992) {
          float core = smoothstep(0.32, 0.04, length(sf));
          float tw = 0.72 + 0.28 * sin(uTime * 2.8 + sr * 200.0);
          vec3 sCol = mix(vec3(0.82, 0.90, 1.0), vec3(1.0, 0.90, 0.74), fract(sr * 37.0));
          col += sCol * core * tw * (0.75 + band * 0.6);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;

  return {
    mesh,
    material,
    update: (elapsed: number) => {
      material.uniforms.uTime.value = elapsed;
    },
  };
}

/**
 * Stylized extragalactic deep-cosmos sky dome for Level 6 (Galaxy).
 * Features rich sapphire/plum/obsidian cosmic void, sweeping distant nebula curtains,
 * tiny glowing background galaxies, and crisp round twinkling stars.
 */
export function createGalaxySkyDome(): SpaceSkyDome {
  const geo = new THREE.SphereGeometry(3200, 36, 24);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vDir;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(
            mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
            mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x),
            f.y
          ),
          mix(
            mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
            mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x),
            f.y
          ),
          f.z
        );
      }

      float fbm3(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise3(p);
          p *= 2.06;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);

        // Deep regal extragalactic indigo/plum base
        vec3 col = mix(vec3(0.025, 0.015, 0.055), vec3(0.008, 0.01, 0.032), abs(d.y));

        // Sweeping distant magenta / sapphire / amber nebula curtains
        float n1 = fbm3(d * 3.1 + vec3(0.5, 1.2, 2.8));
        float n2 = fbm3(d * 6.4 - vec3(1.6, 0.7, 1.1));
        col += vec3(0.32, 0.07, 0.36) * smoothstep(0.46, 0.85, n1) * 0.32;
        col += vec3(0.05, 0.24, 0.45) * smoothstep(0.50, 0.88, n2) * 0.28;
        col += vec3(0.42, 0.18, 0.08) * smoothstep(0.62, 0.92, n1 * n2 * 1.8) * 0.25;

        // Soft glowing distant mini-galaxies scattered across the extragalactic void
        vec3 gg = d * 18.0;
        vec3 gc = floor(gg);
        vec3 gf = fract(gg) - 0.5;
        float gr = hash31(gc + vec3(7.1, 3.3, 1.9));
        if (gr > 0.92) {
          float gDist = length(gf * vec3(1.0, 2.2, 1.0));
          float gGlow = exp(-gDist * gDist * 28.0);
          vec3 gCol = mix(vec3(1.0, 0.85, 0.62), vec3(0.62, 0.82, 1.0), fract(gr * 41.0));
          col += gCol * gGlow * 0.42;
        }

        // Crisp round twinkling background stars
        vec3 sg = d * 210.0;
        vec3 cell = floor(sg);
        vec3 sf = fract(sg) - 0.5;
        float sr = hash31(cell);
        if (sr > 0.989) {
          float core = smoothstep(0.30, 0.04, length(sf));
          float tw = 0.68 + 0.32 * sin(uTime * 2.6 + sr * 180.0);
          vec3 sCol = mix(vec3(0.84, 0.90, 1.0), vec3(1.0, 0.84, 0.68), fract(sr * 53.0));
          col += sCol * core * tw * 0.9;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;

  return {
    mesh,
    material,
    update: (elapsed: number) => {
      material.uniforms.uTime.value = elapsed;
    },
  };
}
