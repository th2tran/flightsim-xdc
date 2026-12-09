import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConsoleDiagnostics, keyboardEventTiming } from './diagnostics';

describe('keyboard event delivery timing', () => {
  beforeEach(() => {
    vi.stubGlobal('performance', { now: () => 5000, timeOrigin: 1700000000000 });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('measures queued events against the performance clock', () => {
    expect(keyboardEventTiming({ timeStamp: 1500 })).toEqual({
      eventTimestampMs: 1500, handledAtMs: 5000, timestampClock: 'performance', eventAgeMs: 3500,
    });
    expect(keyboardEventTiming({ timeStamp: 4998 })).toMatchObject({ eventAgeMs: 2 });
  });

  it('normalizes legacy Unix timestamps', () => {
    expect(keyboardEventTiming({ timeStamp: 1700000001500 })).toMatchObject({
      timestampClock: 'unix', eventAgeMs: 3500,
    });
  });

  it('does not present reused repeat timestamps as delivery latency', () => {
    expect(keyboardEventTiming({ timeStamp: 1500, repeat: true })).toMatchObject({
      eventAgeMs: null, repeatTimestampAgeMs: 3500,
    });
    expect(keyboardEventTiming({ timeStamp: 1500, repeat: false })).toMatchObject({ eventAgeMs: 3500 });
  });
  it.each([0, -1, NaN, Infinity, 5001])('marks unusable timestamp %s instead of reporting zero latency', timeStamp => {
    expect(keyboardEventTiming({ timeStamp })).toMatchObject({ eventTimestampMs: timeStamp, eventAgeMs: null });
  });
});

describe('console diagnostics', () => {
  let diagnostics: ConsoleDiagnostics;

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    diagnostics = new ConsoleDiagnostics();
  });

  afterEach(() => {
    diagnostics.stop();
    vi.restoreAllMocks();
  });

  it('captures timestamped messages and forwards original arguments', () => {
    const original = console.log;
    diagnostics.start();
    diagnostics.start();
    const state = { keys: ['ArrowUp'] };
    console.log('input', state);
    console.warn('warning');
    console.error(new Error('failure'));
    expect(original).toHaveBeenCalledExactlyOnceWith('input', state);
    expect(diagnostics.text).toMatch(/\d{4}-\d{2}-\d{2}T.* LOG input {"keys":\["ArrowUp"\]}/);
    expect(diagnostics.text).toContain('WARN warning');
    expect(diagnostics.text).toContain('ERROR Error: failure');
  });

  it('bounds output and reports unserializable arguments without throwing', () => {
    diagnostics.start();
    const cyclic: { self?: object } = {};
    cyclic.self = cyclic;
    expect(() => console.log(cyclic)).not.toThrow();
    expect(diagnostics.text).toContain('Unable to serialize console argument');
    for (let i = 0; i < 301; i++) console.log(`entry-${i}`);
    expect(diagnostics.text.split('\n')).toHaveLength(300);
    expect(diagnostics.text).not.toContain('LOG entry-0\n');
    expect(diagnostics.text).toContain('LOG entry-300');
    diagnostics.clear();
    expect(diagnostics.text).toBe('');
  });

  it('freezes output, restores the console and resumes without losing history', () => {
    const original = console.log;
    diagnostics.start();
    console.log('before');
    diagnostics.stop();
    expect(console.log).toBe(original);
    console.log('not captured');
    expect(diagnostics.text).not.toContain('not captured');
    diagnostics.start();
    console.log('after');
    expect(diagnostics.text).toContain('before');
    expect(diagnostics.text).toContain('after');
  });
});
