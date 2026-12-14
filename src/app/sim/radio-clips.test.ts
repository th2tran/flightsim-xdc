import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { RADIO_CLIPS } from './radio-clips';

describe('recorded radio assets', () => {
  it('keeps the repeated distress call higher in pitch than the first', () => {
    const wav = readFileSync(`public/radio/${RADIO_CLIPS.hit.file}`);
    const samples = new Float32Array((wav.length - 44) / 4);
    for (let i = 0; i < samples.length; i++) samples[i] = wav.readFloatLE(44 + i * 4);
    const pitches = (start: number, end: number): number[] => {
      const result: number[] = [];
      for (let offset = start; offset + 960 <= end; offset += 240) {
        let mean = 0, energy = 0;
        for (let i = 0; i < 960; i++) mean += samples[offset + i];
        mean /= 960;
        for (let i = 0; i < 960; i++) energy += (samples[offset + i] - mean) ** 2;
        if (energy / 960 < 0.018 ** 2) continue;
        let bestLag = 0, best = 0;
        for (let lag = 44; lag < 170; lag++) {
          let correlation = 0;
          for (let i = 0; i < 960 - lag; i++) {
            correlation += (samples[offset + i] - mean) * (samples[offset + i + lag] - mean);
          }
          if (correlation > best) { best = correlation; bestLag = lag; }
        }
        if (best / energy > 0.45) result.push(24000 / bestLag);
      }
      return result.sort((a, b) => a - b);
    };
    const first = pitches(0, Math.floor(0.6 * 24000));
    const second = pitches(Math.floor(0.7 * 24000), samples.length);
    expect(first.length).toBeGreaterThan(10);
    expect(second.length).toBeGreaterThan(10);
    expect(second[Math.floor(second.length / 2)]).toBeGreaterThan(first[Math.floor(first.length / 2)] * 1.07);
  });

  it('includes a distinct, audible WAV for every scripted line', () => {
    const clips = Object.values(RADIO_CLIPS);
    const manifest: Record<string, { line: string; voice: string; sha256: string }> =
      JSON.parse(readFileSync('public/radio/manifest.json', 'utf8'));
    expect(Object.keys(manifest).sort()).toEqual(clips.map(clip => clip.file).sort());
    expect(new Set(clips.map(clip => clip.line)).size).toBe(clips.length);
    expect(new Set(clips.map(clip => clip.file)).size).toBe(clips.length);
    for (const clip of clips) {
      const wav = readFileSync(`public/radio/${clip.file}`);
      expect(manifest[clip.file]).toEqual({
        line: clip.line, voice: clip.voice,
        ...('synthesisText' in clip ? { synthesisText: clip.synthesisText } : {}),
        ...('speed' in clip ? { speed: clip.speed } : {}),
        ...('repeatPitch' in clip ? { repeatPitch: clip.repeatPitch } : {}),
        sha256: createHash('sha256').update(wav).digest('hex'),
      });
      expect(wav.toString('ascii', 0, 4), clip.file).toBe('RIFF');
      expect(wav.toString('ascii', 8, 12), clip.file).toBe('WAVE');
      expect(wav.readUInt16LE(20), clip.file).toBe(3);
      expect(wav.readUInt32LE(24), clip.file).toBe(24000);
      expect(wav.length, clip.file).toBeGreaterThan(24000 * 4);
      let peak = 0;
      for (let offset = 44; offset + 4 <= wav.length; offset += 4) {
        peak = Math.max(peak, Math.abs(wav.readFloatLE(offset)));
      }
      expect(peak, clip.file).toBeGreaterThan(0.01);
    }
  });
});
