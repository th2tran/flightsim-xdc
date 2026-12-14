import { DecimalPipe, UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import type { AppComponent } from './app.component';

export type AudioSettingsState = Pick<AppComponent,
  'music' | 'sound' | 'musicCues' | 'musicDescription' | 'audioError' | 'effectsError' | 'radioError' | 'audioSettingsError'>;

@Component({
  selector: 'app-audio-settings',
  standalone: true,
  imports: [DecimalPipe, UpperCasePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './audio-settings.component.html',
  styles: ':host { display: contents; }',
})
export class AudioSettingsComponent {
  @Input({ required: true }) state!: AudioSettingsState;
  @Output() closed = new EventEmitter<void>();
  @Output() musicToggled = new EventEmitter<void>();
  @Output() effectsToggled = new EventEmitter<void>();
  @Output() musicCueChanged = new EventEmitter<Event>();
  @Output() musicVolumeChanged = new EventEmitter<Event>();
  @Output() effectsVolumeChanged = new EventEmitter<Event>();
}
