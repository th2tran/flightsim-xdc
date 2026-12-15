// @vitest-environment jsdom
import '@angular/compiler';
import { ChangeDetectorRef, NgZone, ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AircraftPreviewComponent } from './aircraft-preview.component';
import { AppComponent } from './app.component';
import { BriefingComponent } from './briefing.component';

describe('briefing component', () => {
  let fixture: ComponentFixture<BriefingComponent>;
  let app: AppComponent;

  beforeAll(async () => {
    await resolveComponentResources(async url => readFileSync(new URL(url, import.meta.url), 'utf8'));
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(async () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false }) });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.spyOn(AircraftPreviewComponent.prototype, 'ngAfterViewInit').mockImplementation(() => {});
    await TestBed.configureTestingModule({ imports: [BriefingComponent] }).compileComponents();
    app = new AppComponent({} as NgZone, { detectChanges: vi.fn() } as unknown as ChangeDetectorRef);
    fixture = TestBed.createComponent(BriefingComponent);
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

  function button(selector: string, label: string): HTMLButtonElement {
    const root: HTMLElement = fixture.nativeElement;
    const result = [...root.querySelectorAll<HTMLButtonElement>(selector)].find(item => item.textContent?.trim() === label);
    if (!result) throw new Error(`Missing button: ${label}`);
    return result;
  }

  it('renders the accessible briefing, selected airframe and runway options', () => {
    const root: HTMLElement = fixture.nativeElement;
    const dialog = root.querySelector('.briefing')!;
    expect(fixture.componentInstance.deck).toBe(app);
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBe('briefing-title');
    expect(dialog.querySelector('#briefing-title')?.textContent).toBe('Own the sky.');
    expect(dialog.querySelector('.app-version')?.textContent).toBe(`v${app.version}`);
    const options = root.querySelectorAll<HTMLButtonElement>('.aircraft-options button');
    expect(options).toHaveLength(app.airframes.length);
    options[1].click();
    fixture.detectChanges();
    expect(app.selectedAirframe).toBe(app.airframes[1]);
    expect(options[1].getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('.aircraft-description')?.textContent).toBe(app.selectedAirframe.description);
    expect(root.querySelector('.loadout')?.textContent).toContain(`${app.selectedAirframe.loadout.missiles} × IR MSL`);
    const runway = root.querySelector<HTMLInputElement>('.sortie-options input')!;
    expect(runway.checked).toBe(false);
    runway.click();
    fixture.detectChanges();
    expect(app.runwayStart).toBe(true);
    expect(root.querySelector('.sortie-options')?.textContent).toContain('Cold roll · gear and flaps down');
    runway.click();
    fixture.detectChanges();
    expect(root.querySelector('.sortie-options')?.textContent).toContain('Airborne');
  });

  it('selects scenarios and all intercept difficulty levels', () => {
    const root: HTMLElement = fixture.nativeElement;
    for (const [label, expected, description] of [
      ['EASY', 'easy', 'Fighter-speed bogeys'],
      ['HARD', 'hard', 'Faster, more agile'],
      ['MEDIUM', 'medium', 'Standard bogey speed'],
    ] as const) {
      button('.difficulty-panel button', label).click();
      fixture.detectChanges();
      expect(app.interceptDifficulty).toBe(expected);
      expect(button('.difficulty-panel button', label).getAttribute('aria-pressed')).toBe('true');
      expect(root.querySelector('.difficulty-panel')?.textContent).toContain(description);
    }
    const scenarios = root.querySelectorAll<HTMLButtonElement>('.scenario-card');
    scenarios[0].click();
    fixture.detectChanges();
    expect(app.scenario).toBe('training');
    expect(root.querySelector('.difficulty-panel')).toBeNull();
    scenarios[2].click();
    fixture.detectChanges();
    expect(app.scenario).toBe('furball');
    scenarios[1].click();
    fixture.detectChanges();
    expect(app.scenario).toBe('intercept');
    expect(root.querySelector('.difficulty-panel')).not.toBeNull();
  });

  it('configures network mode and bogeys and reflects availability and peers', () => {
    const root: HTMLElement = fixture.nativeElement;
    root.querySelectorAll<HTMLButtonElement>('.scenario-card')[3].click();
    fixture.detectChanges();
    expect(app.scenario).toBe('network');
    expect(root.querySelector('.network-panel')?.textContent).toContain('Realtime networking is unavailable');
    expect(root.querySelector<HTMLButtonElement>('.launch-actions .primary-button')!.disabled).toBe(true);
    expect(root.querySelector('.formation-start')).not.toBeNull();
    button('[aria-label="Campaign mode"] button', 'COMPETITIVE').click();
    fixture.detectChanges();
    expect(app.campaignMode).toBe('competitive');
    button('[aria-label="Computer bogeys"] button', '0').click();
    fixture.detectChanges();
    expect(app.campaignBogeys).toBe(0);
    expect(root.querySelector('.network-rules')?.textContent).toContain('every pilot for themselves');
    button('[aria-label="Campaign mode"] button', 'CO-OPERATIVE').click();
    fixture.detectChanges();
    expect(app.campaignBogeys).toBe(1);
    expect(root.querySelector('.network-rules')?.textContent).toContain('fight the computer bogeys together');
    vi.spyOn(app.network, 'available', 'get').mockReturnValue(true);
    app.network.peers.set('wing', { addr: 'wing', name: 'Wingman', status: 'briefing', airframe: 'f16', session: '', lastSeen: 0 });
    refresh();
    expect(root.querySelector('.network-hint')).not.toBeNull();
    expect(root.querySelector<HTMLButtonElement>('.launch-actions .primary-button')!.disabled).toBe(false);
    expect(root.querySelector('.peer-list')?.textContent).toContain('Wingman');
    expect(root.querySelector('.peer-list')?.textContent).toContain('(you)');
  });

  it('shows pilot statistics and routes cancel and confirm actions', () => {
    const root: HTMLElement = fixture.nativeElement;
    app.pilotStats = { lessons: 12, graduations: 2, missions: 8, kills: 42, shotDown: 1 };
    app.best = 1500;
    refresh();
    expect(root.querySelector('.pilot-record-grid')?.textContent).toContain('42');
    expect(root.querySelector('.pilot-record-grid')?.textContent).toContain('1,500');
    button('.pilot-record-actions button', 'CLEAR PILOT RECORD').click();
    fixture.detectChanges();
    expect(app.confirmClearPilotRecord).toBe(true);
    button('.pilot-record-actions button', 'CANCEL').click();
    fixture.detectChanges();
    expect(app.confirmClearPilotRecord).toBe(false);
    const clear = vi.spyOn(app, 'clearPilotRecord').mockImplementation(() => {});
    button('.pilot-record-actions button', 'CLEAR PILOT RECORD').click();
    fixture.detectChanges();
    button('.pilot-record-actions button', 'CONFIRM CLEAR').click();
    expect(clear).toHaveBeenCalledOnce();
    app.pilotStatsError = 'Records unavailable';
    refresh();
    expect(root.querySelector('.pilot-record [role="status"]')?.textContent).toBe('Records unavailable');
  });

  it('routes manual, launch and resume actions to the controller', () => {
    const root: HTMLElement = fixture.nativeElement;
    const help = vi.spyOn(app, 'showHelp').mockImplementation(() => {});
    const start = vi.spyOn(app, 'start').mockImplementation(() => {});
    const resume = vi.spyOn(app, 'resume').mockImplementation(() => {});
    root.querySelector<HTMLButtonElement>('.briefing-footer .text-button')!.click();
    root.querySelector<HTMLButtonElement>('.launch-actions .primary-button')!.click();
    expect(help).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledOnce();
    expect(root.querySelectorAll('.launch-actions button')).toHaveLength(1);
    app.started = true;
    refresh();
    button('.launch-actions button', 'RESUME').click();
    expect(resume).toHaveBeenCalledOnce();
  });
});
