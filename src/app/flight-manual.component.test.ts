// @vitest-environment jsdom
import '@angular/compiler';
import { ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlightManualComponent } from './flight-manual.component';

describe('flight manual component', () => {
  let fixture: ComponentFixture<FlightManualComponent>;

  beforeAll(async () => {
    await resolveComponentResources(async url => readFileSync(new URL(url, import.meta.url), 'utf8'));
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [FlightManualComponent] }).compileComponents();
    fixture = TestBed.createComponent(FlightManualComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  afterAll(() => TestBed.resetTestEnvironment());

  it('renders the accessible manual and all handbook sections', () => {
    const root: HTMLElement = fixture.nativeElement;
    const dialog = root.querySelector<HTMLElement>('.manual')!;
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBe('manual-title');
    expect(dialog.querySelector('#manual-title')?.textContent).toBe('Know your aircraft.');
    expect([...dialog.querySelectorAll('h3')].map(heading => heading.textContent)).toEqual([
      '01 / FLIGHT CONTROLS', '02 / ENGAGEMENT', '03 / TAKEOFF & RECOVERY', '04 / READ THE SKY',
    ]);
    expect(dialog.querySelector('.manual-footer')?.textContent).toContain('NOT FOR REAL-WORLD TRAINING');
  });

  it('emits a close event from both controls', () => {
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('[aria-label="Close flight manual"]')!.click();
    expect(closed).toHaveBeenCalledTimes(1);
    root.querySelector<HTMLButtonElement>('.manual-footer button')!.click();
    expect(closed).toHaveBeenCalledTimes(2);
  });
});
