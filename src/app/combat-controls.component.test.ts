// @vitest-environment jsdom
import '@angular/compiler';
import { ChangeDetectorRef, NgZone, ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app.component';
import { CombatControlsComponent } from './combat-controls.component';

describe('combat controls component', () => {
  let fixture: ComponentFixture<CombatControlsComponent>;
  let app: AppComponent;

  beforeAll(async () => {
    await resolveComponentResources(async url => readFileSync(new URL(url, import.meta.url), 'utf8'));
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(async () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false }) });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    await TestBed.configureTestingModule({ imports: [CombatControlsComponent] }).compileComponents();
    app = new AppComponent({} as NgZone, { detectChanges: vi.fn() } as unknown as ChangeDetectorRef);
    fixture = TestBed.createComponent(CombatControlsComponent);
    fixture.componentRef.setInput('deck', app);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture?.destroy();
    app?.ngOnDestroy();
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete (window as Partial<Window>).matchMedia;
  });

  afterAll(() => TestBed.resetTestEnvironment());

  function refresh(): void {
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  }

  it('reflects airframe health, danger threshold, phase and kill count', () => {
    const root: HTMLElement = fixture.nativeElement;
    expect(fixture.componentInstance.deck).toBe(app);
    app.aircraft.health = 40;
    app.combat.kills = 3;
    refresh();
    const health = root.querySelector<HTMLElement>('.airframe-status strong')!;
    expect(health.textContent).toBe('40%');
    expect(health.classList.contains('danger-text')).toBe(false);
    expect(root.querySelector<HTMLElement>('.health-segments span')!.style.height).toBe('40%');
    expect(root.querySelector('.phase-tag')?.textContent).toBe('airborne');
    expect(root.querySelector('.kill-counter strong')?.textContent).toBe('03');
    app.aircraft.health = 39.4;
    app.aircraft.phase = 'landed';
    app.combat.kills = 12;
    refresh();
    expect(health.textContent).toBe('39%');
    expect(health.classList.contains('danger-text')).toBe(true);
    expect(root.querySelector<HTMLElement>('.health-segments span')!.style.height).toBe('39.4%');
    expect(root.querySelector('.phase-tag')?.textContent).toBe('landed');
    expect(root.querySelector('.kill-counter strong')?.textContent).toBe('12');
  });

  it('updates lock readiness, ammunition and disabled states', () => {
    const root: HTMLElement = fixture.nativeElement;
    const missile = root.querySelector<HTMLButtonElement>('.missile-button')!;
    const gun = root.querySelector<HTMLButtonElement>('.weapons .hold-button')!;
    const flare = root.querySelector<HTMLButtonElement>('.flare-button')!;
    expect([missile.disabled, gun.disabled, flare.disabled]).toEqual([true, true, true]);
    app.menu = false;
    app.started = true;
    app.combat.missiles = 4;
    app.combat.rounds = 35;
    app.combat.flares = 9;
    app.combat.lock = 0.999;
    refresh();
    expect([missile.disabled, gun.disabled, flare.disabled]).toEqual([false, false, false]);
    expect([missile, gun, flare].map(button => button.querySelector('strong')?.textContent)).toEqual(['04', '35', '09']);
    expect(missile.classList.contains('weapon-ready')).toBe(false);
    expect(missile.textContent).toContain('HEAT-SEEKING');
    app.combat.lock = 1;
    refresh();
    expect(missile.classList.contains('weapon-ready')).toBe(true);
    expect(missile.textContent).toContain('LOCKED · LAUNCH');
    app.combat.missiles = 0;
    app.combat.rounds = 0;
    app.combat.flares = 0;
    refresh();
    expect([missile.disabled, gun.disabled, flare.disabled]).toEqual([true, true, true]);
    expect([missile, gun, flare].map(button => button.querySelector('strong')?.textContent)).toEqual(['00', '0', '00']);
  });

  it('emits weapon actions and forwards original gun pointer events', () => {
    app.menu = false;
    app.started = true;
    refresh();
    const missile = vi.fn();
    const flare = vi.fn();
    const pressed = vi.fn();
    const released = vi.fn();
    fixture.componentInstance.missileRequested.subscribe(missile);
    fixture.componentInstance.flareRequested.subscribe(flare);
    fixture.componentInstance.gunPressed.subscribe(pressed);
    fixture.componentInstance.gunReleased.subscribe(released);
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.missile-button')!.click();
    root.querySelector<HTMLButtonElement>('.flare-button')!.click();
    expect(missile).toHaveBeenCalledOnce();
    expect(flare).toHaveBeenCalledOnce();
    const gun = root.querySelector<HTMLButtonElement>('.weapons .hold-button')!;
    const press = new MouseEvent('pointerdown', { bubbles: true });
    gun.dispatchEvent(press);
    expect(pressed).toHaveBeenCalledExactlyOnceWith(press);
    expect(press.target).toBe(gun);
    for (const [index, type] of ['pointerup', 'pointercancel', 'lostpointercapture'].entries()) {
      const event = new MouseEvent(type, { bubbles: true });
      gun.dispatchEvent(event);
      expect(released).toHaveBeenCalledTimes(index + 1);
      expect(released).toHaveBeenLastCalledWith(event);
    }
  });
});
