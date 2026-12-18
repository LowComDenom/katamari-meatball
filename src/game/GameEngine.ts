import * as THREE from 'three';
import { SoundEngine } from '../audio/SoundEngine';
import {
  createEarthSkyDome,
  createGalaxySkyDome,
  createSpaceSkyDome,
  EarthSkyDome,
  SpaceSkyDome,
} from '../graphics/Skyboxes';
import { EffectsManager } from './Effects';
import { Meatball } from './Meatball';
import { AbsorbableItem, GamePhase, PlanetStatus } from './types';
import { buildEarthWorld, EarthWorldResult } from '../world/EarthWorld';
import { buildSpaceWorld, SpaceWorldResult } from '../world/SpaceWorld';
import {
  BlackHoleRemnant,
  buildBlackHoleRemnant,
  buildGalaxyWorld,
  GalaxyWorldResult,
} from '../world/GalaxyWorld';
import { HudController } from '../ui/HudController';

const PARK_START_RADIUS = 3.6;
const PARK_TARGET_RADIUS = 11.5; // Finish Central Park -> New York City
const NYC_TARGET_RADIUS = 26.5;  // Finish New York City -> Blast Off Ready!
const EARTH_MAX_RADIUS = 54.0;   // Allow eating all of Manhattan & carrying bonus size into Space!
const SPACE_START_RADIUS = 5.8;
const SPACE_MAX_RADIUS = 58.0;
const SPACE_DIAMETER_EXP = 5.2;
const GALAXY_START_RADIUS = 6.2;
const GALAXY_MAX_RADIUS = 62.0;
const GALAXY_DIAMETER_EXP = 12.85;
const KM_PER_LIGHT_YEAR = 9.461e12;
const TOTAL_MAJOR_PLANETS = 8;   // Must absorb ALL 8 major planets to blow up the Sun!
const TOTAL_MAJOR_GALAXY = 6;    // Must absorb ALL 6 galactic wonders to collapse into a Black Hole!

function earthDiameterKm(earthRadius: number): number {
  return (Math.pow(earthRadius / PARK_START_RADIUS, 2.55) * 38) / 1000;
}

const EARTH_NYC_EXIT_KM = earthDiameterKm(NYC_TARGET_RADIUS);

function spaceDiameterKm(spaceRadius: number): number {
  return Math.pow(spaceRadius / SPACE_START_RADIUS, SPACE_DIAMETER_EXP) * EARTH_NYC_EXIT_KM;
}

const SPACE_SUN_REF_KM = spaceDiameterKm(40.0);

function galaxyDiameterKm(galaxyRadius: number): number {
  return Math.pow(galaxyRadius / GALAXY_START_RADIUS, GALAXY_DIAMETER_EXP) * SPACE_SUN_REF_KM;
}

function spaceRadiusToGalaxyRadius(spaceRadius: number): number {
  const km = Math.max(SPACE_SUN_REF_KM, spaceDiameterKm(spaceRadius));
  const raw = GALAXY_START_RADIUS * Math.pow(km / SPACE_SUN_REF_KM, 1 / GALAXY_DIAMETER_EXP);
  return Math.min(GALAXY_MAX_RADIUS * 0.28, raw);
}

/**
 * Maps any Earth meatball radius >= NYC_TARGET_RADIUS continuously into Solar System radius space
 * so displayed diameter and earned bonus growth carry over 1:1 with zero jump or reset.
 */
function earthRadiusToSpaceRadius(earthRadius: number): number {
  const km = Math.max(EARTH_NYC_EXIT_KM, earthDiameterKm(earthRadius));
  const raw = SPACE_START_RADIUS * Math.pow(km / EARTH_NYC_EXIT_KM, 1 / SPACE_DIAMETER_EXP);
  return Math.min(SPACE_MAX_RADIUS * 0.25, raw);
}

function formatKm(km: number): string {
  if (km < 10) return `${km.toFixed(2)} km`;
  if (km < 100) return `${km.toFixed(1)} km`;
  if (km < 1000) return `${Math.round(km)} km`;
  if (km < 1_000_000) return `${(km / 1000).toFixed(1)}k km`;
  if (km < 1_000_000_000) return `${(km / 1_000_000).toFixed(2)}M km`;
  if (km < KM_PER_LIGHT_YEAR * 0.1) return `${(km / 1_000_000_000).toFixed(1)}B km`;
  const ly = km / KM_PER_LIGHT_YEAR;
  if (ly < 10) return `${ly.toFixed(2)} ly`;
  if (ly < 1000) return `${ly.toFixed(1)} ly`;
  return `${(ly / 1000).toFixed(1)}k ly`;
}

const MAJOR_PLANET_META: Array<{ name: string; shortName: string; color: string }> = [
  { name: 'Mercury', shortName: 'Mercury', color: '#a8a29e' },
  { name: 'Venus', shortName: 'Venus', color: '#fbbf24' },
  { name: 'Planet Earth', shortName: 'Earth', color: '#38bdf8' },
  { name: 'Mars', shortName: 'Mars', color: '#f97316' },
  { name: 'Jupiter', shortName: 'Jupiter', color: '#fdba74' },
  { name: 'Saturn', shortName: 'Saturn', color: '#fde68a' },
  { name: 'Uranus', shortName: 'Uranus', color: '#67e8f9' },
  { name: 'Neptune', shortName: 'Neptune', color: '#3b82f6' },
];

const MAJOR_GALAXY_META: Array<{ name: string; shortName: string; color: string }> = [
  { name: 'Orion Arm', shortName: 'Orion', color: '#60a5fa' },
  { name: 'Perseus Arm', shortName: 'Perseus', color: '#c084fc' },
  { name: 'Carina Nebula', shortName: 'Carina', color: '#f472b6' },
  { name: 'Crab Pulsar', shortName: 'Pulsar', color: '#38bdf8' },
  { name: 'Cygnus X-1', shortName: 'Cygnus X-1', color: '#fb923c' },
  { name: 'Sagittarius A*', shortName: 'Sgr A*', color: '#fde047' },
];

const SPACE_DEFAULT_PITCH = 0.22;

