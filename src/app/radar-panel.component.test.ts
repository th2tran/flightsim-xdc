// @vitest-environment jsdom
import '@angular/compiler';
import { ChangeDetectorRef, NgZone, ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app.component';
import { RadarPanelComponent } from './radar-panel.component';

describe('radar panel component', () => {
  let fixture: ComponentFixture<RadarPanelComponent>;
  let app: AppComponent;

  beforeAll(async () => {
    await resolveComponentResources(async url => readFileSync(new URL(url, import.meta.url), 'utf8'));
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(async () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false }) });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    await TestBed.configureTestingModule({ imports: [RadarPanelComponent] }).compileComponents();
    app = new AppComponent({} as NgZone, { detectChanges: vi.fn() } as unknown as ChangeDetectorRef);
    fixture = TestBed.createComponent(RadarPanelComponent);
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

  it('displays the current range and emits range changes from both controls', () => {
    const root: HTMLElement = fixture.nativeElement;
    const button = root.querySelector<HTMLButtonElement>('.radar-range')!;
    const scope = root.querySelector<SVGElement>('.radar-scope')!;
    const changed = vi.fn();
    fixture.componentInstance.rangeChange.subscribe(changed);
    expect(fixture.componentInstance.deck).toBe(app);
    expect(button.getAttribute('aria-label')).toBe('Radar range 6 kilometers; change range');
    expect(scope.getAttribute('aria-label')).toBe('Radar: forward is up, 6 kilometer range. Tap to change range.');
    button.click();
    scope.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(changed).toHaveBeenCalledTimes(2);
    expect(app.radarRangeKm).toBe(6);
    app.radarRangeIndex = 2;
    refresh();
    expect(button.textContent).toContain('12 KM');
    expect(scope.getAttribute('aria-label')).toContain('12 kilometer range');
  });

  it('renders and updates home position, friendly and hostile contacts, and missile trails', () => {
    app.radarBase = { x: 7, y: 93, pinned: true };
    app.radar = [
      { id: 1, x: 20, y: 30, selected: true, peer: false, friendly: false },
      { id: 2, x: 40, y: 50, selected: false, peer: true, friendly: true },
      { id: 3, x: 60, y: 70, selected: true, peer: true, friendly: false },
    ];
    app.radarMissiles = [
      { id: 4, x: 10, y: 20, trail: '1,2 3,4' },
      { id: 5, x: 30, y: 40, trail: '' },
    ];
    refresh();
    const root: HTMLElement = fixture.nativeElement;
    const home = root.querySelector('.radar-base')!;
    expect(home.getAttribute('transform')).toBe('translate(7 93)');
    expect(home.classList.contains('pinned')).toBe(true);
    const contacts = root.querySelectorAll('.radar-contact');
    expect(contacts).toHaveLength(3);
    expect(contacts[0].getAttribute('transform')).toBe('translate(20 30)');
    expect(contacts[0].getAttribute('d')).toBe('M0-3 3 0 0 3-3 0Z');
    expect(contacts[0].classList.contains('chosen')).toBe(true);
    expect(contacts[0].classList.contains('radar-peer')).toBe(false);
    expect(contacts[1].getAttribute('d')).toBe('M0-3 2.6 2.2-2.6 2.2Z');
    expect(contacts[1].classList.contains('friendly')).toBe(true);
    expect(contacts[1].classList.contains('chosen')).toBe(false);
    expect(contacts[2].classList.contains('chosen')).toBe(true);
    expect(contacts[2].classList.contains('friendly')).toBe(false);
    expect(root.querySelectorAll('.radar-missile')).toHaveLength(2);
    expect(root.querySelectorAll('.radar-missile')[1].getAttribute('transform')).toBe('translate(30 40)');
    expect(root.querySelectorAll('.radar-missile-trail')).toHaveLength(1);
    expect(root.querySelector('.radar-missile-trail')?.getAttribute('points')).toBe('1,2 3,4');

    app.radar = [];
    app.radarMissiles = [];
    app.radarBase = { x: 50, y: 50, pinned: false };
    refresh();
    expect(root.querySelectorAll('.radar-contact, .radar-missile, .radar-missile-trail')).toHaveLength(0);
    expect(home.classList.contains('pinned')).toBe(false);
    expect(home.getAttribute('transform')).toBe('translate(50 50)');
  });

  it('updates hostile and pilot counts, warning status and home bearing', () => {
    app.combat.reset('intercept', app.aircraft);
    const hostile = app.combat.bogeys[0];
    vi.spyOn(app.combat, 'hostiles', 'get').mockReturnValue([hostile]);
    vi.spyOn(app.combat, 'peers', 'get').mockReturnValue([hostile]);
    vi.spyOn(app.combat, 'incoming', 'get').mockReturnValue(0);
    vi.spyOn(app, 'baseBearing', 'get').mockReturnValue('090');
    vi.spyOn(app, 'baseDistance', 'get').mockReturnValue('12.3');
    refresh();
    const root: HTMLElement = fixture.nativeElement;
    const footer = root.querySelectorAll('.radar-footer')[0];
    expect(footer.textContent).toContain('1 HOSTILE');
    expect(footer.textContent).not.toContain('PILOT');
    expect(footer.textContent).toContain('RWR CLEAR');
    expect(footer.querySelectorAll('span')[1].classList.contains('danger-text')).toBe(false);
    expect(root.querySelector('.radar-home')?.textContent).toContain('090° · 12.3 KM');

    app.combat.network = { authority: true, competitive: false };
    vi.spyOn(app.combat, 'incoming', 'get').mockReturnValue(1);
    refresh();
    expect(footer.textContent).toContain('1 HOSTILE · 1 PILOT');
    expect(footer.textContent).toContain('MSL INBOUND');
    expect(footer.querySelectorAll('span')[1].classList.contains('danger-text')).toBe(true);
    vi.spyOn(app.combat, 'hostiles', 'get').mockReturnValue([]);
    vi.spyOn(app.combat, 'peers', 'get').mockReturnValue([hostile, hostile]);
    refresh();
    expect(footer.textContent).toContain('0 HOSTILES · 2 PILOTS');
  });
});
