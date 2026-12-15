import { afterEach, describe, expect, it, vi } from 'vitest';
import { Aircraft } from './flight';
import { AIRFRAMES } from './airframes';
import { alarmSamples, crashSamples, gunSamples, impactSamples, missileSamples, engineMix, FlightSound } from './sound';
import { flightWarning, FlightWarning } from './warnings';

afterEach(() => vi.unstubAllGlobals());

describe('engine and warning mapping', () => {
  it('gives each aircraft a distinct synthesized engine voice while preserving shutdown', () => {
    const voices = AIRFRAMES.map(profile => {
      const aircraft = new Aircraft(false, profile);
      aircraft.controls.throttle = 1;
      const voice = engineMix(aircraft);
      aircraft.fuel = 0;
      expect(engineMix(aircraft)).toMatchObject({ whine: 0, roar: 0, rumble: 0, rush: 0 });
      return voice;
    });
    expect(new Set(voices.map(voice => voice.frequency)).size).toBe(AIRFRAMES.length);
    expect(voices[0].detune).toBeLessThan(voices[1].detune);
    expect(voices[0].whine).toBeGreaterThan(voices[1].whine);
  });
  it('generates a bounded rocket ignition and decaying launch whoosh', () => {
    const samples = missileSamples(22050);
    expect(samples.length).toBe(24255);
    const rms = (data: Float32Array) => Math.sqrt(data.reduce((sum, n) => sum + n * n, 0) / data.length);
    expect(rms(samples)).toBeGreaterThan(0.03);
    expect(rms(samples.slice(0, 6000))).toBeGreaterThan(rms(samples.slice(-6000)) * 5);
    expect(Math.max(...samples.map(Math.abs))).toBeLessThan(1);
    expect(Math.abs(samples[0])).toBe(0);
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.0001);
  });
  it('generates a short, bounded cannon report with silent endpoints', () => {
    const samples = gunSamples(22050);
    expect(samples.length).toBe(1985);
    const rms = Math.sqrt(samples.reduce((sum, n) => sum + n * n, 0) / samples.length);
    expect(rms).toBeGreaterThan(0.03);
    expect(Math.max(...samples.map(Math.abs))).toBeLessThan(1);
    expect(Math.abs(samples[0])).toBe(0);
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.001);
  });
  it('generates a bounded impact with a decaying rumble and silent endpoints', () => {
    const samples = crashSamples(22050);
    expect(samples.length).toBe(52920);
    let peak = 0;
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
    const rms = (data: Float32Array) => Math.sqrt(data.reduce((sum, n) => sum + n * n, 0) / data.length);
    expect(peak).toBeGreaterThan(0.3);
    expect(peak).toBeLessThan(1);
    expect(rms(samples.slice(0, 11025))).toBeGreaterThan(rms(samples.slice(-11025)) * 10);
    expect(samples[0]).toBe(0);
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.0001);
  });
  it('generates a loud, layered missile blast with a sustained low-frequency tail', () => {
    const samples = impactSamples(22050);
    expect(samples.length).toBe(39690);
    let peak = 0;
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
    const rms = (data: Float32Array) => Math.sqrt(data.reduce((sum, n) => sum + n * n, 0) / data.length);
    expect(peak).toBeGreaterThan(0.3);
    expect(peak).toBeLessThan(1);
    expect(rms(samples.slice(0, 11025))).toBeGreaterThan(rms(samples.slice(-11025)) * 5);
    expect(samples[0]).toBe(0);
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.0001);
  });
  it('increases turbine pitch and roar with thrust, including afterburner', () => {
    const aircraft = new Aircraft();
    aircraft.controls.throttle = 0;
    const idle = engineMix(aircraft);
    aircraft.controls.throttle = 0.88;
    const military = engineMix(aircraft);
    aircraft.controls.throttle = 1;
    const burner = engineMix(aircraft);
    expect(military.frequency).toBeGreaterThan(idle.frequency);
    expect(military.roar).toBeGreaterThan(idle.roar * 2);
    expect(burner.roar).toBeGreaterThan(military.roar * 1.5);
    expect(burner.rumble).toBeGreaterThan(military.rumble * 1.7);
    expect(burner.cutoff).toBeGreaterThan(military.cutoff);
    aircraft.airspeed = 0;
    expect(engineMix(aircraft).rush).toBe(0);
    aircraft.airspeed = 300;
    expect(engineMix(aircraft).rush).toBeGreaterThan(0.2);
    aircraft.fuel = 0;
    expect(engineMix(aircraft).whine).toBe(0);
    expect(engineMix(aircraft).roar).toBe(0);
    expect(engineMix(aircraft).rumble).toBe(0);
    expect(engineMix(aircraft).rush).toBe(0);
    aircraft.reset(false);
    aircraft.crash('test');
    expect(engineMix(aircraft).roar).toBe(0);
  });

  it('uses the HUD warning thresholds and resolves simultaneous threats by priority', () => {
    const aircraft = new Aircraft();
    expect(flightWarning(aircraft, 0)).toBeNull();
    aircraft.gear = true;
    expect(flightWarning(aircraft, 0)).toBe('gear');
    aircraft.fuel = 149;
    expect(flightWarning(aircraft, 0)).toBe('fuel');
    aircraft.airspeed = 341;
    expect(flightWarning(aircraft, 0)).toBe('speed');
    aircraft.gLoad = -8.1;
    expect(flightWarning(aircraft, 0)).toBe('g');
    aircraft.stalled = true;
    expect(flightWarning(aircraft, 0)).toBe('stall');
    aircraft.position.set(0, 100, 0);
    aircraft.verticalSpeed = -4.1;
    expect(flightWarning(aircraft, 0)).toBe('terrain');
    expect(flightWarning(aircraft, 1)).toBe('missile');
    aircraft.crash('test');
    expect(flightWarning(aircraft, 1)).toBeNull();
  });

  it('does not warn at exact safe thresholds', () => {
    const aircraft = new Aircraft();
    aircraft.position.set(0, 102.2, 0);
    aircraft.verticalSpeed = -4;
    aircraft.airspeed = 340;
    aircraft.gLoad = 8;
    aircraft.fuel = 150;
    expect(flightWarning(aircraft, 0)).toBeNull();
  });

  it.each<FlightWarning>(['missile', 'terrain', 'stall', 'g', 'speed', 'fuel', 'gear'])('generates audible, bounded, click-free %s loops', warning => {
    const data = alarmSamples(warning, 22050);
    const rms = Math.sqrt(data.reduce((sum, n) => sum + n * n, 0) / data.length);
    expect(rms).toBeGreaterThan(0.02);
    expect(Math.max(...data.slice(0, 20000).map(Math.abs))).toBeLessThan(0.3);
    expect(data[0]).toBe(0);
    expect(Math.abs(data[data.length - 1])).toBeLessThan(0.01);
  });
});

