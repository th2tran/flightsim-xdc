import { Aircraft, clamp } from './flight';
import { FlightWarning, flightWarning } from './warnings';
import { AudioDiagnostics } from './audio-diagnostics';

interface AlarmPattern { duration: number; pulse: number; duty: number; low: number; high: number; }
const ALARMS: Record<FlightWarning, AlarmPattern> = {
  missile: { duration: 0.6, pulse: 0.15, duty: 0.8, low: 1050, high: 1550 },
  terrain: { duration: 1.2, pulse: 0.3, duty: 0.75, low: 480, high: 850 },
  stall: { duration: 0.8, pulse: 0.8, duty: 0.92, low: 360, high: 430 },
  g: { duration: 1.6, pulse: 0.4, duty: 0.5, low: 700, high: 700 },
  speed: { duration: 1.8, pulse: 0.3, duty: 0.35, low: 900, high: 700 },
  fuel: { duration: 4, pulse: 4, duty: 0.10, low: 520, high: 660 },
  gear: { duration: 2, pulse: 0.5, duty: 0.3, low: 600, high: 800 },
};

export function alarmSamples(warning: FlightWarning, sampleRate: number): Float32Array {
  const pattern = ALARMS[warning];
  const samples = new Float32Array(Math.round(sampleRate * pattern.duration));
  let phase = 0;
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    const pulseTime = time % pattern.pulse;
    const onTime = pattern.pulse * pattern.duty;
    const frequency = Math.floor(time / pattern.pulse) % 2 ? pattern.high : pattern.low;
    phase += frequency * 2 * Math.PI / sampleRate;
    const envelope = clamp(Math.min(pulseTime / 0.008, (onTime - pulseTime) / 0.012), 0, 1);
    samples[i] = envelope * (Math.sin(phase) * 0.25 + Math.sin(phase * 3) * 0.035);
  }
  return samples;
}

export function crashSamples(sampleRate: number): Float32Array {
  const duration = 2.4;
  const samples = new Float32Array(Math.round(sampleRate * duration));
  let seed = 719, low = 0, phase = 0;
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 0x80000000 - 1;
    low += (noise - low) * (1 - Math.exp(-2 * Math.PI * 220 / sampleRate));
    phase += 2 * Math.PI * (35 + 90 * Math.exp(-time * 9)) / sampleRate;
    const attack = Math.min(1, time / 0.003);
    const fade = clamp((duration - time) / 0.15, 0, 1);
    const impact = noise * 0.38 * Math.exp(-time * 22);
    const boom = Math.sin(phase) * 0.34 * Math.exp(-time * 3.5);
    const debris = (low * 0.85 + noise * 0.06) * Math.exp(-time * 1.8);
    samples[i] = attack * fade * (impact + boom + debris);
  }
  return samples;
}

export function impactSamples(sampleRate: number): Float32Array {
  const duration = 1.8;
  const samples = new Float32Array(Math.round(sampleRate * duration));
  let seed = 1207, low = 0, mid = 0, phase = 0, ringPhase = 0;
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 0x80000000 - 1;
    low += (noise - low) * (1 - Math.exp(-2 * Math.PI * 180 / sampleRate));
    mid += (noise - mid) * (1 - Math.exp(-2 * Math.PI * 1500 / sampleRate));
    phase += 2 * Math.PI * (30 + 58 * Math.exp(-time * 3.2)) / sampleRate;
    ringPhase += 2 * Math.PI * (210 - 100 * Math.min(1, time * 1.4)) / sampleRate;
    const crack = noise * 0.32 * Math.exp(-time * 34);
    const pressure = Math.sin(phase) * 0.46 * Math.exp(-time * 2.4);
    const debris = (low * 0.95 + mid * 0.25) * Math.exp(-time * 2.8);
    const ring = Math.sin(ringPhase) * 0.14 * Math.exp(-time * 4.5);
    const envelope = Math.min(1, time / 0.002) * clamp((duration - time) / 0.18, 0, 1);
    samples[i] = envelope * (crack + pressure + debris + ring);
  }
  return samples;
}

