import { AudioDiagnostics } from './audio-diagnostics';

const SAMPLE_RATE = 22050;
const BARS = 16;
const frequency = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

export const MUSIC_CUES = [
  { id: 'northstar', name: 'Northstar', description: 'Cinematic brass, layered strings, and field drums.' },
  { id: 'afterburner', name: 'Afterburner', description: 'Original 80s action synth-rock with a bright lead and driving backbeat.' },
  { id: 'blue-hour', name: 'Blue Hour', description: 'A slower, spacious flight with soft synth pads and no drums.' },
  { id: 'redline', name: 'Redline', description: 'A fast electronic pulse with punchy drums and a rising synth lead.' },
] as const;

export type MusicCueId = typeof MUSIC_CUES[number]['id'];

export function isMusicCueId(value: unknown): value is MusicCueId {
  return typeof value === 'string' && MUSIC_CUES.some(cue => cue.id === value);
}

type Arrangement = {
  bpm: number;
  lead: 'brass' | 'synth' | 'soft';
  drums: 'field' | 'rock' | 'none' | 'electronic';
  chords: number[][];
  melody: [number, number, number][][];
};

const arrangements: Record<MusicCueId, Arrangement> = {
  northstar: {
    bpm: 92, lead: 'brass', drums: 'field',
    chords: [
      [50, 57, 62, 65], [46, 53, 58, 62], [53, 60, 65, 69], [48, 55, 60, 64],
      [43, 50, 58, 62], [46, 53, 62, 65], [45, 52, 57, 61], [45, 52, 57, 64],
    ],
    melody: [
      [[69, 0, 1.5], [65, 2, 1], [67, 3, 0.75]],
      [[70, 0, 2.5], [65, 3, 0.75]],
      [[72, 0.5, 1], [69, 2, 1.5]],
      [[67, 0, 3]],
      [[70, 0, 1], [74, 1.5, 1], [69, 3, 0.75]],
      [[65, 0, 2], [62, 2.5, 1]],
      [[64, 0, 1], [67, 1.5, 1], [61, 3, 0.75]],
      [[64, 0, 2.5]],
    ],
  },
  afterburner: {
    bpm: 116, lead: 'synth', drums: 'rock',
    chords: [
      [45, 52, 57, 60], [41, 48, 53, 57], [38, 45, 50, 53], [43, 50, 55, 59],
      [45, 52, 57, 60], [48, 55, 60, 64], [41, 48, 53, 57], [43, 50, 55, 59],
    ],
    melody: [
      [[72, 0, 0.75], [76, 1, 0.75], [79, 2, 1], [76, 3, 0.75]],
      [[74, 0, 1], [77, 1.5, 0.75], [81, 2.5, 1]],
      [[72, 0, 0.75], [76, 1, 0.75], [84, 2, 1], [79, 3, 0.75]],
      [[79, 0, 1.5], [76, 2, 0.75], [74, 3, 0.75]],
      [[72, 0, 0.75], [76, 1, 0.75], [79, 2, 1], [83, 3, 0.75]],
      [[81, 0, 1], [79, 1.5, 0.75], [76, 2.5, 1]],
      [[77, 0, 0.75], [81, 1, 0.75], [84, 2, 1], [81, 3, 0.75]],
      [[79, 0, 1], [76, 1.5, 0.75], [72, 2.5, 1]],
    ],
  },
  'blue-hour': {
    bpm: 76, lead: 'soft', drums: 'none',
    chords: [
      [48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59],
      [48, 55, 60, 64], [45, 52, 57, 62], [43, 50, 55, 59], [41, 48, 53, 57],
    ],
    melody: [
      [[72, 0, 2], [76, 2.5, 1]],
      [[69, 0.5, 2], [72, 3, 0.75]],
      [[67, 0, 1.5], [72, 2, 1.5]],
      [[71, 0, 3]],
      [[72, 0, 2.5], [76, 3, 0.75]],
      [[74, 0, 1.5], [69, 2, 1.5]],
      [[71, 0, 2], [74, 2.5, 1]],
      [[69, 0, 3]],
    ],
  },
  redline: {
    bpm: 128, lead: 'synth', drums: 'electronic',
    chords: [
      [40, 47, 52, 55], [43, 50, 55, 59], [36, 43, 48, 52], [38, 45, 50, 53],
      [40, 47, 52, 55], [45, 52, 57, 60], [43, 50, 55, 59], [38, 45, 50, 53],
    ],
    melody: [
      [[76, 0, 0.5], [79, 0.75, 0.5], [83, 1.5, 0.75], [79, 2.5, 0.5], [86, 3, 0.75]],
      [[81, 0, 0.75], [84, 1, 0.5], [79, 2, 0.75], [83, 3, 0.75]],
      [[79, 0, 0.5], [83, 0.75, 0.5], [86, 1.5, 0.75], [83, 2.5, 0.5], [88, 3, 0.75]],
      [[84, 0, 1], [83, 1.5, 0.5], [79, 2.25, 0.5], [76, 3, 0.75]],
      [[76, 0, 0.5], [79, 0.75, 0.5], [83, 1.5, 0.75], [86, 2.5, 0.5], [88, 3, 0.75]],
      [[86, 0, 0.75], [84, 1, 0.5], [81, 2, 0.75], [79, 3, 0.75]],
      [[83, 0, 0.5], [86, 0.75, 0.5], [88, 1.5, 0.75], [86, 2.5, 0.5], [83, 3, 0.75]],
      [[84, 0, 1], [79, 1.5, 0.75], [76, 2.5, 1]],
    ],
  },
};

