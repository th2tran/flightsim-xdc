import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import type { AppComponent } from './app.component';

export type HudState = Pick<AppComponent,
  'heading' | 'headingMarks' | 'headingMark' | 'knots' | 'feet' | 'aglFeet' |
  'bankDegrees' | 'pitchDegrees' | 'pitchMarks' | 'combat' | 'graphics' |
  'flightPath' | 'aircraft' | 'vsi' | 'warning' | 'started' | 'targets'>;

@Component({
  selector: 'app-hud',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './hud.component.html',
})
export class HudComponent {
  @Input({ required: true }) deck!: HudState;
  @Output() targetSelected = new EventEmitter<number>();
}