export function gunSamples(sampleRate: number): Float32Array {
  const samples = new Float32Array(Math.round(sampleRate * 0.09));
  let seed = 193, low = 0, phase = 0;
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 0x80000000 - 1;
    low += (noise - low) * (1 - Math.exp(-2 * Math.PI * 1800 / sampleRate));
    phase += 2 * Math.PI * (85 + 160 * Math.exp(-time * 90)) / sampleRate;
    const envelope = Math.min(1, time / 0.001) * Math.max(0, 1 - time / 0.09);
    samples[i] = envelope * (low * 0.65 * Math.exp(-time * 55)
      + Math.sin(phase) * 0.35 * Math.exp(-time * 45));
  }
  return samples;
}

export function missileSamples(sampleRate: number): Float32Array {
  const samples = new Float32Array(Math.round(sampleRate * 1.1));
  let seed = 907, low = 0, phase = 0;
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 0x80000000 - 1;
    const cutoff = 350 + 2200 * Math.exp(-time * 2.5);
    low += (noise - low) * (1 - Math.exp(-2 * Math.PI * cutoff / sampleRate));
    phase += 2 * Math.PI * (55 + 110 * Math.exp(-time * 8)) / sampleRate;
    const envelope = Math.min(1, time / 0.008) * Math.max(0, 1 - time / 1.1) ** 2;
    samples[i] = envelope * (low * 0.8 + noise * 0.12 * Math.exp(-time * 35)
      + Math.sin(phase) * 0.25 * Math.exp(-time * 8));
  }
  return samples;
}

const ENGINE_VOICES: Record<string, { pitch: number; whine: number; roar: number; rumble: number; cutoff: number; detune: number }> = {
  f16: { pitch: 1.12, whine: 1.2, roar: 0.94, rumble: 0.85, cutoff: 1.08, detune: 1 },
  f14: { pitch: 0.86, whine: 0.85, roar: 1.08, rumble: 1.12, cutoff: 0.86, detune: 9 },
  f15: { pitch: 0.98, whine: 1.0, roar: 1.04, rumble: 1.04, cutoff: 0.96, detune: 7 },
  f22: { pitch: 1.04, whine: 0.9, roar: 1.0, rumble: 1.08, cutoff: 0.92, detune: 5 },
  f18: { pitch: 1.01, whine: 1.05, roar: 1.06, rumble: 0.98, cutoff: 1.0, detune: 8 },
  f35: { pitch: 1.08, whine: 0.95, roar: 1.1, rumble: 1.13, cutoff: 0.95, detune: 1.5 },
  yf23: { pitch: 0.92, whine: 0.8, roar: 0.96, rumble: 1.1, cutoff: 0.88, detune: 6 },
};

export function engineMix(aircraft: Aircraft): { frequency: number; whine: number; roar: number; rumble: number; rush: number; cutoff: number; detune: number } {
  const throttle = aircraft.fuel > 0 ? clamp(aircraft.controls.throttle, 0, 1) : 0;
  const running = aircraft.fuel > 0 && aircraft.phase !== 'crashed';
  const burner = clamp((throttle - 0.88) / 0.12, 0, 1);
  const voice = ENGINE_VOICES[aircraft.airframe.id] ?? ENGINE_VOICES.f16;
  return {
    frequency: (85 + throttle * 290) * voice.pitch,
    whine: running ? (0.018 + throttle * 0.035) * voice.whine : 0,
    roar: running ? (0.16 + throttle * 0.45 + burner * 0.4) * voice.roar : 0,
    rumble: running ? (0.25 + throttle * 0.9 + burner * 0.9) * voice.rumble : 0,
    rush: running ? clamp(aircraft.airspeed / 300, 0, 1) * (0.08 + throttle * 0.14) : 0,
    cutoff: (650 + throttle * 1500 + burner * 900) * voice.cutoff,
    detune: voice.detune,
  };
}

