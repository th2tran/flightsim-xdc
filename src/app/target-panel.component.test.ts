// @vitest-environment jsdom
import '@angular/compiler';
import { ChangeDetectorRef, NgZone, ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app.component';
import { TargetPanelComponent } from './target-panel.component';

describe('target panel component', () => {
  let fixture: ComponentFixture<TargetPanelComponent>;
  let app: AppComponent;

  beforeAll(async () => {
    await resolveComponentResources(async url => readFileSync(new URL(url, import.meta.url), 'utf8'));
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(async () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false }) });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    await TestBed.configureTestingModule({ imports: [TargetPanelComponent] }).compileComponents();
    app = new AppComponent({} as NgZone, { detectChanges: vi.fn() } as unknown as ChangeDetectorRef);
    fixture = TestBed.createComponent(TargetPanelComponent);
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

  it('displays no contact and emits a request to cycle target', () => {
    const root: HTMLElement = fixture.nativeElement;
    expect(fixture.componentInstance.deck).toBe(app);
    expect(root.querySelector('.target-panel > strong')?.textContent).toContain('NO CONTACT');
    expect(root.querySelector('.target-panel > strong')?.textContent).toContain('-- KM');
    expect(root.querySelector('.target-meta')?.textContent).toContain('SEARCH');
    expect(root.querySelector<HTMLElement>('.lock-bar span')!.style.width).toBe('0%');
    const listener = vi.fn();
    fixture.componentInstance.targetRequested.subscribe(listener);
    root.querySelector<HTMLButtonElement>('[aria-label="Cycle target"]')!.click();
    expect(listener).toHaveBeenCalledOnce();
    expect(app.combat.target).toBeUndefined();
  });

  it('updates target, range, bearing and exact lock thresholds with mutable state', () => {
    app.combat.reset('intercept', app.aircraft);
    const target = app.combat.bogeys[0];
    vi.spyOn(app.combat, 'target', 'get').mockReturnValue(target);
    vi.spyOn(app, 'targetRange', 'get').mockReturnValue('4.2');
    vi.spyOn(app, 'targetBearing', 'get').mockReturnValue('085°');
    const root: HTMLElement = fixture.nativeElement;
    const status = () => root.querySelector('.target-meta span')?.textContent;
    app.combat.lock = 0.01;
    refresh();
    expect(root.querySelector('.target-panel > strong')?.textContent).toContain(`BANDIT ${target.id}`);
    expect(root.querySelector('.target-panel > strong')?.textContent).toContain('4.2 KM');
    expect(root.querySelectorAll('.target-meta span')[1].textContent).toBe('085°');
    expect(root.querySelector<HTMLElement>('.lock-bar span')!.style.width).toBe('1%');
    expect(status()).toBe('ACQUIRING...');
    app.combat.lock = 0.999;
    refresh();
    expect(status()).toBe('ACQUIRING...');
    app.combat.lock = 1;
    refresh();
    expect(root.querySelector<HTMLElement>('.lock-bar span')!.style.width).toBe('100%');
    expect(status()).toBe('● LOCK ACQUIRED');
    app.combat.lock = 0;
    refresh();
    expect(status()).toBe('SEARCH');
  });
});
