// @vitest-environment jsdom
import '@angular/compiler';
import { ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Aircraft } from './sim/flight';
import { AIRFRAMES } from './sim/airframes';
import { ThrottlePanelComponent } from './throttle-panel.component';

describe('throttle panel component', () => {
  let fixture: ComponentFixture<ThrottlePanelComponent>;
  let aircraft: Aircraft;

  beforeAll(async () => {
    await resolveComponentResources(async url => readFileSync(new URL(url, import.meta.url), 'utf8'));
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ThrottlePanelComponent] }).compileComponents();
    aircraft = new Aircraft();
    fixture = TestBed.createComponent(ThrottlePanelComponent);
    fixture.componentRef.setInput('aircraft', aircraft);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  afterAll(() => TestBed.resetTestEnvironment());

  function refresh(): void {
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  }

  it('displays throttle, fuel and fuel capacity and refreshes mutable aircraft state', () => {
    aircraft.controls.throttle = 0.53;
    aircraft.fuel = aircraft.airframe.fuel / 2;
    refresh();
    const root: HTMLElement = fixture.nativeElement;
    const slider = root.querySelector<HTMLInputElement>('.throttle-slider')!;
    const fuelBar = root.querySelector<HTMLElement>('.fuel-bar span')!;
    expect(fixture.componentInstance.aircraft).toBe(aircraft);
    expect(root.querySelector('.throttle-value')?.textContent).toBe('53%MIL');
    expect(slider.value).toBe('53');
    expect(slider.getAttribute('min')).toBe('0');
    expect(slider.getAttribute('max')).toBe('100');
    expect(slider.getAttribute('step')).toBe('1');
    expect(root.querySelector('.fuel-line strong')?.textContent).toContain(`${Math.round(aircraft.fuel).toLocaleString('en-US')} KG`);
    expect(fuelBar.style.width).toBe('50%');

    aircraft.controls.throttle = 0;
    aircraft.fuel = 0;
    refresh();
    expect(root.querySelector('.throttle-value')?.textContent).toBe('0%MIL');
    expect(slider.value).toBe('0');
    expect(fuelBar.style.width).toBe('0%');
  });

  it('shows afterburner only above the exact 88 percent threshold', () => {
    const root: HTMLElement = fixture.nativeElement;
    aircraft.controls.throttle = 0.88;
    refresh();
    const mode = root.querySelector<HTMLElement>('.throttle-value > span')!;
    expect(mode.textContent).toBe('MIL');
    expect(mode.classList.contains('burning')).toBe(false);
    aircraft.controls.throttle = 0.8801;
    refresh();
    expect(mode.textContent).toBe('A / B');
    expect(mode.classList.contains('burning')).toBe(true);
    aircraft.controls.throttle = 1;
    refresh();
    expect(root.querySelector('.throttle-value')?.textContent).toBe('100%A / B');
  });

  it('updates fuel percentage when the aircraft input changes', () => {
    const otherAircraft = new Aircraft();
    otherAircraft.airframe = AIRFRAMES[1];
    otherAircraft.fuel = otherAircraft.airframe.fuel / 4;
    otherAircraft.controls.throttle = 0.25;
    fixture.componentRef.setInput('aircraft', otherAircraft);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector<HTMLElement>('.fuel-bar span')!.style.width).toBe('25%');
    expect(root.querySelector<HTMLInputElement>('.throttle-slider')!.value).toBe('25');
    expect(root.querySelector('.fuel-line strong')?.textContent).toContain(`${Math.round(otherAircraft.fuel).toLocaleString('en-US')} KG`);
  });

  it('emits the original slider event without changing the aircraft', () => {
    const listener = vi.fn();
    fixture.componentInstance.throttleInput.subscribe(listener);
    const slider = fixture.nativeElement.querySelector('.throttle-slider') as HTMLInputElement;
    const initial = aircraft.controls.throttle;
    slider.value = '75';
    const event = new Event('input', { bubbles: true });
    slider.dispatchEvent(event);
    expect(listener).toHaveBeenCalledExactlyOnceWith(event);
    expect(event.target).toBe(slider);
    expect(aircraft.controls.throttle).toBe(initial);
  });
});