export class FlightSound {
  enabled = true;
  volume = 0.55;
  private context?: AudioContext;
  private master?: GainNode;
  private engine?: GainNode;
  private whine?: GainNode;
  private roar?: GainNode;
  private filter?: BiquadFilterNode;
  private rumble?: GainNode;
  private rumbleFilter?: BiquadFilterNode;
  private rush?: GainNode;
  private rushFilter?: BiquadFilterNode;
  private turbines: OscillatorNode[] = [];
  private noise?: AudioBufferSourceNode;
  private alarm?: AudioBufferSourceNode;
  private alarmGain?: GainNode;
  private crash?: AudioBufferSourceNode;
  private crashBuffer?: AudioBuffer;
  private gunBuffer?: AudioBuffer;
  private missileBuffer?: AudioBuffer;
  private impactBuffer?: AudioBuffer;
  private readonly weaponSources = new Set<AudioBufferSourceNode>();
  private readonly alarms = new Map<FlightWarning, AudioBuffer>();
  private warning: FlightWarning | null = null;
  private desired = false;
  private radioOnly = false;
  private changing = false;
  private failed = false;
  private disposed = false;
  private audioDiagnostics?: AudioDiagnostics;
  private limiter?: DynamicsCompressorNode;

  constructor(private readonly onError: (error: unknown) => void) {}

  diagnosticSnapshot(): object {
    return { enabled: this.enabled, volume: this.volume, desired: this.desired, radioOnly: this.radioOnly,
      state: this.context?.state ?? 'not-created', time: this.context?.currentTime,
      masterGain: this.master?.gain.value, engineGain: this.engine?.gain.value,
      warning: this.warning, crash: !!this.crash, changing: this.changing,
      failed: this.failed, disposed: this.disposed };
  }

  verboseSnapshot(): object {
    return { ...this.diagnosticSnapshot(), signal: this.audioDiagnostics?.snapshot(),
      compressorReduction: this.limiter?.reduction, turbineCount: this.turbines.length,
      turbineFrequencies: this.turbines.map(turbine => turbine.frequency.value),
      whineGain: this.whine?.gain.value, roarGain: this.roar?.gain.value,
      rumbleGain: this.rumble?.gain.value, rushGain: this.rush?.gain.value,
      noiseReady: !!this.noise?.buffer, weaponSources: this.weaponSources.size };
  }

  activate(): void {
    if (this.context || !this.enabled || this.failed || this.disposed) return;
    try {
      const context = this.context = new AudioContext();
      context.onstatechange = () => {
        if ((this.desired || this.radioOnly || !!this.crash) && context.state !== 'running' && !this.changing && !this.disposed) {
          console.warn('[audio effects] unexpected context state', this.diagnosticSnapshot());
        } else console.info('[audio effects] context state', this.diagnosticSnapshot());
      };
      console.info('[audio effects] created', this.diagnosticSnapshot());
      this.master = context.createGain();
      this.master.gain.value = this.volume;
      const limiter = context.createDynamicsCompressor();
      this.limiter = limiter;
      limiter.threshold.value = -12;
      limiter.ratio.value = 6;
      this.master.connect(limiter).connect(context.destination);
      this.audioDiagnostics = new AudioDiagnostics(context, limiter);
      this.engine = context.createGain();
      this.engine.gain.value = 0;
      this.engine.connect(this.master);
      this.whine = context.createGain();
      this.whine.gain.value = 0;
      this.whine.connect(this.engine);
      for (const detune of [-7, 7]) {
        const turbine = context.createOscillator();
        turbine.type = 'triangle';
        turbine.frequency.value = 85;
        turbine.detune.value = detune;
        turbine.connect(this.whine);
        turbine.start();
        this.turbines.push(turbine);
      }
      this.roar = context.createGain();
      this.roar.gain.value = 0;
      this.filter = context.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.Q.value = 0.6;
      this.filter.connect(this.roar).connect(this.engine);
      this.rumble = context.createGain();
      this.rumble.gain.value = 0;
      this.rumbleFilter = context.createBiquadFilter();
      this.rumbleFilter.type = 'lowpass';
      this.rumbleFilter.frequency.value = 180;
      this.rumbleFilter.Q.value = 0.8;
      this.rumbleFilter.connect(this.rumble).connect(this.engine);
      this.rush = context.createGain();
      this.rush.gain.value = 0;
      this.rushFilter = context.createBiquadFilter();
      this.rushFilter.type = 'highpass';
      this.rushFilter.frequency.value = 1400;
      this.rushFilter.Q.value = 0.7;
      this.rushFilter.connect(this.rush).connect(this.engine);
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 41;
      for (let i = 0; i < data.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        data[i] = seed / 0x80000000 - 1;
      }
      this.noise = context.createBufferSource();
      this.noise.buffer = buffer;
      this.noise.loop = true;
      this.noise.connect(this.filter);
      this.noise.connect(this.rumbleFilter);
      this.noise.connect(this.rushFilter);
      this.noise.start();
      this.alarmGain = context.createGain();
      this.alarmGain.gain.value = 0;
      this.alarmGain.connect(this.master);
      console.info('[audio effects] gesture resume requested');
      void context.resume().then(() => {
        console.info('[audio effects] gesture resume resolved', this.diagnosticSnapshot());
        this.reconcile();
      }).catch(error => this.fail(error));
    } catch (error: unknown) { this.fail(error); }
  }

