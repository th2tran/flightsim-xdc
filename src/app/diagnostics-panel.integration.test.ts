// @vitest-environment jsdom
import '@angular/compiler';
import { ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConsoleDiagnostics } from './diagnostics';
import { DiagnosticsPanelComponent } from './diagnostics-panel.component';

describe('diagnostics autoscroll integration', () => {
  let fixture: ComponentFixture<DiagnosticsPanelComponent>;
  let diagnostics: ConsoleDiagnostics;

  beforeAll(async () => {
    await resolveComponentResources(async url => readFileSync(new URL(url, import.meta.url), 'utf8'));
    TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [DiagnosticsPanelComponent] }).compileComponents();
    diagnostics = new ConsoleDiagnostics();
    fixture = TestBed.createComponent(DiagnosticsPanelComponent);
    fixture.componentRef.setInput('diagnostics', diagnostics);
    fixture.detectChanges();
  });

  afterEach(() => {
    diagnostics.stop();
    vi.restoreAllMocks();
    fixture.destroy();
    TestBed.resetTestingModule();
  });

  afterAll(() => TestBed.resetTestEnvironment());

  function refresh(): void {
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  }

  it('filters displayed and downloadable levels without discarding captured messages', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'debug').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    diagnostics.start();
    console.log('normal');
    console.debug('detail');
    console.warn('caution');
    console.error('failure');
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.diagnostics-toggle')!.click();
    refresh();
    const textarea = root.querySelector<HTMLTextAreaElement>('textarea')!;
    const checkboxes = [...root.querySelectorAll<HTMLInputElement>('[aria-label="Filter log levels"] input')];
    expect(checkboxes).toHaveLength(4);
    expect(checkboxes.every(box => box.checked)).toBe(true);
    checkboxes[0].click();
    checkboxes[1].click();
    checkboxes[2].click();
    refresh();
    expect(textarea.value).toContain('ERROR failure');
    expect(textarea.value).not.toContain('normal');
    expect(textarea.value).not.toContain('detail');
    expect(textarea.value).not.toContain('caution');
    expect(fixture.componentInstance.filteredText).toBe(textarea.value);
    checkboxes[0].click();
    refresh();
    expect(textarea.value).toContain('normal');
  });

  it('docks on every side, resizes and retains layout when reopened', () => {
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.diagnostics-toggle')!.click();
    refresh();
    const panel = root.querySelector<HTMLElement>('#diagnostics-panel')!;
    expect(panel.dataset.dock).toBe('bottom');
    const sides = root.querySelectorAll<HTMLButtonElement>('[aria-label="Dock log panel"] button');
    expect(sides).toHaveLength(4);
    for (const side of sides) {
      side.click();
      refresh();
      expect(panel.dataset.dock).toBe(side.textContent?.trim());
      expect(side.getAttribute('aria-pressed')).toBe('true');
      expect([...sides].filter(button => button.getAttribute('aria-pressed') === 'true')).toHaveLength(1);
    }
    const slider = root.querySelector<HTMLInputElement>('[aria-label="Log panel size"]')!;
    expect([slider.min, slider.max, slider.step]).toEqual(['20', '85', '1']);
    for (const size of ['20', '65', '85']) {
      slider.value = size;
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      refresh();
      expect(panel.style.getPropertyValue('--panel-size')).toBe(`${size}%`);
    }
    root.querySelector<HTMLButtonElement>('.diagnostics-toggle')!.click();
    refresh();
    root.querySelector<HTMLButtonElement>('.diagnostics-toggle')!.click();
    refresh();
    const reopened = root.querySelector<HTMLElement>('#diagnostics-panel')!;
    expect(reopened.dataset.dock).toBe('left');
    expect(reopened.style.getPropertyValue('--panel-size')).toBe('85%');
  });

  it('follows rendered entries, preserves the reader position when disabled, and resumes on re-enabling', () => {
    const root: HTMLElement = fixture.nativeElement;
    diagnostics.text = 'earlier entries';
    root.querySelector<HTMLButtonElement>('.diagnostics-toggle')!.click();
    refresh();
    const textarea = root.querySelector<HTMLTextAreaElement>('textarea')!;
    let height = 300;
    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, get: () => height });
    const toggle = [...root.querySelectorAll<HTMLButtonElement>('.diagnostics-actions button')]
      .find(button => button.textContent?.includes('AUTOSCROLL'))!;
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    diagnostics.text += '\nnew entry';
    refresh();
    expect(textarea.value).toBe(diagnostics.text);
    expect(textarea.scrollTop).toBe(300);
    toggle.click();
    refresh();
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    textarea.scrollTop = 42;
    diagnostics.text += '\nanother entry';
    height = 500;
    refresh();
    expect(textarea.value).toBe(diagnostics.text);
    expect(textarea.scrollTop).toBe(42);
    toggle.click();
    refresh();
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(textarea.scrollTop).toBe(500);
    root.querySelector<HTMLButtonElement>('.diagnostics-toggle')!.click();
    refresh();
    expect(root.querySelector('textarea')).toBeNull();
    diagnostics.text += '\nwhile closed';
    root.querySelector<HTMLButtonElement>('.diagnostics-toggle')!.click();
    refresh();
    expect(root.querySelector<HTMLTextAreaElement>('textarea')!.value).toBe(diagnostics.text);
  });
});
