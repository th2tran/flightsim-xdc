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
