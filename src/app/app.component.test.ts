import '@angular/compiler';
import { ChangeDetectorRef, NgZone } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app.component';

describe('completed sortie landing', () => {
  let app: AppComponent;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    vi.stubGlobal('localStorage', { setItem: vi.fn() });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    app = new AppComponent({} as NgZone, { detectChanges: vi.fn() } as unknown as ChangeDetectorRef);
    app.started = true;
    app.menu = false;
    app.combat.reset('intercept', app.aircraft);
  });

  describe('keyboard direction recovery', () => {
    function key(code: string, repeat = false): KeyboardEvent {
      return {
        code, repeat, target: null, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent;
    }

    beforeEach(() => {
      vi.stubGlobal('HTMLInputElement', class {});
      vi.stubGlobal('HTMLTextAreaElement', class {});
    });

    it.each([
      ['ArrowUp', 'ArrowDown', 'stickKnobY', 1],
      ['ArrowDown', 'ArrowUp', 'stickKnobY', -1],
      ['ArrowLeft', 'ArrowRight', 'stickKnobX', 1],
      ['ArrowRight', 'ArrowLeft', 'stickKnobX', -1],
      ['KeyW', 'ArrowDown', 'stickKnobY', 1],
      ['ArrowDown', 'KeyW', 'stickKnobY', -1],
      ['KeyA', 'KeyD', 'stickKnobX', 1],
      ['KeyD', 'ArrowLeft', 'stickKnobX', -1],
    ] as const)('recovers from a dropped %s release with %s', (previous, next, axis, expected) => {
      app.keyDown(key(previous));
      app.keyDown(key(next));
      expect(app[axis]).toBe(expected);
      app.keyDown(key(previous, true));
      expect(app[axis]).toBe(expected);
      app.keyUp(key(next));
      app.keyDown(key(previous, true));
      expect(app[axis]).toBe(0);
      app.keyUp(key(previous));
      app.keyDown(key(previous));
      expect(app[axis]).toBe(-expected);
    });

    it('clears both opposite aliases without changing the other axis', () => {
      app.keyDown(key('ArrowUp'));
      app.keyDown(key('KeyW'));
      app.keyDown(key('ArrowRight'));
      app.keyDown(key('KeyS'));
      expect(app.stickKnobY).toBe(1);
      expect(app.stickKnobX).toBe(1);
      app.keyUp(key('ArrowUp'));
      app.keyUp(key('KeyW'));
      expect(app.stickKnobY).toBe(1);
      app.keyUp(key('KeyS'));
      expect(app.stickKnobY).toBe(0);
    });

    it('allows arbitrarily long holds and same-direction aliases', () => {
      app.keyDown(key('ArrowUp'));
      for (let i = 0; i < 1000; i++) app.keyDown(key('ArrowUp', true));
      app.keyDown(key('KeyW'));
      app.keyUp(key('ArrowUp'));
      expect(app.stickKnobY).toBe(-1);
      app.keyUp(key('KeyW'));
      expect(app.stickKnobY).toBe(0);
    });

    it('softens keyboard steering without reducing touch or throttle authority', () => {
      const pitch = vi.spyOn(app.flyByWire, 'command');
      app.keyDown(key('ArrowDown'));
      app.keyDown(key('KeyS'));
      app.keyDown(key('ArrowRight'));
      app.keyDown(key('KeyD'));
      app.keyDown(key('KeyE'));
      app['updateControls'](1 / 120);
      expect(pitch).toHaveBeenLastCalledWith(app.aircraft, 0.5);
      expect(app.aircraft.controls.roll).toBe(0.5);
      expect(app.aircraft.controls.yaw).toBe(0.25);
      app.blur();
      app.stickX = app.stickY = 1;
      app['rudder'] = 1;
      app.keyDown({ ...key('ShiftLeft'), shiftKey: true });
      const throttle = app.aircraft.controls.throttle;
      app['updateControls'](1 / 120);
      expect(pitch).toHaveBeenLastCalledWith(app.aircraft, 1);
      expect(app.aircraft.controls.roll).toBe(1);
      expect(app.aircraft.controls.yaw).toBe(1);
      expect(app.aircraft.controls.throttle - throttle).toBeCloseTo(0.30 / 120);
    });

    it('recovers rudder without reviving an overridden repeated key', () => {
      app.keyDown(key('KeyQ'));
      app.keyDown(key('KeyE'));
      app.keyDown(key('KeyQ', true));
      expect(app['keys'].has('KeyQ')).toBe(false);
      expect(app['keys'].has('KeyE')).toBe(true);
      app.keyUp(key('KeyE'));
      expect(app['keys'].has('KeyQ')).toBe(false);
    });

    it('clears controls on pause and blur and requires fresh directional presses afterwards', () => {
      app.keyDown(key('ArrowUp'));
      app.keyDown(key('ArrowLeft'));
      app.togglePause();
      app.togglePause();
      app.keyDown(key('ArrowUp', true));
      expect(app.stickKnobY).toBe(0);
      expect(app.stickKnobX).toBe(0);
      app.keyDown(key('ArrowUp'));
      expect(app.stickKnobY).toBe(-1);
      app.blur();
      expect(app.stickKnobY).toBe(0);
    });

    it('does not intercept modifiers, paused controls or focused inputs', () => {
      app.keyDown({ ...key('ArrowUp'), altKey: true });
      expect(app.stickKnobY).toBe(0);
      app.paused = true;
      app.keyDown(key('ArrowUp'));
      expect(app.stickKnobY).toBe(0);
      app.paused = false;
      app.keyDown({ ...key('ArrowUp'), target: new HTMLInputElement() });
      expect(app.stickKnobY).toBe(0);
    });

    it('allows copying diagnostic text without flight shortcuts', () => {
      const event = { ...key('KeyP'), target: new HTMLTextAreaElement() };
      app.keyDown(event);
      expect(app.paused).toBe(false);
      expect(event.preventDefault).not.toHaveBeenCalled();
    });

    it('records accepted keys, rejection reasons and reset events', () => {
      vi.stubGlobal('HTMLElement', class {});
      vi.stubGlobal('document', { hidden: false, hasFocus: () => true, activeElement: null });
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      app.diagnostics.start();
      try {
        app.keyDown(key('ArrowLeft'));
        expect(app.diagnostics.text).toContain('[keydown accepted]');
        expect(app.diagnostics.text).toContain('"rollInput":0');
        app.paused = true;
        app.keyDown(key('ArrowUp'));
        expect(app.diagnostics.text).toContain('[keydown ignored] flight not running');
        app.keyUp(key('ArrowLeft'));
        expect(app.diagnostics.text).toContain('[keyup]');
        app.blur(new Event('blur'));
        expect(app.diagnostics.text).toContain('[controls released] blur');
      } finally {
        app.diagnostics.stop();
        log.mockRestore();
      }
    });

    it('summarizes repeats without flooding the console or changing held inputs', () => {
      vi.stubGlobal('HTMLElement', class {});
      vi.stubGlobal('document', { hidden: false, hasFocus: () => true, activeElement: null });
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      app.diagnostics.start();
      try {
        app.keyDown(key('ArrowDown'));
        log.mockClear();
        for (let i = 0; i < 100; i++) app.keyDown({ ...key('ArrowDown', true), timeStamp: 50129 });
        expect(log).not.toHaveBeenCalled();
        expect(app['repeatedKeys'].ArrowDown).toMatchObject({
          count: 100, firstTimestampMs: 50129, lastTimestampMs: 50129,
          outcomes: { accepted: 100 }, lastEvent: { code: 'ArrowDown', outcome: 'accepted' },
        });
        expect(app.stickKnobY).toBe(1);
        app.keyUp(key('ArrowDown'));
        expect(app.stickKnobY).toBe(0);
        expect(log).toHaveBeenCalledWith('[keyup received]', expect.objectContaining({ eventAgeMs: null }), expect.any(Object));
      } finally {
        app.diagnostics.stop();
        log.mockRestore();
      }
    });

    it('records rejected opposite-direction repeats without flooding or changing input behavior', () => {
      vi.stubGlobal('HTMLElement', class {});
      vi.stubGlobal('document', { hidden: false, hasFocus: () => true, activeElement: null });
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      app.diagnostics.start();
      try {
        app.keyDown(key('ArrowLeft'));
        log.mockClear();
        for (let i = 0; i < 100; i++) app.keyDown(key('ArrowRight', true));
        expect(log).not.toHaveBeenCalled();
        expect(app['repeatedKeys'].ArrowRight).toMatchObject({
          count: 100, outcomes: { 'repeat without held key': 100 },
          lastEvent: { code: 'ArrowRight', keys: ['ArrowLeft'], outcome: 'repeat without held key' },
        });
        app.keyDown(key('ArrowRight'));
        expect(app['lastKeyboardEvent']).toMatchObject({ code: 'ArrowRight', outcome: 'accepted', keys: ['ArrowRight'] });
        app['updateControls'](1 / 120);
        expect(app.aircraft.controls.roll).toBeGreaterThan(0);
        app.keyUp(key('ArrowRight'));
        expect(app['lastKeyboardEvent']).toMatchObject({ code: 'ArrowRight', outcome: 'keyup', keys: [] });
        app.keyDown({ ...key('ArrowLeft', true), target: new HTMLTextAreaElement() });
        expect(app['repeatedKeys'].ArrowLeft.outcomes).toEqual({ 'input focused': 1 });
      } finally {
        app.diagnostics.stop();
      }
    });
  });

  afterEach(() => {
    app.ngOnDestroy();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows a welcome for five seconds, saves the landing score and returns to mission select', () => {
    app.combat.bogeys.forEach(bogey => { bogey.health = 0; });
    app.combat.kills = 3;
    app.aircraft.phase = 'landed';

    expect(app['completeLanding']()).toBe(true);
    expect(app.welcomingBack).toBe(true);
    expect(app.running).toBe(false);
    expect(app.best).toBe(3500);
    expect(localStorage.setItem).toHaveBeenCalledWith('machstrike-best', '3500');
    vi.advanceTimersByTime(4999);
    expect(app.welcomingBack).toBe(true);
    expect(app.menu).toBe(false);
    vi.advanceTimersByTime(1);
    expect(app.welcomingBack).toBe(false);
    expect(app.menu).toBe(true);
    expect(app.started).toBe(false);
  });

  it('does not end an incomplete sortie, an airborne mission, or an intermediate training landing', () => {
    app.aircraft.phase = 'landed';
    expect(app['completeLanding']()).toBe(false);
    app.combat.bogeys.forEach(bogey => { bogey.health = 0; });
    app.aircraft.phase = 'airborne';
    expect(app['completeLanding']()).toBe(false);
    app.activeScenario = 'training';
    app.aircraft.phase = 'landed';
    expect(app['completeLanding']()).toBe(false);
    expect(app.welcomingBack).toBe(false);
    expect(app.started).toBe(true);
  });

  it('profiles frame stages and skips only drawing during a rendering comparison', () => {
    const draw = vi.fn(() => []);
    const projectVelocity = vi.fn(() => ({ x: 50, y: 50, visible: true }));
    app.graphics = { draw, projectVelocity, dispose: vi.fn() } as unknown as AppComponent['graphics'];
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now += 5);
    app.diagnostics.start();
    try {
      app['frame'](1000);
      expect(draw).toHaveBeenCalledTimes(1);
      expect(app['frameCostSnapshot']()).toMatchObject({
        renderingEnabled: true, averageSimulationMs: 5, averageRenderMs: 5, averageUiMs: 5, averageTotalMs: 15,
      });
      app.toggleDiagnosticRendering();
      expect(app.targets).toEqual([]);
      expect(app.flightPath.visible).toBe(false);
      app['keys'].add('Space');
      const rounds = app.combat.rounds;
      app['frame'](1100);
      expect(draw).toHaveBeenCalledTimes(1);
      expect(app.combat.rounds).toBeLessThan(rounds);
      expect(app['frameCostSnapshot']()).toMatchObject({ renderingEnabled: false, maxIntervalMs: 100 });
      app.toggleDiagnosticRendering();
      app['frame'](1200);
      expect(draw).toHaveBeenCalledTimes(2);
    } finally {
      app.diagnostics.stop();
      vi.restoreAllMocks();
      log.mockRestore();
    }
  });
  it('detects touchdown in the simulation loop before advancing another physics step', () => {
    app.combat.bogeys.forEach(bogey => { bogey.health = 0; });
    const step = vi.spyOn(app.aircraft, 'step').mockImplementation(() => { app.aircraft.phase = 'landed'; });
    app['frame'](1000);
    app['frame'](1020);
    expect(step).toHaveBeenCalledTimes(1);
    expect(app.welcomingBack).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(app.menu).toBe(true);
  });

  it('ends a graduated training sortie on landing', () => {
    app.activeScenario = 'training';
    app['instructor']['step'] = 12;
    app.aircraft.phase = 'landed';
    expect(app['completeLanding']()).toBe(true);
    expect(app.welcomingBack).toBe(true);
  });

  it('leaves a completed network campaign and cancels the timer on destruction', () => {
    app.activeScenario = 'network';
    app.network.session = { id: 'session', host: 'local', mode: 'cooperative', bogeys: 1, players: ['local'] };
    app.combat.reset('network', app.aircraft, {
      bogeys: 1, origin: app.aircraft.position, network: { authority: true, competitive: false },
    });
    app.combat.bogeys[0].health = 0;
    app.aircraft.phase = 'landed';
    expect(app['completeLanding']()).toBe(true);
    expect(app.network.session).toBeNull();
    app.ngOnDestroy();
    vi.advanceTimersByTime(5000);
    expect(app.menu).toBe(false);
  });
});