async function renderScore(cue: MusicCueId): Promise<AudioBuffer> {
  const score = arrangements[cue];
  const beat = 60 / score.bpm;
  const duration = BARS * 4 * beat;
  const context = new OfflineAudioContext(2, Math.ceil((duration + 3) * SAMPLE_RATE), SAMPLE_RATE);
  const bus = context.createGain();
  bus.gain.value = 0.65;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -16;
  compressor.ratio.value = 4;
  bus.connect(compressor).connect(context.destination);
  const delay = context.createDelay(1);
  delay.delayTime.value = beat * 0.75;
  const echo = context.createGain();
  echo.gain.value = 0.16;
  bus.connect(delay).connect(echo).connect(compressor);

  const voice = (midi: number, atBeat: number, beats: number, volume: number, lead = false): void => {
    const time = atBeat * beat, noteDuration = beats * beat;
    const envelope = context.createGain();
    const filter = context.createBiquadFilter();
    const pan = context.createStereoPanner();
    pan.pan.value = lead ? -0.12 : 0.24;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lead ? 650 : 1000, time);
    filter.frequency.linearRampToValueAtTime(lead ? 2200 : 1600, time + 0.15);
    filter.frequency.linearRampToValueAtTime(650, time + noteDuration);
    envelope.gain.setValueAtTime(0, time);
    const attack = lead ? (score.lead === 'soft' ? 0.3 : 0.06) : 0.35;
    envelope.gain.linearRampToValueAtTime(volume, time + attack);
    envelope.gain.setValueAtTime(volume * 0.78, time + Math.max(attack + 0.01, noteDuration - 0.12));
    envelope.gain.linearRampToValueAtTime(0, time + noteDuration + 0.45);
    envelope.connect(filter).connect(pan).connect(bus);
    for (const detune of [-5, 5]) {
      const oscillator = context.createOscillator();
      oscillator.type = lead && score.lead !== 'soft' ? 'sawtooth' : 'triangle';
      oscillator.frequency.value = frequency(midi);
      oscillator.detune.value = detune;
      oscillator.connect(envelope);
      oscillator.start(time);
      oscillator.stop(time + noteDuration + 0.5);
    }
  };

  let seed = 173;
  const noise = context.createBuffer(1, SAMPLE_RATE, SAMPLE_RATE);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed / 0x80000000 - 1;
  }
  const drum = (atBeat: number, snare: boolean, volume: number, hat = false): void => {
    const time = atBeat * beat;
    const envelope = context.createGain();
    const decay = hat ? 0.045 : snare ? 0.18 : 0.65;
    envelope.gain.setValueAtTime(volume, time);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + decay);
    envelope.connect(bus);
    if (snare || hat) {
      const source = context.createBufferSource();
      source.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = hat ? 'highpass' : 'bandpass';
      filter.frequency.value = hat ? 7200 : 1800;
      filter.Q.value = hat ? 0.7 : 0.65;
      source.connect(filter).connect(envelope);
      source.start(time);
      source.stop(time + decay + 0.02);
    } else {
      const oscillator = context.createOscillator();
      oscillator.frequency.setValueAtTime(100, time);
      oscillator.frequency.exponentialRampToValueAtTime(42, time + 0.25);
      oscillator.connect(envelope);
      oscillator.start(time);
      oscillator.stop(time + 0.7);
    }
  };

  for (let bar = 0; bar < BARS; bar++) {
    const chord = score.chords[bar % score.chords.length];
    for (const note of chord.slice(1)) voice(note, bar * 4, 3.8, score.lead === 'soft' ? 0.014 : 0.018);
    voice(chord[0] - 12, bar * 4, 3.5, 0.055);
    for (let step = 0; step < 8; step++) {
      if (score.lead !== 'soft') {
        voice(chord[1 + step % 3] + (bar >= 8 ? 12 : 0), bar * 4 + step / 2, 0.35, 0.012);
      }
    }
    for (const [note, offset, length] of score.melody[bar % score.melody.length]) {
      voice(note, bar * 4 + offset, length, bar >= 8 ? 0.040 : 0.032, true);
      if (bar >= 8 && score.lead !== 'soft') voice(note - 12, bar * 4 + offset, length, 0.018, true);
    }
    if (score.drums === 'field') {
      drum(bar * 4, false, 0.16);
      drum(bar * 4 + 2, false, 0.09);
      drum(bar * 4 + 1, true, 0.10);
      drum(bar * 4 + 3, true, 0.12);
      drum(bar * 4 + 3.5, true, 0.035);
    } else if (score.drums === 'rock') {
      drum(bar * 4, false, 0.22);
      drum(bar * 4 + 2, false, 0.18);
      drum(bar * 4 + 1, true, 0.15);
      drum(bar * 4 + 3, true, 0.17);
      for (let step = 0; step < 8; step++) drum(bar * 4 + step / 2, false, step % 2 ? 0.012 : 0.022, true);
    } else if (score.drums === 'electronic') {
      drum(bar * 4, false, 0.24);
      drum(bar * 4 + 1, true, 0.10);
      drum(bar * 4 + 2, false, 0.17);
      drum(bar * 4 + 3, true, 0.12);
      for (let step = 0; step < 8; step++) drum(bar * 4 + step / 2, false, 0.018, true);
    }
  }
  const rendered = await context.startRendering();
  const loop = new AudioBuffer({ numberOfChannels: 2, length: Math.round(duration * SAMPLE_RATE), sampleRate: SAMPLE_RATE });
  // Fold release/echo tails into the start so the loop has no abrupt cut.
  for (let channel = 0; channel < 2; channel++) {
    const source = rendered.getChannelData(channel), target = loop.getChannelData(channel);
    for (let i = 0; i < source.length; i++) target[i % target.length] += source[i];
  }
  return loop;
}

