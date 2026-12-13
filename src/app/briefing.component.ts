import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { AircraftPreviewComponent } from './aircraft-preview.component';
import type { AppComponent } from './app.component';

export type BriefingState = Pick<AppComponent,
  'airframes' | 'best' | 'campaignBogeyOptions' | 'campaignBogeys' | 'campaignMode' |
  'clearPilotRecord' | 'confirmClearPilotRecord' | 'interceptDifficulty' | 'network' |
  'peerList' | 'peerStatus' | 'pilotStats' | 'pilotStatsError' | 'resume' | 'runwayStart' |
  'scenario' | 'selectedAirframe' | 'showHelp' | 'start' | 'startAltitudeFeet' |
  'started' | 'startSpeedKnots' | 'version'>;

@Component({
  selector: 'app-briefing',
  standalone: true,
  imports: [DecimalPipe, AircraftPreviewComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './briefing.component.html',
  styles: ':host { display: contents; }',
})
export class BriefingComponent {
  @Input({ required: true }) deck!: BriefingState;
}
