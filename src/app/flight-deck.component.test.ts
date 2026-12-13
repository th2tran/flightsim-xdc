// @vitest-environment jsdom
import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AircraftPreviewComponent } from './aircraft-preview.component';
import { AppComponent } from './app.component';
import { FlightDeckComponent } from './flight-deck.component';
import { ChangeDetectorRef, NgZone, ɵresolveComponentResources as resolveComponentResources } from '@angular/core';

describe('flight deck component', () => {
  let fixture: ComponentFixture<FlightDeckComponent>;
  let app: AppComponent;

  beforeAll(async () => {
    await resolveComponentResources(async url => readFileSync(new URL(url, import.meta.url), 'utf8'));
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(async () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false }) });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.spyOn(AircraftPreviewComponent.prototype, 'ngAfterViewInit').mockImplementation(() => {});
    await TestBed.configureTestingModule({ imports: [FlightDeckComponent] }).compileComponents();
    app = new AppComponent({} as NgZone, { detectChanges: vi.fn() } as unknown as ChangeDetectorRef);
    fixture = TestBed.createComponent(FlightDeckComponent);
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

  it('renders the controller state and exposes the flight renderer canvas', () => {
    const root: HTMLElement = fixture.nativeElement;
    const canvas = root.querySelector<HTMLCanvasElement>('canvas.world');
    expect(fixture.componentInstance.deck).toBe(app);
    expect(fixture.componentInstance.canvas.nativeElement).toBe(canvas);
    expect(root.querySelector('.flight-deck')?.classList.contains('touch-mode')).toBe(false);
    expect(root.textContent).toContain('Own the sky.');

    app.touch = true;
    app.cockpit = true;
    app.diagnostics3dEnabled = false;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(root.querySelector('.flight-deck')?.classList.contains('touch-mode')).toBe(true);
    expect(root.querySelector('.flight-deck')?.classList.contains('cockpit')).toBe(true);
    expect(canvas?.style.visibility).toBe('hidden');
  });

  it('routes deck actions and updates conditional controls from the controller', () => {
    const root: HTMLElement = fixture.nativeElement;
    const toggleCamera = vi.spyOn(app, 'toggleCamera');
    root.querySelector<HTMLButtonElement>('[aria-label="Switch to cockpit view"]')!.click();
    fixture.detectChanges();
    expect(toggleCamera).toHaveBeenCalledOnce();
    expect(app.cockpit).toBe(true);
    expect(root.querySelector('[aria-label="Switch to chase view"]')).not.toBeNull();

    root.querySelector<HTMLButtonElement>('[aria-label="Music settings"]')!.click();
    fixture.detectChanges();
    expect(app.audioPanel).toBe(true);
    expect(root.querySelector('#music-settings')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('[aria-label="Close music settings"]')!.click();
    fixture.detectChanges();
    expect(app.audioPanel).toBe(false);
    expect(root.querySelector('#music-settings')).toBeNull();
  });

  it('connects audio settings controls to the controller', () => {
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('[aria-label="Music settings"]')!.click();
    fixture.detectChanges();
    const cueSpy = vi.spyOn(app, 'setMusicCue');
    const musicVolumeSpy = vi.spyOn(app, 'setMusicVolume');
    const effectsVolumeSpy = vi.spyOn(app, 'setEffectsVolume');
    const cue = root.querySelector<HTMLSelectElement>('#music-cue')!;
    cue.value = app.musicCues[1].id;
    cue.dispatchEvent(new Event('change', { bubbles: true }));
    expect(cueSpy).toHaveBeenCalledOnce();
    expect(app.music.cue).toBe(app.musicCues[1].id);
    const musicVolume = root.querySelector<HTMLInputElement>('#music-volume')!;
    musicVolume.value = '20';
    musicVolume.dispatchEvent(new Event('input', { bubbles: true }));
    const effectsVolume = root.querySelector<HTMLInputElement>('#effects-volume')!;
    effectsVolume.value = '40';
    effectsVolume.dispatchEvent(new Event('input', { bubbles: true }));
    expect(musicVolumeSpy).toHaveBeenCalledOnce();
    expect(effectsVolumeSpy).toHaveBeenCalledOnce();
    expect(app.music.volume).toBe(0.2);
    expect(app.sound.volume).toBe(0.4);
    const buttons = root.querySelectorAll<HTMLButtonElement>('#music-settings .music-toggle');
    buttons[0].click();
    buttons[1].click();
    fixture.detectChanges();
    expect(app.music.enabled).toBe(false);
    expect(app.sound.enabled).toBe(false);
    expect(buttons[0].textContent).toBe('ENABLE MUSIC');
    expect(buttons[1].textContent).toBe('ENABLE EFFECTS');
  });

  it('opens and closes the manual from the briefing with either close control', () => {
    const root: HTMLElement = fixture.nativeElement;
    const open = root.querySelector<HTMLButtonElement>('[aria-label="Controls and flight manual"]')!;
    open.click();
    fixture.detectChanges();
    expect(app.help).toBe(true);
    expect(root.querySelector('.manual')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('[aria-label="Close flight manual"]')!.click();
    fixture.detectChanges();
    expect(app.help).toBe(false);
    expect(root.querySelector('.manual')).toBeNull();
    expect(root.querySelector('.briefing')).not.toBeNull();
    open.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.manual-footer button')!.click();
    fixture.detectChanges();
    expect(app.help).toBe(false);
    expect(root.querySelector('.briefing')).not.toBeNull();
  });

  it('returns to the pause dialog after closing the manual during a paused sortie', () => {
    app.menu = false;
    app.started = true;
    app.paused = true;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const open = [...root.querySelectorAll<HTMLButtonElement>('.pause-dialog button')]
      .find(button => button.textContent === 'FLIGHT MANUAL')!;
    open.click();
    fixture.detectChanges();
    expect(root.querySelector('.manual')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('.manual-footer button')!.click();
    fixture.detectChanges();
    expect(app.paused).toBe(true);
    expect(root.querySelector('.pause-dialog')).not.toBeNull();
  });

  it('shows and hides the extracted backdrop for pause, crash and error states', () => {
    const root: HTMLElement = fixture.nativeElement;
    app.menu = false;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(root.querySelector('.modal-backdrop')).toBeNull();
    app.paused = true;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(root.querySelector('.pause-dialog')).not.toBeNull();
    app.paused = false;
    app.aircraft.phase = 'crashed';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(root.querySelector('.result')).not.toBeNull();
    app.error = 'Graphics error';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(root.querySelector('.error-dialog')?.textContent).toContain('Graphics error');
    app.error = '';
    app.aircraft.phase = 'airborne';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(root.querySelector('.modal-backdrop')).toBeNull();
  });

  it('updates aircraft and scenario settings through the briefing', () => {
    const root: HTMLElement = fixture.nativeElement;
    const aircraftButtons = root.querySelectorAll<HTMLButtonElement>('.aircraft-options button');
    expect(aircraftButtons.length).toBeGreaterThan(1);
    aircraftButtons[1].click();
    fixture.detectChanges();
    expect(app.selectedAirframe).toBe(app.airframes[1]);
    expect(aircraftButtons[1].getAttribute('aria-pressed')).toBe('true');

    const difficulty = root.querySelector<HTMLElement>('[aria-label="Difficulty level"]')!;
    const easy = [...difficulty.querySelectorAll('button')].find(button => button.textContent === 'EASY')!;
    easy.click();
    fixture.detectChanges();
    expect(app.interceptDifficulty).toBe('easy');
    expect(root.querySelector('.difficulty-panel')?.textContent).toContain('Slow bogeys with sluggish turns and delayed, infrequent attacks.');

    const network = [...root.querySelectorAll<HTMLButtonElement>('.scenario-card')]
      .find(button => button.textContent?.includes('Network campaign'))!;
    network.click();
    fixture.detectChanges();
    expect(app.scenario).toBe('network');
    expect(root.querySelector('[aria-label="Network campaign"]')).not.toBeNull();
    expect(root.querySelector('.difficulty-panel')).toBeNull();
  });

  it('forwards flight controls and reflects flight state', () => {
    const root: HTMLElement = fixture.nativeElement;
    app.menu = false;
    app.started = true;
    app.combat.reset('intercept', app.aircraft);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const gear = root.querySelector<HTMLButtonElement>('.configuration button')!;
    const wasDown = app.aircraft.gear;
    const toggleGear = vi.spyOn(app, 'toggleGear');
    gear.click();
    fixture.detectChanges();
    expect(toggleGear).toHaveBeenCalledOnce();
    expect(app.aircraft.gear).toBe(!wasDown);
    expect(gear.classList.contains('active')).toBe(!wasDown);

    root.querySelector<HTMLButtonElement>('[aria-label="Autopilot settings"]')!.click();
    fixture.detectChanges();
    expect(app.autopilotPanel).toBe(true);
    expect(root.querySelector('#autopilot-settings')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('[aria-label="Close autopilot settings"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('#autopilot-settings')).toBeNull();
  });

  it('routes flaps and every brake pointer termination through the configuration controls', () => {
    app.menu = false;
    app.started = true;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const buttons = root.querySelectorAll<HTMLButtonElement>('.configuration button');
    const toggleFlaps = vi.spyOn(app, 'toggleFlaps');
    const initialFlaps = app.aircraft.flaps;
    buttons[1].click();
    fixture.detectChanges();
    expect(toggleFlaps).toHaveBeenCalledOnce();
    expect(app.aircraft.flaps).toBe(!initialFlaps);
    expect(buttons[1].classList.contains('active')).toBe(!initialFlaps);

    const start = vi.spyOn(app, 'brakeStart');
    const end = vi.spyOn(app, 'brakeEnd');
    const capture = vi.fn();
    buttons[2].setPointerCapture = capture;
    for (const [index, type] of ['pointerup', 'pointercancel', 'lostpointercapture'].entries()) {
      const event = new MouseEvent('pointerdown', { bubbles: true });
      Object.defineProperty(event, 'pointerId', { value: 7 });
      buttons[2].dispatchEvent(event);
      expect(start).toHaveBeenLastCalledWith(event);
      expect(capture).toHaveBeenLastCalledWith(7);
      buttons[2].dispatchEvent(new Event(type, { bubbles: true }));
      expect(end).toHaveBeenCalledTimes(index + 1);
    }
  });

  it('routes weapon actions and gun pointer events to the flight controller', () => {
    app.menu = false;
    app.started = true;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const launch = vi.spyOn(app, 'launch').mockImplementation(() => {});
    const flare = vi.spyOn(app, 'flare').mockImplementation(() => {});
    const gunStart = vi.spyOn(app, 'gunStart');
    const gunEnd = vi.spyOn(app, 'gunEnd');
    root.querySelector<HTMLButtonElement>('.missile-button')!.click();
    root.querySelector<HTMLButtonElement>('.flare-button')!.click();
    expect(launch).toHaveBeenCalledOnce();
    expect(flare).toHaveBeenCalledOnce();
    const gun = root.querySelector<HTMLButtonElement>('.weapons .hold-button')!;
    const capture = vi.fn();
    gun.setPointerCapture = capture;
    for (const [index, type] of ['pointerup', 'pointercancel', 'lostpointercapture'].entries()) {
      const press = new MouseEvent('pointerdown', { bubbles: true });
      Object.defineProperty(press, 'pointerId', { value: 7 });
      gun.dispatchEvent(press);
      expect(gunStart).toHaveBeenLastCalledWith(press);
      expect(capture).toHaveBeenLastCalledWith(7);
      const release = new MouseEvent(type, { bubbles: true });
      Object.defineProperty(release, 'pointerId', { value: 7 });
      gun.dispatchEvent(release);
      expect(gunEnd).toHaveBeenCalledTimes(index + 1);
      expect(gunEnd).toHaveBeenLastCalledWith(release);
    }
  });

  it('forwards HUD target selection to the flight controller', () => {
    const selectTarget = vi.spyOn(app, 'selectTarget');
    app.targets = [{ id: 17, x: 20, y: 30, visible: true, selected: false, range: 1000, label: 'BANDIT', pilot: 'Computer', human: false, friendly: false }];
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const target = fixture.nativeElement.querySelector('.hud .target-marker') as HTMLButtonElement;
    target.click();
    expect(selectTarget).toHaveBeenCalledExactlyOnceWith(17);
  });

  it('forwards throttle changes and disconnects an engaged autopilot', () => {
    app.menu = false;
    app.started = true;
    app.engageAutopilot();
    expect(app.autopilot.active).toBe(true);
    const setThrottle = vi.spyOn(app, 'setThrottle');
    const slider = fixture.nativeElement.querySelector('.throttle-slider') as HTMLInputElement;
    slider.value = '75';
    const event = new Event('input', { bubbles: true });
    slider.dispatchEvent(event);
    fixture.detectChanges();
    expect(setThrottle).toHaveBeenCalledExactlyOnceWith(event);
    expect(app.aircraft.controls.throttle).toBe(0.75);
    expect(app.autopilot.active).toBe(false);
    expect(fixture.nativeElement.querySelector('.throttle-value').textContent).toBe('75%MIL');
  });

  it('forwards both radar range controls to the flight controller', () => {
    const cycle = vi.spyOn(app, 'cycleRadarRange');
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.radar-range')!.click();
    fixture.detectChanges();
    expect(app.radarRangeKm).toBe(12);
    root.querySelector<SVGElement>('.radar-scope')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(app.radarRangeKm).toBe(25);
    expect(cycle).toHaveBeenCalledTimes(2);
    expect(root.querySelector('.radar-range')?.textContent).toContain('25 KM');
  });

  it('routes target panel selection to the flight controller', () => {
    app.menu = false;
    app.started = true;
    app.combat.reset('intercept', app.aircraft);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const target = vi.spyOn(app, 'target');
    const cycle = vi.spyOn(app.combat, 'cycleTarget');
    const button = fixture.nativeElement.querySelector('.target-panel [aria-label="Cycle target"]') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    expect(target).toHaveBeenCalledOnce();
    expect(cycle).toHaveBeenCalledOnce();
    expect(app.combat.target).toBeDefined();
    expect(fixture.nativeElement.querySelector('.target-panel strong').textContent).toContain(`BANDIT ${app.combat.target!.id}`);
  });

  it('preserves touch pointer capture, movement and release through the controls', () => {
    app.menu = false;
    app.started = true;
    app.touch = true;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const stick = root.querySelector<HTMLElement>('.flight-stick')!;
    const left = root.querySelector<HTMLButtonElement>('[aria-label="Left rudder"]')!;
    const right = root.querySelector<HTMLButtonElement>('[aria-label="Right rudder"]')!;
    const captureStick = vi.fn();
    const captureLeft = vi.fn();
    const captureRight = vi.fn();
    stick.setPointerCapture = captureStick;
    left.setPointerCapture = captureLeft;
    right.setPointerCapture = captureRight;
    vi.spyOn(stick, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 100, height: 100 } as DOMRect);
    const pointer = (type: string, id: number, x = 50, y = 50): MouseEvent => {
      const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
      Object.defineProperty(event, 'pointerId', { value: id });
      return event;
    };
    stick.dispatchEvent(pointer('pointerdown', 1, 69, 50));
    expect(captureStick).toHaveBeenCalledExactlyOnceWith(1);
    expect(app.stickX).toBeCloseTo(0.5);
    stick.dispatchEvent(pointer('pointermove', 1, 50, 88));
    expect(app.stickY).toBeCloseTo(1);
    fixture.detectChanges();
    expect(root.querySelector<HTMLElement>('.stick-knob')!.style.transform).toBe('translate(0px, 42px)');
    left.dispatchEvent(pointer('pointerdown', 2));
    expect(captureLeft).toHaveBeenCalledExactlyOnceWith(2);
    expect(app['rudder']).toBe(-1);
    left.dispatchEvent(pointer('pointercancel', 2));
    expect(app['rudder']).toBe(0);
    right.dispatchEvent(pointer('pointerdown', 3));
    expect(captureRight).toHaveBeenCalledExactlyOnceWith(3);
    expect(app['rudder']).toBe(1);
    right.dispatchEvent(pointer('lostpointercapture', 3));
    expect(app['rudder']).toBe(0);
    stick.dispatchEvent(pointer('pointerup', 1));
    expect(app.stickX).toBe(0);
    expect(app.stickY).toBe(0);
    const target = vi.spyOn(app, 'target');
    root.querySelector<HTMLButtonElement>('.touch-target')!.click();
    expect(target).toHaveBeenCalledOnce();
  });
});
