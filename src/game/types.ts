import * as THREE from 'three';

export enum GamePhase {
  TITLE = 'TITLE',
  CENTRAL_PARK = 'CENTRAL_PARK',
  NEW_YORK = 'NEW_YORK',
  BLAST_OFF_READY = 'BLAST_OFF_READY',
  BLAST_OFF = 'BLAST_OFF',
  SOLAR_SYSTEM = 'SOLAR_SYSTEM',
  SUN_CHARGE = 'SUN_CHARGE',
  SUN_EXPLOSION = 'SUN_EXPLOSION',
  GALAXY = 'GALAXY',
  BLACK_HOLE_COLLAPSE = 'BLACK_HOLE_COLLAPSE',
  VICTORY = 'VICTORY',
}

export type AbsorbZone =
  | 'park'
  | 'nyc'
  | 'space_meteor'
  | 'space_moon'
  | 'space_planet'
  | 'sun'
  | 'galaxy_star'
  | 'galaxy_nebula'
  | 'galaxy_cluster'
  | 'galaxy_major';

export interface PlanetStatus {
  name: string;
  shortName: string;
  color: string;
  absorbed: boolean;
  ready: boolean;
}

export interface AbsorbableItem {
  id: string;
  name: string;
  mesh: THREE.Object3D;
  zone: AbsorbZone;
  /** Approximate visual radius of the item in world units */
  itemRadius: number;
  /** Minimum meatball radius required to absorb this item */
  requiredRadius: number;
  /** How much growth volume/mass this grants when absorbed */
  growthValue: number;
  /** Whether absorbing this deserves an epic highlight callout */
  epic?: boolean;
  /** Whether this is one of the 8 major planets required to unlock the Sun */
  majorPlanet?: boolean;
  /** Whether this is one of the 6 major galactic wonders required to trigger Black Hole collapse */
  majorGalaxy?: boolean;
  /** Optional dynamic update (e.g. moving cars, boats, orbiting planets/asteroids) */
  orbit?: {
    center: THREE.Vector3;
    distance: number;
    angle: number;
    speed: number;
    yOffset: number;
    spinSpeed: number;
    tilt?: number;
  };
  patrol?: {
    axis: 'x' | 'z';
    min: number;
    max: number;
    speed: number;
    dir: number;
    laneCenter?: number;
    laneOffset?: number;
    isBoat?: boolean;
    bobPhase?: number;
  };
  /** Animated crowd person walking & panicking when giant meatball approaches */
  person?: {
    vx: number;
    vz: number;
    bobPhase: number;
    speed: number;
  };
  absorbed: boolean;
  /** Original scale before sticking to meatball */
  baseScale?: number;
  /** Optional bounce cooldown to avoid repeated thuds */
  bounceCooldown?: number;
}

export interface ParticleBurst {
  points: THREE.Points;
  velocities: Float32Array;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
}

export interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

export interface HudState {
  phase: GamePhase;
  displayDiameter: string;
  progress: number; // 0..1
  absorbedCount: number;
  elapsedSeconds: number;
  combo: number;
  maxCombo: number;
  phaseBadge: string;
  phaseTitle: string;
  phaseObjective: string;
  controlsHint: string;
  blastOffReady: boolean;
  showRadar: boolean;
  planetStatuses?: PlanetStatus[];
  trackerTitle?: string;
}
