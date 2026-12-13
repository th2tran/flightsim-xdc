import { Component, EventEmitter, Output } from '@angular/core';

@Component({
  selector: 'app-flight-manual',
  standalone: true,
  templateUrl: './flight-manual.component.html',
  styles: ':host { display: contents; }',
})
export class FlightManualComponent {
  @Output() closed = new EventEmitter<void>();
}