  setPlaying(playing: boolean, radioOnly = false): void {
    const desired = playing && this.enabled && !this.failed;
    radioOnly = radioOnly && this.enabled && !this.failed;
    if (desired === this.desired && radioOnly === this.radioOnly) return;
    this.desired = desired;
    this.radioOnly = radioOnly;
    console.info('[audio effects] playback intent', { playing, ...this.diagnosticSnapshot() });
    if (!desired) {
      this.changeWarning(null);
      this.stopWeapons();
      if (this.context && this.engine) this.engine.gain.setTargetAtTime(0, this.context.currentTime, 0.015);
    }
    this.reconcile();
  }

  playCrash(): void {
    if (!this.context || !this.master || !this.enabled || this.failed || this.disposed || this.crash) return;
    this.changeWarning(null);
    this.stopWeapons();
    this.engine!.gain.setTargetAtTime(0, this.context.currentTime, 0.015);
    if (!this.crashBuffer) {
      const samples = crashSamples(this.context.sampleRate);
      this.crashBuffer = this.context.createBuffer(1, samples.length, this.context.sampleRate);
      this.crashBuffer.getChannelData(0).set(samples);
    }
    const source = this.crash = this.context.createBufferSource();
    source.buffer = this.crashBuffer;
    source.connect(this.master);
    source.onended = () => {
      source.disconnect();
      if (this.crash === source) this.crash = undefined;
      this.reconcile();
    };
    source.start();
    this.reconcile();
  }

  playGun(): void {
    this.playWeapon('gun');
  }

  playMissile(): void {
    this.playWeapon('missile');
  }

  playImpact(): void {
    this.playWeapon('impact');
  }

  async playRadio(data: ArrayBuffer, isCurrent: () => boolean, onEnded: () => void): Promise<AudioBufferSourceNode | undefined> {
    const context = this.context;
    const master = this.master;
    if (!context || !master || this.failed || this.disposed) throw new Error('Sound effects are unavailable');
    const buffer = await context.decodeAudioData(data);
    if (!isCurrent() || (!this.desired && !this.radioOnly) || this.failed || this.disposed) return undefined;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(master);
    source.onended = () => { source.disconnect(); onEnded(); };
    source.start();
    return source;
  }

  private playWeapon(kind: 'gun' | 'missile' | 'impact'): void {
    if (!this.context || !this.master || !this.desired || !this.enabled || this.failed || this.disposed || this.crash) return;
    let buffer = kind === 'gun' ? this.gunBuffer : kind === 'missile' ? this.missileBuffer : this.impactBuffer;
    if (!buffer) {
      const samples = (kind === 'gun' ? gunSamples : kind === 'missile' ? missileSamples : impactSamples)(this.context.sampleRate);
      buffer = this.context.createBuffer(1, samples.length, this.context.sampleRate);
      buffer.getChannelData(0).set(samples);
      if (kind === 'gun') this.gunBuffer = buffer;
      else if (kind === 'missile') this.missileBuffer = buffer;
      else this.impactBuffer = buffer;
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.master);
    this.weaponSources.add(source);
    source.onended = () => { source.disconnect(); this.weaponSources.delete(source); };
    source.start();
  }

