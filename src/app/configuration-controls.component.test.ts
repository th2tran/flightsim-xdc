// @vitest-environment jsdom
import '@angular/compiler';
import { ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Aircraft } from './sim/flight';
import { ConfigurationControlsComponent } from './configuration-controls.component';

describe('configuration controls component', () => {
  let fixture: ComponentFixture<ConfigurationControlsComponent>;
  let aircraft: Aircraft;

  beforeAll(async () => {
    await resolveComponentResources(async url => readFileSync(new URL(url, import.meta.url), 'utf8'));
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ConfigurationControlsComponent] }).compileComponents();
    aircraft = new Aircraft();
    fixture = TestBed.createComponent(ConfigurationControlsComponent);
    fixture.componentRef.setInput('aircraft', aircraft);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  afterAll(() => TestBed.resetTestEnvironment());

  it('reflects both active and inactive aircraft configuration and mutable state', () => {
    const root: HTMLElement = fixture.nativeElement;
    const buttons = root.querySelectorAll<HTMLButtonElement>('.configuration button');
    expect(fixture.componentInstance.aircraft).toBe(aircraft);
    expect(buttons).toHaveLength(3);
    expect([...root.querySelectorAll('kbd')].map(element => element.textContent)).toEqual(['G', 'L', 'B']);
    aircraft.gear = false;
    aircraft.flaps = false;
    aircraft.controls.brake = false;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect([...buttons].map(button => button.classList.contains('active'))).toEqual([false, false, false]);
    expect([...buttons].map(button => button.querySelector('b')?.textContent)).toEqual(['UP', 'UP', 'HOLD']);
    aircraft.gear = true;
    aircraft.flaps = true;
    aircraft.controls.brake = true;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect([...buttons].map(button => button.classList.contains('active'))).toEqual([true, true, true]);
    expect([...buttons].map(button => button.querySelector('b')?.textContent)).toEqual(['DN', 'DN', 'HOLD']);
  });

  it('emits gear and flaps actions without mutating aircraft state', () => {
    const gear = vi.fn();
    const flaps = vi.fn();
    fixture.componentInstance.gearToggled.subscribe(gear);
    fixture.componentInstance.flapsToggled.subscribe(flaps);
    const initial = [aircraft.gear, aircraft.flaps];
    const buttons = fixture.nativeElement.querySelectorAll('.configuration button') as NodeListOf<HTMLButtonElement>;
    buttons[0].click();
    buttons[1].click();
    expect(gear).toHaveBeenCalledOnce();
    expect(flaps).toHaveBeenCalledOnce();
    expect([aircraft.gear, aircraft.flaps]).toEqual(initial);
  });

  it('forwards the original brake press and emits release for every termination event', () => {
    const pressed = vi.fn();
    const released = vi.fn();
    fixture.componentInstance.brakePressed.subscribe(pressed);
    fixture.componentInstance.brakeReleased.subscribe(released);
    const button = fixture.nativeElement.querySelector('.hold-button') as HTMLButtonElement;
    const event = new MouseEvent('pointerdown', { bubbles: true });
    button.dispatchEvent(event);
    expect(pressed).toHaveBeenCalledExactlyOnceWith(event);
    expect(event.target).toBe(button);
    for (const [index, type] of ['pointerup', 'pointercancel', 'lostpointercapture'].entries()) {
      button.dispatchEvent(new Event(type, { bubbles: true }));
      expect(released).toHaveBeenCalledTimes(index + 1);
    }
  });
});
