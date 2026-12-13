import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import type { AppComponent } from './app.component';

export type CombatControlsState = Pick<AppComponent, 'aircraft' | 'combat' | 'running'>;

@Component({
  selector: 'app-combat-controls',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './combat-controls.component.html',
  styles: ':host { display: contents; }',
})
export class CombatControlsComponent {
  @Input({ required: true }) deck!: CombatControlsState;
  @Output() missileRequested = new EventEmitter<void>();
  @Output() flareRequested = new EventEmitter<void>();
  @Output() gunPressed = new EventEmitter<PointerEvent>();
  @Output() gunReleased = new EventEmitter<PointerEvent>();
}
