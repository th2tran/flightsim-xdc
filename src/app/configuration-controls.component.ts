import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import type { Aircraft } from './sim/flight';

export type ConfigurationControlsState = Pick<Aircraft, 'gear' | 'flaps' | 'controls'>;

@Component({
  selector: 'app-configuration-controls',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './configuration-controls.component.html',
  styles: ':host { display: contents; }',
})
export class ConfigurationControlsComponent {
  @Input({ required: true }) aircraft!: ConfigurationControlsState;
  @Output() gearToggled = new EventEmitter<void>();
  @Output() flapsToggled = new EventEmitter<void>();
  @Output() brakePressed = new EventEmitter<PointerEvent>();
  @Output() brakeReleased = new EventEmitter<void>();
}
