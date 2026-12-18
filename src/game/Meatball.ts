import * as THREE from 'three';
import { createFlameTexture, createGlowTexture, createMeatballTextures } from '../graphics/Textures';
import { AbsorbableItem } from './types';

interface StuckEntry {
  mesh: THREE.Object3D;
  importance: number; // higher for landmarks / planets so they stay visible!
}

/**
 * The giant Katamari Meatball!
 * - Organic lumpy displaced geometry with glistening marinara/ground-beef textures
 * - Absorbed objects physically attach in local rolling space
 * - Juicy squash-and-stretch spring feedback
 * - Built-in rocket/boost flame plume for Blast Off & Space flight
 */
export class Meatball {
  public readonly root = new THREE.Group();
  /** Rotating inner group that holds the meatball mesh + all absorbed stuck items */
  public readonly rollPivot = new THREE.Group();
  public readonly stuckGroup = new THREE.Group();
  public readonly coreMesh: THREE.Mesh;

  // Rocket/boost flame group (oriented independently of ball roll)
  public readonly flameGroup = new THREE.Group();
  private readonly flameCone: THREE.Mesh;
  private readonly flameInner: THREE.Mesh;
  private readonly flameGlow: THREE.Sprite;

  public radius = 2.6;
  public targetRadius = 2.6;
  public velocity = new THREE.Vector3();

  // Squash & stretch spring
  private squashAmt = 0;
  private squashVel = 0;

  // Track stuck objects to keep frame rate locked at 60 FPS
  private stuckEntries: StuckEntry[] = [];
  private readonly maxStuckItems = 115;