export class FlightMusic {
  enabled = true;
  volume = 0.35;
  private context?: AudioContext;
  private gain?: GainNode;
  private source?: AudioBufferSourceNode;
  private desired = false;
  private changing = false;
  private failed = false;
  private disposed = false;
  private renderRequest = 0;
  private audioDiagnostics?: AudioDiagnostics;
  cue: MusicCueId = 'northstar';

  constructor(private readonly onError: (error: unknown) => void) {}

  diagnosticSnapshot(): object {
    return { enabled: this.enabled, volume: this.volume, desired: this.desired,
      state: this.context?.state ?? 'not-created', time: this.context?.currentTime,
      gain: this.gain?.gain.value, sourceReady: !!this.source, cue: this.cue,
      changing: this.changing, failed: this.failed, disposed: this.disposed };
  }

  verboseSnapshot(): object {
    return { ...this.diagnosticSnapshot(), signal: this.audioDiagnostics?.snapshot(),
      bufferDuration: this.source?.buffer?.duration, bufferChannels: this.source?.buffer?.numberOfChannels,
      bufferSampleRate: this.source?.buffer?.sampleRate, loop: this.source?.loop };
  }

  activate(): void {
    if (this.context || !this.enabled || this.failed || this.disposed) return;
    try {
      this.context = new AudioContext();
      this.context.onstatechange = () => {
        if (this.desired && this.context?.state !== 'running' && !this.changing && !this.disposed) {
          console.warn('[audio music] unexpected context state', this.diagnosticSnapshot());
        } else console.info('[audio music] context state', this.diagnosticSnapshot());
      };
      console.info('[audio music] created', this.diagnosticSnapshot());
      this.gain = this.context.createGain();
      this.gain.gain.value = 0;
      this.gain.connect(this.context.destination);
      this.audioDiagnostics = new AudioDiagnostics(this.context, this.gain);
      // Resume synchronously from the launch/unmute gesture, before rendering awaits.
      console.info('[audio music] gesture resume requested');
      void this.context.resume().then(() => console.info('[audio music] gesture resume resolved', this.diagnosticSnapshot()))
        .catch(error => this.fail(error));
      this.renderCue();
    } catch (error: unknown) { this.fail(error); }
  }

