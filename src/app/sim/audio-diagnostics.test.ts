import { describe, expect, it, vi } from 'vitest';
import { AudioDiagnostics } from './audio-diagnostics';

describe('audio output diagnostics', () => {
  it('measures signal strength, clock progress and invalid samples without reconnecting the output', () => {
    const disconnect = vi.fn();
    const analyser = { fftSize: 2048, disconnect,
      getFloatTimeDomainData: (data: Float32Array) => { data.fill(0.25); data[0] = NaN; } };
    const context = { currentTime: 1, sampleRate: 44100, baseLatency: 0.02, outputLatency: 0.03,
      destination: { channelCount: 2, maxChannelCount: 2 }, createAnalyser: () => analyser,
      getOutputTimestamp: () => ({ contextTime: 0.9, performanceTime: 100 }) };
    const output = { connect: vi.fn() };
    const diagnostics = new AudioDiagnostics(context as unknown as AudioContext, output as unknown as AudioNode);
    expect(output.connect).toHaveBeenCalledExactlyOnceWith(analyser);
    expect(diagnostics.snapshot()).toMatchObject({ peak: 0.25, nonFinite: 1, clockAdvance: null,
      sampleRate: 44100, destinationChannels: 2 });
    context.currentTime = 2;
    expect(diagnostics.snapshot()).toMatchObject({ clockAdvance: 1 });
    expect(diagnostics.snapshot()).toMatchObject({ clockAdvance: 0 });
    diagnostics.dispose();
    expect(disconnect).toHaveBeenCalledOnce();
  });
});
