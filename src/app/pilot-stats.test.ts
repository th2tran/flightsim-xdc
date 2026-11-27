import '@angular/compiler';
import { ChangeDetectorRef, NgZone } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { AppComponent } from './app.component';
import { STEP } from './sim/flight';

describe('pilot career statistics', () => {
  let app: AppComponent;
  let storage: Map<string, string>;

  beforeEach(() => {
    storage = new Map();
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) => storage.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => storage.set(key, value)),
    });
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    app = new AppComponent({} as NgZone, { detectChanges: vi.fn() } as unknown as ChangeDetectorRef);
    app.started = true;
    app.menu = false;
    app.combat.reset('intercept', app.aircraft);
  });

  afterEach(() => {
    app.ngOnDestroy();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('records each event once, persists it immediately, and continues restored totals across sorties', () => {
    app.activeScenario = 'training';
    app['instructor']['step'] = 5;
    app.combat.kills = 2;
    app['recordPilotStats']();
    app['instructor']['step'] = 12;
    app['recordPilotStats']();
    app['recordPilotStats']();
    expect(app.pilotStats).toEqual({ lessons: 12, graduations: 1, missions: 0, kills: 2, shotDown: 0 });

    const restored = new AppComponent({} as NgZone, { detectChanges: vi.fn() } as unknown as ChangeDetectorRef);
    restored['restorePilotStats']();
    restored.started = true;
    restored.activeScenario = 'intercept';
    restored.combat.reset('intercept', restored.aircraft);
    restored.combat.bogeys.forEach(bogey => { bogey.health = 0; });
    restored.combat.kills = 3;
    restored['recordPilotStats']();
    restored['recordPilotStats']();
    restored.combat.applyPlayerDamage(restored.aircraft, 100, 'rival');
    restored['recordPilotStats']();
    restored['recordPilotStats']();
    expect(restored.pilotStats).toEqual({ lessons: 12, graduations: 1, missions: 1, kills: 5, shotDown: 1 });
    expect(JSON.parse(storage.get('machstrike-pilot-stats')!)).toEqual(restored.pilotStats);
    restored.ngOnDestroy();
  });

  it('does not count accidental crashes or a mission completed after the player was lost', () => {
    app.aircraft.crash('Ground impact');
    app.combat.bogeys.forEach(bogey => { bogey.health = 0; });
    app['recordPilotStats']();
    expect(app.pilotStats).toEqual({ lessons: 0, graduations: 0, missions: 0, kills: 0, shotDown: 0 });
  });

  it('counts new events after starting another sortie', () => {
    app.combat.kills = 2;
    app['recordPilotStats']();
    vi.spyOn(app.music, 'activate').mockImplementation(() => {});
    vi.spyOn(app.sound, 'activate').mockImplementation(() => {});
    app.scenario = 'training';
    app['beginSortie'](null);
    app['instructor']['step'] = 1;
    app.combat.kills = 1;
    app['recordPilotStats']();
    expect(app.pilotStats).toEqual({ lessons: 1, graduations: 0, missions: 0, kills: 3, shotDown: 0 });
  });

  it('counts a missile shoot-down and resets the combat marker for a new sortie', () => {
    app.aircraft.health = 10;
    app.combat.projectiles.push({
      id: 1000, kind: 'hostile', position: app.aircraft.position.clone().add(new Vector3(25, 0, 0)),
      velocity: new Vector3(-720, 0, 0), life: 2, target: 0, decoyed: false,
    });
    app.combat.step(STEP, app.aircraft);
    app['recordPilotStats']();
    expect(app.pilotStats.shotDown).toBe(1);
    app.combat.reset('intercept', app.aircraft);
    expect(app.combat.shotDown).toBe(false);
  });

  it('records network updates received after the simulation step', () => {
    app.activeScenario = 'network';
    app.combat.reset('network', app.aircraft, {
      bogeys: 1, origin: app.aircraft.position, network: { authority: false, competitive: false },
    });
    vi.spyOn(app.network, 'tick').mockImplementation(() => {
      app.combat.bogeys[0].health = 0;
      app.combat.creditKill(true);
    });
    app['frame'](1000);
    expect(app.pilotStats.missions).toBe(1);
    expect(app.pilotStats.kills).toBe(1);
  });

  it('preserves invalid saved data and reports storage failures', () => {
    storage.set('machstrike-pilot-stats', '{"lessons":-1}');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    app['restorePilotStats']();
    app.combat.kills = 1;
    app['recordPilotStats']();
    expect(storage.get('machstrike-pilot-stats')).toBe('{"lessons":-1}');
    expect(app.pilotStatsError).toContain('could not be restored');
  });

  it('reports a failed save and retries on a later event', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(localStorage.setItem).mockImplementationOnce(() => { throw new Error('unavailable'); });
    app.combat.kills = 1;
    app['recordPilotStats']();
    expect(app.pilotStatsError).toContain('could not be saved');
    app.combat.kills = 2;
    app['recordPilotStats']();
    expect(app.pilotStatsError).toBe('');
    expect(JSON.parse(storage.get('machstrike-pilot-stats')!).kills).toBe(2);
  });

  it('clears saved totals and best without resurrecting legacy or current sortie progress', () => {
    storage.set('afterburner-best', '9000');
    app.activeScenario = 'training';
    app['instructor']['step'] = 5;
    app.combat.kills = 2;
    app['recordPilotStats']();
    app.best = 9000;
    app.confirmClearPilotRecord = true;
    app.clearPilotRecord();
    expect(app.confirmClearPilotRecord).toBe(false);
    expect(app.pilotStats).toEqual({ lessons: 0, graduations: 0, missions: 0, kills: 0, shotDown: 0 });
    expect(storage.get('machstrike-best')).toBe('0');
    expect(JSON.parse(storage.get('machstrike-pilot-stats')!)).toEqual(app.pilotStats);
    app['recordPilotStats']();
    app.aircraft.phase = 'landed';
    app['persistResult']();
    expect(app.best).toBe(500);
    app['instructor']['step'] = 6;
    app.combat.kills = 3;
    app['recordPilotStats']();
    app['persistResult']();
    expect(app.pilotStats.lessons).toBe(1);
    expect(app.pilotStats.kills).toBe(1);
    expect(app.best).toBe(1500);

    const restored = new AppComponent({} as NgZone, { detectChanges: vi.fn() } as unknown as ChangeDetectorRef);
    restored['restorePilotStats']();
    expect(restored.pilotStats).toEqual(app.pilotStats);
    expect(Number(localStorage.getItem('machstrike-best') ?? localStorage.getItem('afterburner-best'))).toBe(1500);
    restored.ngOnDestroy();
  });

  it('can clear invalid saved statistics and resume saving', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    storage.set('machstrike-pilot-stats', 'invalid');
    app['restorePilotStats']();
    app.clearPilotRecord();
    app.combat.kills = 1;
    app['recordPilotStats']();
    expect(app.pilotStatsError).toBe('');
    expect(JSON.parse(storage.get('machstrike-pilot-stats')!).kills).toBe(1);
  });

  it('reports a partial clear and allows retry when storage fails', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    app.best = 3000;
    app.pilotStats.kills = 3;
    app.confirmClearPilotRecord = true;
    vi.mocked(localStorage.setItem).mockImplementationOnce((key, value) => { storage.set(key, value); })
      .mockImplementationOnce(() => { throw new Error('unavailable'); });
    app.clearPilotRecord();
    expect(app.best).toBe(0);
    expect(app.pilotStats.kills).toBe(3);
    expect(app.confirmClearPilotRecord).toBe(true);
    expect(app.pilotStatsError).toContain('could not be fully cleared');
    app.clearPilotRecord();
    expect(app.pilotStats.kills).toBe(0);
    expect(app.pilotStatsError).toBe('');
  });
});
