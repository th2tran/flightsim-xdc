import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { ConsoleDiagnostics } from './diagnostics';

@Component({
  selector: 'app-diagnostics-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './diagnostics-panel.component.html',
  styleUrl: './diagnostics-panel.component.scss',
})
export class DiagnosticsPanelComponent {
  @Input({ required: true }) diagnostics!: ConsoleDiagnostics;
  @Input({ required: true }) renderingEnabled = true;
  @Output() renderingToggle = new EventEmitter<void>();

  open = false;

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

  download(): void {
    const url = URL.createObjectURL(new Blob([this.diagnostics.text], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'machstrike-diagnostics.log';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
