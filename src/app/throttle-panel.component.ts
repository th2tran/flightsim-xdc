import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import type { Aircraft } from './sim/flight';

export type ThrottlePanelState = Pick<Aircraft, 'controls' | 'fuel' | 'airframe'>;

@Component({
  selector: 'app-throttle-panel',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './throttle-panel.component.html',
})
export class ThrottlePanelComponent {
  @Input({ required: true }) aircraft!: ThrottlePanelState;
  @Output() throttleInput = new EventEmitter<Event>();
}
