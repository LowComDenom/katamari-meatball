import * as THREE from 'three';
import { createGlowTexture } from '../graphics/Textures';
import { ParticleBurst, ShockwaveRing } from './types';

export class EffectsManager {
  private readonly scene: THREE.Scene;
  private bursts: ParticleBurst[] = [];
  private rings: ShockwaveRing[] = [];
  private readonly glowTex: THREE.CanvasTexture;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.glowTex = createGlowTexture('rgba(255,255,255,1)', 'rgba(255,220,160,0.7)', 'rgba(255,100,0,0)');
  }

  public spawnBurst(
    position: THREE.Vector3,
    colorHex: number,
    count: number,
    speed: number,
    size: number,
    maxLife = 0.75,
    gravity = 12
  ): void {
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = speed * (0.45 + Math.random() * 0.85);
      velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * spd;
      velocities[i * 3 + 1] = Math.abs(Math.cos(phi)) * spd * 0.9 + (gravity > 0 ? speed * 0.35 : 0);
      velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * spd;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: colorHex,
      size,
      map: this.glowTex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });

    const points = new THREE.Points(geo, mat);
    this.scene.add(points);

    this.bursts.push({
      points,
      velocities,
      life: 0,
      maxLife,
      gravity,
      drag: gravity > 0 ? 1.5 : 0.45,
    });
  }

  public spawnShockwave(
    position: THREE.Vector3,
    colorHex: number,
    startScale: number,
    endScale: number,
    maxLife = 0.9,
    horizontal = true
  ): void {
    const geo = new THREE.RingGeometry(0.75, 1.0, 48);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(position);
    if (horizontal) {
      mesh.rotation.x = -Math.PI / 2;
    } else {
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    }
    mesh.scale.setScalar(startScale);
    this.scene.add(mesh);

    this.rings.push({
      mesh,
      life: 0,
      maxLife,
      startScale,
      endScale,
    });
  }

  public update(dt: number): void {
    // Update particle bursts
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.scene.remove(b.points);
        b.points.geometry.dispose();
        (b.points.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
        continue;
      }

      const posAttr = b.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const damp = Math.max(0, 1 - b.drag * dt);
      const count = arr.length / 3;
      for (let j = 0; j < count; j++) {
        b.velocities[j * 3] *= damp;
        b.velocities[j * 3 + 1] = b.velocities[j * 3 + 1] * damp - b.gravity * dt;
        b.velocities[j * 3 + 2] *= damp;

        arr[j * 3] += b.velocities[j * 3] * dt;
        arr[j * 3 + 1] += b.velocities[j * 3 + 1] * dt;
        arr[j * 3 + 2] += b.velocities[j * 3 + 2] * dt;
      }
      posAttr.needsUpdate = true;

      const t = b.life / b.maxLife;
      (b.points.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - t * t);
    }

    // Update shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      const s = r.startScale + (r.endScale - r.startScale) * ease;
      r.mesh.scale.setScalar(s);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.9);
    }
  }

  public clear(): void {
    for (const b of this.bursts) {
      this.scene.remove(b.points);
      b.points.geometry.dispose();
      (b.points.material as THREE.Material).dispose();
    }
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.mesh.geometry.dispose();
      (r.mesh.material as THREE.Material).dispose();
    }
    this.bursts = [];
    this.rings = [];
  }
}
