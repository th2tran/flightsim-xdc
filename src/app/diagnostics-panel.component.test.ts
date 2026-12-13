import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiagnosticsPanelComponent } from './diagnostics-panel.component';
import { ConsoleDiagnostics } from './diagnostics';

describe('diagnostics panel', () => {
  let panel: DiagnosticsPanelComponent;
  let diagnostics: ConsoleDiagnostics;

  beforeEach(() => {
    panel = new DiagnosticsPanelComponent();
    diagnostics = new ConsoleDiagnostics();
    panel.diagnostics = diagnostics;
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
});
