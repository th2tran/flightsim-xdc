import '@angular/compiler';
import { ElementRef } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiagnosticsPanelComponent } from './diagnostics-panel.component';
import { ConsoleDiagnostics } from './diagnostics';

describe('diagnostics panel', () => {
  let panel: DiagnosticsPanelComponent;
  let diagnostics: ConsoleDiagnostics;

  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: vi.fn(() => null), setItem: vi.fn() });
    panel = new DiagnosticsPanelComponent();
    diagnostics = new ConsoleDiagnostics();
    panel.diagnostics = diagnostics;
  });

  it('persists selected levels and restores them in the next panel instance', () => {
    const saved = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    });

    panel.toggleLevel('verbose');
    panel.toggleLevel('info');
    expect([...new DiagnosticsPanelComponent().visibleLevels]).toEqual(['warning', 'error']);
    panel.toggleLevel('warning');
    panel.toggleLevel('error');
    expect(new DiagnosticsPanelComponent().visibleLevels.size).toBe(0);
  });

  it('persists panel size independently of level filters and accepts slider bounds', () => {
      const saved = new Map<string, string>();
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => saved.get(key) ?? null,
        setItem: (key: string, value: string) => saved.set(key, value),
      });
      for (const size of [20, 67, 85]) {
        panel.setSize(size);
        expect(new DiagnosticsPanelComponent().size).toBe(size);
      }
      panel.toggleLevel('verbose');
      const restored = new DiagnosticsPanelComponent();
      expect(restored.size).toBe(85);
      expect(restored.visibleLevels.has('verbose')).toBe(false);
    });

    it('reports invalid saved sizes and failed writes without blocking resizing', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => key === 'machstrike-log-size' ? '99' : null,
        setItem: () => { throw new Error('Storage denied'); },
      });
      const restored = new DiagnosticsPanelComponent();
      expect(restored.size).toBe(50);
      expect(restored.storageError).toContain('restored');
      restored.setSize(65);
      expect(restored.size).toBe(65);
      expect(restored.storageError).toContain('saved');
    });

  it('reports invalid or unavailable storage while keeping filtering usable', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => key === 'machstrike-log-levels' ? '["invalid"]' : null,
      setItem: () => { throw new Error('Storage denied'); },
    });
    const restored = new DiagnosticsPanelComponent();
    expect(restored.visibleLevels.size).toBe(4);
    expect(restored.storageError).toContain('restored');
    restored.toggleLevel('info');
    expect(restored.visibleLevels.has('info')).toBe(false);
    expect(restored.storageError).toContain('saved');
    expect(warning).toHaveBeenCalledTimes(2);
  });

  afterEach(() => {
    diagnostics.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('opens, closes and continues recording while closed', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    expect(panel.open).toBe(false);
    panel.toggleOpen();
    expect(panel.open).toBe(true);
    panel.toggleRecording();
    expect(diagnostics.active).toBe(true);
    panel.close();
    console.log('captured while closed');
    expect(panel.open).toBe(false);
    expect(diagnostics.text).toContain('captured while closed');
    panel.toggleOpen();
    panel.toggleRecording();
    console.log('not captured while frozen');
    expect(diagnostics.text).not.toContain('not captured while frozen');
    panel.toggleRecording();
    console.log('captured after resuming');
    expect(diagnostics.text).toContain('captured after resuming');
    panel.toggleOpen();
    expect(panel.open).toBe(false);
  });

  it('focuses and selects the log text', () => {
    const textarea = { focus: vi.fn(), select: vi.fn() } as unknown as HTMLTextAreaElement;
    panel.selectAll(textarea);
    expect(textarea.focus).toHaveBeenCalledOnce();
    expect(textarea.select).toHaveBeenCalledOnce();
    expect(vi.mocked(textarea.focus).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(textarea.select).mock.invocationCallOrder[0]);
  });

  it('follows new log text only while autoscroll is enabled', () => {
    const textarea = { scrollTop: 0, scrollHeight: 100 };
    panel.ngDoCheck();
    panel.ngAfterViewChecked();
    panel.logText = new ElementRef(textarea as HTMLTextAreaElement);
    panel.ngDoCheck();
    panel.ngAfterViewChecked();
    expect(textarea.scrollTop).toBe(100);
    textarea.scrollTop = 20;
    panel.ngDoCheck();
    panel.ngAfterViewChecked();
    expect(textarea.scrollTop).toBe(20);
    diagnostics.text = 'new entry';
    textarea.scrollHeight = 200;
    panel.ngDoCheck();
    panel.ngAfterViewChecked();
    expect(textarea.scrollTop).toBe(200);
    panel.toggleAutoScroll();
    expect(panel.autoScroll).toBe(false);
    textarea.scrollTop = 30;
    diagnostics.text = 'another entry';
    panel.ngDoCheck();
    textarea.scrollTop = 200;
    panel.ngAfterViewChecked();
    expect(textarea.scrollTop).toBe(30);
    panel.toggleAutoScroll();
    expect(textarea.scrollTop).toBe(200);
    panel.logText = undefined;
    panel.ngAfterViewChecked();
    panel.toggleAutoScroll();
    panel.toggleAutoScroll();
    panel.logText = new ElementRef(textarea as HTMLTextAreaElement);
    textarea.scrollTop = 0;
    panel.ngAfterViewChecked();
    expect(textarea.scrollTop).toBe(200);
  });

  it('does not force a scroll when a panel is opened with autoscroll disabled', () => {
    panel.toggleAutoScroll();
    const textarea = { scrollTop: 12, scrollHeight: 100 } as HTMLTextAreaElement;
    panel.logText = new ElementRef(textarea);
    panel.ngDoCheck();
    panel.ngAfterViewChecked();
    expect(textarea.scrollTop).toBe(12);
  });

  it('requests a rendering toggle without changing the input', () => {
    const listener = vi.fn();
    panel.renderingToggle.subscribe(listener);
    panel.renderingEnabled = true;
    panel.toggleRendering();
    expect(listener).toHaveBeenCalledOnce();
    expect(panel.renderingEnabled).toBe(true);
  });

  it('downloads the captured log and revokes its object URL', async () => {
    vi.useFakeTimers();
    diagnostics.text = 'captured log text';
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:diagnostics');
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const link = { href: '', download: '', click: vi.fn(), remove: vi.fn() };
    const appendChild = vi.fn();
    vi.stubGlobal('document', { createElement: vi.fn(() => link), body: { appendChild } });

    panel.download();

    const blob = createObjectURL.mock.calls[0][0];
    expect(blob.type).toBe('text/plain');
    expect(await blob.text()).toBe('captured log text');
    expect(link.href).toBe('blob:diagnostics');
    expect(link.download).toBe('machstrike-diagnostics.log');
    expect(appendChild).toHaveBeenCalledWith(link);
    expect(link.click).toHaveBeenCalledOnce();
    expect(link.remove).toHaveBeenCalledOnce();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:diagnostics');
  });

  it('downloads only selected levels while preserving the full history', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    diagnostics.start();
    console.log('hidden');
    console.error('visible');
    panel.toggleLevel('info');
    panel.toggleLevel('verbose');
    panel.toggleLevel('warning');
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:diagnostics');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const link = { href: '', download: '', click: vi.fn(), remove: vi.fn() };
    vi.stubGlobal('document', { createElement: vi.fn(() => link), body: { appendChild: vi.fn() } });
    panel.download();
    const content = await createObjectURL.mock.calls[0][0].text();
    expect(content).toContain('ERROR visible');
    expect(content).not.toContain('hidden');
    expect(diagnostics.text).toContain('INFO hidden');
    vi.advanceTimersByTime(1000);
  });
});
