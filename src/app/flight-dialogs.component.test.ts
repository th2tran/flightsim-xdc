// @vitest-environment jsdom
import '@angular/compiler';
import { ChangeDetectorRef, NgZone, ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AircraftPreviewComponent } from './aircraft-preview.component';
import { AppComponent } from './app.component';
import { FlightDialogsComponent } from './flight-dialogs.component';

describe('flight dialogs component', () => {
  let fixture: ComponentFixture<FlightDialogsComponent>;
  let app: AppComponent;

  beforeAll(async () => {
    await resolveComponentResources(async url => readFileSync(new URL(url, import.meta.url), 'utf8'));
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(async () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false }) });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.spyOn(AircraftPreviewComponent.prototype, 'ngAfterViewInit').mockImplementation(() => {});
    await TestBed.configureTestingModule({ imports: [FlightDialogsComponent] }).compileComponents();
    app = new AppComponent({} as NgZone, { detectChanges: vi.fn() } as unknown as ChangeDetectorRef);
    fixture = TestBed.createComponent(FlightDialogsComponent);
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

  it('prioritizes graphics errors over manual, briefing and crash and invokes reload', () => {
    const root: HTMLElement = fixture.nativeElement;
    expect(fixture.componentInstance.deck).toBe(app);
    app.error = 'WebGL unavailable';
    app.help = true;
    app.menu = true;
    app.aircraft.phase = 'crashed';
    refresh();
    const error = root.querySelector('.error-dialog')!;
    expect(error.getAttribute('role')).toBe('alertdialog');
    expect(error.getAttribute('aria-modal')).toBe('true');
    expect(error.getAttribute('aria-labelledby')).toBe('error-title');
    expect(error.textContent).toContain('WebGL unavailable');
    expect(root.querySelector('.manual, .briefing, .result')).toBeNull();
    const reload = vi.spyOn(app, 'reload').mockImplementation(() => {});
    root.querySelector<HTMLButtonElement>('.error-dialog button')!.click();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('shows manual before briefing and crash, then returns to the briefing on close', () => {
    const root: HTMLElement = fixture.nativeElement;
    app.help = true;
    app.menu = true;
    app.aircraft.phase = 'crashed';
    refresh();
    expect(root.querySelector('.manual')).not.toBeNull();
    expect(root.querySelector('.briefing, .result')).toBeNull();
    root.querySelector<HTMLButtonElement>('[aria-label="Close flight manual"]')!.click();
    fixture.detectChanges();
    expect(app.help).toBe(false);
    expect(root.querySelector('.manual')).toBeNull();
    expect(root.querySelector('.briefing')).not.toBeNull();
    expect(root.querySelector('.result')).toBeNull();
    root.querySelectorAll<HTMLButtonElement>('.aircraft-options button')[1].click();
    fixture.detectChanges();
    expect(app.selectedAirframe).toBe(app.airframes[1]);
  });

  it('shows single-player crash details and routes result actions', () => {
    const root: HTMLElement = fixture.nativeElement;
    app.menu = false;
    app.aircraft.phase = 'crashed';
    app.aircraft.crashReason = 'Terrain collision';
    app.combat.kills = 3;
    refresh();
    const result = root.querySelector('.result')!;
    expect(result.getAttribute('role')).toBe('dialog');
    expect(result.getAttribute('aria-modal')).toBe('true');
    expect(result.getAttribute('aria-labelledby')).toBe('result-title');
    expect(result.textContent).toContain('Terrain collision. Review your approach and fly again.');
    expect([...result.querySelectorAll('.result-stats strong')].map(element => element.textContent)).toEqual(['3', app.elapsed, '3000']);
    const menu = vi.spyOn(app, 'openMenu').mockImplementation(() => {});
    const start = vi.spyOn(app, 'start').mockImplementation(() => {});
    const buttons = result.querySelectorAll<HTMLButtonElement>('button');
    buttons[0].click();
    buttons[1].click();
    expect(menu).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledOnce();

    app.activeScenario = 'network';
    refresh();
    expect(result.textContent).toContain('The campaign continues without you.');
    expect(result.querySelectorAll('button')).toHaveLength(1);
    expect(root.querySelector('.pause-dialog')).toBeNull();
  });

  it('shows pause details for solo and network and routes all pause actions', () => {
    const root: HTMLElement = fixture.nativeElement;
    app.menu = false;
    app.paused = true;
    refresh();
    const dialog = root.querySelector('.pause-dialog')!;
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBe('pause-title');
    expect(dialog.textContent).toContain('Simulation paused.');
    const resume = vi.spyOn(app, 'resume').mockImplementation(() => {});
    const menu = vi.spyOn(app, 'openMenu').mockImplementation(() => {});
    const help = vi.spyOn(app, 'showHelp').mockImplementation(() => {});
    const buttons = dialog.querySelectorAll<HTMLButtonElement>('button');
    buttons[0].click();
    buttons[1].click();
    buttons[2].click();
    expect(resume).toHaveBeenCalledOnce();
    expect(menu).toHaveBeenCalledOnce();
    expect(help).toHaveBeenCalledOnce();
    vi.spyOn(app, 'networkLive', 'get').mockReturnValue(true);
    refresh();
    expect(dialog.textContent).toContain('Network campaigns cannot be paused.');
  });
});
