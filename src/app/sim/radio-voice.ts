import { RADIO_CLIPS } from './radio-clips';
import { FlightSound } from './sound';

const clipFiles = new Map<string, string>(Object.values(RADIO_CLIPS).map(clip => [clip.line, clip.file]));

export class RadioVoice {
  private queue: string[] = [];
  private readonly clips = new Map<string, Promise<ArrayBuffer>>();
  private source?: AudioBufferSourceNode;
  private current?: { id: number; line: string };
  private generation = 0;
  private reportedError = false;
  private disposed = false;

  constructor(private readonly sound: FlightSound, private readonly report: (message: string) => void) {}

  prepare(): void {
    if (this.disposed || this.clips.has(RADIO_CLIPS.missile.file)) return;
    void this.loadClip(RADIO_CLIPS.missile.file).catch(error => {
      if (!this.disposed) console.error('[radio] Failed to preload missile warning', error);
    });
  }

  speak(line: string, _volume: number): void {
    if (this.disposed) return;
    this.queue.push(line);
    this.playNext();
  }

  stop(): void {
    this.queue = [];
    this.generation++;
    this.current = undefined;
    if (this.source) {
      console.debug('[radio] Stopping active speech');
      this.source.onended = null;
      this.source.stop();
      this.source.disconnect();
      this.source = undefined;
    }
  }

  dispose(): void {
    this.stop();
    this.disposed = true;
    this.clips.clear();
  }

  private loadClip(file: string): Promise<ArrayBuffer> {
    const cached = this.clips.get(file);
    if (cached) return cached;
    const loading = Promise.resolve().then(() => fetch(new URL(`radio/${file}`, document.baseURI))).then(response => {
      if (!response.ok) throw new Error(`Radio clip ${file} failed to load: HTTP ${response.status}`);
      return response.arrayBuffer();
    }).catch((error: unknown) => {
      if (this.clips.get(file) === loading) this.clips.delete(file);
      throw error;
    });
    this.clips.set(file, loading);
    return loading;
  }

  private playNext(): void {
    if (this.current || !this.queue.length || this.disposed) return;
    const line = this.queue.shift();
    if (!line) return;
    const id = ++this.generation;
    this.current = { id, line };
    const file = clipFiles.get(line);
    if (!file) {
      this.fail(new Error(`No recorded radio clip for: ${line}`));
      return;
    }
    console.debug('[radio] Loading speech', { file });
    void this.loadClip(file).then(audio => {
      if (this.current?.id !== id) return undefined;
      // decodeAudioData may detach its input; retain the cached original for later calls.
      return this.sound.playRadio(audio.slice(0), () => this.current?.id === id, () => {
        if (this.current?.id !== id) return;
        console.debug('[radio] Speech completed', { file });
        this.source = undefined;
        this.current = undefined;
        this.playNext();
      });
    }).then(source => {
      if (this.current?.id !== id) {
        if (source) { source.onended = null; source.stop(); source.disconnect(); }
        return;
      }
      if (!source) {
        this.current = undefined;
        this.playNext();
        return;
      }
      this.source = source;
      console.debug('[radio] Playing speech', { file });
      if (this.reportedError) {
        this.reportedError = false;
        this.report('');
      }
    }).catch(error => {
      if (this.current?.id === id) this.fail(error);
    });
  }

  private fail(error: unknown): void {
    if (this.disposed) return;
    console.error('[radio] Speech playback failed', error);
    this.stop();
    if (!this.reportedError) {
      this.reportedError = true;
      this.report('Radio voice playback failed. Text communications remain active.');
    }
  }
}
