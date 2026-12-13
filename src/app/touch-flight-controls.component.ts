import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import type { AppComponent } from './app.component';

export type TouchFlightControlsState = Pick<AppComponent, 'stickKnobX' | 'stickKnobY'>;
export interface RudderPointer {
  event: PointerEvent;
  direction: -1 | 1;
}

@Component({
  selector: 'app-touch-flight-controls',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './touch-flight-controls.component.html',
})
export class TouchFlightControlsComponent {
  @Input({ required: true }) deck!: TouchFlightControlsState;
  @Output() stickPressed = new EventEmitter<PointerEvent>();
  @Output() stickMoved = new EventEmitter<PointerEvent>();
  @Output() stickReleased = new EventEmitter<PointerEvent>();
  @Output() rudderPressed = new EventEmitter<RudderPointer>();
  @Output() rudderReleased = new EventEmitter<PointerEvent>();
  @Output() targetRequested = new EventEmitter<void>();
}
