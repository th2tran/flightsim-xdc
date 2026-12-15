// @vitest-environment jsdom
import '@angular/compiler';
import { ChangeDetectorRef, NgZone, ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app.component';
import { HudComponent } from './hud.component';
import { ScreenTarget } from './sim/renderer';

describe('HUD component', () => {
  let fixture: ComponentFixture<HudComponent>;
  let app: AppComponent;

  beforeAll(async () => {
    await resolveComponentResources(async url => readFileSync(new URL(url, import.meta.url), 'utf8'));
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(async () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false }) });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    await TestBed.configureTestingModule({ imports: [HudComponent] }).compileComponents();
    app = new AppComponent({} as NgZone, { detectChanges: vi.fn() } as unknown as ChangeDetectorRef);
    fixture = TestBed.createComponent(HudComponent);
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

  it('renders flight readings, heading marks and attitude from the supplied state', () => {
    vi.spyOn(app, 'heading', 'get').mockReturnValue('090');
    vi.spyOn(app, 'knots', 'get').mockReturnValue(123);
    vi.spyOn(app, 'feet', 'get').mockReturnValue(1200);
    vi.spyOn(app, 'aglFeet', 'get').mockReturnValue(900);
    vi.spyOn(app, 'bankDegrees', 'get').mockReturnValue(10);
    vi.spyOn(app, 'pitchDegrees', 'get').mockReturnValue(5);
    vi.spyOn(app, 'vsi', 'get').mockReturnValue(300);
    app.aircraft.gLoad = 1.2;
    app.aircraft.alpha = 0.1;
    refresh();
    const root: HTMLElement = fixture.nativeElement;
    expect(fixture.componentInstance.deck).toBe(app);
    expect(root.querySelector('.heading-display strong')?.textContent).toBe('090°');
    expect(root.querySelectorAll('.heading-scale span')).toHaveLength(app.headingMarks.length);
    expect(root.querySelector('.speed-tape strong')?.textContent).toBe('123KTS');
    expect(root.querySelector('.altitude-tape strong')?.textContent).toBe('1,200FT');
    expect(root.querySelector('.altitude-tape > small')?.textContent).toBe('R 900');
    expect(root.querySelector('.attitude > g')?.getAttribute('transform')).toBe('rotate(-10 200 160)');
    expect(root.querySelector('g[clip-path] > g')?.getAttribute('transform')).toBe('translate(200 160) scale(1) translate(-200 -160) translate(0 25)');
    expect(root.querySelectorAll('.negative-pitch')).toHaveLength(6);
    expect(root.querySelector('.g-readout')?.textContent).toContain('1.2 GAOA 6°');
    expect(root.querySelector('.vs-readout')?.textContent).toContain('+300');
  });

  it('updates low-speed tapes, flight path, lock state and warning visibility', () => {
    vi.spyOn(app, 'knots', 'get').mockReturnValue(0);
    vi.spyOn(app, 'feet', 'get').mockReturnValue(0);
    vi.spyOn(app, 'vsi', 'get').mockReturnValue(-200);
    vi.spyOn(app, 'warning', 'get').mockReturnValue('STALL');
    app.started = false;
    refresh();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.speed-tape .tape-values')?.textContent).toContain('——');
    expect(root.querySelector('.altitude-tape .tape-values')?.textContent).toContain('——');
    expect(root.querySelector('.vs-readout')?.textContent).toContain('-200');
    expect(root.querySelector('.warning')).toBeNull();
    expect(root.querySelector('.flight-path')).toBeNull();
    expect((root.querySelector('.acquisition-circle') as HTMLElement).style.width).toBe('0px');

    app.started = true;
    app.combat.lock = 1;
    app.flightPath = { visible: true, x: 25, y: 75 };
    refresh();
    expect(root.querySelector('.warning')?.textContent).toBe('STALL');
    expect(root.querySelector('.acquisition-circle')?.classList.contains('locked')).toBe(true);
    const path = root.querySelector<HTMLElement>('.flight-path')!;
    expect(path.style.left).toBe('25%');
    expect(path.style.top).toBe('75%');
    app.started = false;
    app.flightPath.visible = false;
    app.combat.lock = 0;
    refresh();
    expect(root.querySelector('.warning')).toBeNull();
    expect(root.querySelector('.flight-path')).toBeNull();
    expect(root.querySelector('.acquisition-circle')?.classList.contains('locked')).toBe(false);
  });

  it('renders visible targets and emits the chosen target id', () => {
    const targets: ScreenTarget[] = [
      { id: 7, x: 30, y: 60, visible: true, selected: true, range: 1200, label: 'BANDIT', pilot: 'Computer', human: false, friendly: false },
      { id: 8, x: 70, y: 20, visible: true, selected: false, range: 2300, label: 'VIPER', pilot: 'Pilot', human: true, friendly: true },
      { id: 9, x: 0, y: 0, visible: false, selected: false, range: 0, label: 'HIDDEN', pilot: 'Unknown', human: false, friendly: false },
    ];
    app.targets = targets;
    app.combat.lock = 1;
    const selected = vi.fn();
    fixture.componentInstance.targetSelected.subscribe(selected);
    refresh();
    const root: HTMLElement = fixture.nativeElement;
    const buttons = root.querySelectorAll<HTMLButtonElement>('.target-marker');
    expect(buttons).toHaveLength(2);
    expect(buttons[0].getAttribute('aria-label')).toBe('Select BANDIT, pilot Computer');
    expect(buttons[0].classList.contains('selected')).toBe(true);
    expect(buttons[0].classList.contains('target-locked')).toBe(true);
    expect(buttons[0].style.left).toBe('30%');
    expect(buttons[0].style.top).toBe('60%');
    expect(buttons[0].textContent).toContain('BANDIT · 1.2');
    expect(buttons[1].getAttribute('aria-label')).toBe('Wingman VIPER, pilot Pilot');
    expect(buttons[1].classList.contains('friendly')).toBe(true);
    expect(buttons[1].querySelector('.pilot-bubble')?.classList.contains('human')).toBe(true);
    buttons[0].click();
    expect(selected).toHaveBeenCalledExactlyOnceWith(7);
  });
});
