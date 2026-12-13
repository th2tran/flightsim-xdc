import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import type { AppComponent } from './app.component';
import { BriefingComponent, type BriefingState } from './briefing.component';
import { FlightManualComponent } from './flight-manual.component';

export type FlightDialogsState = BriefingState & Pick<AppComponent,
  'error' | 'help' | 'menu' | 'aircraft' | 'activeScenario' | 'combat' | 'elapsed' |
  'score' | 'networkLive' | 'reload' | 'openMenu'>;

@Component({
  selector: 'app-flight-dialogs',
  standalone: true,
  imports: [BriefingComponent, FlightManualComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './flight-dialogs.component.html',
  styles: ':host { display: contents; }',
})
export class FlightDialogsComponent {
  @Input({ required: true }) deck!: FlightDialogsState;
}
