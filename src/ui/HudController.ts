import * as THREE from 'three';
import { AbsorbableItem, GamePhase, HudState } from '../game/types';

export class HudController {
  private readonly titleScreen = document.getElementById('title-screen')!;
  private readonly victoryScreen = document.getElementById('victory-screen')!;
  private readonly hudRoot = document.getElementById('hud')!;
  private readonly fxOverlay = document.getElementById('fx-overlay')!;
  private readonly heatOverlay = document.getElementById('heat-overlay')!;

  private readonly sizeValue = document.getElementById('size-value')!;
  private readonly progressRingFill = document.getElementById('progress-ring-fill') as unknown as SVGCircleElement;
  private readonly phaseBadge = document.getElementById('phase-badge')!;
  private readonly phaseTitle = document.getElementById('phase-title')!;
  private readonly phaseObjective = document.getElementById('phase-objective')!;
  private readonly progressBarFill = document.getElementById('progress-bar-fill')!;
  private readonly progressText = document.getElementById('progress-text')!;
  private readonly absorbedCount = document.getElementById('absorbed-count')!;
  private readonly hudTimer = document.getElementById('hud-timer')!;
  private readonly comboBadge = document.getElementById('combo-badge')!;
  private readonly absorbFeed = document.getElementById('absorb-feed')!;
  private readonly controlsHintText = document.getElementById('controls-hint-text')!;

  private readonly bannerContainer = document.getElementById('banner-container')!;
  private readonly bannerTitle = document.getElementById('banner-title')!;
  private readonly bannerSub = document.getElementById('banner-sub')!;

  private readonly actionPrompt = document.getElementById('action-prompt')!;
  private readonly planetTracker = document.getElementById('planet-tracker')!;
  private readonly planetTrackerTitle = document.getElementById('planet-tracker-title')!;
  private readonly planetChips = document.getElementById('planet-chips')!;
  private readonly spaceRadarWrap = document.getElementById('space-radar-wrap')!;
  private readonly radarCanvas = document.getElementById('radar-canvas') as HTMLCanvasElement;
  private readonly radarCtx = this.radarCanvas.getContext('2d')!;
  private readonly radarLabel = document.getElementById('radar-label')!;

  private readonly targetMarker = document.getElementById('target-marker')!;
  private readonly targetMarkerLabel = document.getElementById('target-marker-label')!;

  private readonly btnStart = document.getElementById('btn-start')!;
  private readonly btnPlayAgain = document.getElementById('btn-play-again')!;
  private readonly btnBlastOff = document.getElementById('btn-blastoff')!;
  private readonly btnAudio = document.getElementById('btn-audio')!;
  private readonly btnRestartMini = document.getElementById('btn-restart-mini')!;
  private readonly btnLevelMenu = document.getElementById('btn-level-menu')!;
  private readonly levelMenu = document.getElementById('level-menu')!;

  private readonly vFinalSize = document.getElementById('v-final-size')!;
  private readonly vTotalAbsorbed = document.getElementById('v-total-absorbed')!;
  private readonly vTime = document.getElementById('v-time')!;
  private readonly vMaxCombo = document.getElementById('v-max-combo')!;
  private readonly victoryHighlights = document.getElementById('victory-highlights')!;

  private bannerTimer: number | null = null;
  private lastCombo = 0;
  private lastPlanetHash = '';

