import '@angular/compiler';
import { ChangeDetectorRef, NgZone } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app.component';
import { RADIO_CLIPS } from './sim/radio-clips';
import { Vector3 } from 'three';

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
      const debug = vi.spyOn(console, 'debug').mockImplementation(() => {});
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
        const verbose = app.diagnostics.filteredText(new Set(['verbose']));
        expect(verbose).toContain('VERBOSE [keydown]');
        expect(verbose).toContain('VERBOSE [keydown accepted]');
        expect(verbose).toContain('VERBOSE [keydown ignored] flight not running');
        expect(verbose).toContain('VERBOSE [keyboard outcome]');
        expect(verbose).toContain('VERBOSE [keyup received]');
        expect(verbose).toContain('VERBOSE [keyup]');
        expect(app.diagnostics.filteredText(new Set(['info']))).not.toContain('[keydown');
        app.blur(new Event('blur'));
        expect(app.diagnostics.text).toContain('[controls released] blur');
      } finally {
        app.diagnostics.stop();
        log.mockRestore();
        debug.mockRestore();
      }
    });

    it('summarizes repeats without flooding the console or changing held inputs', () => {
      vi.stubGlobal('HTMLElement', class {});
      vi.stubGlobal('document', { hidden: false, hasFocus: () => true, activeElement: null });
      const log = vi.spyOn(console, 'debug').mockImplementation(() => {});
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
      const log = vi.spyOn(console, 'debug').mockImplementation(() => {});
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
    const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
    const stop = vi.spyOn(app['radioVoice'], 'stop');
    const sound = vi.spyOn(app.sound, 'setPlaying');
    app.combat.bogeys.forEach(bogey => { bogey.health = 0; });
    app.combat.kills = 3;
    app.aircraft.phase = 'landed';

    expect(app['completeLanding']()).toBe(true);
    expect(app.welcomingBack).toBe(true);
    expect(app.running).toBe(false);
    expect(sound).toHaveBeenCalledWith(false, true);
    expect(speak).toHaveBeenCalledWith(RADIO_CLIPS.welcome.line, app.sound.volume);
    stop.mockClear();
    app['frame'](1000);
    app['frame'](1020);
    expect(stop).not.toHaveBeenCalled();
    expect(sound).toHaveBeenLastCalledWith(false, true);
    expect(app.best).toBe(3500);
    expect(localStorage.setItem).toHaveBeenCalledWith('machstrike-best', '3500');
    vi.advanceTimersByTime(4999);
    expect(app.welcomingBack).toBe(true);
    expect(app.menu).toBe(false);
    vi.advanceTimersByTime(1);
    expect(app.welcomingBack).toBe(false);
    expect(app.menu).toBe(true);
    expect(app.started).toBe(false);
    expect(stop).toHaveBeenCalled();
  });

  it.each(['muted', 'zero volume'] as const)('does not speak the welcome when effects are %s', setting => {
    const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
    if (setting === 'muted') app.sound.enabled = false;
    else app.sound.volume = 0;
    app.combat.bogeys.forEach(bogey => { bogey.health = 0; });
    app.aircraft.phase = 'landed';
    expect(app['completeLanding']()).toBe(true);
    expect(app.welcomingBack).toBe(true);
    expect(speak).not.toHaveBeenCalled();
  });

  it('keeps the welcome clip current across frames and stops it when the welcome closes', async () => {
    vi.stubGlobal('document', { baseURI: 'https://local.invalid/' });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
    const source = { onended: null, stop: vi.fn(), disconnect: vi.fn() };
    const play = vi.spyOn(app.sound, 'playRadio').mockImplementation(async (_audio, isCurrent) => {
      expect(isCurrent()).toBe(true);
      return source as unknown as AudioBufferSourceNode;
    });
    app.combat.bogeys.forEach(bogey => { bogey.health = 0; });
    app.aircraft.phase = 'landed';
    app['completeLanding']();
    app['frame'](1000);
    app['frame'](1020);
    for (let i = 0; i < 30 && !app['radioVoice']['source']; i++) await Promise.resolve();
    expect(play).toHaveBeenCalledOnce();
    expect(app['radioVoice']['source']).toBe(source);
    vi.advanceTimersByTime(5000);
    expect(source.stop).toHaveBeenCalledOnce();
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

  it('plays Coastal Intercept radio exchanges and keeps them out of other sorties', () => {
    vi.spyOn(app.music, 'activate').mockImplementation(() => {});
    vi.spyOn(app.sound, 'activate').mockImplementation(() => {});
    vi.spyOn(app['radioVoice'], 'prepare').mockImplementation(() => {});
    app.started = false;
    app.scenario = 'intercept';
    app['beginSortie'](null);
    const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
    const stop = vi.spyOn(app['radioVoice'], 'stop');

    app.combat.time = 1;
    app['updateCombatRadio']();
    expect(app.combat.message).toContain('COMMAND: Viper 1-1');
    expect(speak).toHaveBeenCalledWith(app.combat.message, app.sound.volume);
    app.togglePause();
    expect(stop).toHaveBeenCalled();
    app.togglePause();

    app.combat.time = 5;
    app['updateCombatRadio']();
    expect(app.combat.message).toContain('VIPER 1-1: Copy, Command');

    app.combat.time = 9;
    app['updateCombatRadio']();
    expect(app.combat.message).toContain('COMMAND: Radar confirms hostile tracks');

    app.combat.bogeys[0].health = 0;
    app.combat.kills = 1;
    app.combat.time = 13;
    app['updateCombatRadio']();
    expect(app.combat.message).toContain('VIPER 1-1: Splash one. 2 hostiles remaining.');

    app.toggleEffects();
    speak.mockClear();
    app.combat.time = 17;
    app['updateCombatRadio']();
    expect(speak).not.toHaveBeenCalled();

    app.scenario = 'training';
    app['beginSortie'](null);
    app.combat.time = 1;
    const trainingMessage = app.combat.message;
    app['updateCombatRadio']();
    expect(app.combat.message).toBe(trainingMessage);
  });

  it('interrupts chatter for wingman missile warnings, removes stale clear calls, and respects effects mute', () => {
    const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
    const stop = vi.spyOn(app['radioVoice'], 'stop');
    app.combat.time = 1;
    app['updateCombatRadio']();
    app.combat.incomingMissile(new Vector3(0, 1000, -1000), new Vector3(0, 0, 100), 42);
    app.combat.time = 2;
    app['updateCombatRadio']();
    const warning = 'WINGMAN: Missile inbound! Break and deploy flares!';
    expect(app.combat.message).toBe(warning);
    expect(stop).toHaveBeenCalledOnce();
    expect(speak).toHaveBeenLastCalledWith(warning, app.sound.volume);
    app['updateCombatRadio']();
    expect(stop).toHaveBeenCalledOnce();

    app.combat.projectiles[0].decoyed = true;
    app['updateCombatRadio']();
    expect(app['radioQueue']).toContain('WINGMAN: Missile no longer tracking you.');
    app.combat.incomingMissile(new Vector3(0, 1000, -1000), new Vector3(0, 0, 100), 42);
    app.sound.enabled = false;
    speak.mockClear();
    app['updateCombatRadio']();
    expect(app.combat.message).toBe(warning);
    expect(speak).not.toHaveBeenCalled();
    expect(app['radioQueue']).not.toContain('WINGMAN: Missile no longer tracking you.');

    app.combat.projectiles[1].decoyed = true;
    app.combat.time = 7;
    app['updateCombatRadio']();
    expect(app['radioQueue']).toContain('WINGMAN: Missile no longer tracking you.');
    app['radioQueue'].splice(0, app['radioQueue'].length - 1);
    app.combat.time = 11;
    app['updateCombatRadio']();
    expect(app.combat.message).toBe('WINGMAN: Missile no longer tracking you.');
  });

  it('does not emit wingman warnings in flight school', () => {
    app.activeScenario = 'training';
    const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
    app.combat.incomingMissile(new Vector3(0, 1000, -1000), new Vector3(0, 0, 100), 42);
    const message = app.combat.message;
    app['updateCombatRadio']();
    expect(app.combat.message).toBe(message);
    expect(speak).not.toHaveBeenCalled();
  });

  it.each(['intercept', 'furball', 'network', 'training'] as const)(
    'announces actual missile impacts once in %s', scenario => {
      app.activeScenario = scenario;
      const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
      const stop = vi.spyOn(app['radioVoice'], 'stop');
      vi.spyOn(app.aircraft, 'step').mockImplementation(() => {});
      app.combat.incomingMissile(app.aircraft.position.clone().add(new Vector3(25, 0, 0)), new Vector3(-720, 0, 0), 10, 'peer');
      app['frame'](1000);
      app['frame'](1020);
      expect(app.aircraft.health).toBeLessThan(100);
      expect(speak).toHaveBeenLastCalledWith(RADIO_CLIPS.hit.line, app.sound.volume);
      expect(app.combat.message).toBe(RADIO_CLIPS.hit.line);
      expect(stop).toHaveBeenCalled();
      const hits = () => speak.mock.calls.filter(call => call[0] === RADIO_CLIPS.hit.line).length;
      expect(hits()).toBe(1);
      app['frame'](1040);
      expect(hits()).toBe(1);
    },
  );

  it('does not announce decoyed missiles or damage to another aircraft', () => {
    const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
    vi.spyOn(app.aircraft, 'step').mockImplementation(() => {});
    app.combat.incomingMissile(app.aircraft.position.clone().add(new Vector3(25, 0, 0)), new Vector3(-720, 0, 0), 10);
    app.combat.projectiles[0].decoyed = true;
    app['frame'](1000);
    app['frame'](1020);
    expect(speak.mock.calls.some(call => call[0] === RADIO_CLIPS.hit.line)).toBe(false);
    expect(app.aircraft.health).toBe(100);
  });

  it.each([false, true])('preserves the hit call through a fatal impact; muted: %s', muted => {
    const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
    const stop = vi.spyOn(app['radioVoice'], 'stop');
    const sound = vi.spyOn(app.sound, 'setPlaying');
    vi.spyOn(app.aircraft, 'step').mockImplementation(() => {});
    app.sound.enabled = !muted;
    app.aircraft.health = 10;
    app.combat.incomingMissile(app.aircraft.position.clone().add(new Vector3(25, 0, 0)), new Vector3(-720, 0, 0), 20);
    app['frame'](1000);
    app['frame'](1020);
    expect(app.aircraft.phase).toBe('crashed');
    if (muted) {
      expect(speak.mock.calls.some(call => call[0] === RADIO_CLIPS.hit.line)).toBe(false);
      return;
    }
    expect(speak).toHaveBeenCalledWith(RADIO_CLIPS.hit.line, app.sound.volume);
    expect(sound).toHaveBeenLastCalledWith(false, true);
    stop.mockClear();
    app['frame'](1040);
    expect(stop).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5000);
    expect(stop).toHaveBeenCalledOnce();
    app['frame'](1060);
    expect(sound).toHaveBeenLastCalledWith(false, false);
  });

  it('keeps the fatal hit recording current after the aircraft crashes', async () => {
    vi.stubGlobal('document', { baseURI: 'https://local.invalid/' });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
    vi.spyOn(app.aircraft, 'step').mockImplementation(() => {});
    const source = { onended: null, stop: vi.fn(), disconnect: vi.fn() };
    const play = vi.spyOn(app.sound, 'playRadio').mockImplementation(async (_audio, isCurrent) => {
      expect(isCurrent()).toBe(true);
      return source as unknown as AudioBufferSourceNode;
    });
    app.aircraft.health = 10;
    app.combat.incomingMissile(app.aircraft.position.clone().add(new Vector3(25, 0, 0)), new Vector3(-720, 0, 0), 20);
    app['frame'](1000);
    app['frame'](1020);
    app['frame'](1040);
    for (let i = 0; i < 30 && !app['radioVoice']['source']; i++) await Promise.resolve();
    expect(play).toHaveBeenCalledOnce();
    expect(app['radioVoice']['source']).toBe(source);
    app.openMenu();
    expect(source.stop).toHaveBeenCalledOnce();
    expect(app['crashRadioTimer']).toBeNull();
  });

  it('does not replay hits that happened while a network campaign was paused', () => {
    app.activeScenario = 'network';
    app.network.session = { id: 'hit-session', host: 'local', mode: 'cooperative', bogeys: 3, players: ['local'] };
    app.paused = true;
    vi.spyOn(app.aircraft, 'step').mockImplementation(() => {});
    const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
    app.combat.incomingMissile(app.aircraft.position.clone().add(new Vector3(25, 0, 0)), new Vector3(-720, 0, 0), 10);
    app['frame'](1000);
    app['frame'](1020);
    expect(app.aircraft.health).toBeLessThan(100);
    app.paused = false;
    app['frame'](1040);
    expect(speak.mock.calls.some(call => call[0] === RADIO_CLIPS.hit.line)).toBe(false);
  });

  it.each([
    ['furball', false, 5],
    ['network', false, 6],
    ['network', true, 10],
    ['network', true, 0],
  ] as const)('plays appropriate local combat radio in %s (competitive: %s, bogeys: %i)', (scenario, competitive, bogeys) => {
    vi.spyOn(app.music, 'activate').mockImplementation(() => {});
    vi.spyOn(app.sound, 'activate').mockImplementation(() => {});
    const prepare = vi.spyOn(app['radioVoice'], 'prepare').mockImplementation(() => {});
    const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
    app.scenario = scenario;
    const session = scenario === 'network'
      ? { id: 'radio-session', host: 'local', mode: competitive ? 'competitive' as const : 'cooperative' as const, bogeys, players: ['local', 'peer'] }
      : null;
    app['beginSortie'](session);
    expect(prepare).toHaveBeenCalledOnce();
    app.combat.time = scenario === 'network' ? 9 : 1;
    app['updateCombatRadio']();
    expect(speak).toHaveBeenLastCalledWith(RADIO_CLIPS.patrol.line, app.sound.volume);
    app.combat.time += 4;
    app['updateCombatRadio']();
    expect(speak).toHaveBeenLastCalledWith(RADIO_CLIPS.ready.line, app.sound.volume);
    app.combat.time += 4;
    app.combat.kills++;
    app['updateCombatRadio']();
    expect(speak).toHaveBeenLastCalledWith(RADIO_CLIPS.splash.line, app.sound.volume);
    app.combat.time += 4;
    app['updateCombatRadio']();
    expect(speak).toHaveBeenLastCalledWith(RADIO_CLIPS.confirmed.line, app.sound.volume);
    const stop = vi.spyOn(app['radioVoice'], 'stop');
    app.combat.incomingMissile(new Vector3(0, 1000, -1000), new Vector3(0, 0, 100), 42);
    app.combat.time += 1;
    app['updateCombatRadio']();
    expect(stop).toHaveBeenCalledOnce();
    expect(speak).toHaveBeenLastCalledWith(RADIO_CLIPS.missile.line, app.sound.volume);
    app.combat.projectiles[0].decoyed = true;
    app.combat.time += 5;
    app['updateCombatRadio']();
    expect(speak).toHaveBeenLastCalledWith(RADIO_CLIPS.clear.line, app.sound.volume);
    if (competitive) app.combat.victory = true;
    else app.combat.bogeys.forEach(bogey => { bogey.health = 0; });
    app.combat.time += 4;
    app['updateCombatRadio']();
    expect(speak).toHaveBeenLastCalledWith(competitive ? RADIO_CLIPS.victory.line : RADIO_CLIPS.secure.line, app.sound.volume);
    app.combat.time += 4;
    app['updateCombatRadio']();
    expect(speak).toHaveBeenLastCalledWith(RADIO_CLIPS.return.line, app.sound.volume);
    const calls = speak.mock.calls.length;
    app.combat.time += 5;
    app['updateCombatRadio']();
    expect(speak).toHaveBeenCalledTimes(calls);
  });

  it('does not announce a network kill without local credit and waits until flight resumes', () => {
    app.activeScenario = 'network';
    app.combat.reset('network', app.aircraft, {
      bogeys: 6, origin: new Vector3(), network: { authority: false, competitive: false },
    });
    const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
    app.combat.time = 9;
    app['updateCombatRadio']();
    app.combat.syncBogey(1, new Vector3(), new Vector3(0, 0, 1), 0);
    app.combat.time = 13;
    app['updateCombatRadio']();
    expect(speak).toHaveBeenLastCalledWith(RADIO_CLIPS.ready.line, app.sound.volume);
    app.paused = true;
    app.combat.creditKill(false);
    app.combat.time = 17;
    app['updateCombatRadio']();
    expect(speak).toHaveBeenCalledTimes(2);
    app.paused = false;
    app['updateCombatRadio']();
    expect(speak).toHaveBeenLastCalledWith(RADIO_CLIPS.splash.line, app.sound.volume);
  });

  it.each(['furball', 'network'] as const)('respects muted effects and restarts the script on a new %s sortie', scenario => {
    vi.spyOn(app.music, 'activate').mockImplementation(() => {});
    vi.spyOn(app.sound, 'activate').mockImplementation(() => {});
    vi.spyOn(app['radioVoice'], 'prepare').mockImplementation(() => {});
    const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
    app.scenario = scenario;
    const session = scenario === 'network'
      ? { id: 'radio-session', host: 'local', mode: 'cooperative' as const, bogeys: 3, players: ['local'] }
      : null;
    app.sound.enabled = false;
    app['beginSortie'](session);
    app.combat.time = 9;
    app['updateCombatRadio']();
    expect(app.combat.message).toBe(RADIO_CLIPS.patrol.line);
    expect(speak).not.toHaveBeenCalled();
    app.sound.enabled = true;
    app['beginSortie'](session);
    app.combat.time = 9;
    app['updateCombatRadio']();
    expect(speak).toHaveBeenLastCalledWith(RADIO_CLIPS.patrol.line, app.sound.volume);
  });

  it('does not play a delayed network introduction after an early victory', () => {
    app.activeScenario = 'network';
    app.combat.reset('network', app.aircraft, {
      bogeys: 0, origin: new Vector3(), network: { authority: true, competitive: true },
    });
    const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
    app.combat.victory = true;
    app.combat.time = 1;
    app['updateCombatRadio']();
    app.combat.time = 15;
    app['updateCombatRadio']();
    app.combat.time = 20;
    app['updateCombatRadio']();
    expect(speak.mock.calls.map(call => call[0])).toEqual([RADIO_CLIPS.victory.line, RADIO_CLIPS.return.line]);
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
    vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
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
    const speak = vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
    app.activeScenario = 'training';
    app['instructor']['step'] = 12;
    app.aircraft.phase = 'landed';
    expect(app['completeLanding']()).toBe(true);
    expect(app.welcomingBack).toBe(true);
    expect(speak).toHaveBeenCalledWith(RADIO_CLIPS.welcome.line, app.sound.volume);
  });

  it('leaves a completed network campaign and cancels the timer on destruction', () => {
    vi.spyOn(app['radioVoice'], 'speak').mockImplementation(() => {});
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
