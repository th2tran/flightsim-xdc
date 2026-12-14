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
