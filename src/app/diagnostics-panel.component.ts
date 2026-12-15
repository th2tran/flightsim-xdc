import { AfterViewChecked, ChangeDetectionStrategy, Component, DoCheck, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { ConsoleDiagnostics, DIAGNOSTIC_LEVELS, DiagnosticLevel } from './diagnostics';

@Component({
  selector: 'app-diagnostics-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './diagnostics-panel.component.html',
  styleUrl: './diagnostics-panel.component.scss',
})
export class DiagnosticsPanelComponent implements DoCheck, AfterViewChecked {
  @Input({ required: true }) diagnostics!: ConsoleDiagnostics;
  @Input({ required: true }) renderingEnabled = true;
  @Output() renderingToggle = new EventEmitter<void>();
  @ViewChild('logText') logText?: ElementRef<HTMLTextAreaElement>;

  open = false;
  autoScroll = true;
  dock: 'top' | 'right' | 'bottom' | 'left' = 'bottom';
  size = 50;
  readonly dockSides = ['top', 'right', 'bottom', 'left'] as const;
  readonly levels = DIAGNOSTIC_LEVELS;
  readonly visibleLevels = new Set<DiagnosticLevel>(DIAGNOSTIC_LEVELS);
  get filteredText(): string { return this.diagnostics.filteredText(this.visibleLevels); }
  private lastText = '';
  private lastTextarea?: HTMLTextAreaElement;
  private previousScrollTop = 0;
  storageError = '';

  constructor() {
    this.restoreSize();
    try {
      const saved = localStorage.getItem('machstrike-log-levels');
      if (saved === null) return;
      const levels: unknown = JSON.parse(saved);
      if (!Array.isArray(levels) || !levels.every(level => DIAGNOSTIC_LEVELS.some(valid => valid === level))) {
        throw new Error('Invalid saved log levels');
      }
      this.visibleLevels.clear();
      for (const level of DIAGNOSTIC_LEVELS) {
        if (levels.includes(level)) this.visibleLevels.add(level);
      }
    } catch (error: unknown) {
      console.warn('Unable to restore log levels', error);
      this.storageError = 'Saved log levels could not be restored in this host.';
    }
  }

  private restoreSize(): void {
    try {
      const saved = localStorage.getItem('machstrike-log-size');
      if (saved === null) return;
      const size = Number(saved);
      if (!Number.isInteger(size) || size < 20 || size > 85) throw new Error('Invalid saved log panel size');
      this.size = size;
    } catch (error: unknown) {
      console.warn('Unable to restore log panel size', error);
      this.storageError = 'Saved log panel size could not be restored in this host.';
    }
  }

  setSize(size: number): void {
    this.size = size;
    try {
      localStorage.setItem('machstrike-log-size', String(size));
      this.storageError = '';
    } catch (error: unknown) {
      console.warn('Unable to save log panel size', error);
      this.storageError = 'Log panel size could not be saved in this host.';
    }
  }

  ngDoCheck(): void {
    const textarea = this.logText?.nativeElement;
    if (!this.autoScroll && textarea && textarea === this.lastTextarea && this.filteredText !== this.lastText) {
      this.previousScrollTop = textarea.scrollTop;
    }
  }

  ngAfterViewChecked(): void {
    const textarea = this.logText?.nativeElement;
    if (!textarea) {
      this.lastTextarea = undefined;
      return;
    }
    if (textarea !== this.lastTextarea || this.filteredText !== this.lastText) {
      if (this.autoScroll) textarea.scrollTop = textarea.scrollHeight;
      else if (textarea === this.lastTextarea) textarea.scrollTop = this.previousScrollTop;
      this.lastText = this.filteredText;
      this.lastTextarea = textarea;
    }
  }

  toggleAutoScroll(): void {
    this.autoScroll = !this.autoScroll;
    if (this.autoScroll && this.logText) this.logText.nativeElement.scrollTop = this.logText.nativeElement.scrollHeight;
  }

  toggleOpen(): void { this.open = !this.open; }

  close(): void { this.open = false; }

  toggleRecording(): void {
    if (this.diagnostics.active) this.diagnostics.stop();
    else this.diagnostics.start();
  }

  selectAll(textarea: HTMLTextAreaElement): void {
    textarea.focus();
    textarea.select();
  }

  toggleRendering(): void { this.renderingToggle.emit(); }

  toggleLevel(level: DiagnosticLevel): void {
    if (this.visibleLevels.has(level)) this.visibleLevels.delete(level);
    else this.visibleLevels.add(level);
    try {
      localStorage.setItem('machstrike-log-levels', JSON.stringify([...this.visibleLevels]));
      this.storageError = '';
    } catch (error: unknown) {
      console.warn('Unable to save log levels', error);
      this.storageError = 'Log levels could not be saved in this host.';
    }
  }

  download(): void {
    const url = URL.createObjectURL(new Blob([this.filteredText], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'machstrike-diagnostics.log';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
