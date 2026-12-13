import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import type { AppComponent } from './app.component';

export type RadarPanelState = Pick<AppComponent,
  'radarRangeKm' | 'radarBase' | 'radar' | 'radarMissiles' |
  'combat' | 'baseBearing' | 'baseDistance'>;

@Component({
  selector: 'app-radar-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './radar-panel.component.html',
})
export class RadarPanelComponent {
  @Input({ required: true }) deck!: RadarPanelState;
  @Output() rangeChange = new EventEmitter<void>();
}