function audioHarness() {
  const parameter = () => ({ value: 0, setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() });
  const node = () => ({
    gain: parameter(), frequency: parameter(), detune: parameter(), Q: parameter(),
    threshold: parameter(), ratio: parameter(), type: '', loop: false,
    connect: vi.fn(function (this: unknown, destination: unknown) { return destination; }),
    disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(),
    buffer: null, onended: null,
  });
  const sources: ReturnType<typeof node>[] = [];
  const oscillators: ReturnType<typeof node>[] = [];
  const context = {
    currentTime: 0, sampleRate: 22050, state: 'suspended', destination: node(),
    createGain: () => node(), createDynamicsCompressor: () => node(), createBiquadFilter: () => node(),
    createAnalyser: () => ({ fftSize: 2048, getFloatTimeDomainData: vi.fn(), disconnect: vi.fn() }),
    createOscillator: () => { const oscillator = node(); oscillators.push(oscillator); return oscillator; },
    createBufferSource: () => { const source = node(); sources.push(source); return source; },
    createBuffer: (_channels: number, length: number) => {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
    decodeAudioData: vi.fn(async () => ({ duration: 2 })),
    resume: vi.fn(async () => { context.state = 'running'; }),
    suspend: vi.fn(async () => { context.state = 'suspended'; }),
    close: vi.fn(async () => { context.state = 'closed'; }),
  };
  const constructor = vi.fn(function () { return context; });
  vi.stubGlobal('AudioContext', constructor);
  return { context, sources, oscillators, constructor };
}

describe('sound effects lifecycle', () => {
  it('logs unexpected host suspension with playback intent and gain state', async () => {
    const { context } = audioHarness();
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const sound = new FlightSound(vi.fn());
    try {
      sound.activate();
      sound.setPlaying(true);
      await Promise.resolve();
      expect(sound.diagnosticSnapshot()).toMatchObject({ desired: true, state: 'running', masterGain: 0.55 });
      context.state = 'suspended';
      const audioContext = context as typeof context & { onstatechange: () => void };
      audioContext.onstatechange();
      expect(warning).toHaveBeenCalledWith('[audio effects] unexpected context state',
        expect.objectContaining({ desired: true, state: 'suspended', failed: false }));
    } finally {
      sound.dispose();
      warning.mockRestore();
    }
  });
  it('plays radio during the welcome while stopping other effects, then suspends', async () => {
    const { context, sources } = audioHarness();
    const sound = new FlightSound(vi.fn());
    sound.activate();
    sound.setPlaying(true);
    await Promise.resolve();
    sound.update(new Aircraft(), 1);
    sound.playGun();
    const gun = sources[sources.length - 1];
    sound.setPlaying(false, true);
    expect(gun.stop).toHaveBeenCalledOnce();
    expect(sound['engine']!.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, context.currentTime, 0.015);
    const source = await sound.playRadio(new ArrayBuffer(8), () => true, vi.fn());
    expect(source).toBeTruthy();
    expect(context.state).toBe('running');
    sound.setPlaying(false);
    await vi.waitFor(() => expect(context.state).toBe('suspended'));
    expect(await sound.playRadio(new ArrayBuffer(8), () => true, vi.fn())).toBeUndefined();
    sound.dispose();
  });

  it('plays radio audio through the effects gain and drops stale or paused decodes', async () => {
    const { context, sources } = audioHarness();
    const sound = new FlightSound(vi.fn());
    sound.activate();
    sound.setPlaying(true);
    const ended = vi.fn();
    const source = await sound.playRadio(new ArrayBuffer(8), () => true, ended);
    expect(source).toBe(sources[1]);
    expect(sources[1].connect).toHaveBeenCalledWith(sound['master']);
    expect(sources[1].start).toHaveBeenCalledOnce();
    (sources[1].onended as (() => void) | null)?.();
    expect(ended).toHaveBeenCalledOnce();
    expect(sources[1].disconnect).toHaveBeenCalledOnce();

    expect(await sound.playRadio(new ArrayBuffer(8), () => false, ended)).toBeUndefined();
    sound.setPlaying(false);
    expect(await sound.playRadio(new ArrayBuffer(8), () => true, ended)).toBeUndefined();
    expect(context.decodeAudioData).toHaveBeenCalledTimes(3);
    expect(sources).toHaveLength(2);
    sound.dispose();
  });

  it('plays missile impact blasts, reuses their buffer, and cancels them on pause', async () => {
    const { sources } = audioHarness();
    const sound = new FlightSound(vi.fn());
    sound.activate();
    sound.setPlaying(true);
    await Promise.resolve();
    const firstImpact = sources.length;
    sound.playImpact();
    sound.playImpact();
    expect(sources).toHaveLength(firstImpact + 2);
    expect(sources[firstImpact].buffer).toBe(sources[firstImpact + 1].buffer);
    expect(sources[firstImpact].loop).toBe(false);
    sound.setPlaying(false);
    expect(sources[firstImpact].stop).toHaveBeenCalledOnce();
    expect(sources[firstImpact + 1].stop).toHaveBeenCalledOnce();
    sound.dispose();
  });

  it('reuses missile audio and cancels launches on pause and crash', async () => {
    const { sources } = audioHarness();
    const sound = new FlightSound(vi.fn());
    sound.activate();
    sound.playMissile();
    expect(sources).toHaveLength(1);
    sound.setPlaying(true);
    await Promise.resolve();
    sound.playMissile();
    sound.playMissile();
    expect(sources).toHaveLength(3);
    expect(sources[1].buffer).toBe(sources[2].buffer);
    expect(sources[1].loop).toBe(false);
    sound.setPlaying(false);
    expect(sources[1].stop).toHaveBeenCalledOnce();
    sound.enabled = false;
    sound.playMissile();
    expect(sources).toHaveLength(3);
    sound.enabled = true;
    sound.setPlaying(true);
    sound.playMissile();
    sound.playCrash();
    expect(sources[3].stop).toHaveBeenCalledOnce();
    sound.playMissile();
    expect(sources).toHaveLength(5);
    sound.dispose();
  });
  it('plays one report per shot, reuses its buffer, and stops on pause, mute or crash', async () => {
    const { sources } = audioHarness();
    const sound = new FlightSound(vi.fn());
    sound.activate();
    sound.playGun();
    expect(sources).toHaveLength(1);
    sound.setPlaying(true);
    await Promise.resolve();
    sound.playGun();
    sound.playGun();
    expect(sources).toHaveLength(3);
    expect(sources[1].buffer).toBe(sources[2].buffer);
    expect(sources[1].loop).toBe(false);
    const ended = sources[1].onended as (() => void) | null;
    ended?.();
    expect(sources[1].disconnect).toHaveBeenCalledOnce();
    sound.setPlaying(false);
    expect(sources[2].stop).toHaveBeenCalledOnce();
    sound.playGun();
    expect(sources).toHaveLength(3);
    sound.setPlaying(true);
    sound.playGun();
    sound.enabled = false;
    sound.setPlaying(true);
    expect(sources[3].stop).toHaveBeenCalledOnce();
    sound.playGun();
    expect(sources).toHaveLength(4);
    sound.enabled = true;
    sound.setPlaying(true);
    sound.playGun();
    sound.playCrash();
    expect(sources[4].stop).toHaveBeenCalledOnce();
    sound.playGun();
    expect(sources).toHaveLength(6);
    sound.dispose();
  });
  it('lets a one-shot crash finish after flight stops, then suspends audio', async () => {
    const { context, sources } = audioHarness();
    const sound = new FlightSound(vi.fn());
    sound.activate();
    sound.setPlaying(true);
    await Promise.resolve();
    sound.playCrash();
    sound.playCrash();
    expect(sources).toHaveLength(2);
    const crash = sources[1];
    expect(crash.loop).toBe(false);
    expect(crash.start).toHaveBeenCalledOnce();
    sound.setPlaying(false);
    await Promise.resolve();
    expect(context.state).toBe('running');
    const ended = crash.onended as (() => void) | null;
    ended?.();
    await Promise.resolve();
    expect(context.state).toBe('suspended');
    expect(crash.disconnect).toHaveBeenCalledOnce();
    sound.dispose();
  });

  it('cancels crash audio on reset/mute and does not play while effects are muted', async () => {
    const { sources, context } = audioHarness();
    const sound = new FlightSound(vi.fn());
    sound.playCrash();
    expect(sources).toHaveLength(0);
    sound.activate();
    sound.setPlaying(true);
    await Promise.resolve();
    sound.playCrash();
    sound.setPlaying(false);
    sound.stopCrash();
    await Promise.resolve();
    expect(sources[1].stop).toHaveBeenCalledOnce();
    expect(sources[1].onended).toBeNull();
    expect(context.state).toBe('suspended');
    sound.enabled = false;
    sound.playCrash();
    expect(sources).toHaveLength(2);
    sound.dispose();
  });
  it('does not allocate before a gesture or while disabled', () => {
    const { constructor } = audioHarness();
    const sound = new FlightSound(vi.fn());
    sound.setPlaying(true);
    expect(constructor).not.toHaveBeenCalled();
    sound.enabled = false;
    sound.activate();
    expect(constructor).not.toHaveBeenCalled();
    sound.setVolume(2);
    expect(sound.volume).toBe(1);
    sound.setVolume(-1);
    expect(sound.volume).toBe(0);
  });

  it('reuses continuous nodes, replaces only changed alarms, and suspends and disposes', async () => {
    const { context, sources, oscillators } = audioHarness();
    const report = vi.fn();
    const sound = new FlightSound(report);
    const aircraft = new Aircraft();
    sound.activate();
    sound.setPlaying(true);
    await Promise.resolve();
    sound.update(aircraft, 0);
    expect(oscillators).toHaveLength(2);
    expect(sources).toHaveLength(1);
    expect(sources[0].connect).toHaveBeenCalledTimes(3);
    expect(sound['rumble']!.gain.setTargetAtTime).toHaveBeenLastCalledWith(engineMix(aircraft).rumble, 0, 0.25);
    expect(sound['rush']!.gain.setTargetAtTime).toHaveBeenLastCalledWith(engineMix(aircraft).rush, 0, 0.25);
    sound.update(aircraft, 1);
    expect(sound['engine']!.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.18, 0, 0.1);
    expect(sources).toHaveLength(2);
    expect(sources[1].loop).toBe(true);
    sound.update(aircraft, 1);
    expect(sources).toHaveLength(2);
    aircraft.stalled = true;
    sound.update(aircraft, 0);
    expect(sources[1].stop).toHaveBeenCalledOnce();
    expect(sources).toHaveLength(3);
    aircraft.stalled = false;
    sound.update(aircraft, 0);
    expect(sound['engine']!.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 0, 0.1);
    expect(sources[2].stop).toHaveBeenCalledOnce();
    sound.enabled = false;
    sound.setPlaying(true);
    await Promise.resolve();
    expect(context.state).toBe('suspended');
    sound.enabled = true;
    sound.setPlaying(true);
    await Promise.resolve();
    expect(context.state).toBe('running');
    sound.dispose();
    expect(context.close).toHaveBeenCalledOnce();
    expect(oscillators.every(n => n.stop.mock.calls.length === 1)).toBe(true);
    expect(sources[0].stop).toHaveBeenCalledOnce();
    expect(sound['rumbleFilter']!.disconnect).toHaveBeenCalledOnce();
    expect(sound['rushFilter']!.disconnect).toHaveBeenCalledOnce();
    sound.dispose();
    expect(context.close).toHaveBeenCalledOnce();
    expect(report).not.toHaveBeenCalled();
  });

  it('updates turbine tuning when the selected aircraft changes', async () => {
    const { oscillators } = audioHarness();
    const sound = new FlightSound(vi.fn());
    const aircraft = new Aircraft(false, AIRFRAMES[0]);
    sound.activate();
    sound.setPlaying(true);
    await Promise.resolve();
    sound.update(aircraft, 0);
    const first = engineMix(aircraft);
    expect(oscillators[0].frequency.setTargetAtTime).toHaveBeenLastCalledWith(first.frequency, 0, 0.4);
    expect(oscillators[0].detune.setTargetAtTime).toHaveBeenLastCalledWith(-first.detune, 0, 0.4);
    aircraft.airframe = AIRFRAMES[1];
    sound.update(aircraft, 0);
    const second = engineMix(aircraft);
    expect(oscillators[0].frequency.setTargetAtTime).toHaveBeenLastCalledWith(second.frequency, 0, 0.4);
    expect(oscillators[1].detune.setTargetAtTime).toHaveBeenLastCalledWith(second.detune, 0, 0.4);
    expect(first.frequency).not.toBe(second.frequency);
    sound.dispose();
  });

  it('reports audio failures explicitly, disables effects, and prevents retries', () => {
    const error = new Error('Audio unavailable');
    vi.stubGlobal('AudioContext', class { constructor() { throw error; } });
    const report = vi.fn();
    const sound = new FlightSound(report);
    sound.activate();
    sound.activate();
    expect(report).toHaveBeenCalledExactlyOnceWith(error);
    expect(sound.enabled).toBe(false);
  });
});
