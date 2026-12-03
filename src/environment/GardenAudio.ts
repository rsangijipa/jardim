import * as THREE from 'three';
import { POND_CENTER_X, POND_CENTER_Z } from '../utils/noise';
import type { TimeOfDay, WeatherState } from '../types/garden';

/**
 * Procedural spatial Web Audio soundscape (wind, pond water proximity, rain,
 * and gentle ambient birds/crickets). Disabled until explicitly toggled on by the user.
 */
export class GardenAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private waterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private enabled = false;
  private mutedByPortal = false;
  private volume = 0.45;
  private timeOfDay: TimeOfDay = 'manha';
  private weather: WeatherState = 'limpo';
  private chirpTimer = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(v: number): void {
    this.volume = THREE.MathUtils.clamp(v, 0, 1);
    this.syncMasterGain();
  }

  public setPortalMuted(muted: boolean): void {
    this.mutedByPortal = muted;
    this.syncMasterGain();
  }

  public setAtmosphere(timeOfDay: TimeOfDay, weather: WeatherState): void {
    this.timeOfDay = timeOfDay;
    this.weather = weather;
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(weather === 'chuva' ? 0.22 : 0, this.ctx.currentTime, 0.35);
    }
  }

  public async setEnabled(enable: boolean): Promise<boolean> {
    this.enabled = enable;
    if (enable && !this.ctx) {
      this.initContext();
    }
    if (this.ctx && enable && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    this.syncMasterGain();
    return this.enabled;
  }

  private syncMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    const target = this.enabled && !this.mutedByPortal ? this.volume : 0;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.2);
  }

  private initContext(): void {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 2-second pink-ish noise buffer shared by wind, water, and rain layers
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.04) * 0.35;
    }

    const makeLoop = () => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.start();
      return src;
    };

    // Wind in foliage
    const windSrc = makeLoop();
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.2;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.08;
    windSrc.connect(windFilter).connect(windGain).connect(master);
    this.windFilter = windFilter;
    this.windGain = windGain;

    // Pond water murmur
    const waterSrc = makeLoop();
    const waterFilter = ctx.createBiquadFilter();
    waterFilter.type = 'lowpass';
    waterFilter.frequency.value = 520;
    const waterGain = ctx.createGain();
    waterGain.gain.value = 0.04;
    waterSrc.connect(waterFilter).connect(waterGain).connect(master);
    this.waterGain = waterGain;

    // Rain hiss
    const rainSrc = makeLoop();
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1400;
    const rainGain = ctx.createGain();
    rainGain.gain.value = this.weather === 'chuva' ? 0.22 : 0;
    rainSrc.connect(rainFilter).connect(rainGain).connect(master);
    this.rainGain = rainGain;
  }

  public update(dt: number, cameraPos: THREE.Vector3, windStrength: number): void {
    if (!this.enabled || this.mutedByPortal || !this.ctx || !this.windGain || !this.windFilter || !this.waterGain) return;
    const now = this.ctx.currentTime;

    const windTarget = 0.04 + Math.min(windStrength, 2.2) * 0.055;
    this.windGain.gain.setTargetAtTime(windTarget, now, 0.25);
    this.windFilter.frequency.setTargetAtTime(260 + windStrength * 140, now, 0.25);

    const pondDist = Math.hypot(cameraPos.x - POND_CENTER_X, cameraPos.z - POND_CENTER_Z);
    const waterTarget = 0.14 * (1 - THREE.MathUtils.smoothstep(pondDist, 2.5, 13.0));
    this.waterGain.gain.setTargetAtTime(waterTarget, now, 0.2);

    this.chirpTimer -= dt;
    if (this.chirpTimer <= 0 && this.weather !== 'chuva') {
      this.chirpTimer = 3.2 + Math.random() * 5.5;
      this.playBioNote();
    }
  }

  private playBioNote(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const isNight = this.timeOfDay === 'noite' || this.timeOfDay === 'crepusculo';
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    if (isNight) {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(3400 + Math.random() * 400, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.015, now + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(env).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.15);
    } else {
      const f0 = 2100 + Math.random() * 900;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * (1.15 + Math.random() * 0.18), now + 0.09);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.024, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(env).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.18);
    }
  }
}
