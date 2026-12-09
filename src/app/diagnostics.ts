export function keyboardEventTiming(event: Pick<KeyboardEvent, 'timeStamp'> & Partial<Pick<KeyboardEvent, 'repeat'>>): object {
  const handledAtMs = performance.now();
  const eventTimestampMs = event.timeStamp;
  // Older embedded hosts may use Unix milliseconds instead of the performance clock.
  const timestampClock = eventTimestampMs > 1e12 ? 'unix' : 'performance';
  const createdAtMs = timestampClock === 'unix' ? eventTimestampMs - performance.timeOrigin : eventTimestampMs;
  const age = handledAtMs - createdAtMs;
  return {
    eventTimestampMs,
    handledAtMs,
    timestampClock,
    eventAgeMs: !event.repeat && Number.isFinite(age) && eventTimestampMs > 0 && age >= 0 ? age : null,
    ...(event.repeat ? { repeatTimestampAgeMs: Number.isFinite(age) && eventTimestampMs > 0 && age >= 0 ? age : null } : {}),
  };
}

export class ConsoleDiagnostics {
  text = '';
  active = false;
  private lines: string[] = [];
  private restore: (() => void) | null = null;

  start(): void {
    if (this.active) return;
    this.active = true;
    const originals = { log: console.log, warn: console.warn, error: console.error };
    const wrappers = {
      log: (...args: unknown[]) => { originals.log.apply(console, args); this.append('LOG', args); },
      warn: (...args: unknown[]) => { originals.warn.apply(console, args); this.append('WARN', args); },
      error: (...args: unknown[]) => { originals.error.apply(console, args); this.append('ERROR', args); },
    };
    Object.assign(console, wrappers);
    this.restore = () => {
      for (const level of ['log', 'warn', 'error'] as const) {
        if (console[level] === wrappers[level]) console[level] = originals[level];
      }
    };
  }

  private append(level: string, args: unknown[]): void {
    const message = args.map(value => {
      if (typeof value === 'string') return value;
      if (value instanceof Error) return value.stack ?? value.message;
      try { return JSON.stringify(value) ?? String(value); }
      catch (error: unknown) { return `[Unable to serialize console argument: ${String(error)}]`; }
    }).join(' ').slice(0, 4000);
    this.lines.push(`${new Date().toISOString()} ${level} ${message}`);
    if (this.lines.length > 300) this.lines.shift();
    this.text = this.lines.join('\n');
  }

  clear(): void { this.lines = []; this.text = ''; }

  stop(): void {
    this.restore?.();
    this.restore = null;
    this.active = false;
  }
}
