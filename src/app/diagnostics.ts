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

export const DIAGNOSTIC_LEVELS = ['info', 'verbose', 'warning', 'error'] as const;
export type DiagnosticLevel = typeof DIAGNOSTIC_LEVELS[number];

export class ConsoleDiagnostics {
  text = '';
  active = false;
  private lines: { level: DiagnosticLevel; text: string }[] = [];
  private restore: (() => void) | null = null;

  start(): void {
    if (this.active) return;
    this.active = true;
    const originals = { log: console.log, info: console.info, debug: console.debug, warn: console.warn, error: console.error };
    const wrappers = {
      log: (...args: unknown[]) => { originals.log.apply(console, args); this.append(this.messageLevel(args), args); },
      info: (...args: unknown[]) => { originals.info.apply(console, args); this.append(this.messageLevel(args), args); },
      debug: (...args: unknown[]) => { originals.debug.apply(console, args); this.append('verbose', args); },
      warn: (...args: unknown[]) => { originals.warn.apply(console, args); this.append('warning', args); },
      error: (...args: unknown[]) => { originals.error.apply(console, args); this.append('error', args); },
    };
    Object.assign(console, wrappers);
    this.restore = () => {
      for (const level of ['log', 'info', 'debug', 'warn', 'error'] as const) {
        if (console[level] === wrappers[level]) console[level] = originals[level];
      }
    };
  }

  private messageLevel(args: unknown[]): DiagnosticLevel {
    return typeof args[0] === 'string' && /^(?:send[ _-]+realtime\b|\[send[ _-]+realtime\])/i.test(args[0]) ? 'verbose' : 'info';
  }

  private append(level: DiagnosticLevel, args: unknown[]): void {
    const message = args.map(value => {
      if (typeof value === 'string') return value;
      if (value instanceof Error) return value.stack ?? value.message;
      try { return JSON.stringify(value) ?? String(value); }
      catch (error: unknown) { return `[Unable to serialize console argument: ${String(error)}]`; }
    }).join(' ').slice(0, 4000);
    this.lines.push({ level, text: `${new Date().toISOString()} ${level.toUpperCase()} ${message}` });
    if (this.lines.length > 300) this.lines.shift();
    this.text = this.lines.map(line => line.text).join('\n');
  }

  filteredText(levels: ReadonlySet<DiagnosticLevel>): string {
    if (levels.size === DIAGNOSTIC_LEVELS.length) return this.text;
    return this.lines.filter(line => levels.has(line.level)).map(line => line.text).join('\n');
  }

  clear(): void { this.lines = []; this.text = ''; }

  stop(): void {
    this.restore?.();
    this.restore = null;
    this.active = false;
  }
}
