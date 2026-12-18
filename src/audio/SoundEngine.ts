/**
 * Procedural Web Audio synthesizer & lookahead BGM sequencer for Katamari Meatball.
 * Zero external audio assets needed — studio-tight Web Audio groove with:
 * - Multi-instrument Earth / NYC funk-pop Katamari-inspired BGM (kick, snare, hats, slap bass, epiano chords, brassy lead + A/B sections)
 * - Dynamic Cosmic Synthwave Space BGM (driving pulse bass, lush pad chords, arp, drums, lead)
 * - Crisp, juicy SFX (absorb combo pop, epic chime, bounce, dash, phase-up, blast-off roar, supernova)
 */

const NOTE_HZ: Record<string, number> = {
  C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31, G2: 98.0, A2: 110.0, B2: 123.47,
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5,
};

type MusicMode = 'earth' | 'space' | 'galaxy' | 'none';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  // Lookahead scheduler state
  private bgmTimer: number | null = null;
  private bgmMode: MusicMode = 'none';
  private nextNoteTime = 0;
  private bgmStep = 0;
  private energy = 1; // 1 = Central Park bouncy, 1.15 = NYC fuller groove

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.5;
    this.masterGain.connect(this.ctx.destination);

    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.62;
    this.bgmGain.connect(this.masterGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.92;
    this.sfxGain.connect(this.masterGain);

    // Pre-generate shared noise buffer for crisp snare/hat/explosion percussion
    const len = this.ctx.sampleRate * 1.5;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  public setEnergy(level: number): void {
    this.energy = Math.max(0.8, Math.min(1.25, level));
  }

  public setMusicMode(mode: MusicMode): void {
    if (this.bgmMode === mode) return;
    this.bgmMode = mode;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (mode === 'none') return;

    this.bgmStep = 0;
    this.nextNoteTime = this.ctx ? this.ctx.currentTime + 0.05 : 0;
    this.bgmTimer = window.setInterval(() => this.schedulerTick(), 28);
  }

  private schedulerTick(): void {
    if (!this.ctx || !this.bgmGain || this.ctx.state !== 'running') return;
    const stepDur = this.bgmMode === 'earth' ? 60 / 128 / 4 : this.bgmMode === 'galaxy' ? 60 / 124 / 4 : 60 / 114 / 4;
    const lookahead = 0.12;

    if (this.nextNoteTime < this.ctx.currentTime - 0.05) {
      this.nextNoteTime = this.ctx.currentTime + 0.02;
    }

    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      if (!this.muted) {
        if (this.bgmMode === 'earth') {
          this.scheduleEarthStep(this.bgmStep, this.nextNoteTime, stepDur);
        } else if (this.bgmMode === 'space') {
          this.scheduleSpaceStep(this.bgmStep, this.nextNoteTime, stepDur);
        } else if (this.bgmMode === 'galaxy') {
          this.scheduleGalaxyStep(this.bgmStep, this.nextNoteTime, stepDur);
        }
      }
      this.nextNoteTime += stepDur;
      this.bgmStep++;
    }
  }

  /**
   * 8-bar (128-step) upbeat Katamari-inspired funk-pop groove in C Major:
   * Bars 0-3 (A section): Cmaj7 -> Am7 -> Fmaj7 -> G7
   * Bars 4-7 (B section): Em7 -> Am7 -> Dm7 -> G7 (with bouncy drum fill on bar 7!)
   */
  private scheduleEarthStep(totalStep: number, t: number, stepDur: number): void {
    const bar = Math.floor(totalStep / 16) % 8;
    const s = totalStep % 16;
    const isB = bar >= 4;
    const isFill = bar === 7 && s >= 12;

    // 1. Punchy kick drum
    const kickHit = s === 0 || s === 4 || s === 8 || s === 12 || (s === 14 && bar % 2 === 1);
    if (kickHit && !isFill) {
      this.playKick(t, 0.36);
    }

    // 2. Crisp backbeat snare + bar-7 fill
    if (s === 4 || s === 12 || isFill) {
      this.playSnare(t, isFill ? 0.18 + (s - 12) * 0.03 : 0.2);
    }

    // 3. Swung sparkling hi-hats
    if (s % 2 === 0 || (this.energy > 1.05 && s % 4 === 3)) {
      const open = s === 6 || s === 14;
      this.playHat(t, open ? 0.14 : 0.045, open ? 0.095 : 0.065);
    }

    // 4. Bouncy funk slap bassline
    const bassChords: string[][] = [
      ['C2', 'C3', 'G2', 'E2'], // C
      ['A2', 'E2', 'A2', 'G2'], // Am
      ['F2', 'C3', 'F2', 'A2'], // F
      ['G2', 'D2', 'G2', 'B2'], // G
      ['E2', 'B2', 'E2', 'G2'], // Em
      ['A2', 'E2', 'C3', 'A2'], // Am
      ['D2', 'A2', 'D2', 'F2'], // Dm
      ['G2', 'B2', 'D2', 'G2'], // G7
    ];
    const bassPattern = [0, -1, -1, 1, -1, -1, 2, -1, 0, -1, 3, -1, 2, -1, 1, -1];
    const bIdx = bassPattern[s];
    if (bIdx >= 0) {
      const freq = NOTE_HZ[bassChords[bar][bIdx]];
      this.playBass(freq, t, stepDur * 2.1, 0.2);
    }

    // 5. Cheerful offbeat electric-piano chord stabs
    const chordVoicings: string[][] = [
      ['C4', 'E4', 'G4', 'B4'],
      ['A3', 'C4', 'E4', 'G4'],
      ['F3', 'A3', 'C4', 'E4'],
      ['G3', 'B3', 'D4', 'F4'],
      ['E3', 'G3', 'B3', 'D4'],
      ['A3', 'C4', 'E4', 'G4'],
      ['D4', 'F4', 'A4', 'C5'],
      ['G3', 'B3', 'D4', 'F4'],
    ];
    if (s === 2 || s === 6 || s === 10 || (s === 14 && !isFill)) {
      const vol = s === 2 || s === 10 ? 0.068 : 0.052;
      for (const n of chordVoicings[bar]) {
        this.playBgmTone(NOTE_HZ[n], 'triangle', stepDur * 2.4, vol, t, 1900);
      }
    }

    // 6. Catchy whistling/marimba lead melody (A & B sections!)
    const melodyA: Array<string | null> = [
      'E5', null, 'G5', null, 'A5', null, 'G5', 'E5', 'D5', null, 'E5', null, 'C5', null, null, null,
      'C5', null, 'E5', null, 'G5', null, 'E5', 'C5', 'D5', null, 'E5', null, 'A4', null, null, null,
      'F5', null, 'A5', null, 'C6', null, 'A5', 'G5', 'F5', null, 'E5', null, 'C5', null, null, null,
      'G5', null, 'F5', null, 'E5', null, 'D5', 'E5', 'G5', null, 'D5', null, 'B4', null, null, null,
    ];
    const melodyB: Array<string | null> = [
      'G5', null, 'B5', null, 'A5', null, 'G5', null, 'E5', null, 'G5', null, 'B5', null, null, null,
      'C6', null, 'B5', null, 'A5', null, 'G5', 'E5', 'A5', null, null, null, 'E5', null, null, null,
      'F5', null, 'G5', null, 'A5', null, 'F5', null, 'D5', null, 'F5', null, 'A5', null, null, null,
      'G5', null, 'A5', null, 'B5', null, 'C6', null, 'B5', null, 'A5', null, 'G5', null, null, null,
    ];
    const leadNote = isB ? melodyB[(bar - 4) * 16 + s] : melodyA[bar * 16 + s];
    if (leadNote) {
      const f = NOTE_HZ[leadNote];
      this.playBgmTone(f, 'triangle', stepDur * 2.1, 0.088, t, 2800);
      // Sparkling octave chime on strong beats for playful Katamari flair
      if (s % 4 === 0 && (isB || this.energy > 1.05)) {
        this.playBgmTone(f * 2, 'sine', stepDur * 1.4, 0.025, t);
      }
    }
  }

  /**
   * 4-bar (64-step) driving Cosmic Synthwave track in A minor:
   * Bars: Am -> F -> C -> G
   */
  private scheduleSpaceStep(totalStep: number, t: number, stepDur: number): void {
    const bar = Math.floor(totalStep / 16) % 4;
    const s = totalStep % 16;

    // 1. Steady 4-on-the-floor space kick
    if (s % 4 === 0) {
      this.playKick(t, 0.34);
    }
    // 2. Gated cosmic clap/snare
    if (s === 4 || s === 12) {
      this.playSnare(t, 0.16);
    }
    // 3. Shimmering 16th-note hats
    if (s % 2 === 1) {
      this.playHat(t, 0.055, 0.055);
    }

    // 4. Driving 8th-note synth bass pulse
    const roots = ['A2', 'F2', 'C2', 'G2'];
    if (s % 2 === 0) {
      const rootF = NOTE_HZ[roots[bar]];
      this.playBass(s % 4 === 2 ? rootF * 2 : rootF, t, stepDur * 1.7, 0.19);
    }

    // 5. Lush cosmic pad chords on beat 1
    const pads: string[][] = [
      ['A3', 'C4', 'E4', 'G4'],
      ['F3', 'A3', 'C4', 'E4'],
      ['C4', 'E4', 'G4', 'B4'],
      ['G3', 'B3', 'D4', 'F4'],
    ];
    if (s === 0) {
      for (const n of pads[bar]) {
        this.playBgmTone(NOTE_HZ[n], 'sawtooth', stepDur * 15.2, 0.026, t, 850);
      }
    }

    // 6. Sparkling synth arpeggio
    const arps: string[][] = [
      ['A4', 'C5', 'E5', 'A5'],
      ['F4', 'A4', 'C5', 'F5'],
      ['C5', 'E5', 'G5', 'C6'],
      ['G4', 'B4', 'D5', 'G5'],
    ];
    if (s % 2 === 0) {
      const aNote = arps[bar][(s / 2) % 4];
      this.playBgmTone(NOTE_HZ[aNote], 'triangle', stepDur * 2.1, 0.055, t, 2600);
    }

    // 7. Heroic floating lead melody
    const spaceLead: Array<string | null> = [
      'E5', null, null, null, 'A5', null, 'G5', null, 'E5', null, null, null, 'C5', null, 'D5', null,
      'C5', null, null, null, 'F5', null, 'E5', null, 'C5', null, null, null, null, null, null, null,
      'G5', null, null, null, 'C6', null, 'B5', null, 'G5', null, null, null, 'E5', null, 'G5', null,
      'B5', null, null, null, 'A5', null, 'G5', null, 'F5', null, 'E5', null, 'D5', null, null, null,
    ];
    const lead = spaceLead[bar * 16 + s];
    if (lead) {
      this.playBgmTone(NOTE_HZ[lead], 'sine', stepDur * 4.0, 0.075, t);
    }
  }

  /**
   * 4-bar (64-step) grand euphoric galactic climax track in D minor / F major:
   * Bars: Dm -> Bb -> F -> C
   */
  private scheduleGalaxyStep(totalStep: number, t: number, stepDur: number): void {
    const bar = Math.floor(totalStep / 16) % 4;
    const s = totalStep % 16;

    if (s % 4 === 0 || (s === 14 && bar === 3)) {
      this.playKick(t, 0.36);
    }
    if (s === 4 || s === 12) {
      this.playSnare(t, 0.19);
    }
    this.playHat(t, s % 2 === 1 ? 0.09 : 0.045, s % 2 === 1 ? 0.06 : 0.032);

    const bassRoots = ['D2', 'A2', 'F2', 'C2'];
    const rootF = NOTE_HZ[bassRoots[bar]];
    if (s % 2 === 0) {
      this.playBass(s % 4 === 2 ? rootF * 2 : rootF, t, stepDur * 1.85, 0.21);
    }

    const chords: string[][] = [
      ['D4', 'F4', 'A4', 'C5'],
      ['A3', 'D4', 'F4', 'A4'],
      ['F4', 'A4', 'C5', 'E5'],
      ['C4', 'E4', 'G4', 'B4'],
    ];
    if (s === 0 || s === 8) {
      for (const n of chords[bar]) {
        this.playBgmTone(NOTE_HZ[n], 'sawtooth', stepDur * 7.2, 0.025, t, 1250);
      }
    }

    const arpNote = chords[bar][s % 4];
    this.playBgmTone(NOTE_HZ[arpNote] * (s >= 8 ? 2 : 1), 'triangle', stepDur * 1.4, 0.045, t, 3400);

    const leadSeq: Array<string | null> = [
      'A5', null, 'F5', null, 'D5', null, 'A5', null, 'G5', null, 'F5', null, 'E5', null, 'D5', null,
      'F5', null, 'A5', null, 'C6', null, 'A5', null, 'G5', null, null, null, 'F5', null, null, null,
      'C6', null, 'A5', null, 'F5', null, 'C6', null, 'B5', null, 'A5', null, 'G5', null, 'F5', null,
      'G5', null, 'A5', null, 'B5', null, 'C6', null, 'B5', null, 'G5', null, 'E5', null, null, null,
    ];
    const lead = leadSeq[bar * 16 + s];
    if (lead) {
      this.playBgmTone(NOTE_HZ[lead], 'triangle', stepDur * 2.5, 0.082, t, 3000);
    }
  }

  private playKick(startTime: number, volume: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.11);
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.18);
    osc.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(startTime);
    osc.stop(startTime + 0.2);
  }

  private playSnare(startTime: number, volume: number): void {
    if (!this.ctx || !this.bgmGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    filter.Q.value = 0.7;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.13);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmGain);
    src.start(startTime);
    src.stop(startTime + 0.15);

    // Subtle body snap
    this.playBgmTone(210, 'triangle', 0.07, volume * 0.45, startTime);
  }

  private playHat(startTime: number, duration: number, volume: number): void {
    if (!this.ctx || !this.bgmGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmGain);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  private playBass(freq: number, startTime: number, duration: number, volume: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, startTime);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, startTime);
    filter.frequency.exponentialRampToValueAtTime(240, startTime + duration);
    filter.Q.value = 2.4;
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playBgmTone(
    freq: number,
    type: OscillatorType,
    duration: number,
    volume: number,
    startTime: number,
    filterHz?: number
  ): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    if (filterHz) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterHz;
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(this.bgmGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playSfxTone(
    freq: number,
    type: OscillatorType,
    duration: number,
    volume: number,
    startTime: number,
    filterHz?: number
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    if (filterHz) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterHz;
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public playAbsorb(combo: number, epic = false): void {
    if (this.muted || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const basePitch = 220 + Math.min(combo, 14) * 34;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(basePitch * 0.72, now);
    osc.frequency.exponentialRampToValueAtTime(basePitch * 1.48, now + 0.09);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);

    if (epic) {
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((f, idx) => {
        this.playSfxTone(f, 'triangle', 0.42, 0.13, now + idx * 0.045);
      });
    }
  }

  public playBounce(): void {
    if (this.muted || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.14);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playDash(): void {
    if (this.muted || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.16);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playPhaseUp(): void {
    if (this.muted || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((n, i) => {
      this.playSfxTone(n, 'triangle', 0.36, 0.16, now + i * 0.065);
    });
  }

  public playBlastOff(): void {
    if (this.muted || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const bufferSize = this.ctx.sampleRate * 3.5;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.7;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(140, now);
    filter.frequency.exponentialRampToValueAtTime(1100, now + 2.8);
    filter.Q.value = 0.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.35, now + 0.5);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 3.4);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 3.5);

    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(75, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 2.7);
    oGain.gain.setValueAtTime(0.14, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 3.0);
    osc.connect(oGain);
    oGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 3.1);
  }

  public playSupernovaExplosion(): void {
    if (this.muted || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 2.2);
    subGain.gain.setValueAtTime(0.55, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 2.6);

    const bufferSize = this.ctx.sampleRate * 3.0;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + 2.8);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.45, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 2.9);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 3.0);

    const fanfare = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((f, idx) => {
      this.playSfxTone(f, 'triangle', 0.65, 0.16, now + 0.65 + idx * 0.085);
    });
  }

  public playBlackHoleCollapse(): void {
    if (this.muted || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Eerie gravitational implosion drone sweeping downward into singularity
    const drone = this.ctx.createOscillator();
    const dGain = this.ctx.createGain();
    drone.type = 'sawtooth';
    drone.frequency.setValueAtTime(220, now);
    drone.frequency.exponentialRampToValueAtTime(34, now + 1.85);
    const dFilter = this.ctx.createBiquadFilter();
    dFilter.type = 'lowpass';
    dFilter.frequency.setValueAtTime(1400, now);
    dFilter.frequency.exponentialRampToValueAtTime(140, now + 1.85);
    dGain.gain.setValueAtTime(0.02, now);
    dGain.gain.linearRampToValueAtTime(0.32, now + 1.55);
    dGain.gain.exponentialRampToValueAtTime(0.001, now + 1.95);
    drone.connect(dFilter);
    dFilter.connect(dGain);
    dGain.connect(this.sfxGain);
    drone.start(now);
    drone.stop(now + 2.0);

    // Delayed event horizon snap & colossal relativistic bass drop
    const snap = now + 2.15;
    const sub = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, snap);
    sub.frequency.exponentialRampToValueAtTime(20, snap + 3.0);
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.setValueAtTime(0.58, snap);
    sGain.gain.exponentialRampToValueAtTime(0.001, snap + 3.2);
    sub.connect(sGain);
    sGain.connect(this.sfxGain);
    sub.start(snap);
    sub.stop(snap + 3.3);

    // Ethereal cosmic chord bloom
    const chord = [130.81, 196.0, 261.63, 311.13, 392.0, 523.25, 622.25];
    chord.forEach((f, idx) => {
      this.playSfxTone(f, 'triangle', 2.4, 0.085, snap + 0.15 + idx * 0.08, 1800);
    });
  }

  public dispose(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
    }
    if (this.ctx) {
      void this.ctx.close();
    }
  }
}
