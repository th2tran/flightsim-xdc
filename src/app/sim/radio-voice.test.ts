import { afterEach, describe, expect, it, vi } from 'vitest';
import { RADIO_CLIPS, splashLine } from './radio-clips';
import { FlightSound } from './sound';
import { RadioVoice } from './radio-voice';

function harness() {
  vi.stubGlobal('document', { baseURI: 'https://local.invalid/app/' });
  const fetchClip = vi.fn(async (_url: URL) => ({
    ok: true, arrayBuffer: async () => new ArrayBuffer(8),
  }));
  vi.stubGlobal('fetch', fetchClip);
  const sound = new FlightSound(vi.fn());
  const sources: { onended: (() => void) | null; stop: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }[] = [];
  const play = vi.spyOn(sound, 'playRadio').mockImplementation(async (_data, isCurrent, ended) => {
    if (!isCurrent()) return undefined;
    const source = { onended: ended, stop: vi.fn(), disconnect: vi.fn() };
    sources.push(source);
    return source as unknown as AudioBufferSourceNode;
  });
  const report = vi.fn();
  const radio = new RadioVoice(sound, report);
  return { fetchClip, sources, play, report, radio };
}

describe('recorded radio voice', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('preloads the missile warning and plays queued speakers in order', async () => {
    const { radio, fetchClip, sources, play } = harness();
    radio.prepare();
    radio.prepare();
    await vi.waitFor(() => expect(fetchClip).toHaveBeenCalledOnce());
    expect(fetchClip.mock.calls[0][0].href).toBe('https://local.invalid/app/radio/missile.wav');
    radio.speak(RADIO_CLIPS.intercept.line, 0.4);
    radio.speak(RADIO_CLIPS.acknowledge.line, 0.4);
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    sources[0].onended?.();
    await vi.waitFor(() => expect(sources).toHaveLength(2));
    expect(play).toHaveBeenCalledTimes(2);
    expect(fetchClip.mock.calls.map(call => call[0].pathname)).toEqual([
      '/app/radio/missile.wav', '/app/radio/intercept.wav', '/app/radio/acknowledge.wav',
    ]);
    radio.dispose();
    expect(sources[1].stop).toHaveBeenCalledOnce();
  });

  it('ignores a stale fetch and stops active speech when interrupted', async () => {
    const { radio, fetchClip, sources, play } = harness();
    let resolve!: (response: { ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }) => void;
    fetchClip.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    radio.speak(RADIO_CLIPS.intercept.line, 0.5);
    await vi.waitFor(() => expect(fetchClip).toHaveBeenCalledOnce());
    radio.stop();
    radio.speak(RADIO_CLIPS.missile.line, 0.5);
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    await new Promise(done => setTimeout(done, 0));
    expect(play).toHaveBeenCalledOnce();
    radio.stop();
    expect(sources[0].stop).toHaveBeenCalledOnce();
    expect(sources[0].disconnect).toHaveBeenCalledOnce();
    expect(sources[0].onended).toBeNull();
    radio.dispose();
  });

  it('reports load failures at error level and retries on a new transmission', async () => {
    const { radio, fetchClip, report, sources } = harness();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchClip.mockRejectedValueOnce(new Error('offline asset missing'));
    radio.speak(RADIO_CLIPS.intercept.line, 0.5);
    await vi.waitFor(() => expect(report).toHaveBeenCalledWith(expect.stringContaining('playback failed')));
    expect(error).toHaveBeenCalledWith('[radio] Speech playback failed', expect.objectContaining({ message: 'offline asset missing' }));
    radio.speak(RADIO_CLIPS.intercept.line, 0.5);
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    expect(report).toHaveBeenLastCalledWith('');
    expect(fetchClip).toHaveBeenCalledTimes(2);
    radio.dispose();
  });

  it('reports missing clips and ignores playback errors from stopped transmissions', async () => {
    const { radio, play, report } = harness();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    let reject!: (error: Error) => void;
    play.mockReturnValue(new Promise((_resolve, fail) => { reject = fail; }));
    radio.speak(RADIO_CLIPS.intercept.line, 0.5);
    await vi.waitFor(() => expect(play).toHaveBeenCalledOnce());
    radio.stop();
    reject(new Error('decode failed'));
    await new Promise(done => setTimeout(done, 0));
    expect(error).not.toHaveBeenCalled();
    radio.speak('COMMAND: Unrecorded.', 0.5);
    expect(error).toHaveBeenCalledWith('[radio] Speech playback failed', expect.objectContaining({ message: expect.stringContaining('No recorded radio clip') }));
    expect(report).toHaveBeenCalledOnce();
    radio.dispose();
  });

  it('provides clips for all possible Coastal Intercept hostile counts', () => {
    const lines = new Set<string>(Object.values(RADIO_CLIPS).map(clip => clip.line));
    for (let count = 0; count <= 3; count++) expect(lines.has(splashLine(count))).toBe(true);
  });
});