export class GameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  private readonly sound = new SoundEngine();
  private readonly effects: EffectsManager;
  private readonly hud: HudController;
  private readonly meatball: Meatball;

  private earthWorld!: EarthWorldResult;
  private spaceWorld!: SpaceWorldResult;
  private galaxyWorld!: GalaxyWorldResult;

  // Lighting & Stylized Skyboxes
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly spaceAmbient: THREE.AmbientLight;
  private readonly spaceFillLight: THREE.DirectionalLight;
  private readonly earthSky: EarthSkyDome;
  private readonly spaceSky: SpaceSkyDome;
  private readonly galaxySky: SpaceSkyDome;

  // State
  private phase: GamePhase = GamePhase.TITLE;
  private elapsedTotal = 0;
  private runElapsed = 0;
  private phaseTimer = 0;
  private absorbedCount = 0;
  private planetsAbsorbed = 0;
  private galaxyMajorsAbsorbed = 0;
  private carriedOverKm = 0;
  private peakGalaxyDiameter = '';
  private combo = 0;
  private maxCombo = 0;
  private comboDecayTimer = 0;
  private epicAbsorbedNames: string[] = [];

  // Camera & Controls
  private keys = new Set<string>();
  private cameraYaw = 0;
  private cameraPitch = 0.38;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private shakeIntensity = 0;
  private currentCameraPos = new THREE.Vector3(0, 26, 48);
  private currentCameraLook = new THREE.Vector3(0, 6, 0);
  private waterSplashTimer = 0;

  // Dash / Boost
  private dashCooldown = 0;
  private dashActiveTimer = 0;

  // Blast-off & Explosion animation state
  private blastStartPos = new THREE.Vector3();
  private blastShockFired = false;
  private sunDetonated = false;
  private blackHoleFormed = false;
  private sunWarningCooldown = 0;
  private supernovaRemnant: THREE.Group | null = null;
  private blackHoleRemnant: BlackHoleRemnant | null = null;

  // Temp vectors to avoid GC churn
  private readonly tmpVec1 = new THREE.Vector3();
  private readonly tmpVec2 = new THREE.Vector3();
  private readonly tmpVec3 = new THREE.Vector3();

  private rafId = 0;
  private lastFrameTime = performance.now();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcde2f2);
    this.scene.fog = new THREE.FogExp2(0xd6e6f2, 0.00135);

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.5, 4800);

    // Golden-hour sunlit Manhattan lights
    this.hemiLight = new THREE.HemisphereLight(0xdff4ff, 0x4b6b43, 0.95);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
    this.dirLight.position.set(130, 210, 95);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(2048, 2048);
    this.dirLight.shadow.camera.near = 20;
    this.dirLight.shadow.camera.far = 650;
    const d = 190;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    // Matching stylized procedural skyboxes for Earth, Space, and Galaxy
    this.earthSky = createEarthSkyDome(new THREE.Vector3(130, 210, 95));
    this.scene.add(this.earthSky.mesh);
    this.spaceSky = createSpaceSkyDome();
    this.spaceSky.mesh.visible = false;
    this.scene.add(this.spaceSky.mesh);
    this.galaxySky = createGalaxySkyDome();
    this.galaxySky.mesh.visible = false;
    this.scene.add(this.galaxySky.mesh);

    this.spaceAmbient = new THREE.AmbientLight(0x9bb8e8, 0.85);
    this.spaceAmbient.visible = false;
    this.scene.add(this.spaceAmbient);

    this.spaceFillLight = new THREE.DirectionalLight(0xffe4cc, 1.35);
    this.spaceFillLight.position.set(40, 60, 120);
    this.spaceFillLight.visible = false;
    this.scene.add(this.spaceFillLight);

    this.effects = new EffectsManager(this.scene);
    this.meatball = new Meatball();
    this.scene.add(this.meatball.root);

    this.hud = new HudController({
      onStart: () => this.startGame(),
      onRestart: () => this.restartGame(),
      onBlastOff: () => this.triggerBlastOff(),
      onJumpLevel: (target) => this.jumpToPhase(target),
      onToggleAudio: () => {
        this.sound.init();
        return this.sound.toggleMute();
      },
    });

    this.buildWorlds();
    this.setupTitleShowcase();
    this.bindEvents();
    this.exposeDevHook();

    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private buildWorlds(): void {
    if (this.earthWorld) {
      this.scene.remove(this.earthWorld.group);
    }
    if (this.spaceWorld) {
      this.scene.remove(this.spaceWorld.group);
    }
    if (this.supernovaRemnant) {
      this.scene.remove(this.supernovaRemnant);
      this.supernovaRemnant = null;
    }
    if (this.blackHoleRemnant) {
      this.scene.remove(this.blackHoleRemnant.group);
      this.blackHoleRemnant = null;
    }
    if (this.galaxyWorld) {
      this.scene.remove(this.galaxyWorld.group);
    }

    this.earthWorld = buildEarthWorld();
    this.scene.add(this.earthWorld.group);

    this.spaceWorld = buildSpaceWorld();
    this.spaceWorld.group.visible = false;
    this.scene.add(this.spaceWorld.group);

    this.galaxyWorld = buildGalaxyWorld();
    this.galaxyWorld.group.visible = false;
    this.scene.add(this.galaxyWorld.group);
  }

  private setupTitleShowcase(): void {
    this.phase = GamePhase.TITLE;
    this.earthWorld.group.visible = true;
    this.spaceWorld.group.visible = false;
    this.galaxyWorld.group.visible = false;
    this.setEarthAtmosphere(1);
    this.dirLight.target.position.set(0, 0, 0);
    this.dirLight.position.set(130, 210, 95);
    this.dirLight.target.updateMatrixWorld();

    // Showcase the iconic meme visual: giant glistening meatball sitting right in Central Park!
    this.earthSky.setSkylineStrength(1.0);
    this.meatball.reset(11.5);
    this.meatball.root.position.set(0, 11.5, 4);
    this.hud.showTitle();
  }

  public startGame(): void {
    this.sound.init();
    this.sound.setEnergy(1.0);
    this.sound.setMusicMode('earth');
    this.sound.playPhaseUp();
    this.earthSky.setSkylineStrength(1.0);

    this.effects.clear();
    this.runElapsed = 0;
    this.absorbedCount = 0;
    this.planetsAbsorbed = 0;
    this.galaxyMajorsAbsorbed = 0;
    this.carriedOverKm = 0;
    this.peakGalaxyDiameter = '';
    this.combo = 0;
    this.maxCombo = 0;
    this.comboDecayTimer = 0;
    this.epicAbsorbedNames = [];
    this.cameraYaw = 0;
    this.cameraPitch = 0.36;
    this.dashCooldown = 0;
    this.dashActiveTimer = 0;
    this.sunDetonated = false;
    this.blackHoleFormed = false;

    this.earthWorld.group.visible = true;
    this.spaceWorld.group.visible = false;
    this.galaxyWorld.group.visible = false;
    this.setEarthAtmosphere(1);

    this.meatball.reset(PARK_START_RADIUS);
    this.meatball.root.position.set(0, PARK_START_RADIUS, 0);
    this.meatball.triggerSquash(0.35);

    // Snap camera immediately behind meatball in Central Park (crucial after Victory restart!)
    this.currentCameraPos.set(0, 18, 28);
    this.currentCameraLook.set(0, PARK_START_RADIUS, 0);
    this.camera.position.copy(this.currentCameraPos);
    this.camera.lookAt(this.currentCameraLook);

    this.phase = GamePhase.CENTRAL_PARK;
    this.hud.showGameplay();
    this.hud.showBanner(
      'PHASE 1: ABSORB CENTRAL PARK!',
      'Absorb the crowds, carts, boats & trees into the giant meatball!'
    );
  }

  public restartGame(): void {
    this.sound.init();
    this.effects.clear();
    this.buildWorlds();
    this.startGame();
  }

  public triggerBlastOff(): void {
    if (this.phase !== GamePhase.BLAST_OFF_READY) return;
    this.phase = GamePhase.BLAST_OFF;
    this.phaseTimer = 0;
    this.blastStartPos.copy(this.meatball.root.position);
    this.blastShockFired = false;
    this.meatball.velocity.set(0, 0, 0);

    this.sound.playBlastOff();
    this.hud.showBanner('🚀 BLAST OFF INTO SPACE!', 'Escaping Earth\'s atmosphere!', 3800);
    this.effects.spawnShockwave(
      new THREE.Vector3(this.blastStartPos.x, 1.5, this.blastStartPos.z),
      0xffaa22,
      this.meatball.radius * 0.8,
      this.meatball.radius * 5.2,
      1.2,
      true
    );
  }

  private enterSpacePhase(): void {
    this.phase = GamePhase.SOLAR_SYSTEM;
    this.phaseTimer = 0;

    this.earthWorld.group.visible = false;
    this.spaceWorld.group.visible = true;
    this.setSpaceAtmosphere();

    const carriedEarthR = Math.max(NYC_TARGET_RADIUS, this.meatball.targetRadius);
    const carriedKm = earthDiameterKm(carriedEarthR);
    const carriedSpaceR = earthRadiusToSpaceRadius(carriedEarthR);
    this.carriedOverKm = carriedKm;

    this.meatball.rescaleForSpace(carriedSpaceR);
    this.meatball.root.position.set(0, 0, 268);
    this.meatball.velocity.set(0, 0, -6);
    this.meatball.setThruster(false, new THREE.Vector3(0, -1, 0));

    // Face toward the blazing Sun & Asteroid Belt at (0, 0, 0), flying dead-level
    this.cameraYaw = 0;
    this.cameraPitch = SPACE_DEFAULT_PITCH;
    this.currentCameraPos.set(0, 22, 315);
    this.currentCameraLook.set(0, 0, 180);

    this.sound.setMusicMode('space');
    this.sound.playPhaseUp();
    this.hud.setFlash(0.65, '#bae6fd');
    this.hud.showBanner(
      'PHASE 4: ABSORB ALL 8 MAJOR PLANETS!',
      `Carried over your ${formatKm(carriedKm)} meatball! Devour all 8 planets to unlock the Sun!`,
      5200
    );
  }

  private triggerSunExplosion(): void {
    if (this.phase === GamePhase.SUN_EXPLOSION || this.phase === GamePhase.VICTORY) return;
    this.phase = GamePhase.SUN_EXPLOSION;
    this.phaseTimer = 0;
    this.sunDetonated = false;
    this.meatball.velocity.set(0, 0, 0);
    this.meatball.setThruster(false, new THREE.Vector3(0, 0, 1));

    this.sound.setMusicMode('none');
    this.sound.playSupernovaExplosion();
    this.hud.setHeatIntensity(0);
    this.hud.setFlash(0.95, '#fff7cc');
    this.hud.showBanner('💥 SUPERNOVA DETONATION!', 'THE SUN IS BLOWING UP!', 4000);
    this.shakeIntensity = 3.8;
  }

  private enterGalaxyPhase(): void {
    this.phase = GamePhase.GALAXY;
    this.phaseTimer = 0;

    if (this.supernovaRemnant) {
      this.scene.remove(this.supernovaRemnant);
      this.supernovaRemnant = null;
    }
    this.earthWorld.group.visible = false;
    this.spaceWorld.group.visible = false;
    this.galaxyWorld.group.visible = true;
    this.setGalaxyAtmosphere();

    const carriedSpaceR = Math.max(40.0, this.meatball.targetRadius);
    const carriedKm = spaceDiameterKm(carriedSpaceR);
    const carriedGalaxyR = spaceRadiusToGalaxyRadius(carriedSpaceR);
    this.carriedOverKm = carriedKm;

    this.meatball.root.visible = true;
    this.meatball.rescaleForSpace(carriedGalaxyR);
    this.meatball.root.position.set(0, 0, 390);
    this.meatball.velocity.set(0, 0, -10);
    this.meatball.setThruster(false, new THREE.Vector3(0, -1, 0));

    this.cameraYaw = 0;
    this.cameraPitch = SPACE_DEFAULT_PITCH + 0.04;
    this.currentCameraPos.set(0, 34, 448);
    this.currentCameraLook.set(0, 0, 220);

    this.sound.setMusicMode('galaxy');
    this.sound.playPhaseUp();
    this.hud.setFlash(0.8, '#e879f9');
    this.hud.showBanner(
      'PHASE 6: ABSORB THE WHOLE GALAXY!',
      `Carried over your ${formatKm(carriedKm)} meatball! Devour all 6 galactic wonders to collapse into a Black Hole!`,
      5600
    );
  }

  private triggerBlackHoleCollapse(): void {
    if (this.phase === GamePhase.BLACK_HOLE_COLLAPSE || this.phase === GamePhase.VICTORY) return;
    this.peakGalaxyDiameter = this.formatDisplayDiameter();
    this.phase = GamePhase.BLACK_HOLE_COLLAPSE;
    this.phaseTimer = 0;
    this.blackHoleFormed = false;
    this.meatball.velocity.set(0, 0, 0);
    this.meatball.setThruster(false, new THREE.Vector3(0, 0, 1));

    this.sound.setMusicMode('none');
    this.sound.playBlackHoleCollapse();
    this.hud.setFlash(0.5, '#f59e0b');
    this.hud.showBanner(
      'CRITICAL MASS REACHED!',
      'THE MEATBALL IS COLLAPSING INTO A BLACK HOLE!',
      4600
    );
    this.shakeIntensity = 2.6;
  }

  private setEarthAtmosphere(dayAmount: number): void {
    const skyDay = new THREE.Color(0xd6e6f2);
    const skyStrat = new THREE.Color(0x1f3664);
    const skySpace = new THREE.Color(0x050817);

    const bg = new THREE.Color();
    if (dayAmount > 0.5) {
      bg.lerpColors(skyStrat, skyDay, (dayAmount - 0.5) * 2);
    } else {
      bg.lerpColors(skySpace, skyStrat, dayAmount * 2);
    }
    this.scene.background = bg;

    if (dayAmount > 0.05) {
      this.scene.fog = new THREE.FogExp2(bg.getHex(), 0.00135 * dayAmount);
    } else {
      this.scene.fog = null;
    }

    this.earthSky.mesh.visible = true;
    this.earthSky.setDayAmount(dayAmount);
    this.spaceSky.mesh.visible = false;
    this.galaxySky.mesh.visible = false;

    this.hemiLight.visible = true;
    this.hemiLight.intensity = 0.95 * Math.max(0.55, dayAmount);
    this.dirLight.visible = true;
    this.dirLight.intensity = 1.85 * Math.max(0.65, dayAmount);
    this.spaceAmbient.visible = false;
    this.spaceFillLight.visible = false;
  }

  private setSpaceAtmosphere(): void {
    this.scene.background = new THREE.Color(0x050817);
    this.scene.fog = null;
    this.earthSky.mesh.visible = false;
    this.spaceSky.mesh.visible = true;
    this.galaxySky.mesh.visible = false;
    this.hemiLight.visible = false;
    this.dirLight.visible = false;
    this.spaceAmbient.visible = true;
    this.spaceFillLight.visible = true;
  }

  private setGalaxyAtmosphere(): void {
    this.scene.background = new THREE.Color(0x080414);
    this.scene.fog = null;
    this.earthSky.mesh.visible = false;
    this.spaceSky.mesh.visible = false;
    this.galaxySky.mesh.visible = true;
    this.hemiLight.visible = false;
    this.dirLight.visible = false;
    this.spaceAmbient.visible = true;
    this.spaceFillLight.visible = true;
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'Space') {
        if (this.phase === GamePhase.BLAST_OFF_READY) {
          e.preventDefault();
          this.triggerBlastOff();
        } else if (
          this.phase === GamePhase.CENTRAL_PARK ||
          this.phase === GamePhase.NEW_YORK ||
          this.phase === GamePhase.SOLAR_SYSTEM ||
          this.phase === GamePhase.SUN_CHARGE ||
          this.phase === GamePhase.GALAXY
        ) {
          e.preventDefault();
          this.tryDash();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      this.cameraYaw -= dx * 0.0055;
      this.cameraPitch = Math.max(-0.55, Math.min(1.05, this.cameraPitch + dy * 0.0045));
    });

    window.addEventListener('pointerup', () => {
      this.isDragging = false;
    });
  }

  private tryDash(): void {
    if (this.dashCooldown > 0) return;
    this.dashCooldown = 1.25;
    this.dashActiveTimer = 0.36;
    this.meatball.triggerSquash(0.32);
    this.sound.playDash();

    const isSpace =
      this.phase === GamePhase.SOLAR_SYSTEM ||
      this.phase === GamePhase.SUN_CHARGE ||
      this.phase === GamePhase.GALAXY;
    const forward = this.getCameraForward(!isSpace);
    const boostMag = isSpace
      ? 95 + this.meatball.radius * 2.5
      : 38 + this.meatball.radius * 2.1;
    this.meatball.velocity.addScaledVector(forward, boostMag);

    this.effects.spawnBurst(
      this.meatball.root.position.clone(),
      isSpace ? 0x38bdf8 : 0xff7733,
      16,
      this.meatball.radius * 2.8,
      this.meatball.radius * 0.6,
      0.5,
      isSpace ? 0 : 8
    );
  }

  private getCameraForward(horizontalOnly: boolean): THREE.Vector3 {
    const fwd = new THREE.Vector3();
    if (horizontalOnly) {
      fwd.set(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw)).normalize();
    } else {
      // Subtract the neutral 3rd-person chase camera elevation so default flight is dead-level (y = 0)!
      const rawDelta = this.cameraPitch - SPACE_DEFAULT_PITCH;
      const pitchDelta = Math.abs(rawDelta) < 0.05 ? 0 : rawDelta;
      const cosP = Math.cos(pitchDelta);
      fwd.set(
        -Math.sin(this.cameraYaw) * cosP,
        -Math.sin(pitchDelta) * 0.75,
        -Math.cos(this.cameraYaw) * cosP
      ).normalize();
    }
    return fwd;
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this.elapsedTotal += dt;

    this.update(dt);
    // Keep active sky dome centered on camera so the horizon stays infinitely distant
    if (this.earthSky.mesh.visible) {
      this.earthSky.mesh.position.copy(this.camera.position);
      this.earthSky.update(this.elapsedTotal);
    }
    if (this.spaceSky.mesh.visible) {
      this.spaceSky.mesh.position.copy(this.camera.position);
      this.spaceSky.update(this.elapsedTotal);
    }
    if (this.galaxySky.mesh.visible) {
      this.galaxySky.mesh.position.copy(this.camera.position);
      this.galaxySky.update(this.elapsedTotal);
    }
    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number): void {
    // Decay combo & flash & shake
    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= dt;
      if (this.comboDecayTimer <= 0) this.combo = 0;
    }
    if (this.dashCooldown > 0) this.dashCooldown -= dt;
    if (this.dashActiveTimer > 0) this.dashActiveTimer -= dt;
    if (this.sunWarningCooldown > 0) this.sunWarningCooldown -= dt;
    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 5.2);
    }

    // Fade screen flash smoothly unless Explosion or Black Hole Collapse sets it
    if (this.phase !== GamePhase.SUN_EXPLOSION && this.phase !== GamePhase.BLACK_HOLE_COLLAPSE) {
      const curOp = parseFloat(document.getElementById('fx-overlay')!.style.opacity || '0');
      if (curOp > 0.01) {
        this.hud.setFlash(Math.max(0, curOp - dt * 1.9));
      }
    }

    // Update active phase
    switch (this.phase) {
      case GamePhase.TITLE:
        this.updateTitle(dt);
        break;
      case GamePhase.CENTRAL_PARK:
      case GamePhase.NEW_YORK:
      case GamePhase.BLAST_OFF_READY:
        this.runElapsed += dt;
        this.updateEarthGameplay(dt);
        break;
      case GamePhase.BLAST_OFF:
        this.runElapsed += dt;
        this.updateBlastOff(dt);
        break;
      case GamePhase.SOLAR_SYSTEM:
      case GamePhase.SUN_CHARGE:
        this.runElapsed += dt;
        this.updateSpaceGameplay(dt);
        break;
      case GamePhase.SUN_EXPLOSION:
        this.updateSunExplosion(dt);
        break;
      case GamePhase.GALAXY:
        this.runElapsed += dt;
        this.updateGalaxyGameplay(dt);
        break;
      case GamePhase.BLACK_HOLE_COLLAPSE:
        this.updateBlackHoleCollapse(dt);
        break;
      case GamePhase.VICTORY:
        this.updateVictoryCamera(dt);
        break;
    }

    this.meatball.update(dt);
    this.effects.update(dt);

    // Dynamic FOV kick on boost/blast-off
    const targetFov =
      this.phase === GamePhase.BLAST_OFF
        ? 72
        : this.dashActiveTimer > 0
          ? 68
          : this.phase === GamePhase.SUN_CHARGE
            ? 64
            : 58;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }

    if (this.phase !== GamePhase.TITLE && this.phase !== GamePhase.VICTORY) {
      this.pushHudState();
    }
  }

  private updateTitle(dt: number): void {
    const angle = this.elapsedTotal * 0.18;
    const r = 74;
    // Frame the meatball above the title card with the golden-hour skybox & Level 1 skyline visible behind it
    this.camera.position.set(Math.sin(angle) * r, 24, Math.cos(angle) * r + 14);
    this.camera.lookAt(0, 8, -4);
    this.meatball.rollPivot.rotation.y += dt * 0.12;
    this.earthWorld.update(dt, this.elapsedTotal);
    this.updateEarthPatrols(dt);
  }

  private updateEarthPatrols(dt: number): void {
    const mx = this.meatball.root.position.x;
    const mz = this.meatball.root.position.z;
    const mr = this.meatball.radius;
    const isPlaying = this.phase !== GamePhase.TITLE;

    for (const item of this.earthWorld.items) {
      if (item.absorbed) continue;

      if (item.person) {
        const p = item.person;
        p.bobPhase += dt * 11;
        // Hilarious tiny panic flee when giant meatball rolls nearby!
        if (isPlaying) {
          const dx = item.mesh.position.x - mx;
          const dz = item.mesh.position.z - mz;
          const fleeR = mr + 16;
          const dSq = dx * dx + dz * dz;
          if (dSq > 0.1 && dSq < fleeR * fleeR) {
            const d = Math.sqrt(dSq);
            p.vx = (dx / d) * (p.speed * 1.9);
            p.vz = (dz / d) * (p.speed * 1.9);
            item.mesh.rotation.y = Math.atan2(p.vx, p.vz);
          }
        }
        item.mesh.position.x += p.vx * dt;
        item.mesh.position.z += p.vz * dt;
        item.mesh.position.y = Math.abs(Math.sin(p.bobPhase)) * 0.28;

        // Keep park crowds inside park bounds & out of Central Park Lake, and NYC crowds on Manhattan
        const limitX = item.zone === 'park' ? 52 : item.mesh.position.z > 216 ? 105 : 165;
        const limitZ = item.zone === 'park' ? 104 : 242;
        if (Math.abs(item.mesh.position.x) > limitX) {
          p.vx *= -1;
          item.mesh.position.x = Math.sign(item.mesh.position.x) * limitX;
        }
        if (Math.abs(item.mesh.position.z) > limitZ) {
          p.vz *= -1;
          item.mesh.position.z = Math.sign(item.mesh.position.z) * limitZ;
        }
        if (item.zone === 'park') {
          const lx = (item.mesh.position.x - 4) / 27;
          const lz = (item.mesh.position.z + 56) / 35;
          const lDistSq = lx * lx + lz * lz;
          if (lDistSq < 1 && lDistSq > 0.0001) {
            const inv = 1 / Math.sqrt(lDistSq);
            item.mesh.position.x = 4 + lx * inv * 27;
            item.mesh.position.z = -56 + lz * inv * 35;
            p.vx = lx * inv * p.speed;
            p.vz = lz * inv * p.speed;
            item.mesh.rotation.y = Math.atan2(p.vx, p.vz);
          }
        }
        continue;
      }

      if (!item.patrol) continue;
      const p = item.patrol;
      if (p.isBoat) {
        p.bobPhase = (p.bobPhase ?? 0) + dt * 2.4;
        item.mesh.position.y = -0.05 + Math.sin(p.bobPhase) * 0.18;
        item.mesh.rotation.z = Math.sin(p.bobPhase * 0.85) * 0.04;
      }
      if (p.axis === 'x') {
        item.mesh.position.x += p.dir * p.speed * dt;
        if (item.mesh.position.x > p.max) {
          item.mesh.position.x = p.max;
          p.dir = -1;
          item.mesh.rotation.y = -Math.PI / 2;
          if (p.laneCenter !== undefined && p.laneOffset !== undefined) {
            item.mesh.position.z = p.laneCenter - p.dir * p.laneOffset;
          }
        } else if (item.mesh.position.x < p.min) {
          item.mesh.position.x = p.min;
          p.dir = 1;
          item.mesh.rotation.y = Math.PI / 2;
          if (p.laneCenter !== undefined && p.laneOffset !== undefined) {
            item.mesh.position.z = p.laneCenter - p.dir * p.laneOffset;
          }
        }
      } else {
        item.mesh.position.z += p.dir * p.speed * dt;
        if (item.mesh.position.z > p.max) {
          item.mesh.position.z = p.max;
          p.dir = -1;
          item.mesh.rotation.y = Math.PI;
          if (p.laneCenter !== undefined && p.laneOffset !== undefined) {
            item.mesh.position.x = p.laneCenter + p.dir * p.laneOffset;
          }
        } else if (item.mesh.position.z < p.min) {
          item.mesh.position.z = p.min;
          p.dir = 1;
          item.mesh.rotation.y = 0;
          if (p.laneCenter !== undefined && p.laneOffset !== undefined) {
            item.mesh.position.x = p.laneCenter + p.dir * p.laneOffset;
          }
        }
      }
    }
  }

  private updateEarthGameplay(dt: number): void {
    this.earthWorld.update(dt, this.elapsedTotal);
    this.updateEarthPatrols(dt);

    // Camera orbit via Q/E
    if (this.keys.has('KeyQ')) this.cameraYaw += dt * 2.1;
    if (this.keys.has('KeyE')) this.cameraYaw -= dt * 2.1;

    // Movement input relative to camera yaw
    let moveF = 0;
    let moveR = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveF -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveR += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveR -= 1;

    const fwd = this.getCameraForward(true);
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const inputDir = this.tmpVec1.set(0, 0, 0);
    inputDir.addScaledVector(fwd, moveF);
    inputDir.addScaledVector(right, moveR);
    if (inputDir.lengthSq() > 0.001) {
      inputDir.normalize();
      // Gentle auto-follow camera yaw when turning with A/D while moving forward
      if (moveR !== 0 && !this.isDragging) {
        this.cameraYaw -= moveR * dt * 0.72;
      }
    }

    const baseAccel = 65 + this.meatball.radius * 5.2;
    const maxSpeed = 28 + this.meatball.radius * 2.6;
    this.meatball.velocity.x += inputDir.x * baseAccel * dt;
    this.meatball.velocity.z += inputDir.z * baseAccel * dt;

    // Ground rolling friction
    const damping = Math.exp(-3.4 * dt);
    this.meatball.velocity.x *= damping;
    this.meatball.velocity.z *= damping;

    const horizSpd = Math.hypot(this.meatball.velocity.x, this.meatball.velocity.z);
    if (horizSpd > maxSpeed && this.dashActiveTimer <= 0) {
      const clamp = maxSpeed / horizSpd;
      this.meatball.velocity.x *= clamp;
      this.meatball.velocity.z *= clamp;
    }

    const dx = this.meatball.velocity.x * dt;
    const dz = this.meatball.velocity.z * dt;
    this.meatball.root.position.x += dx;
    this.meatball.root.position.z += dz;
    this.meatball.root.position.y = this.meatball.radius;

    // Soft island boundaries so player stays in playable Manhattan & Upper Bay
    const b = this.earthWorld.bounds;
    if (this.meatball.root.position.x < b.minX) {
      this.meatball.root.position.x = b.minX;
      this.meatball.velocity.x = Math.abs(this.meatball.velocity.x) * 0.5;
    } else if (this.meatball.root.position.x > b.maxX) {
      this.meatball.root.position.x = b.maxX;
      this.meatball.velocity.x = -Math.abs(this.meatball.velocity.x) * 0.5;
    }
    if (this.meatball.root.position.z < b.minZ) {
      this.meatball.root.position.z = b.minZ;
      this.meatball.velocity.z = Math.abs(this.meatball.velocity.z) * 0.5;
    } else if (this.meatball.root.position.z > b.maxZ) {
      this.meatball.root.position.z = b.maxZ;
      this.meatball.velocity.z = -Math.abs(this.meatball.velocity.z) * 0.5;
    }

    // Physical rolling quaternion update
    this.meatball.rollByGroundDelta(dx, dz);

    // Water splash particles when rolling through Hudson River, East River, or Upper Bay!
    if (this.waterSplashTimer > 0) this.waterSplashTimer -= dt;
    if (
      horizSpd > 6 &&
      this.waterSplashTimer <= 0 &&
      this.earthWorld.isOverWater(this.meatball.root.position.x, this.meatball.root.position.z)
    ) {
      this.waterSplashTimer = 0.14;
      this.effects.spawnBurst(
        new THREE.Vector3(this.meatball.root.position.x, 0.6, this.meatball.root.position.z),
        0xbae6fd,
        8,
        Math.max(12, this.meatball.radius * 1.4),
        Math.max(1.2, this.meatball.radius * 0.28),
        0.55,
        24
      );
    }

    // Keep sunlight shadow frustum centered near the meatball across all of Manhattan & Harbor
    const mx = this.meatball.root.position.x;
    const mz = this.meatball.root.position.z;
    this.dirLight.target.position.set(mx, 0, mz);
    this.dirLight.position.set(mx + 130, 210, mz + 95);
    this.dirLight.target.updateMatrixWorld();

    // Gently soften fog as the meatball grows huge while keeping the horizon blended smoothly into the sky
    if (this.scene.fog instanceof THREE.FogExp2) {
      const t = Math.max(0, Math.min(1, (this.meatball.radius - PARK_TARGET_RADIUS) / (EARTH_MAX_RADIUS - PARK_TARGET_RADIUS)));
      this.scene.fog.density = 0.00145 - t * 0.00038;
    }

    // Check collisions & absorptions in Earth World
    this.handleEarthCollisions(dt);

    // Check phase transitions
    if (this.phase === GamePhase.CENTRAL_PARK && this.meatball.targetRadius >= PARK_TARGET_RADIUS) {
      this.phase = GamePhase.NEW_YORK;
      this.sound.setEnergy(1.15);
      this.earthSky.setSkylineStrength(0.62);
      this.sound.playPhaseUp();
      this.shakeIntensity = 0.75;
      this.effects.spawnShockwave(
        new THREE.Vector3(this.meatball.root.position.x, 1, this.meatball.root.position.z),
        0xffcc33,
        this.meatball.radius,
        this.meatball.radius * 4,
        0.9,
        true
      );
      this.hud.showBanner(
        'PHASE 2: ABSORB NEW YORK CITY!',
        'You\'re wider than Central Park! Roll out and devour Manhattan skyscrapers!',
        4000
      );
    } else if (this.phase === GamePhase.NEW_YORK && this.meatball.targetRadius >= NYC_TARGET_RADIUS) {
      this.phase = GamePhase.BLAST_OFF_READY;
      this.sound.playPhaseUp();
      this.shakeIntensity = 1.0;
      this.hud.showBanner(
        'PHASE 3: READY FOR BLAST OFF!',
        'New York City devoured! Press SPACE to rocket into space!',
        5000
      );
    }

    // Update smooth follow camera (zooms smoothly out as meatball grows!)
    const camDist = this.meatball.radius * 3.8 + 14;
    const camHeight = this.meatball.radius * 1.9 + 9;
    const desiredCamPos = this.tmpVec2.set(
      this.meatball.root.position.x + Math.sin(this.cameraYaw) * camDist,
      this.meatball.root.position.y + camHeight * Math.max(0.45, Math.sin(this.cameraPitch) + 0.55),
      this.meatball.root.position.z + Math.cos(this.cameraYaw) * camDist
    );
    this.currentCameraPos.lerp(desiredCamPos, Math.min(1, dt * 6.5));
    const desiredLook = this.tmpVec3.set(
      this.meatball.root.position.x,
      this.meatball.root.position.y + this.meatball.radius * 0.22,
      this.meatball.root.position.z
    );
    this.currentCameraLook.lerp(desiredLook, Math.min(1, dt * 10));

    this.applyCameraWithShake();

    // Guide player smoothly toward nearest epic landmark (or nearest absorbable NYC building) in Phase 2
    if (this.phase === GamePhase.NEW_YORK) {
      const target =
        this.findNearestAbsorbable(this.earthWorld.items, true) ??
        this.earthWorld.items
          .filter((it) => !it.absorbed && it.zone === 'nyc' && it.itemRadius >= 3.5 && this.meatball.radius >= it.requiredRadius)
          .sort(
            (a, b) =>
              a.mesh.position.distanceToSquared(this.meatball.root.position) -
              b.mesh.position.distanceToSquared(this.meatball.root.position)
          )[0] ??
        null;
      if (target) {
        const pos = target.mesh.position.clone().add(new THREE.Vector3(0, target.itemRadius * 1.3, 0));
        this.hud.updateTargetMarker(pos, target.epic ? `★ ${target.name}` : target.name, this.camera);
      } else {
        this.hud.updateTargetMarker(null, '', this.camera);
      }
    } else {
      this.hud.updateTargetMarker(null, '', this.camera);
    }
  }

  private handleEarthCollisions(dt: number): void {
    const mx = this.meatball.root.position.x;
    const mz = this.meatball.root.position.z;
    const mr = this.meatball.radius;

    for (const item of this.earthWorld.items) {
      if (item.absorbed) continue;
      if (item.bounceCooldown && item.bounceCooldown > 0) {
        item.bounceCooldown -= dt;
      }

      const ix = item.mesh.position.x;
      const iz = item.mesh.position.z;
      const dx = ix - mx;
      const dz = iz - mz;
      const touchDist = mr + item.itemRadius * 0.85;
      const distSq = dx * dx + dz * dz;
      if (distSq > touchDist * touchDist) continue;

      // Can absorb!
      if (mr >= item.requiredRadius) {
        this.absorbItem(item, EARTH_MAX_RADIUS, false);
      } else {
        // Elastic bounce off larger buildings
        const dist = Math.max(0.01, Math.sqrt(distSq));
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = touchDist - dist;
        this.meatball.root.position.x -= nx * overlap * 0.85;
        this.meatball.root.position.z -= nz * overlap * 0.85;

        const vn = this.meatball.velocity.x * nx + this.meatball.velocity.z * nz;
        if (vn > 0) {
          this.meatball.velocity.x -= 1.65 * vn * nx;
          this.meatball.velocity.z -= 1.65 * vn * nz;
        }
        if (!item.bounceCooldown || item.bounceCooldown <= 0) {
          item.bounceCooldown = 0.45;
          this.sound.playBounce();
          this.meatball.triggerSquash(0.18);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.25);
        }
      }
    }
  }

  private updateBlastOff(dt: number): void {
    this.phaseTimer += dt;
    this.hud.updateTargetMarker(null, '', this.camera);

    const t = this.phaseTimer;
    const downDir = new THREE.Vector3(0, -1, 0);

    if (t < 0.75) {
      // Ignition crouch & intense rumble
      const p = t / 0.75;
      this.shakeIntensity = 0.7 + p * 1.4;
      this.meatball.setThruster(true, downDir, 0.7 + p * 0.9, this.elapsedTotal);
      this.meatball.root.position.set(
        this.blastStartPos.x + (Math.random() - 0.5) * 1.2 * p,
        this.meatball.radius,
        this.blastStartPos.z + (Math.random() - 0.5) * 1.2 * p
      );
      if (Math.random() < 0.6) {
        this.effects.spawnBurst(
          new THREE.Vector3(this.blastStartPos.x, 2, this.blastStartPos.z),
          0xff8833,
          10,
          35,
          6,
          0.6,
          -4
        );
      }
    } else if (t < 3.7) {
      // Colossal rocket ascent straight through the clouds into space!
      const flyT = t - 0.75;
      const altitude = this.meatball.radius + Math.pow(flyT, 2.25) * 78;
      this.meatball.root.position.set(this.blastStartPos.x, altitude, this.blastStartPos.z);
      this.meatball.rollPivot.rotation.y += dt * (2.5 + flyT * 2.2);
      this.meatball.setThruster(true, downDir, 1.85, this.elapsedTotal);
      this.shakeIntensity = Math.max(0.35, 1.5 - flyT * 0.35);

      // Sonic boom shockwave breaking through the clouds!
      if (!this.blastShockFired && altitude > 155) {
        this.blastShockFired = true;
        this.effects.spawnShockwave(
          this.meatball.root.position.clone(),
          0xbae6fd,
          this.meatball.radius * 0.7,
          this.meatball.radius * 7.5,
          1.1,
          true
        );
        this.hud.setFlash(0.45, '#e0f2fe');
      }

      // Rocket flame exhaust trail
      if (Math.random() < 0.85) {
        const exhaustPos = this.meatball.root.position.clone().add(new THREE.Vector3(0, -this.meatball.radius * 1.15, 0));
        this.effects.spawnBurst(exhaustPos, 0xffaa33, 8, 28, 12, 0.55, 25);
      }

      // Transition sky smoothly from NYC daylight -> stratosphere -> deep black space
      const dayAmt = Math.max(0, 1 - flyT / 2.4);
      this.setEarthAtmosphere(dayAmt);
    } else {
      // Transition cleanly into the Solar System!
      this.enterSpacePhase();
      return;
    }

    // Heroic upward launch camera
    const mPos = this.meatball.root.position;
    const desiredCam = this.tmpVec2.set(
      mPos.x + Math.sin(this.cameraYaw + t * 0.45) * (this.meatball.radius * 4.2 + 28),
      Math.max(24, mPos.y - 26 + t * 8),
      mPos.z + Math.cos(this.cameraYaw + t * 0.45) * (this.meatball.radius * 4.2 + 28)
    );
    this.currentCameraPos.lerp(desiredCam, Math.min(1, dt * 6));
    this.currentCameraLook.lerp(mPos, Math.min(1, dt * 10));
    this.applyCameraWithShake();
  }

  private updateSpaceGameplay(dt: number): void {
    this.spaceWorld.update(dt, this.elapsedTotal);

    // Intuitive 3D arcade space steering:
    // A/D steers yaw, W/S thrusts forward/back, Q/E or Shift/Ctrl adjusts altitude
    let thrust = 0;
    let steerYaw = 0;
    let vertMove = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) thrust += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) thrust -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerYaw += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerYaw -= 1;
    if (this.keys.has('KeyE') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) vertMove += 1;
    if (this.keys.has('KeyQ') || this.keys.has('ControlLeft') || this.keys.has('KeyC')) vertMove -= 1;

    this.cameraYaw += steerYaw * dt * 1.95;

    const fwd = this.getCameraForward(false);
    const accel = 135 + this.meatball.radius * 3.8;
    const maxSpeed = 88 + this.meatball.radius * 2.6;

    this.meatball.velocity.addScaledVector(fwd, thrust * accel * dt);
    this.meatball.velocity.y += vertMove * accel * 0.65 * dt;

    // Gentle auto-leveling back toward ecliptic plane (y=0) when not actively climbing/diving
    if (vertMove === 0) {
      this.meatball.velocity.y += -this.meatball.root.position.y * 0.35 * dt;
    }

    // Smooth space drag so controls feel crisp and never floaty
    const drag = Math.exp(-2.15 * dt);
    this.meatball.velocity.multiplyScalar(drag);

    const speed = this.meatball.velocity.length();
    if (speed > maxSpeed && this.dashActiveTimer <= 0) {
      this.meatball.velocity.multiplyScalar(maxSpeed / speed);
    }

    this.meatball.root.position.addScaledVector(this.meatball.velocity, dt);

    // Keep player within outer Solar System boundary so they never drift into empty void
    const distFromSun = this.meatball.root.position.length();
    if (distFromSun > 620) {
      this.meatball.root.position.multiplyScalar(620 / distFromSun);
      this.meatball.velocity.multiplyScalar(0.5);
    }

    // Tumble meatball & show thruster flame straight behind the actual travel/thrust vector
    this.meatball.tumbleInSpace(dt, fwd, speed);
    if (thrust > 0 || this.dashActiveTimer > 0) {
      const thrustVec = fwd.clone().multiplyScalar(Math.max(0.2, thrust));
      thrustVec.y += vertMove * 0.5;
      const flameDir = thrustVec.lengthSq() > 0.001 ? thrustVec.normalize().negate() : fwd.clone().negate();
      this.meatball.setThruster(
        true,
        flameDir,
        this.dashActiveTimer > 0 ? 1.55 : 0.85,
        this.elapsedTotal
      );
    } else {
      this.meatball.setThruster(false, new THREE.Vector3(0, -1, 0));
    }

    // Collisions with meteorites, moons, and planets
    this.handleSpaceCollisions(dt);

    // Check Sun Unlock (Phase 5!) — requires absorbing ALL 8 major planets of the Solar System!
    if (
      this.phase === GamePhase.SOLAR_SYSTEM &&
      this.planetsAbsorbed >= TOTAL_MAJOR_PLANETS
    ) {
      this.phase = GamePhase.SUN_CHARGE;
      this.sound.playPhaseUp();
      this.shakeIntensity = 1.4;
      this.hud.setFlash(0.48, '#ffaa22');
      this.hud.showBanner(
        'PHASE 5: FLY INTO THE SUN AND BLOW IT UP!',
        'ALL 8 MAJOR PLANETS ABSORBED! Charge straight into the blazing Sun!',
        5400
      );
    }

    // Check Sun interaction & heat vignette
    const sunDist = this.meatball.root.position.distanceTo(this.spaceWorld.sun.position);
    const sunSurfaceDist = sunDist - this.spaceWorld.sun.radius - this.meatball.radius;

    if (sunSurfaceDist < 150) {
      const heat = Math.max(0, Math.min(1, 1 - sunSurfaceDist / 150));
      this.hud.setHeatIntensity(heat * (this.phase === GamePhase.SUN_CHARGE ? 0.95 : 0.6));
      if (this.phase === GamePhase.SUN_CHARGE) {
        this.shakeIntensity = Math.max(this.shakeIntensity, heat * 0.85);
      }
    } else {
      this.hud.setHeatIntensity(0);
    }

    if (sunDist < this.spaceWorld.sun.radius + this.meatball.radius * 0.78) {
      if (this.phase === GamePhase.SUN_CHARGE) {
        this.triggerSunExplosion();
        return;
      } else {
        // Scorch & push back until massive enough!
        const pushDir = this.meatball.root.position.clone().normalize();
        if (pushDir.lengthSq() < 0.01) pushDir.set(0, 0, 1);
        this.meatball.root.position.copy(
          pushDir.clone().multiplyScalar(this.spaceWorld.sun.radius + this.meatball.radius + 8)
        );
        this.meatball.velocity.copy(pushDir.multiplyScalar(85));
        this.shakeIntensity = 0.8;
        this.sound.playBounce();
        this.effects.spawnBurst(this.meatball.root.position.clone(), 0xff6600, 22, 55, 7, 0.65, 0);
        if (this.sunWarningCooldown <= 0) {
          this.sunWarningCooldown = 2.4;
          const left = TOTAL_MAJOR_PLANETS - this.planetsAbsorbed;
          this.hud.showBanner(
            'SUN LOCKED!',
            `Absorb all ${left} remaining major planet${left === 1 ? '' : 's'} to blow up the Sun!`,
            2600
          );
        }
      }
    }

    // Space follow camera
    const camDist = this.meatball.radius * 4.2 + 26;
    const cosP = Math.cos(this.cameraPitch);
    const desiredCam = this.tmpVec2.set(
      this.meatball.root.position.x + Math.sin(this.cameraYaw) * cosP * camDist,
      this.meatball.root.position.y + Math.sin(this.cameraPitch) * camDist + this.meatball.radius * 0.9,
      this.meatball.root.position.z + Math.cos(this.cameraYaw) * cosP * camDist
    );
    this.currentCameraPos.lerp(desiredCam, Math.min(1, dt * 6.5));
    this.currentCameraLook.lerp(this.meatball.root.position, Math.min(1, dt * 11));
    this.applyCameraWithShake();

    // Keep space fill light aligned gently with the camera so the meatball crust is always richly lit
    this.spaceFillLight.position
      .copy(this.camera.position)
      .add(new THREE.Vector3(25, 45, 25));

    // Update Radar & 3D Target Marker
    const sunUnlocked = this.phase === GamePhase.SUN_CHARGE;
    this.hud.drawSpaceRadar(
      this.meatball.root.position,
      this.cameraYaw,
      this.meatball.radius,
      this.spaceWorld.items,
      sunUnlocked
    );

    if (sunUnlocked) {
      this.hud.updateTargetMarker(this.spaceWorld.sun.position, '★ FLY INTO THE SUN!', this.camera);
    } else {
      // Prioritize pointing to the nearest absorbable MAJOR planet, then moon/comet, then meteorite!
      const nextMajor = this.findNearestAbsorbableByZone(this.spaceWorld.items, 'space_planet');
      const nextMoon = nextMajor ?? this.findNearestAbsorbableByZone(this.spaceWorld.items, 'space_moon');
      const nextTarget = nextMoon ?? this.findNearestAbsorbable(this.spaceWorld.items, false);
      if (nextTarget) {
        const prefix = nextTarget.majorPlanet ? '★ ' : '';
        this.hud.updateTargetMarker(nextTarget.mesh.position, `${prefix}${nextTarget.name}`, this.camera);
      } else {
        this.hud.updateTargetMarker(null, '', this.camera);
      }
    }
  }

  private handleSpaceCollisions(dt: number): void {
    const mPos = this.meatball.root.position;
    const mr = this.meatball.radius;
    const playerSpeed = this.meatball.velocity.length();

    for (const item of this.spaceWorld.items) {
      if (item.absorbed) continue;
      if (item.bounceCooldown && item.bounceCooldown > 0) {
        item.bounceCooldown -= dt;
      }

      const dist = mPos.distanceTo(item.mesh.position);
      // Gentle magnetic scoop assist ONLY when actively flying close to an absorbable target
      if (
        playerSpeed > 8 &&
        mr >= item.requiredRadius &&
        dist < mr + item.itemRadius + 6.5 &&
        dist > mr + item.itemRadius * 0.9
      ) {
        const pull = mPos.clone().sub(item.mesh.position).normalize();
        item.mesh.position.addScaledVector(pull, dt * (22 + mr * 0.9));
        if (item.orbit) {
          item.orbit.distance = Math.hypot(item.mesh.position.x, item.mesh.position.z);
          item.orbit.angle = Math.atan2(item.mesh.position.z, item.mesh.position.x);
          item.orbit.yOffset = item.mesh.position.y;
        }
      }

      const touchDist = mr + item.itemRadius * 0.95;
      if (dist > touchDist) continue;

      if (mr >= item.requiredRadius) {
        this.absorbItem(item, SPACE_MAX_RADIUS, true);
      } else {
        const normal = mPos.clone().sub(item.mesh.position).normalize();
        if (normal.lengthSq() < 0.001) normal.set(0, 0, 1);
        mPos.copy(item.mesh.position).addScaledVector(normal, touchDist + 1.5);
        this.meatball.velocity.reflect(normal).multiplyScalar(0.6);
        if (!item.bounceCooldown || item.bounceCooldown <= 0) {
          item.bounceCooldown = 0.5;
          this.sound.playBounce();
          this.meatball.triggerSquash(0.2);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
          this.hud.pushAbsorbFeed(`Too big yet: ${item.name}`);
        }
      }
    }
  }

  private absorbItem(item: AbsorbableItem, maxRadiusCap: number, isSpace: boolean): void {
    item.absorbed = true;
    const worldPos = item.mesh.position.clone();
    this.meatball.attachItem(item, worldPos);
    this.meatball.growBy(item.growthValue, maxRadiusCap);

    this.absorbedCount++;
    if (item.majorPlanet) {
      this.planetsAbsorbed++;
    }
    if (item.majorGalaxy) {
      this.galaxyMajorsAbsorbed++;
    }
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboDecayTimer = 2.6;

    this.sound.playAbsorb(this.combo, Boolean(item.epic));
    this.hud.pushAbsorbFeed(item.name, Boolean(item.epic));

    if (item.epic) {
      this.epicAbsorbedNames.push(item.name);
      this.shakeIntensity = Math.max(this.shakeIntensity, isSpace ? 0.9 : 0.55);
      this.effects.spawnShockwave(
        worldPos,
        isSpace ? 0x38bdf8 : 0xffcc33,
        item.itemRadius * 0.6,
        item.itemRadius * 3.8,
        0.75,
        !isSpace
      );
    }

    const burstColor = isSpace
      ? item.zone === 'space_planet'
        ? 0xffcc33
        : 0x7dd3fc
      : item.zone === 'park'
        ? 0x77dd55
        : 0xff6633;

    this.effects.spawnBurst(
      worldPos,
      burstColor,
      item.epic ? 26 : 12,
      Math.max(12, item.itemRadius * 4.5),
      Math.max(1.8, this.meatball.radius * 0.45),
      item.epic ? 0.85 : 0.55,
      isSpace ? 0 : 18
    );
  }

  private updateSunExplosion(dt: number): void {
    this.phaseTimer += dt;
    this.hud.updateTargetMarker(null, '', this.camera);

    const t = this.phaseTimer;
    const sun = this.spaceWorld.sun;

    if (t < 0.85) {
      // Meatball burrows into Sun's core as Sun swells to critical overload!
      const p = t / 0.85;
      this.meatball.root.position.lerp(sun.position, dt * 5);
      const swell = 1 + p * 0.58 + Math.sin(t * 48) * 0.06;
      sun.coreMesh.scale.setScalar(swell);
      sun.light.intensity = 3.2 + p * 12;
      this.shakeIntensity = 1.6 + p * 2.5;
      this.hud.setFlash(p * 0.88, '#fff4b8');
    } else if (!this.sunDetonated) {
      // === BOOM! BLOW UP THE SUN! ===
      this.sunDetonated = true;
      sun.group.visible = false;
      this.meatball.root.visible = false;
      this.hud.setFlash(1.0, '#ffffff');
      this.shakeIntensity = 4.2;

      const origin = sun.position.clone();
      // Multi-layered colossal supernova particle blasts!
      this.effects.spawnBurst(origin, 0xffffff, 240, 290, 26, 3.8, 0);
      this.effects.spawnBurst(origin, 0xffdd44, 280, 240, 34, 4.2, 0);
      this.effects.spawnBurst(origin, 0xff5511, 300, 195, 42, 4.5, 0);
      this.effects.spawnBurst(origin, 0xc83e2b, 180, 160, 28, 4.6, 0); // giant meatball chunks!
      this.effects.spawnBurst(origin, 0x38bdf8, 160, 340, 22, 3.5, 0); // ionized blue supernova outer shell!

      // Expanding 3D shockwave rings at multiple angles
      this.effects.spawnShockwave(origin, 0xffffff, 20, 620, 2.4, true);
      this.effects.spawnShockwave(origin, 0xffaa22, 18, 560, 2.8, false);
      this.effects.spawnShockwave(origin, 0xff4400, 15, 500, 3.1, false);
      this.effects.spawnShockwave(origin, 0x38bdf8, 25, 680, 2.6, false);

      // Leave behind a shimmering glowing supernova nebula remnant & cosmic meatball crown!
      this.supernovaRemnant = new THREE.Group();
      const remMat = new THREE.MeshBasicMaterial({
        color: 0xff6b2b,
        wireframe: true,
        transparent: true,
        opacity: 0.22,
      });
      const remShell = new THREE.Mesh(new THREE.IcosahedronGeometry(95, 2), remMat);
      const remCore = new THREE.Mesh(
        new THREE.SphereGeometry(22, 24, 24),
        new THREE.MeshBasicMaterial({ color: 0xfff5cc })
      );
      this.supernovaRemnant.add(remShell, remCore);
      this.scene.add(this.supernovaRemnant);
    } else {
      // Fade blinding flash down smoothly and witness the glorious supernova aftermath!
      const afterT = t - 0.85;
      this.hud.setFlash(Math.max(0, 1 - afterT * 1.15), '#fff4cc');
      if (this.supernovaRemnant) {
        this.supernovaRemnant.rotation.y += dt * 0.35;
        this.supernovaRemnant.rotation.x += dt * 0.2;
        const s = 1 + afterT * 0.35;
        this.supernovaRemnant.scale.setScalar(s);
      }

      if (afterT > 3.6) {
        this.absorbedCount++; // count THE SUN!
        this.epicAbsorbedNames.push('THE SUN');
        this.enterGalaxyPhase();
        return;
      }
    }

    // Dramatic sweeping pullback camera
    const orbitAng = this.cameraYaw + t * 0.42;
    const dist = 210 + t * 82;
    this.currentCameraPos.lerp(
      new THREE.Vector3(Math.sin(orbitAng) * dist, 70 + t * 18, Math.cos(orbitAng) * dist),
      Math.min(1, dt * 3.5)
    );
    this.currentCameraLook.lerp(sun.position, Math.min(1, dt * 6));
    this.applyCameraWithShake();
  }

  private updateGalaxyGameplay(dt: number): void {
    this.galaxyWorld.update(dt, this.elapsedTotal, 0);

    let thrust = 0;
    let steerYaw = 0;
    let vertMove = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) thrust += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) thrust -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerYaw += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerYaw -= 1;
    if (this.keys.has('KeyE') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) vertMove += 1;
    if (this.keys.has('KeyQ') || this.keys.has('ControlLeft') || this.keys.has('KeyC')) vertMove -= 1;

    this.cameraYaw += steerYaw * dt * 1.95;

    const fwd = this.getCameraForward(false);
    const accel = 165 + this.meatball.radius * 4.2;
    const maxSpeed = 108 + this.meatball.radius * 3.0;

    this.meatball.velocity.addScaledVector(fwd, thrust * accel * dt);
    this.meatball.velocity.y += vertMove * accel * 0.65 * dt;
    if (vertMove === 0) {
      this.meatball.velocity.y += -this.meatball.root.position.y * 0.35 * dt;
    }

    const drag = Math.exp(-2.15 * dt);
    this.meatball.velocity.multiplyScalar(drag);
    const speed = this.meatball.velocity.length();
    if (speed > maxSpeed && this.dashActiveTimer <= 0) {
      this.meatball.velocity.multiplyScalar(maxSpeed / speed);
    }

    this.meatball.root.position.addScaledVector(this.meatball.velocity, dt);
    const distFromCenter = this.meatball.root.position.length();
    if (distFromCenter > 680) {
      this.meatball.root.position.multiplyScalar(680 / distFromCenter);
      this.meatball.velocity.multiplyScalar(0.5);
    }

    this.meatball.tumbleInSpace(dt, fwd, speed);
    if (thrust > 0 || this.dashActiveTimer > 0) {
      const thrustVec = fwd.clone().multiplyScalar(Math.max(0.2, thrust));
      thrustVec.y += vertMove * 0.5;
      const flameDir = thrustVec.lengthSq() > 0.001 ? thrustVec.normalize().negate() : fwd.clone().negate();
      this.meatball.setThruster(true, flameDir, this.dashActiveTimer > 0 ? 1.55 : 0.85, this.elapsedTotal);
    } else {
      this.meatball.setThruster(false, new THREE.Vector3(0, -1, 0));
    }

    this.handleGalaxyCollisions(dt);

    if (this.galaxyMajorsAbsorbed >= TOTAL_MAJOR_GALAXY) {
      this.triggerBlackHoleCollapse();
      return;
    }

    const camDist = this.meatball.radius * 4.3 + 28;
    const cosP = Math.cos(this.cameraPitch);
    const desiredCam = this.tmpVec2.set(
      this.meatball.root.position.x + Math.sin(this.cameraYaw) * cosP * camDist,
      this.meatball.root.position.y + Math.sin(this.cameraPitch) * camDist + this.meatball.radius * 0.9,
      this.meatball.root.position.z + Math.cos(this.cameraYaw) * cosP * camDist
    );
    this.currentCameraPos.lerp(desiredCam, Math.min(1, dt * 6.5));
    this.currentCameraLook.lerp(this.meatball.root.position, Math.min(1, dt * 11));
    this.applyCameraWithShake();

    this.spaceFillLight.position.copy(this.camera.position).add(new THREE.Vector3(25, 45, 25));

    this.hud.drawSpaceRadar(
      this.meatball.root.position,
      this.cameraYaw,
      this.meatball.radius,
      this.galaxyWorld.items,
      false,
      'galaxy'
    );

    const nextMajor = this.findNearestAbsorbableByZone(this.galaxyWorld.items, 'galaxy_major');
    const nextCluster = nextMajor ?? this.findNearestAbsorbableByZone(this.galaxyWorld.items, 'galaxy_cluster');
    const nextNeb = nextCluster ?? this.findNearestAbsorbableByZone(this.galaxyWorld.items, 'galaxy_nebula');
    const nextTarget = nextNeb ?? this.findNearestAbsorbable(this.galaxyWorld.items, false);
    if (nextTarget) {
      const prefix = nextTarget.majorGalaxy ? '★ ' : '';
      this.hud.updateTargetMarker(nextTarget.mesh.position, `${prefix}${nextTarget.name}`, this.camera);
    } else {
      this.hud.updateTargetMarker(null, '', this.camera);
    }
  }

  private handleGalaxyCollisions(dt: number): void {
    const mPos = this.meatball.root.position;
    const mr = this.meatball.radius;
    const playerSpeed = this.meatball.velocity.length();

    for (const item of this.galaxyWorld.items) {
      if (item.absorbed) continue;
      if (item.bounceCooldown && item.bounceCooldown > 0) {
        item.bounceCooldown -= dt;
      }

      const dist = mPos.distanceTo(item.mesh.position);
      if (
        playerSpeed > 8 &&
        mr >= item.requiredRadius &&
        dist < mr + item.itemRadius + 8.5 &&
        dist > mr + item.itemRadius * 0.9
      ) {
        const pull = mPos.clone().sub(item.mesh.position).normalize();
        item.mesh.position.addScaledVector(pull, dt * (28 + mr * 1.1));
        if (item.orbit) {
          item.orbit.distance = Math.hypot(item.mesh.position.x, item.mesh.position.z);
          item.orbit.angle = Math.atan2(item.mesh.position.z, item.mesh.position.x);
          item.orbit.yOffset = item.mesh.position.y;
        }
      }

      const touchDist = mr + item.itemRadius * 0.95;
      if (dist > touchDist) continue;

      if (mr >= item.requiredRadius) {
        this.absorbItem(item, GALAXY_MAX_RADIUS, true);
      } else {
        const normal = mPos.clone().sub(item.mesh.position).normalize();
        if (normal.lengthSq() < 0.001) normal.set(0, 0, 1);
        mPos.copy(item.mesh.position).addScaledVector(normal, touchDist + 1.5);
        this.meatball.velocity.reflect(normal).multiplyScalar(0.6);
        if (!item.bounceCooldown || item.bounceCooldown <= 0) {
          item.bounceCooldown = 0.5;
          this.sound.playBounce();
          this.meatball.triggerSquash(0.2);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
          this.hud.pushAbsorbFeed(`Too big yet: ${item.name}`);
        }
      }
    }
  }

  private updateBlackHoleCollapse(dt: number): void {
    this.phaseTimer += dt;
    this.hud.updateTargetMarker(null, '', this.camera);
    const t = this.phaseTimer;

    if (t < 2.15) {
      // Phase A: Violent gravitational implosion — whole spiral galaxy drains into the meatball!
      const p = t / 2.15;
      this.galaxyWorld.update(dt, this.elapsedTotal, p);
      this.meatball.root.position.lerp(new THREE.Vector3(0, 0, 0), Math.min(1, dt * 4.5));
      this.meatball.rollPivot.rotation.y += dt * (2.5 + p * 14);
      // Squash and collapse smoothly down toward Schwarzschild radius!
      const shrink = Math.max(0.08, 1 - Math.pow(p, 2.2) * 0.92);
      this.meatball.rollPivot.scale.setScalar(shrink);
      this.shakeIntensity = 1.4 + p * 3.2;
      this.hud.setFlash(p * 0.72, p > 0.75 ? '#fff7d6' : '#c084fc');
    } else if (!this.blackHoleFormed) {
      // Phase B: Event Horizon snap & birth of the Interstellar-style Meatball Black Hole!
      this.blackHoleFormed = true;
      this.galaxyWorld.group.visible = false;
      this.meatball.root.visible = false;
      this.meatball.rollPivot.scale.setScalar(1);
      this.hud.setFlash(1.0, '#ffffff');
      this.shakeIntensity = 4.6;

      const origin = new THREE.Vector3(0, 0, 0);
      this.effects.spawnBurst(origin, 0xffffff, 240, 320, 24, 3.6, 0);
      this.effects.spawnBurst(origin, 0xffaa33, 280, 260, 30, 4.2, 0);
      this.effects.spawnBurst(origin, 0xc084fc, 240, 220, 28, 4.6, 0);
      this.effects.spawnBurst(origin, 0x38bdf8, 180, 360, 20, 3.8, 0);
      this.effects.spawnShockwave(origin, 0xffffff, 18, 680, 2.4, true);
      this.effects.spawnShockwave(origin, 0xffaa22, 16, 620, 2.8, false);
      this.effects.spawnShockwave(origin, 0xc084fc, 14, 560, 3.1, false);

      this.blackHoleRemnant = buildBlackHoleRemnant();
      this.blackHoleRemnant.update(0, this.elapsedTotal, this.camera.position);
      this.scene.add(this.blackHoleRemnant.group);
    } else {
      const afterT = t - 2.15;
      this.hud.setFlash(Math.max(0, 1 - afterT * 1.1), '#f5d0fe');
      if (this.blackHoleRemnant) {
        this.blackHoleRemnant.update(dt, this.elapsedTotal, this.camera.position);
      }

      if (afterT > 4.2) {
        this.phase = GamePhase.VICTORY;
        this.hud.setFlash(0);
        this.hud.showVictory({
          finalDiameter: this.peakGalaxyDiameter || this.formatDisplayDiameter(),
          totalAbsorbed: this.absorbedCount,
          elapsedSeconds: this.runElapsed,
          maxCombo: this.maxCombo,
          epicItems: this.epicAbsorbedNames,
        });
      }
    }

    const orbitAng = this.cameraYaw + t * 0.36;
    const dist = t < 2.15 ? 240 - t * 25 : 225 + (t - 2.15) * 18;
    const height = t < 2.15 ? 72 : 68 + Math.sin(t * 0.6) * 18;
    this.currentCameraPos.lerp(
      new THREE.Vector3(Math.sin(orbitAng) * dist, height, Math.cos(orbitAng) * dist),
      Math.min(1, dt * 4)
    );
    this.currentCameraLook.lerp(new THREE.Vector3(0, 0, 0), Math.min(1, dt * 6));
    this.applyCameraWithShake();
  }

  private updateVictoryCamera(dt: number): void {
    if (this.blackHoleRemnant) {
      this.blackHoleRemnant.update(dt, this.elapsedTotal, this.camera.position);
    }
    if (this.supernovaRemnant) {
      this.supernovaRemnant.rotation.y += dt * 0.22;
      this.supernovaRemnant.rotation.z += dt * 0.12;
    }
    const ang = this.elapsedTotal * 0.18;
    this.camera.position.set(Math.sin(ang) * 290, 74, Math.cos(ang) * 290);
    this.camera.lookAt(0, 0, 0);
  }

  private applyCameraWithShake(): void {
    this.camera.position.copy(this.currentCameraPos);
    if (this.shakeIntensity > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity * 2.2;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 2.2;
      this.camera.position.z += (Math.random() - 0.5) * this.shakeIntensity * 2.2;
    }
    this.camera.lookAt(this.currentCameraLook);
  }

  private findNearestAbsorbableByZone(
    list: AbsorbableItem[],
    zone: AbsorbableItem['zone']
  ): AbsorbableItem | null {
    let best: AbsorbableItem | null = null;
    let bestDistSq = Infinity;
    const pos = this.meatball.root.position;
    const r = this.meatball.radius;

    for (const item of list) {
      if (item.absorbed || item.zone !== zone) continue;
      if (r < item.requiredRadius) continue;
      const dSq = pos.distanceToSquared(item.mesh.position);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = item;
      }
    }
    return best;
  }

  private getMajorPlanetStatuses(): PlanetStatus[] {
    const r = this.meatball.radius;
    return MAJOR_PLANET_META.map((meta) => {
      const item = this.spaceWorld.items.find((it) => it.majorPlanet && it.name === meta.name);
      return {
        name: meta.name,
        shortName: meta.shortName,
        color: meta.color,
        absorbed: item ? item.absorbed : false,
        ready: item ? !item.absorbed && r >= item.requiredRadius : false,
      };
    });
  }

  private getGalaxyMajorStatuses(): PlanetStatus[] {
    const r = this.meatball.radius;
    return MAJOR_GALAXY_META.map((meta) => {
      const item = this.galaxyWorld.items.find((it) => it.majorGalaxy && it.name === meta.name);
      return {
        name: meta.name,
        shortName: meta.shortName,
        color: meta.color,
        absorbed: item ? item.absorbed : false,
        ready: item ? !item.absorbed && r >= item.requiredRadius : false,
      };
    });
  }

  private findNearestAbsorbable(list: AbsorbableItem[], epicOnly: boolean): AbsorbableItem | null {
    let best: AbsorbableItem | null = null;
    let bestDistSq = Infinity;
    const pos = this.meatball.root.position;
    const r = this.meatball.radius;

    for (const item of list) {
      if (item.absorbed) continue;
      if (epicOnly && !item.epic) continue;
      if (r < item.requiredRadius) continue;
      const dSq = pos.distanceToSquared(item.mesh.position);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = item;
      }
    }
    return best;
  }

  private getCurrentDiameterKm(): number {
    const r = this.meatball.radius;
    if (
      this.phase === GamePhase.CENTRAL_PARK ||
      this.phase === GamePhase.NEW_YORK ||
      this.phase === GamePhase.BLAST_OFF_READY ||
      this.phase === GamePhase.BLAST_OFF
    ) {
      return earthDiameterKm(r);
    }
    if (this.phase === GamePhase.GALAXY || this.phase === GamePhase.BLACK_HOLE_COLLAPSE) {
      return galaxyDiameterKm(r);
    }
    return spaceDiameterKm(r);
  }

  private formatDisplayDiameter(): string {
    const km = this.getCurrentDiameterKm();
    if (km < 1) {
      return `${Math.round(km * 1000)} m`;
    }
    return formatKm(km);
  }

  private pushHudState(): void {
    let progress = 0;
    let phaseBadge = 'PHASE 1 / 6';
    let phaseTitle = 'ABSORB CENTRAL PARK';
    let phaseObjective = 'Roll over park trees, boats, benches & landmarks';
    let controlsHint = 'WASD / Arrows: Roll • SPACE: Dash • Q/E or Drag: Orbit Camera';
    let blastOffReady = false;
    let showRadar = false;

    switch (this.phase) {
      case GamePhase.CENTRAL_PARK:
        progress = (this.meatball.radius - PARK_START_RADIUS) / (PARK_TARGET_RADIUS - PARK_START_RADIUS);
        break;
      case GamePhase.NEW_YORK:
        phaseBadge = 'PHASE 2 / 6';
        phaseTitle = 'ABSORB NEW YORK CITY';
        phaseObjective = 'Devour cabs, brownstones, skyscrapers & NYC landmarks';
        progress = (this.meatball.radius - PARK_TARGET_RADIUS) / (NYC_TARGET_RADIUS - PARK_TARGET_RADIUS);
        break;
      case GamePhase.BLAST_OFF_READY:
        phaseBadge = 'PHASE 3 / 6';
        phaseTitle = 'BLAST OFF INTO SPACE!';
        phaseObjective = 'Keep devouring NYC to carry extra size — or press SPACE!';
        progress = 1;
        blastOffReady = true;
        controlsHint = 'PRESS SPACE OR CLICK BUTTON TO BLAST OFF! (Extra NYC size carries over!)';
        break;
      case GamePhase.BLAST_OFF:
        phaseBadge = 'PHASE 3 / 6';
        phaseTitle = 'ESCAPING EARTH...';
        phaseObjective = 'Punching through the clouds into deep space!';
        progress = Math.min(1, this.phaseTimer / 3.7);
        controlsHint = 'HOLD ON TIGHT!';
        break;
      case GamePhase.SOLAR_SYSTEM: {
        phaseBadge = 'PHASE 4 / 6';
        phaseTitle = 'ABSORB THE SOLAR SYSTEM';
        phaseObjective = `Absorb all ${TOTAL_MAJOR_PLANETS} major planets (${this.planetsAbsorbed}/${TOTAL_MAJOR_PLANETS})`;
        progress = this.planetsAbsorbed / TOTAL_MAJOR_PLANETS;
        controlsHint = 'W/S: Thrust • A/D: Steer • SPACE: Boost • Q/E or Drag: Altitude';
        showRadar = true;
        break;
      }
      case GamePhase.SUN_CHARGE:
        phaseBadge = 'PHASE 5 / 6';
        phaseTitle = 'BLOW UP THE SUN!';
        phaseObjective = 'Fly straight into the blazing Sun at the center!';
        progress = 1;
        controlsHint = 'CHARGE STRAIGHT INTO THE SUN! • SPACE: Afterburner Boost';
        showRadar = true;
        break;
      case GamePhase.SUN_EXPLOSION:
        phaseBadge = 'PHASE 5 / 6';
        phaseTitle = 'SUPERNOVA!';
        phaseObjective = 'The Sun is blowing up — expanding to galactic scale!';
        progress = 1;
        controlsHint = 'WITNESS THE MEATBALL SUPERNOVA!';
        break;
      case GamePhase.GALAXY:
        phaseBadge = 'PHASE 6 / 6';
        phaseTitle = 'ABSORB THE GALAXY';
        phaseObjective = `Absorb all ${TOTAL_MAJOR_GALAXY} galactic wonders (${this.galaxyMajorsAbsorbed}/${TOTAL_MAJOR_GALAXY})`;
        progress = this.galaxyMajorsAbsorbed / TOTAL_MAJOR_GALAXY;
        controlsHint = 'W/S: Thrust • A/D: Steer • SPACE: Boost • Q/E or Drag: Altitude';
        showRadar = true;
        break;
      case GamePhase.BLACK_HOLE_COLLAPSE:
        phaseBadge = 'FINAL PHASE';
        phaseTitle = 'BLACK HOLE COLLAPSE!';
        phaseObjective = 'Critical mass reached — collapsing to a singularity!';
        progress = 1;
        controlsHint = 'WITNESS THE BIRTH OF THE MEATBALL BLACK HOLE!';
        break;
    }

    const isGalaxy = this.phase === GamePhase.GALAXY;
    const isSolar = this.phase === GamePhase.SOLAR_SYSTEM || this.phase === GamePhase.SUN_CHARGE;
    this.hud.updateHud({
      phase: this.phase,
      displayDiameter: this.formatDisplayDiameter(),
      progress,
      absorbedCount: this.absorbedCount,
      elapsedSeconds: this.runElapsed,
      combo: this.combo,
      maxCombo: this.maxCombo,
      phaseBadge,
      phaseTitle,
      phaseObjective,
      controlsHint,
      blastOffReady,
      showRadar,
      planetStatuses: isGalaxy
        ? this.getGalaxyMajorStatuses()
        : isSolar
          ? this.getMajorPlanetStatuses()
          : undefined,
      trackerTitle: isGalaxy
        ? 'ABSORB ALL 6 GALACTIC WONDERS TO COLLAPSE'
        : 'ABSORB ALL 8 MAJOR PLANETS TO UNLOCK THE SUN',
    });
  }

  public jumpToPhase(
    target:
      | 'park'
      | 'nyc'
      | 'blastoff_ready'
      | 'space'
      | 'sun_charge'
      | 'sun_boom'
      | 'galaxy'
      | 'black_hole'
  ): void {
    this.sound.init();
    this.effects.clear();
    this.hud.setHeatIntensity(0);
    this.hud.setFlash(0);

    if (target === 'park') {
      this.restartGame();
      return;
    }

    // Clear any leftover end-state remnants and ensure fresh worlds if jumping from Victory/Title
    if (this.supernovaRemnant) {
      this.scene.remove(this.supernovaRemnant);
      this.supernovaRemnant = null;
    }
    if (this.blackHoleRemnant) {
      this.scene.remove(this.blackHoleRemnant.group);
      this.blackHoleRemnant = null;
    }
    this.meatball.root.visible = true;
    this.meatball.rollPivot.scale.setScalar(1);
    this.sunDetonated = false;
    this.blackHoleFormed = false;

    const comingFromEarth =
      this.phase === GamePhase.CENTRAL_PARK ||
      this.phase === GamePhase.NEW_YORK ||
      this.phase === GamePhase.BLAST_OFF_READY ||
      this.phase === GamePhase.BLAST_OFF;
    const comingFromSpace =
      this.phase === GamePhase.SOLAR_SYSTEM || this.phase === GamePhase.SUN_CHARGE;

    if (this.phase === GamePhase.TITLE || this.phase === GamePhase.VICTORY) {
      this.startGame();
    } else {
      this.hud.showGameplay();
    }

    if (target === 'nyc') {
      this.earthWorld.group.visible = true;
      this.spaceWorld.group.visible = false;
      this.galaxyWorld.group.visible = false;
      this.setEarthAtmosphere(1);
      this.earthSky.setSkylineStrength(0.62);
      this.sound.setEnergy(1.15);
      this.sound.setMusicMode('earth');
      const nextR = comingFromEarth ? Math.max(this.meatball.targetRadius, 15.5) : 15.5;
      this.meatball.targetRadius = nextR;
      this.meatball.radius = nextR;
      this.meatball.root.position.set(0, nextR, 126);
      this.meatball.velocity.set(0, 0, 0);
      this.meatball.setThruster(false, new THREE.Vector3(0, -1, 0));
      this.phase = GamePhase.NEW_YORK;
      this.hud.showBanner('PHASE 2: ABSORB NEW YORK CITY!', 'Devour Manhattan skyscrapers!');
    } else if (target === 'blastoff_ready') {
      this.earthWorld.group.visible = true;
      this.spaceWorld.group.visible = false;
      this.galaxyWorld.group.visible = false;
      this.setEarthAtmosphere(1);
      this.earthSky.setSkylineStrength(0.62);
      this.sound.setEnergy(1.15);
      this.sound.setMusicMode('earth');
      const nextR = comingFromEarth
        ? Math.max(this.meatball.targetRadius, NYC_TARGET_RADIUS + 1)
        : NYC_TARGET_RADIUS + 1;
      this.meatball.targetRadius = nextR;
      this.meatball.radius = nextR;
      this.meatball.root.position.set(0, nextR, 126);
      this.meatball.velocity.set(0, 0, 0);
      this.meatball.setThruster(false, new THREE.Vector3(0, -1, 0));
      this.phase = GamePhase.BLAST_OFF_READY;
      this.hud.showBanner('PHASE 3: READY FOR BLAST OFF!', 'Press SPACE to rocket into space!');
    } else if (target === 'space') {
      if (!comingFromEarth) {
        this.meatball.targetRadius = NYC_TARGET_RADIUS;
        this.meatball.radius = NYC_TARGET_RADIUS;
      }
      this.enterSpacePhase();
    } else if (target === 'sun_charge') {
      if (!comingFromSpace) {
        this.enterSpacePhase();
      }
      for (const it of this.spaceWorld.items) {
        if (it.majorPlanet) {
          it.absorbed = true;
          it.mesh.visible = false;
        }
      }
      this.planetsAbsorbed = TOTAL_MAJOR_PLANETS;
      this.meatball.targetRadius = Math.max(this.meatball.targetRadius, 42);
      this.meatball.radius = this.meatball.targetRadius;
      this.meatball.root.position.set(0, 0, 190);
      this.cameraYaw = 0;
      this.cameraPitch = 0.15;
      this.phase = GamePhase.SUN_CHARGE;
      this.hud.showBanner('PHASE 5: FLY INTO THE SUN AND BLOW IT UP!', 'ALL 8 PLANETS ABSORBED! Charge straight into the Sun!');
    } else if (target === 'sun_boom') {
      if (!comingFromSpace) {
        this.enterSpacePhase();
      }
      this.planetsAbsorbed = TOTAL_MAJOR_PLANETS;
      this.meatball.targetRadius = 44;
      this.meatball.radius = 44;
      this.meatball.root.position.set(0, 0, 72);
      this.phase = GamePhase.SUN_CHARGE;
      this.triggerSunExplosion();
    } else if (target === 'galaxy') {
      if (!comingFromSpace) {
        this.meatball.targetRadius = 40;
        this.meatball.radius = 40;
      }
      this.galaxyWorld.group.visible = true;
      this.galaxyWorld.spiralPoints.scale.setScalar(1);
      this.enterGalaxyPhase();
    } else if (target === 'black_hole') {
      if (!comingFromSpace && this.phase !== GamePhase.GALAXY) {
        this.meatball.targetRadius = 40;
        this.meatball.radius = 40;
      }
      this.galaxyWorld.spiralPoints.scale.setScalar(1);
      this.enterGalaxyPhase();
      this.galaxyMajorsAbsorbed = TOTAL_MAJOR_GALAXY;
      this.meatball.targetRadius = 56;
      this.meatball.radius = 56;
      this.meatball.root.position.set(0, 0, 80);
      this.triggerBlackHoleCollapse();
    }
  }

  /**
   * Lightweight runtime telemetry handle for verification & automated inspection.
   */
  private exposeDevHook(): void {
    (window as unknown as Record<string, unknown>).__KATAMARI_MEATBALL__ = {
      getState: () => ({
        phase: this.phase,
        radius: Number(this.meatball.radius.toFixed(2)),
        targetRadius: Number(this.meatball.targetRadius.toFixed(2)),
        diameterKm: Number(this.getCurrentDiameterKm().toFixed(3)),
        displayDiameter: this.formatDisplayDiameter(),
        carriedOverKm: Number(this.carriedOverKm.toFixed(3)),
        absorbedCount: this.absorbedCount,
        planetsAbsorbed: this.planetsAbsorbed,
        galaxyMajorsAbsorbed: this.galaxyMajorsAbsorbed,
        position: {
          x: Number(this.meatball.root.position.x.toFixed(1)),
          y: Number(this.meatball.root.position.y.toFixed(1)),
          z: Number(this.meatball.root.position.z.toFixed(1)),
        },
        earthItemsRemaining: this.earthWorld.items.filter((i) => !i.absorbed).length,
        spaceItemsRemaining: this.spaceWorld.items.filter((i) => !i.absorbed).length,
        galaxyItemsRemaining: this.galaxyWorld.items.filter((i) => !i.absorbed).length,
      }),
      jumpToPhase: (
        target:
          | 'park'
          | 'nyc'
          | 'blastoff_ready'
          | 'space'
          | 'sun_charge'
          | 'sun_boom'
          | 'galaxy'
          | 'black_hole'
      ) => this.jumpToPhase(target),
    };
  }
}
