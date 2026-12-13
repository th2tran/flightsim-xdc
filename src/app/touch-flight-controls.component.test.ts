// @vitest-environment jsdom
import '@angular/compiler';
import { ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TouchFlightControlsComponent } from './touch-flight-controls.component';

describe('touch flight controls component', () => {
  let fixture: ComponentFixture<TouchFlightControlsComponent>;
  let deck: { stickKnobX: number; stickKnobY: number };

  beforeAll(async () => {
    await resolveComponentResources(async url => readFileSync(new URL(url, import.meta.url), 'utf8'));
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TouchFlightControlsComponent] }).compileComponents();
    deck = { stickKnobX: 0, stickKnobY: 0 };
    fixture = TestBed.createComponent(TouchFlightControlsComponent);
    fixture.componentRef.setInput('deck', deck);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  afterAll(() => TestBed.resetTestEnvironment());

  it('reflects changing stick position and replacement state', () => {
    const knob = fixture.nativeElement.querySelector('.stick-knob') as HTMLElement;
    expect(fixture.componentInstance.deck).toBe(deck);
    expect(knob.style.transform).toBe('translate(0px)');
    deck.stickKnobX = 0.5;
    deck.stickKnobY = -1;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(knob.style.transform).toBe('translate(21px, -42px)');
    fixture.componentRef.setInput('deck', { stickKnobX: -1, stickKnobY: 0.5 });
    fixture.detectChanges();
    expect(knob.style.transform).toBe('translate(-42px, 21px)');
  });

  it('emits the original stick pointer event for press, movement and every release path', () => {
    const stick = fixture.nativeElement.querySelector('.flight-stick') as HTMLElement;
    const pressed = vi.fn();
    const moved = vi.fn();
    const released = vi.fn();
    fixture.componentInstance.stickPressed.subscribe(pressed);
    fixture.componentInstance.stickMoved.subscribe(moved);
    fixture.componentInstance.stickReleased.subscribe(released);
    const down = new MouseEvent('pointerdown', { bubbles: true });
    const move = new MouseEvent('pointermove', { bubbles: true });
    stick.dispatchEvent(down);
    stick.dispatchEvent(move);
    expect(pressed).toHaveBeenCalledExactlyOnceWith(down);
    expect(moved).toHaveBeenCalledExactlyOnceWith(move);
    const releases = ['pointerup', 'pointercancel', 'lostpointercapture'].map(type => new MouseEvent(type, { bubbles: true }));
    releases.forEach(event => stick.dispatchEvent(event));
    expect(released.mock.calls.map(call => call[0])).toEqual(releases);
  });

  it('emits the correct rudder direction and all release events for both buttons', () => {
    const root: HTMLElement = fixture.nativeElement;
    const pressed = vi.fn();
    const released = vi.fn();
    fixture.componentInstance.rudderPressed.subscribe(pressed);
    fixture.componentInstance.rudderReleased.subscribe(released);
    for (const [label, direction] of [['Left rudder', -1], ['Right rudder', 1]] as const) {
      const button = root.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
      const down = new MouseEvent('pointerdown', { bubbles: true });
      button.dispatchEvent(down);
      expect(pressed).toHaveBeenLastCalledWith({ event: down, direction });
      const releases = ['pointerup', 'pointercancel', 'lostpointercapture'].map(type => new MouseEvent(type, { bubbles: true }));
      releases.forEach(event => button.dispatchEvent(event));
      expect(released.mock.calls.slice(-3).map(call => call[0])).toEqual(releases);
    }
    expect(pressed).toHaveBeenCalledTimes(2);
    expect(released).toHaveBeenCalledTimes(6);
  });

  it('emits a target-cycle request', () => {
    const requested = vi.fn();
    fixture.componentInstance.targetRequested.subscribe(requested);
    (fixture.nativeElement.querySelector('.touch-target') as HTMLButtonElement).click();
    expect(requested).toHaveBeenCalledOnce();
  });
});
