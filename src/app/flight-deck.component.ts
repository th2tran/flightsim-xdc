import { DecimalPipe, UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, Input, ViewChild } from '@angular/core';
import { FlightDialogsComponent } from './flight-dialogs.component';
import { AudioSettingsComponent } from './audio-settings.component';
import { HudComponent } from './hud.component';
import { ThrottlePanelComponent } from './throttle-panel.component';
import { ConfigurationControlsComponent } from './configuration-controls.component';
import { RadarPanelComponent } from './radar-panel.component';
import { TargetPanelComponent } from './target-panel.component';
import { CombatControlsComponent } from './combat-controls.component';
import { TouchFlightControlsComponent } from './touch-flight-controls.component';
import type { AppComponent } from './app.component';

@Component({
  selector: 'app-flight-deck',
  standalone: true,
  imports: [DecimalPipe, UpperCasePipe, FlightDialogsComponent, AudioSettingsComponent, HudComponent, ThrottlePanelComponent, ConfigurationControlsComponent, RadarPanelComponent, TargetPanelComponent, CombatControlsComponent, TouchFlightControlsComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './flight-deck.component.html',
  styles: ':host { display: block; width: 100%; height: 100%; }',
})
export class FlightDeckComponent {
  @Input({ required: true }) deck!: AppComponent;
  @ViewChild('world', { static: true }) canvas!: ElementRef<HTMLCanvasElement>;
}