  constructor() {
    this.root.add(this.rollPivot);
    this.rollPivot.add(this.stuckGroup);

    const textures = createMeatballTextures();

    // High-resolution indexed sphere with seamless 3D organic meatball lumps & smooth normals
    const geo = new THREE.SphereGeometry(1, 64, 48);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = v.clone().normalize();
      const bump =
        Math.sin(n.x * 7.5 + n.y * 5.3) * Math.cos(n.z * 6.9) * 0.042 +
        Math.sin(n.x * 15.8 - n.z * 14.2) * Math.cos(n.y * 14.9) * 0.02 +
        Math.cos(n.x * 26.0 + n.y * 22.0 + n.z * 25.0) * 0.009;
      v.copy(n).multiplyScalar(1 + bump);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: textures.map,
      bumpMap: textures.bumpMap,
      bumpScale: 0.13,
      roughnessMap: textures.roughnessMap,
      roughness: 0.72,
      metalness: 0.05,
    });

    this.coreMesh = new THREE.Mesh(geo, mat);
    this.coreMesh.castShadow = true;
    this.coreMesh.receiveShadow = true;
    this.rollPivot.add(this.coreMesh);

    const flameTex = createFlameTexture();

    // Rocket thruster / space boost flame with soft feathered top & bottom alpha gradient
    const coneGeo = new THREE.ConeGeometry(0.66, 3.0, 20, 1, true);
    coneGeo.rotateX(Math.PI);
    coneGeo.translate(0, -1.5, 0);
    const coneMat = new THREE.MeshBasicMaterial({
      map: flameTex,
      color: 0xff8833,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.flameCone = new THREE.Mesh(coneGeo, coneMat);

    const innerGeo = new THREE.ConeGeometry(0.36, 2.1, 16, 1, true);
    innerGeo.rotateX(Math.PI);
    innerGeo.translate(0, -1.05, 0);
    const innerMat = new THREE.MeshBasicMaterial({
      map: flameTex,
      color: 0xfff5bb,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.flameInner = new THREE.Mesh(innerGeo, innerMat);

    const glowSpriteMat = new THREE.SpriteMaterial({
      map: createGlowTexture('rgba(255,250,210,1)', 'rgba(255,140,20,0.68)', 'rgba(255,40,0,0)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.flameGlow = new THREE.Sprite(glowSpriteMat);
    this.flameGlow.scale.set(3.1, 3.1, 1);
    this.flameGlow.position.set(0, -0.35, 0);

    this.flameGroup.add(this.flameCone, this.flameInner, this.flameGlow);
    this.flameGroup.visible = false;
    this.root.add(this.flameGroup);

    this.syncScale();
  }

  public reset(startRadius: number): void {
    this.root.visible = true;
    this.radius = startRadius;
    this.targetRadius = startRadius;
    this.velocity.set(0, 0, 0);
    this.root.position.set(0, startRadius, 0);
    this.rollPivot.quaternion.identity();
    this.rollPivot.scale.setScalar(1);
    this.squashAmt = 0;
    this.squashVel = 0;
    this.flameGroup.visible = false;

    // Clear all stuck items
    for (const entry of this.stuckEntries) {
      this.stuckGroup.remove(entry.mesh);
    }
    this.stuckEntries = [];
    this.syncScale();
  }

  public triggerSquash(impulse = 0.22): void {
    this.squashVel += impulse * 12;
  }

  /**
   * Grow the meatball smoothly when absorbing an item.
   */
  public growBy(growthAmount: number, maxCap: number): void {
    // Smooth volumetric feel: targetRadius increases pleasantly
    const next = Math.min(maxCap, this.targetRadius + growthAmount);
    this.targetRadius = next;
    this.triggerSquash(0.16);
  }

  /**
   * Physically attaches an absorbed object onto the meatball's outer crust in local rolling space!
   */
  public attachItem(item: AbsorbableItem, worldPos: THREE.Vector3): void {
    const mesh = item.mesh;
    mesh.updateMatrixWorld(true);

    // Compute direction from meatball center to item in world space, then transform into rollPivot local space
    const dirWorld = worldPos.clone().sub(this.root.position);
    if (dirWorld.lengthSq() < 0.0001) {
      dirWorld.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
    }
    dirWorld.normalize();

    const invQuat = this.rollPivot.quaternion.clone().invert();
    const dirLocal = dirWorld.clone().applyQuaternion(invQuat).normalize();

    // Preserve visual world rotation relative to rollPivot
    const worldQuat = new THREE.Quaternion();
    mesh.getWorldQuaternion(worldQuat);
    const localQuat = invQuat.clone().multiply(worldQuat);

    // Detach from world parent and add into meatball's stuckGroup (unit-sphere local coordinates!)
    if (mesh.parent) {
      mesh.parent.remove(mesh);
    }

    // Normalize stuck scale relative to current meatball radius so it stays locked to crust properly
    // Because coreMesh is scaled by `this.radius`, we keep stuckGroup unscaled OR scale stuckGroup with radius.
    // Scaling stuckGroup with radius makes earlier items stay slightly visible while new ones attach at unit surface!
    // Even better: scale coreMesh & stuckGroup together? Wait: if stuckGroup scales with radius, old trees would grow giant!
    // Instead, keep stuckGroup at scale (1,1,1) and coreMesh at scale (radius, radius, radius)!
    // Then items keep their TRUE real-world size as the meatball grows around and swallows them!
    // That looks SO authentic to Katamari Damacy!

    const embedDepth = Math.min(item.itemRadius * 0.32, this.radius * 0.25);
    const surfaceDist = Math.max(this.radius * 0.62, this.radius - embedDepth);
    mesh.position.copy(dirLocal.multiplyScalar(surfaceDist));
    mesh.quaternion.copy(localQuat);

    // Disable shadow casting on stuck meshes to keep GPU fast
    mesh.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = false;
      }
    });

    this.stuckGroup.add(mesh);
    const importance = item.epic ? 100 + item.itemRadius : item.itemRadius;
    this.stuckEntries.push({ mesh, importance });

    // Prune oldest/smallest deeply buried items when over cap
    if (this.stuckEntries.length > this.maxStuckItems) {
      let removeIdx = 0;
      let lowestScore = Infinity;
      for (let i = 0; i < this.stuckEntries.length - 12; i++) {
        const entry = this.stuckEntries[i];
        const score = entry.importance + i * 0.15;
        if (score < lowestScore) {
          lowestScore = score;
          removeIdx = i;
        }
      }
      const [removed] = this.stuckEntries.splice(removeIdx, 1);
      this.stuckGroup.remove(removed.mesh);
    }
  }

  /**
   * Scales stuck items down cleanly when transitioning coordinate scale from Earth to Solar System
   * while preserving both current radius and any pending targetRadius growth!
   * Iconic NYC skyscrapers (Empire State, Statue of Liberty, bridges) stay stuck on the meatball in space.
   */
  public rescaleForSpace(newTargetRadius: number): void {
    const prevTarget = Math.max(0.01, this.targetRadius);
    const ratio = newTargetRadius / prevTarget;
    for (const entry of this.stuckEntries) {
      entry.mesh.position.multiplyScalar(ratio);
      entry.mesh.scale.multiplyScalar(ratio);
    }
    this.radius = this.radius * ratio;
    this.targetRadius = newTargetRadius;
    this.syncScale();
  }

  /**
   * Apply physical ground rolling rotation from horizontal displacement (dx, dz).
   */
  public rollByGroundDelta(dx: number, dz: number): void {
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-5) return;
    const axis = new THREE.Vector3(dz, 0, -dx).normalize();
    const angle = dist / Math.max(0.2, this.radius);
    const dq = new THREE.Quaternion().setFromAxisAngle(axis, angle);
    this.rollPivot.quaternion.premultiply(dq);
  }

  /**
   * Tumble gracefully during space flight.
   */
  public tumbleInSpace(dt: number, forwardDir: THREE.Vector3, speed: number): void {
    const axis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), forwardDir);
    if (axis.lengthSq() < 0.001) axis.set(1, 0, 0);
    axis.normalize();
    const angle = (0.65 + speed * 0.015) * dt;
    const dq = new THREE.Quaternion().setFromAxisAngle(axis, angle);
    this.rollPivot.quaternion.premultiply(dq);
  }

  public setThruster(active: boolean, direction: THREE.Vector3, intensity = 1, time = 0): void {
    this.flameGroup.visible = active;
    if (!active) return;

    const flicker = 0.88 + Math.sin(time * 42) * 0.14 + Math.cos(time * 67) * 0.08;
    const s = this.radius * intensity;
    this.flameGroup.scale.set(s, s * flicker, s);

    // Orient flameGroup's -Y axis to point along `direction`
    const targetDir = direction.clone().normalize();
    const negY = new THREE.Vector3(0, -1, 0);
    this.flameGroup.quaternion.setFromUnitVectors(negY, targetDir);
    this.flameGroup.position.copy(targetDir).multiplyScalar(this.radius * 0.72);
  }

  public update(dt: number): void {
    // Smooth radius interpolation
    const prevR = this.radius;
    this.radius += (this.targetRadius - this.radius) * Math.min(1, dt * 6.5);

    // Spring-damped squash & stretch
    const k = 110;
    const damp = 11;
    const force = -k * this.squashAmt - damp * this.squashVel;
    this.squashVel += force * dt;
    this.squashAmt += this.squashVel * dt;

    if (Math.abs(this.radius - prevR) > 1e-4 || Math.abs(this.squashAmt) > 1e-4) {
      this.syncScale();
    }
  }

  private syncScale(): void {
    const sx = 1 + this.squashAmt * 0.22;
    const sy = 1 - this.squashAmt * 0.24;
    const sz = 1 + this.squashAmt * 0.22;
    this.coreMesh.scale.set(this.radius * sx, this.radius * sy, this.radius * sz);
  }
}
