/** Measures the final graph signal without changing its connection to the speakers. */
export class AudioDiagnostics {
  private readonly analyser: AnalyserNode;
  private readonly samples: Float32Array<ArrayBuffer>;
  private previousTime: number | null = null;
  private previousWall: number | null = null;

  constructor(private readonly context: AudioContext, output: AudioNode) {
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 2048;
    this.samples = new Float32Array(this.analyser.fftSize);
    output.connect(this.analyser);
  }

  snapshot(): object {
    this.analyser.getFloatTimeDomainData(this.samples);
    let energy = 0, peak = 0, nonFinite = 0;
    for (const sample of this.samples) {
      if (!Number.isFinite(sample)) { nonFinite++; continue; }
      energy += sample * sample;
      peak = Math.max(peak, Math.abs(sample));
    }
    const wall = performance.now(), time = this.context.currentTime;
    const clockAdvance = this.previousTime === null ? null : time - this.previousTime;
    const wallAdvanceMs = this.previousWall === null ? null : wall - this.previousWall;
    this.previousTime = time;
    this.previousWall = wall;
    const timestamp = typeof this.context.getOutputTimestamp === 'function' ? this.context.getOutputTimestamp() : null;
    return { rms: Math.sqrt(energy / this.samples.length), peak, nonFinite,
      clockAdvance, wallAdvanceMs, sampleRate: this.context.sampleRate,
      baseLatency: this.context.baseLatency, outputLatency: this.context.outputLatency,
      outputTimestamp: timestamp, destinationChannels: this.context.destination.channelCount,
      destinationMaxChannels: this.context.destination.maxChannelCount };
  }

  dispose(): void { this.analyser.disconnect(); }
}