  constructor(callbacks: {
    onStart: () => void;
    onRestart: () => void;
    onBlastOff: () => void;
    onJumpLevel: (target: 'park' | 'nyc' | 'blastoff_ready' | 'space' | 'sun_charge' | 'galaxy' | 'black_hole') => void;
    onToggleAudio: () => boolean;
  }) {
    this.btnStart.addEventListener('click', callbacks.onStart);
    this.btnPlayAgain.addEventListener('click', callbacks.onRestart);
    this.btnRestartMini.addEventListener('click', callbacks.onRestart);
    this.btnBlastOff.addEventListener('click', callbacks.onBlastOff);
    this.btnLevelMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      this.levelMenu.classList.toggle('hidden');
    });
    window.addEventListener('click', (e) => {
      if (!this.levelMenu.classList.contains('hidden') && !this.levelMenu.contains(e.target as Node) && e.target !== this.btnLevelMenu) {
        this.levelMenu.classList.add('hidden');
      }
    });
    document.querySelectorAll<HTMLButtonElement>('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.jump as
          | 'park'
          | 'nyc'
          | 'blastoff_ready'
          | 'space'
          | 'sun_charge'
          | 'galaxy'
          | 'black_hole';
        this.levelMenu.classList.add('hidden');
        callbacks.onJumpLevel(target);
      });
    });
    this.btnAudio.addEventListener('click', () => {
      const muted = callbacks.onToggleAudio();
      this.btnAudio.textContent = muted ? '🔇' : '🔊';
    });
  }

  public showTitle(): void {
    this.titleScreen.classList.remove('hidden');
    this.hudRoot.classList.add('hidden');
    this.victoryScreen.classList.add('hidden');
    this.actionPrompt.classList.add('hidden');
    this.planetTracker.classList.add('hidden');
    this.targetMarker.classList.add('hidden');
    this.levelMenu.classList.add('hidden');
    this.setHeatIntensity(0);
    this.setFlash(0);
  }

  public showGameplay(): void {
    this.titleScreen.classList.add('hidden');
    this.victoryScreen.classList.add('hidden');
    this.hudRoot.classList.remove('hidden');
    this.absorbFeed.innerHTML = '';
  }

  public showVictory(stats: {
    finalDiameter: string;
    totalAbsorbed: number;
    elapsedSeconds: number;
    maxCombo: number;
    epicItems: string[];
  }): void {
    this.hudRoot.classList.add('hidden');
    this.targetMarker.classList.add('hidden');
    this.victoryScreen.classList.remove('hidden');

    this.vFinalSize.textContent = stats.finalDiameter;
    this.vTotalAbsorbed.textContent = stats.totalAbsorbed.toLocaleString();
    this.vTime.textContent = this.formatTime(stats.elapsedSeconds);
    this.vMaxCombo.textContent = `x${Math.max(1, stats.maxCombo)}`;

    const uniqueEpics = Array.from(new Set(stats.epicItems)).slice(0, 12);
    uniqueEpics.push('★ ENTIRE GALAXY (BLACK HOLE!)');
    this.victoryHighlights.innerHTML = uniqueEpics
      .map((name) => `<span class="highlight-chip">${name}</span>`)
      .join('');
  }

  public updateHud(state: HudState): void {
    this.sizeValue.textContent = state.displayDiameter;
    const len = state.displayDiameter.length;
    this.sizeValue.style.fontSize = len > 8 ? '11.5px' : len > 6 ? '13px' : '15.5px';
    const pct = Math.max(0, Math.min(1, state.progress));
    const pctNum = Math.round(pct * 100);

    // SVG ring circumference = 2 * pi * 42 ~= 264
    const dashOffset = 264 * (1 - pct);
    this.progressRingFill.style.strokeDashoffset = `${dashOffset.toFixed(1)}`;
    this.progressRingFill.style.stroke =
      state.phase === GamePhase.SUN_CHARGE
        ? '#ff4500'
        : state.phase === GamePhase.GALAXY
          ? '#c084fc'
          : state.phase === GamePhase.BLACK_HOLE_COLLAPSE
            ? '#f59e0b'
            : state.phase === GamePhase.SOLAR_SYSTEM
              ? '#38bdf8'
              : '#ffcc33';

    this.phaseBadge.textContent = state.phaseBadge;
    this.phaseTitle.textContent = state.phaseTitle;
    this.phaseObjective.textContent = state.phaseObjective;
    this.progressBarFill.style.width = `${pctNum}%`;
    this.progressText.textContent = `${pctNum}%`;
    this.absorbedCount.textContent = `${state.absorbedCount} absorbed`;
    this.hudTimer.textContent = this.formatTime(state.elapsedSeconds);
    this.controlsHintText.textContent = state.controlsHint;

    if (state.blastOffReady) {
      this.actionPrompt.classList.remove('hidden');
    } else {
      this.actionPrompt.classList.add('hidden');
    }

    if (state.showRadar) {
      this.spaceRadarWrap.classList.remove('hidden');
      this.radarLabel.textContent =
        state.phase === GamePhase.SUN_CHARGE
          ? 'TARGET: THE SUN'
          : state.phase === GamePhase.GALAXY
            ? 'GALAXY RADAR'
            : 'SOLAR RADAR';
    } else {
      this.spaceRadarWrap.classList.add('hidden');
    }

    if (state.planetStatuses && state.planetStatuses.length > 0 && state.showRadar) {
      this.planetTracker.classList.remove('hidden');
      if (state.trackerTitle) {
        this.planetTrackerTitle.textContent = state.trackerTitle;
      }
      const hash = state.planetStatuses
        .map((p) => `${p.shortName}:${p.absorbed ? 2 : p.ready ? 1 : 0}`)
        .join('|');
      if (hash !== this.lastPlanetHash) {
        this.lastPlanetHash = hash;
        this.planetChips.innerHTML = state.planetStatuses
          .map((p) => {
            const cls = p.absorbed ? 'p-chip absorbed' : p.ready ? 'p-chip ready' : 'p-chip';
            const prefix = p.absorbed ? '✓ ' : '';
            return `<span class="${cls}"><span class="p-dot" style="background:${p.color}"></span>${prefix}${p.shortName}</span>`;
          })
          .join('');
      }
    } else {
      this.planetTracker.classList.add('hidden');
    }

    if (state.combo >= 2) {
      this.comboBadge.classList.remove('hidden');
      this.comboBadge.textContent = `x${state.combo} COMBO!`;
      if (state.combo !== this.lastCombo) {
        this.comboBadge.classList.remove('combo-pop');
        void this.comboBadge.offsetWidth;
        this.comboBadge.classList.add('combo-pop');
      }
    } else {
      this.comboBadge.classList.add('hidden');
    }
    this.lastCombo = state.combo;
  }

  public showBanner(title: string, subtitle: string, durationMs = 3400): void {
    this.bannerTitle.textContent = title;
    this.bannerSub.textContent = subtitle;
    this.bannerContainer.classList.remove('hidden');
    if (this.bannerTimer !== null) {
      window.clearTimeout(this.bannerTimer);
    }
    this.bannerTimer = window.setTimeout(() => {
      this.bannerContainer.classList.add('hidden');
    }, durationMs);
  }

  public pushAbsorbFeed(label: string, epic = false): void {
    const el = document.createElement('div');
    el.className = epic ? 'feed-item epic' : 'feed-item';
    el.textContent = epic ? `★ ABSORBED ${label.toUpperCase()}!` : `+ ${label}`;
    this.absorbFeed.appendChild(el);

    while (this.absorbFeed.children.length > 4) {
      this.absorbFeed.removeChild(this.absorbFeed.firstChild!);
    }

    window.setTimeout(() => {
      el.style.transition = 'opacity 0.35s ease';
      el.style.opacity = '0';
      window.setTimeout(() => {
        if (el.parentElement) el.parentElement.removeChild(el);
      }, 360);
    }, epic ? 3000 : 1800);
  }

  public setFlash(opacity: number, color = '#ffffff'): void {
    this.fxOverlay.style.background = color;
    this.fxOverlay.style.opacity = `${Math.max(0, Math.min(1, opacity))}`;
  }

  public setHeatIntensity(intensity: number): void {
    this.heatOverlay.style.opacity = `${Math.max(0, Math.min(1, intensity))}`;
  }

  public updateTargetMarker(
    worldTarget: THREE.Vector3 | null,
    label: string,
    camera: THREE.Camera
  ): void {
    if (!worldTarget) {
      this.targetMarker.classList.add('hidden');
      return;
    }

    const projected = worldTarget.clone().project(camera);
    const w = window.innerWidth;
    const h = window.innerHeight;
    let x = (projected.x * 0.5 + 0.5) * w;
    let y = (-projected.y * 0.5 + 0.5) * h;

    // If behind camera, clamp to screen edge on opposite side
    if (projected.z > 1) {
      x = w - x;
      y = h - 42;
    }

    const padX = 120;
    const padTop = 96;
    const padBottom = 120;
    x = Math.max(padX, Math.min(w - padX, x));
    y = Math.max(padTop, Math.min(h - padBottom, y));

    this.targetMarker.classList.remove('hidden');
    this.targetMarker.style.left = `${x}px`;
    this.targetMarker.style.top = `${y}px`;
    this.targetMarkerLabel.textContent = label;
  }

  public drawSpaceRadar(
    playerPos: THREE.Vector3,
    playerYaw: number,
    playerRadius: number,
    spaceItems: AbsorbableItem[],
    sunUnlocked: boolean,
    mode: 'solar' | 'galaxy' = 'solar'
  ): void {
    const ctx = this.radarCtx;
    const size = this.radarCanvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const maxWorldR = mode === 'galaxy' ? 620 : 540;
    const scale = (size * 0.44) / maxWorldR;

    ctx.clearRect(0, 0, size, size);

    // Dark cosmic disc
    ctx.fillStyle = mode === 'galaxy' ? 'rgba(14, 6, 26, 0.92)' : 'rgba(4, 10, 24, 0.92)';
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
    ctx.fill();

    // Radar rings
    ctx.strokeStyle = mode === 'galaxy' ? 'rgba(192, 132, 252, 0.24)' : 'rgba(56, 189, 248, 0.18)';
    ctx.lineWidth = 1;
    for (const frac of [0.33, 0.66, 0.95]) {
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.48 * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Sun or Galactic Core at center
    if (mode === 'galaxy') {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.7)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 9.5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = sunUnlocked ? '#ff4500' : '#ffcc33';
      ctx.beginPath();
      ctx.arc(cx, cy, sunUnlocked ? 8 : 6, 0, Math.PI * 2);
      ctx.fill();
      if (sunUnlocked) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 12, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Items on radar
    for (const item of spaceItems) {
      if (item.absorbed) continue;
      const rx = cx + item.mesh.position.x * scale;
      const ry = cy + item.mesh.position.z * scale;
      const canAbsorb = playerRadius >= item.requiredRadius;

      if (item.zone === 'space_meteor' || item.zone === 'galaxy_star') {
        ctx.fillStyle = canAbsorb ? 'rgba(196, 232, 255, 0.62)' : 'rgba(148, 163, 184, 0.25)';
        ctx.fillRect(rx - 1, ry - 1, 2, 2);
      } else {
        ctx.fillStyle = canAbsorb ? '#4ade80' : '#f87171';
        ctx.beginPath();
        ctx.arc(
          rx,
          ry,
          item.zone === 'space_planet' || item.zone === 'galaxy_major' ? 3.8 : 2.6,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }

    // Player meatball arrow
    const px = cx + playerPos.x * scale;
    const py = cy + playerPos.z * scale;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#ff6b3d';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private formatTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
}
