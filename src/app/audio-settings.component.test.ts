// @vitest-environment jsdom
import '@angular/compiler';
import { ChangeDetectorRef, NgZone, ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app.component';
import { AudioSettingsComponent } from './audio-settings.component';

describe('audio settings component', () => {
  let fixture: ComponentFixture<AudioSettingsComponent>;
  let app: AppComponent;

  beforeAll(async () => {
    await resolveComponentResources(async url => readFileSync(new URL(url, import.meta.url), 'utf8'));
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(async () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false }) });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    await TestBed.configureTestingModule({ imports: [AudioSettingsComponent] }).compileComponents();
    app = new AppComponent({} as NgZone, { detectChanges: vi.fn() } as unknown as ChangeDetectorRef);
    fixture = TestBed.createComponent(AudioSettingsComponent);
    fixture.componentRef.setInput('state', app);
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

  it('renders current tracks, volumes and accessible controls, and refreshes mutable state', () => {
    const root: HTMLElement = fixture.nativeElement;
    expect(fixture.componentInstance.state).toBe(app);
    expect(root.querySelector('#music-settings')?.getAttribute('aria-label')).toBe('Music and sound effect settings');
    expect(root.querySelector('.panel-heading span')?.textContent).toBe(`${app.music.cue.toUpperCase()} / ORIGINAL SCORE`);
    const select = root.querySelector<HTMLSelectElement>('#music-cue')!;
    expect([...select.options].map(option => [option.value, option.textContent])).toEqual(app.musicCues.map(cue => [cue.id, cue.name]));
    expect(select.value).toBe(app.music.cue);
    expect(root.textContent).toContain(app.musicDescription);
    expect(root.querySelectorAll('[role="status"]')).toHaveLength(0);

    app.music.enabled = false;
    app.sound.enabled = false;
    app.music.volume = 0.456;
    app.sound.volume = 0.234;
    refresh();
    const buttons = root.querySelectorAll<HTMLButtonElement>('.music-toggle');
    expect(buttons[0].textContent).toBe('ENABLE MUSIC');
    expect(buttons[1].textContent).toBe('ENABLE EFFECTS');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('false');
    expect(buttons[1].getAttribute('aria-pressed')).toBe('false');
    expect(root.querySelector('label[for="music-volume"] span')?.textContent).toBe('46%');
    expect(root.querySelector('label[for="effects-volume"] span')?.textContent).toBe('23%');
    for (const id of ['music-volume', 'effects-volume']) {
      const slider = root.querySelector<HTMLInputElement>(`#${id}`)!;
      expect([slider.type, slider.min, slider.max, slider.step]).toEqual(['range', '0', '100', '1']);
    }

    app.music.enabled = true;
    app.sound.enabled = true;
    refresh();
    expect(buttons[0].textContent).toBe('MUTE MUSIC');
    expect(buttons[1].textContent).toBe('MUTE EFFECTS');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
  });

  it('shows independent errors and disables only the affected audio controls', () => {
    const root: HTMLElement = fixture.nativeElement;
    const select = root.querySelector<HTMLSelectElement>('#music-cue')!;
    const buttons = root.querySelectorAll<HTMLButtonElement>('.music-toggle');
    app.audioError = 'Music unavailable';
    refresh();
    expect(select.disabled).toBe(true);
    expect(buttons[0].disabled).toBe(true);
    expect(buttons[1].disabled).toBe(false);
    expect(root.querySelector('[role="status"]')?.textContent).toBe('Music unavailable');
    app.audioError = '';
    app.effectsError = 'Effects unavailable';
    app.audioSettingsError = 'Settings unavailable';
    refresh();
    expect(select.disabled).toBe(false);
    expect(buttons[0].disabled).toBe(false);
    expect(buttons[1].disabled).toBe(true);
    expect([...root.querySelectorAll('[role="status"]')].map(element => element.textContent)).toEqual(['Effects unavailable', 'Settings unavailable']);
    expect(root.querySelector<HTMLInputElement>('#music-volume')!.disabled).toBe(false);
    expect(root.querySelector<HTMLInputElement>('#effects-volume')!.disabled).toBe(false);
    app.radioError = 'Radio voice unavailable';
    refresh();
    expect(root.textContent).toContain('Radio voice unavailable');
  });

  it('emits close and toggle actions without mutating input state', () => {
    const component = fixture.componentInstance;
    const close = vi.fn();
    const music = vi.fn();
    const effects = vi.fn();
    component.closed.subscribe(close);
    component.musicToggled.subscribe(music);
    component.effectsToggled.subscribe(effects);
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('[aria-label="Close music settings"]')!.click();
    const buttons = root.querySelectorAll<HTMLButtonElement>('.music-toggle');
    buttons[0].click();
    buttons[1].click();
    expect(close).toHaveBeenCalledOnce();
    expect(music).toHaveBeenCalledOnce();
    expect(effects).toHaveBeenCalledOnce();
    expect(app.music.enabled).toBe(true);
    expect(app.sound.enabled).toBe(true);
  });

  it('emits the original cue and volume events', () => {
    const component = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;
    const cases = [
      { selector: '#music-cue', type: 'change', output: component.musicCueChanged },
      { selector: '#music-volume', type: 'input', output: component.musicVolumeChanged },
      { selector: '#effects-volume', type: 'input', output: component.effectsVolumeChanged },
    ];
    for (const item of cases) {
      const listener = vi.fn();
      item.output.subscribe(listener);
      const element = root.querySelector<HTMLElement>(item.selector)!;
      const event = new Event(item.type, { bubbles: true });
      element.dispatchEvent(event);
      expect(listener).toHaveBeenCalledExactlyOnceWith(event);
      expect(event.target).toBe(element);
    }
  });
});