  setCue(cue: MusicCueId): void {
    if (cue === this.cue) return;
    this.cue = cue;
    if (this.context && !this.disposed && !this.failed) this.renderCue();
  }

  setPlaying(playing: boolean): void {
    const desired = playing && this.enabled && !this.failed;
    if (desired === this.desired) return;
    this.desired = desired;
    console.info('[audio music] playback intent', { playing, ...this.diagnosticSnapshot() });
    this.applyVolume();
    this.reconcile();
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.applyVolume();
  }

  private applyVolume(): void {
    if (!this.gain || !this.context || this.disposed) return;
    this.gain.gain.cancelScheduledValues(this.context.currentTime);
    this.gain.gain.setTargetAtTime(this.desired ? this.volume : 0, this.context.currentTime, 0.08);
  }

  private renderCue(): void {
    const context = this.context;
    const request = ++this.renderRequest;
    if (!context) return;
    void renderScore(this.cue).then(buffer => {
      if (request !== this.renderRequest || this.disposed || this.failed || !this.context || !this.gain) return;
      this.source?.stop();
      this.source?.disconnect();
      this.source = this.context.createBufferSource();
      this.source.buffer = buffer;
      this.source.loop = true;
      this.source.connect(this.gain);
      this.source.start();
      console.info('[audio music] score ready', this.diagnosticSnapshot());
      this.applyVolume();
      this.reconcile();
    }).catch(error => {
      if (request === this.renderRequest) this.fail(error);
    });
  }

  private reconcile(): void {
    const context = this.context;
    if (!context || this.changing || this.failed || this.disposed || context.state === 'closed') return;
    const play = this.desired;
    if ((context.state === 'running') === play) return;
    this.changing = true;
    console.info('[audio music] context operation requested', { operation: play ? 'resume' : 'suspend', ...this.diagnosticSnapshot() });
    void (play ? context.resume() : context.suspend()).then(() => {
      this.changing = false;
      console.info('[audio music] context operation resolved', this.diagnosticSnapshot());
      if (this.desired !== play) this.reconcile();
    }).catch(error => { this.changing = false; this.fail(error); });
  }

  private fail(error: unknown): void {
    if (this.disposed || this.failed) return;
    console.error('[audio music] failure', error, this.diagnosticSnapshot());
    this.failed = true;
    this.enabled = false;
    this.onError(error);
    this.dispose();
  }

  dispose(): void {
    console.info('[audio music] disposing', this.diagnosticSnapshot());
    this.disposed = true;
    this.renderRequest++;
    this.source?.stop();
    this.source?.disconnect();
    this.gain?.disconnect();
    this.audioDiagnostics?.dispose();
    if (this.context && this.context.state !== 'closed') {
      void this.context.close().catch(error => console.warn('Unable to close music audio context', error));
    }
  }
}