  private stopWeapons(): void {
    for (const source of this.weaponSources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    this.weaponSources.clear();
  }

  stopCrash(): void {
    if (!this.crash) return;
    this.crash.onended = null;
    this.crash.stop();
    this.crash.disconnect();
    this.crash = undefined;
    this.reconcile();
  }

  update(aircraft: Aircraft, incoming: number): void {
    if (!this.desired || !this.context || this.disposed) return;
    const warning = flightWarning(aircraft, incoming);
    this.changeWarning(warning);
    const mix = engineMix(aircraft);
    const time = this.context.currentTime;
    this.engine!.gain.setTargetAtTime(warning ? 0.18 : 1, time, 0.1);
    this.whine!.gain.setTargetAtTime(mix.whine, time, 0.25);
    this.roar!.gain.setTargetAtTime(mix.roar, time, 0.25);
    this.rumble!.gain.setTargetAtTime(mix.rumble, time, 0.25);
    this.rush!.gain.setTargetAtTime(mix.rush, time, 0.25);
    this.filter!.frequency.setTargetAtTime(mix.cutoff, time, 0.3);
    this.turbines.forEach((turbine, index) => {
      turbine.frequency.setTargetAtTime(mix.frequency, time, 0.4);
      turbine.detune.setTargetAtTime(index === 0 ? -mix.detune : mix.detune, time, 0.4);
    });
  }

  setVolume(volume: number): void {
    this.volume = clamp(volume, 0, 1);
    if (this.context && !this.disposed) this.master!.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.05);
  }

  private changeWarning(warning: FlightWarning | null): void {
    if (this.warning === warning || !this.context || !this.alarmGain || this.disposed) return;
    this.warning = warning;
    const time = this.context.currentTime;
    this.alarmGain.gain.cancelScheduledValues(time);
    this.alarmGain.gain.setTargetAtTime(warning ? 1 : 0, time, 0.015);
    if (this.alarm) {
      const previous = this.alarm;
      previous.stop(time + 0.04);
      previous.onended = () => previous.disconnect();
      this.alarm = undefined;
    }
    if (!warning) return;
    let buffer = this.alarms.get(warning);
    if (!buffer) {
      const samples = alarmSamples(warning, this.context.sampleRate);
      buffer = this.context.createBuffer(1, samples.length, this.context.sampleRate);
      buffer.getChannelData(0).set(samples);
      this.alarms.set(warning, buffer);
    }
    this.alarm = this.context.createBufferSource();
    this.alarm.buffer = buffer;
    this.alarm.loop = true;
    this.alarm.connect(this.alarmGain);
    this.alarm.start();
  }

  private reconcile(): void {
    const context = this.context;
    if (!context || this.changing || this.failed || this.disposed || context.state === 'closed') return;
    const play = this.desired || this.radioOnly || !!this.crash;
    if ((context.state === 'running') === play) return;
    this.changing = true;
    console.info('[audio effects] context operation requested', { operation: play ? 'resume' : 'suspend', ...this.diagnosticSnapshot() });
    void (play ? context.resume() : context.suspend()).then(() => {
      this.changing = false;
      console.info('[audio effects] context operation resolved', this.diagnosticSnapshot());
      if ((this.desired || this.radioOnly || !!this.crash) !== play) this.reconcile();
    }).catch(error => { this.changing = false; this.fail(error); });
  }

  private fail(error: unknown): void {
    if (this.failed || this.disposed) return;
    console.error('[audio effects] failure', error, this.diagnosticSnapshot());
    this.failed = true;
    this.enabled = false;
    this.onError(error);
    this.dispose();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.audioDiagnostics?.dispose();
    this.stopWeapons();
    this.stopCrash();
    for (const source of [...this.turbines, this.noise, this.alarm]) {
      source?.stop();
      source?.disconnect();
    }
    for (const node of [this.master, this.engine, this.whine, this.roar, this.filter,
      this.rumble, this.rumbleFilter, this.rush, this.rushFilter, this.alarmGain]) node?.disconnect();
    this.alarms.clear();
    this.crashBuffer = undefined;
    this.gunBuffer = undefined;
    this.missileBuffer = undefined;
    this.impactBuffer = undefined;
    if (this.context && this.context.state !== 'closed') {
      void this.context.close().catch(error => console.warn('Unable to close effects audio context', error));
    }
  }
}
