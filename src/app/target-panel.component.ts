import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import type { AppComponent } from './app.component';

export type TargetPanelState = Pick<AppComponent, 'combat' | 'targetRange' | 'targetBearing'>;

@Component({
  selector: 'app-target-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './target-panel.component.html',
  styles: ':host { display: contents; }',
})
export class TargetPanelComponent {
  @Input({ required: true }) deck!: TargetPanelState;
  @Output() targetRequested = new EventEmitter<void>();
}
