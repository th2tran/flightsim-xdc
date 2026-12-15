import { AfterViewInit, ChangeDetectorRef, Component, HostListener, NgZone, OnDestroy, ViewChild } from '@angular/core';
import { Aircraft, clamp, Scenario, STEP, terrainHeight } from './sim/flight';
import { compressionBlocker, TIME_SCALES } from './sim/time-compression';
import { VERSION } from '../../version.js';
import { Combat, InterceptDifficulty } from './sim/combat';
import { CAMPAIGN_BOGEYS, CAMPAIGN_ORIGIN, campaignBogeyCount, CampaignMode, CampaignSession, connectWebxdc, PeerInfo, slotOffset } from './sim/network';
import { FlightRenderer, ScreenTarget } from './sim/renderer';
import { FlightMusic, isMusicCueId, MUSIC_CUES } from './sim/music';
import { FlightSound } from './sim/sound';
import { RadioVoice } from './sim/radio-voice';
import { RADIO_CLIPS, splashLine } from './sim/radio-clips';
import { flightWarning, WARNING_LABELS } from './sim/warnings';
import { Autopilot } from './sim/autopilot';
import { FlightInstructor } from './sim/guidance';
import { FlyByWire } from './sim/fly-by-wire';
import { keyboardResponse, stickResponse } from './sim/controls';
import { AIRFRAMES, metresToFeet, msToKnots } from './sim/airframes';
import { FlightDeckComponent } from './flight-deck.component';
import { DiagnosticsPanelComponent } from './diagnostics-panel.component';
import { Vector3 } from 'three';
import { ConsoleDiagnostics, keyboardEventTiming } from './diagnostics';

const DIRECTIONAL_KEYS = [
  [['ArrowUp', 'KeyW'], ['ArrowDown', 'KeyS']],
  [['ArrowLeft', 'KeyA'], ['ArrowRight', 'KeyD']],
  [['KeyQ'], ['KeyE']],
];

const INTERCEPT_RADIO_SCRIPT = [
  { at: 0.75, line: RADIO_CLIPS.intercept.line },
  { at: 4.5, line: RADIO_CLIPS.acknowledge.line },
  { at: 8.5, line: RADIO_CLIPS.engage.line },
] as const;
const COMBAT_RADIO_SCRIPT = [
  { at: 0.75, line: RADIO_CLIPS.patrol.line },
  { at: 4.5, line: RADIO_CLIPS.ready.line },
] as const;
const NETWORK_RADIO_SCRIPT = [
  { at: 8.5, line: RADIO_CLIPS.patrol.line },
  { at: 12.5, line: RADIO_CLIPS.ready.line },
] as const;
const WINGMAN_MISSILE_CLEAR = RADIO_CLIPS.clear.line;

function isStatCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FlightDeckComponent, DiagnosticsPanelComponent],
  templateUrl: './app.component.html',
})
export class AppComponent implements AfterViewInit, OnDestroy {
  @ViewChild(FlightDeckComponent, { static: true }) flightDeck!: FlightDeckComponent;
  @ViewChild(DiagnosticsPanelComponent) diagnosticsPanel?: DiagnosticsPanelComponent;
  aircraft = new Aircraft();
  combat = new Combat();
  graphics?: FlightRenderer;
  menu = true;
  help = false;
  paused = false;
  started = false;
  welcomingBack = false;
  error = '';
  scenario: Scenario = 'intercept';
  activeScenario: Scenario = 'intercept';
  interceptDifficulty: InterceptDifficulty = 'medium';
  runwayStart = false;
  campaignBogeys = 3;
  private mode: CampaignMode = 'cooperative';
  get campaignMode(): CampaignMode { return this.mode; }
  set campaignMode(mode: CampaignMode) {
    this.mode = mode;
    this.campaignBogeys = campaignBogeyCount(mode, this.campaignBogeys);
  }
  /** Zero computer bogeys is a pure player-versus-player fight, so it is only offered in competitive mode. */
  get campaignBogeyOptions(): readonly number[] { return CAMPAIGN_BOGEYS.filter(count => count > 0 || this.mode === 'competitive'); }
  readonly network = connectWebxdc();
  readonly airframes = AIRFRAMES;
  selectedAirframe = AIRFRAMES[0];
  get startAltitudeFeet(): number { return Math.round(metresToFeet(this.selectedAirframe.start.altitude) / 100) * 100; }
  get startSpeedKnots(): number { return Math.round(msToKnots(this.selectedAirframe.start.speed) / 10) * 10; }
  touch = window.matchMedia('(pointer: coarse)').matches;
  cockpit = false;
  targets: ScreenTarget[] = [];
  flightPath = { x: 50, y: 50, visible: false };
  radar: { id: number; x: number; y: number; selected: boolean; peer: boolean; friendly: boolean }[] = [];
  radarMissiles: { id: number; x: number; y: number; trail: string }[] = [];
  radarBase = { x: 50, y: 50, pinned: false };
  readonly radarRanges = [3, 6, 12, 25];
  radarRangeIndex = 1;
  get radarRangeKm(): number { return this.radarRanges[this.radarRangeIndex]; }
  pitchMarks = [-60, -50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50, 60];
  headingMarks = [-30, -20, -10, 0, 10, 20, 30];
  stickX = 0;
  stickY = 0;
  best = 0;
  confirmClearPilotRecord = false;
  private bestScoreBaseline = 0;
  pilotStats = { lessons: 0, graduations: 0, missions: 0, kills: 0, shotDown: 0 };
  pilotStatsError = '';
  private statsWritable = true;
  private recordedLessons = 0;
  private recordedKills = 0;
  private recordedGraduation = false;
  private recordedMission = false;
  private recordedShotDown = false;
  readonly autopilot = new Autopilot();
  private readonly instructor = new FlightInstructor();
  autopilotPanel = false;
  audioPanel = false;
  audioError = '';
  effectsError = '';
  radioError = '';
  audioSettingsError = '';
  readonly musicCues = MUSIC_CUES;
  get musicDescription(): string {
    return this.musicCues.find(cue => cue.id === this.music.cue)?.description ?? '';
  }
  readonly sound = new FlightSound((error: unknown) => {
    console.warn('Flight sound effects unavailable', error);
    this.effectsError = 'Sound effects are unavailable in this host. Visual warnings remain active.';
    this.changes.detectChanges();
  });
  private readonly radioVoice = new RadioVoice(this.sound, message => {
    this.radioError = message;
    this.changes.detectChanges();
  });
  readonly music = new FlightMusic((error: unknown) => {
    console.warn('Background music unavailable', error);
    this.audioError = 'Music is unavailable in this host. Flight remains playable.';
    this.changes.detectChanges();
  });
  private animation = 0;
  private last = 0;
  readonly version = VERSION;
  private accumulator = 0;
  timeScaleIndex = 0;
  get timeScale(): number { return TIME_SCALES[this.timeScaleIndex]; }
  private lastUi = 0;
  private lastCombatExplosionId = 0;
  private lastPlayerStrikeId = 0;
  private crashRadioTimer: ReturnType<typeof setTimeout> | null = null;
  private radioScriptIndex = 0;
  private readonly radioQueue: string[] = [];
  private radioNextAt = 0;
  private radioKills = 0;
  private radioIncoming = false;
  private radioComplete = false;
  private welcomeTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly missileRadarHistory = new Map<number, Vector3[]>();
  private keys = new Set<string>();
  private stickPointer: number | null = null;
  private stickElement: HTMLElement | null = null;
  private rudder = 0;
  readonly flyByWire = new FlyByWire();
  private rudderPointer: number | null = null;
  private rudderElement: HTMLElement | null = null;
  private gunPointer: number | null = null;
  readonly diagnostics = new ConsoleDiagnostics();
  diagnostics3dEnabled = true;
  private diagnosticsTimer: ReturnType<typeof setInterval> | null = null;
  private frameCount = 0;
  private physicsCount = 0;
  private frameCosts = { simulationMs: 0, renderMs: 0, uiMs: 0, totalMs: 0, maxTotalMs: 0, maxIntervalMs: 0 };
  private repeatedKeys: Record<string, {
    count: number; firstTimestampMs: number; lastTimestampMs: number;
    outcomes: Record<string, number>;
    lastEvent?: object;
  }> = {};
  private lastKeyboardEvent: object | null = null;

  constructor(private zone: NgZone, private changes: ChangeDetectorRef) {
    this.network.onLaunch = session => {
      this.beginSortie(session);
      const host = this.network.peers.get(session.host)?.name ?? 'the host';
      this.combat.notify(`Network campaign launched by ${host}. ${session.mode === 'cooperative' ? 'Co-operative: work together' : 'Competitive: every pilot for themselves'}.`, 8);
    };
  }

  ngAfterViewInit(): void {
    this.diagnostics.start();
    console.log('[diagnostics] started', { version: this.version, userAgent: navigator.userAgent });
    this.zone.runOutsideAngular(() => {
      let lastSnapshotAt = performance.now();
      this.diagnosticsTimer = setInterval(() => {
        const snapshotAt = performance.now();
        if (this.diagnostics.active) console.debug('[flight snapshot]', this.inputSnapshot(), {
          snapshotIntervalMs: snapshotAt - lastSnapshotAt,
          lastKeyboardEvent: this.lastKeyboardEvent,
          frames: this.frameCount, physicsSteps: this.physicsCount,
          frameCosts: this.frameCostSnapshot(), repeatedKeys: this.repeatedKeys,
          controls: { ...this.aircraft.controls },
          stick: [this.stickX, this.stickY], rudder: this.rudder,
          autopilot: this.autopilot.active, speed: this.aircraft.airspeed,
          rates: this.aircraft.rates.toArray(),
          audio: { music: this.music.diagnosticSnapshot(), effects: this.sound.diagnosticSnapshot(),
            running: this.running, started: this.started, menu: this.menu, help: this.help,
            paused: this.paused, phase: this.aircraft.phase, error: this.error,
            visibility: document.visibilityState, focused: document.hasFocus() },
        });
        lastSnapshotAt = snapshotAt;
        if (this.diagnostics.active) console.debug('[audio output snapshot]', {
          music: this.music.verboseSnapshot(), effects: this.sound.verboseSnapshot(),
          running: this.running, paused: this.paused, menu: this.menu, help: this.help,
          visibility: document.visibilityState, focused: document.hasFocus(),
        });
        this.frameCount = this.physicsCount = 0;
        this.frameCosts = { simulationMs: 0, renderMs: 0, uiMs: 0, totalMs: 0, maxTotalMs: 0, maxIntervalMs: 0 };
        this.repeatedKeys = {};
        if (this.diagnosticsPanel?.open) this.changes.detectChanges();
      }, 1000);
    });
    try {
      this.graphics = new FlightRenderer(this.flightDeck.canvas.nativeElement, () => {
        this.paused = true;
        this.releaseControls();
        this.error = 'The graphics context was lost. Reopen the app to restore the renderer.';
        this.changes.detectChanges();
      });
    } catch (error: unknown) {
      console.error('Renderer initialization failed', error);
      this.error = 'WebGL 2 is unavailable. Use an up-to-date chat app or browser with hardware acceleration enabled.';
    }
    this.combat.reset('intercept', this.aircraft);
    this.restoreAudioSettings();
    this.restorePilotStats();
    try {
      const saved = Number(localStorage.getItem('machstrike-best') ?? localStorage.getItem('afterburner-best') ?? 0);
      this.best = Number.isFinite(saved) && saved >= 0 ? saved : 0;
    } catch (error: unknown) {
      console.warn('Local flight records are unavailable', error);
      this.combat.notify('Local records unavailable in this host. Flight remains fully playable.', 8);
    }
    this.zone.runOutsideAngular(() => { this.animation = requestAnimationFrame(this.frame); });
    this.changes.detectChanges();
  }

  get running(): boolean { return this.started && !this.menu && !this.help && !this.paused && !this.error && this.aircraft.phase !== 'crashed'; }
  private inputSnapshot(): object {
    return {
      running: this.running, started: this.started, menu: this.menu, help: this.help,
      paused: this.paused, error: this.error, phase: this.aircraft.phase,
      keys: [...this.keys], hidden: document.hidden, focused: document.hasFocus(),
      activeElement: document.activeElement?.tagName,
      pitchInput: this.stickKnobY, rollInput: this.stickKnobX,
    };
  }

  private recordKeyboardOutcome(event: KeyboardEvent, outcome: string): void {
    if (!this.diagnostics.active) return;
    const details = {
      ...keyboardEventTiming(event), key: event.key, code: event.code,
      repeat: event.repeat, trusted: event.isTrusted, outcome,
      target: event.target instanceof HTMLElement ? event.target.tagName : null,
      alt: event.altKey, meta: event.metaKey, shift: event.shiftKey, ctrl: event.ctrlKey,
      keys: [...this.keys], rollInput: this.stickKnobX,
      appliedRoll: this.aircraft.controls.roll,
    };
    this.lastKeyboardEvent = details;
    if (event.repeat) {
      const repeats = this.repeatedKeys[event.code];
      repeats.outcomes[outcome] = (repeats.outcomes[outcome] ?? 0) + 1;
      repeats.lastEvent = details;
    } else console.debug('[keyboard outcome]', details);
  }

  toggleDiagnosticRendering(): void {
    this.diagnostics3dEnabled = !this.diagnostics3dEnabled;
    if (!this.diagnostics3dEnabled) {
      this.targets = [];
      this.flightPath.visible = false;
    }
    console.log('[diagnostic rendering]', { enabled: this.diagnostics3dEnabled });
  }

  private frameCostSnapshot(): object {
    const frames = this.frameCount || 1;
    return {
      renderingEnabled: this.diagnostics3dEnabled,
      averageSimulationMs: this.frameCosts.simulationMs / frames,
      averageRenderMs: this.frameCosts.renderMs / frames,
      averageUiMs: this.frameCosts.uiMs / frames,
      averageTotalMs: this.frameCosts.totalMs / frames,
      maxTotalMs: this.frameCosts.maxTotalMs,
      maxIntervalMs: this.frameCosts.maxIntervalMs,
    };
  }

  @HostListener('window:error', ['$event'])
  diagnosticError(event: ErrorEvent): void {
    console.error('[window error]', event.message, event.filename, event.lineno, event.error);
  }

  @HostListener('window:unhandledrejection', ['$event'])
  diagnosticRejection(event: PromiseRejectionEvent): void {
    console.error('[unhandled rejection]', event.reason);
  }
  get knots(): number { return this.aircraft.airspeed * 1.94384; }
  get feet(): number { return this.aircraft.position.y * 3.28084; }
  get aglFeet(): number { return Math.max(0, this.aircraft.agl * 3.28084); }
  get vsi(): number { return this.aircraft.verticalSpeed * 196.85; }
  get bankDegrees(): number { return this.aircraft.bank * 180 / Math.PI + (this.graphics?.cameraBankOffset ?? 0); }
  get stickKnobX(): number { return clamp(this.keyAxis('ArrowRight', 'KeyD', 'ArrowLeft', 'KeyA') + this.stickX, -1, 1); }
  get stickKnobY(): number { return clamp(this.keyAxis('ArrowDown', 'KeyS', 'ArrowUp', 'KeyW') + this.stickY, -1, 1); }
  get heldPathLabel(): string { const degrees = Math.round(this.flyByWire.heldPath * 180 / Math.PI); return `${degrees > 0 ? '+' : ''}${degrees}°`; }
  get pitchDegrees(): number { return this.aircraft.pitch * 180 / Math.PI; }
  get heading(): string { return Math.round(this.aircraft.heading).toString().padStart(3, '0'); }
  headingMark(offset: number): string {
    const degrees = ((Math.round(this.aircraft.heading / 10) * 10 + offset) % 360 + 360) % 360;
    return degrees === 0 ? 'N' : degrees === 90 ? 'E' : degrees === 180 ? 'S' : degrees === 270 ? 'W' : degrees.toString().padStart(3, '0');
  }
  get elapsed(): string {
    const time = Math.floor(this.combat.time);
    return `${Math.floor(time / 60).toString().padStart(2, '0')}:${(time % 60).toString().padStart(2, '0')}`;
  }
  get score(): number { return this.combat.kills * 1000 + (this.aircraft.phase === 'landed' ? 500 : 0); }
  get missionName(): string {
    return this.activeScenario === 'training' ? 'Flight school' : this.activeScenario === 'intercept' ? 'Coastal intercept'
      : this.activeScenario === 'network' ? 'Network campaign' : 'Overwhelming odds';
  }
  get missionDetail(): string {
    if (this.combat.complete) return this.combat.victory && this.combat.network?.competitive ? 'CAMPAIGN WON' : 'AIRSPACE SECURED';
    if (this.activeScenario === 'training') return 'FREE FLIGHT · RUNWAY 36 / 18';
    if (this.activeScenario !== 'network') return 'OPERATION NORTHSTAR';
    const pilots = this.combat.peers.filter(peer => peer.health > 0).length + (this.aircraft.phase === 'crashed' ? 0 : 1);
    return `${this.combat.network?.competitive ? 'COMPETITIVE' : 'CO-OP'} · ${pilots} PILOT${pilots === 1 ? '' : 'S'} UP`;
  }
  /** True while this client is flying in a network campaign; the shared world keeps running even if the menu is open. */
  get networkLive(): boolean {
    return this.started && this.activeScenario === 'network' && !!this.network.session && !this.error && this.aircraft.phase !== 'crashed';
  }
  get peerList(): PeerInfo[] { return this.network.peerList(); }
  get waitingPilots(): number { return this.peerList.filter(peer => !peer.self && peer.status === 'briefing').length; }
  peerStatus(peer: PeerInfo): string {
    const airframe = AIRFRAMES.find(item => item.id === (peer.airframe === 'fa27' ? 'f16' : peer.airframe))?.name ?? peer.airframe.toUpperCase();
    const status = peer.self && this.scenario === 'network' && peer.status === 'briefing' ? 'READY · YOU WOULD HOST'
      : peer.status === 'briefing' ? 'IN BRIEFING · WILL JOIN' : peer.status === 'flying' ? 'IN CAMPAIGN'
        : peer.status === 'down' ? 'SHOT DOWN' : 'FLYING SOLO';
    return `${airframe} · ${status}${peer.host ? ' · HOST' : ''}`;
  }
  selectTarget(id: number): void {
    const bogey = this.combat.bogeys.find(item => item.id === id);
    if (!bogey || !this.combat.targetable(bogey)) return;
    this.combat.selected = id;
    this.combat.lock = 0;
  }
  get guidance(): string {
    return this.activeScenario === 'training' ? this.instructor.guidance(this.aircraft, this.autopilot, this.touch) : '';
  }
  get notification(): string { return this.combat.time < this.combat.messageUntil ? this.combat.message : this.guidance; }
  get warning(): string {
    if (this.aircraft.phase === 'crashed') return 'AIRFRAME LOST';
    const warning = flightWarning(this.aircraft, this.combat.incoming);
    return warning ? WARNING_LABELS[warning] : '';
  }
  get targetRange(): string {
    return this.combat.target ? (this.combat.target.position.distanceTo(this.aircraft.position) / 1000).toFixed(1) : '--';
  }
  get targetBearing(): string {
    const target = this.combat.target;
    if (!target) return '';
    const direction = target.position.clone().sub(this.aircraft.position);
    const angle = (Math.atan2(direction.x, -direction.z) * 180 / Math.PI + 360) % 360;
    return `${Math.round(angle).toString().padStart(3, '0')}°`;
  }
  get baseDistance(): string { return (Math.hypot(this.aircraft.position.x, this.aircraft.position.z) / 1000).toFixed(1); }
  get baseBearing(): string {
    return Math.round((Math.atan2(-this.aircraft.position.x, this.aircraft.position.z) * 180 / Math.PI + 360) % 360).toString().padStart(3, '0');
  }

  start(): void {
    if (this.error) return;
    if (this.scenario === 'network') {
      if (!this.network.available) { this.combat.notify('Realtime networking is unavailable in this host.', 5); return; }
      this.network.leave();
      const session = this.network.launch(this.campaignMode, campaignBogeyCount(this.campaignMode, this.campaignBogeys));
      this.beginSortie(session);
      const others = session.players.length - 1;
      this.combat.notify(`Network campaign launched with ${others} other pilot${others === 1 ? '' : 's'}. ${session.mode === 'cooperative' ? 'Co-operative: work together' : 'Competitive: last pilot standing wins'}.`, 8);
      return;
    }
    this.network.leave();
    this.beginSortie(null);
  }

  private beginSortie(session: CampaignSession | null): void {
    this.recordPilotStats();
    this.clearCrashRadio();
    if (this.welcomeTimer !== null) clearTimeout(this.welcomeTimer);
    this.welcomeTimer = null;
    this.welcomingBack = false;
    this.sound.stopCrash();
    this.radioVoice.stop();
    this.releaseControls();
    this.aircraft.airframe = this.selectedAirframe;
    this.aircraft.reset(this.runwayStart && !session);
    if (session) this.aircraft.position.x += slotOffset(this.network.slot());
    this.graphics?.resetCamera();
    this.flyByWire.capture(this.aircraft);
    this.instructor.reset(this.aircraft);
    this.autopilot.disengage();
    this.timeScaleIndex = 0;
    if (session) this.scenario = 'network';
    this.activeScenario = this.scenario;
    this.combat.reset(this.scenario, this.aircraft, session ? {
      bogeys: session.bogeys, origin: CAMPAIGN_ORIGIN,
      network: { authority: session.host === this.network.self.addr, competitive: session.mode === 'competitive' },
    } : undefined, this.interceptDifficulty);
    this.lastPlayerStrikeId = 0;
    this.radioScriptIndex = 0;
    this.radioQueue.length = 0;
    this.radioNextAt = 0;
    this.radioKills = 0;
    this.radioIncoming = false;
    this.radioComplete = false;
    this.recordedLessons = this.recordedKills = 0;
    this.recordedGraduation = this.recordedMission = this.recordedShotDown = false;
    this.bestScoreBaseline = 0;
    this.confirmClearPilotRecord = false;
    if (this.activeScenario === 'training') this.combat.messageUntil = 0;
    this.started = true;
    this.menu = this.help = this.paused = false;
    this.accumulator = 0;
    this.music.activate();
    this.sound.activate();
    if (this.activeScenario !== 'training' && this.sound.enabled) this.radioVoice.prepare();
  }

  resume(): void { this.menu = this.help = this.paused = false; this.accumulator = 0; this.music.activate(); this.sound.activate(); }
  toggleEffects(): void {
    this.sound.enabled = !this.sound.enabled;
    if (!this.sound.enabled) { this.clearCrashRadio(); this.sound.stopCrash(); this.radioVoice.stop(); }
    if (this.sound.enabled) this.sound.activate();
    this.sound.setPlaying(this.running, this.welcomingBack && !this.menu && !this.help && !this.paused && !this.error);
  }
  setEffectsVolume(event: Event): void {
    this.sound.setVolume(Number((event.target as HTMLInputElement).value) / 100);
    this.clearCrashRadio();
    this.radioVoice.stop();
    this.saveAudioSettings();
  }
  toggleMusic(): void {
    this.music.enabled = !this.music.enabled;
    if (this.music.enabled) this.music.activate();
    this.music.setPlaying(this.running);
  }
  setMusicVolume(event: Event): void {
    this.music.setVolume(Number((event.target as HTMLInputElement).value) / 100);
    this.saveAudioSettings();
  }
  setMusicCue(event: Event): void {
    const cue = (event.target as HTMLSelectElement).value;
    if (!isMusicCueId(cue)) {
      this.audioSettingsError = 'Selected music cue is invalid; the current cue remains active.';
      return;
    }
    this.music.setCue(cue);
    this.saveAudioSettings();
  }

  private restoreAudioSettings(): void {
    try {
      const saved = localStorage.getItem('machstrike-audio') ?? localStorage.getItem('afterburner-audio');
      if (saved === null) return;
      const settings: unknown = JSON.parse(saved);
      if (typeof settings !== 'object' || settings === null
        || !('musicVolume' in settings) || !('effectsVolume' in settings)
        || typeof settings.musicVolume !== 'number' || !Number.isFinite(settings.musicVolume)
        || settings.musicVolume < 0 || settings.musicVolume > 1
        || typeof settings.effectsVolume !== 'number' || !Number.isFinite(settings.effectsVolume)
        || settings.effectsVolume < 0 || settings.effectsVolume > 1
        || ('musicCue' in settings && !isMusicCueId(settings.musicCue))) {
        throw new Error('Invalid saved audio settings');
      }
      this.music.setVolume(settings.musicVolume);
      this.sound.setVolume(settings.effectsVolume);
      if ('musicCue' in settings && isMusicCueId(settings.musicCue)) this.music.setCue(settings.musicCue);
    } catch (error: unknown) {
      console.warn('Unable to restore audio settings', error);
      this.audioSettingsError = 'Saved volume settings could not be restored. Default volumes are in use.';
    }
  }

  private saveAudioSettings(): void {
    try {
      localStorage.setItem('machstrike-audio', JSON.stringify({
        musicVolume: this.music.volume, effectsVolume: this.sound.volume, musicCue: this.music.cue,
      }));
      this.audioSettingsError = '';
    } catch (error: unknown) {
      console.warn('Unable to save audio settings', error);
      this.audioSettingsError = 'Volume settings could not be saved in this host. Current volumes still apply.';
    }
  }

  private restorePilotStats(): void {
    try {
      const saved = localStorage.getItem('machstrike-pilot-stats');
      if (saved === null) return;
      const stats: unknown = JSON.parse(saved);
      if (typeof stats !== 'object' || stats === null
        || !('lessons' in stats) || !('graduations' in stats) || !('missions' in stats)
        || !('kills' in stats) || !('shotDown' in stats)
        || !isStatCount(stats.lessons) || !isStatCount(stats.graduations) || !isStatCount(stats.missions)
        || !isStatCount(stats.kills) || !isStatCount(stats.shotDown)) {
        throw new Error('Invalid saved pilot statistics');
      }
      this.pilotStats = {
        lessons: stats.lessons, graduations: stats.graduations,
        missions: stats.missions, kills: stats.kills, shotDown: stats.shotDown,
      };
    } catch (error: unknown) {
      console.warn('Unable to restore pilot statistics', error);
      this.statsWritable = false;
      this.pilotStatsError = 'Pilot records could not be restored; changes will not be saved in this session.';
    }
  }

  clearPilotRecord(): void {
    try {
      localStorage.setItem('machstrike-best', '0');
      this.best = 0;
      this.bestScoreBaseline = this.started ? this.score : 0;
      const empty = { lessons: 0, graduations: 0, missions: 0, kills: 0, shotDown: 0 };
      localStorage.setItem('machstrike-pilot-stats', JSON.stringify(empty));
      this.pilotStats = empty;
      this.statsWritable = true;
      this.recordedLessons = this.activeScenario === 'training' && this.started ? this.instructor.lesson : 0;
      this.recordedKills = this.started ? this.combat.kills : 0;
      this.recordedGraduation = this.started && this.activeScenario === 'training' && this.instructor.graduated;
      this.recordedMission = this.started && this.activeScenario !== 'training'
        && this.aircraft.phase !== 'crashed' && this.combat.complete;
      this.recordedShotDown = this.started && this.combat.shotDown;
      this.confirmClearPilotRecord = false;
      this.pilotStatsError = '';
    } catch (error: unknown) {
      console.warn('Unable to clear pilot record', error);
      this.pilotStatsError = 'Pilot record could not be fully cleared in this host. Please try again.';
    }
  }

  private recordPilotStats(): void {
    if (!this.started) return;
    const lessons = this.activeScenario === 'training' ? this.instructor.lesson : 0;
    const newLessons = Math.max(0, lessons - this.recordedLessons);
    const newKills = Math.max(0, this.combat.kills - this.recordedKills);
    const graduated = this.activeScenario === 'training' && this.instructor.graduated && !this.recordedGraduation;
    const completed = this.activeScenario !== 'training' && this.aircraft.phase !== 'crashed'
      && this.combat.complete && !this.recordedMission;
    const shotDown = this.combat.shotDown && !this.recordedShotDown;
    this.recordedLessons = lessons;
    this.recordedKills = this.combat.kills;
    this.recordedGraduation ||= graduated;
    this.recordedMission ||= completed;
    this.recordedShotDown ||= shotDown;
    if (!newLessons && !newKills && !graduated && !completed && !shotDown) return;
    this.pilotStats.lessons += newLessons;
    this.pilotStats.graduations += Number(graduated);
    this.pilotStats.missions += Number(completed);
    this.pilotStats.kills += newKills;
    this.pilotStats.shotDown += Number(shotDown);
    if (!this.statsWritable) return;
    try {
      localStorage.setItem('machstrike-pilot-stats', JSON.stringify(this.pilotStats));
      this.pilotStatsError = '';
    } catch (error: unknown) {
      console.warn('Unable to save pilot statistics', error);
      this.pilotStatsError = 'Pilot records could not be saved in this host. Current totals remain in memory.';
    }
  }
  engageAutopilot(recovery = false): void {
    if (!this.running) { this.combat.notify('Resume airborne flight before engaging autopilot.'); return; }
    const error = this.autopilot.engage(this.aircraft, recovery);
    this.combat.notify(error ?? (recovery ? 'Recovery engaged: wings level, vertical speed zero, speed hold.' : 'Autopilot engaged: heading, altitude and speed captured.'), 5);
  }
  engageStallRecovery(): void {
    if (!this.running) { this.combat.notify('Resume airborne flight before engaging stall recovery.'); return; }
    const error = this.autopilot.engageStallRecovery(this.aircraft);
    this.combat.notify(error ?? 'Stall recovery engaged: unloading wing, wings level, full thrust. Monitor terrain.', 6);
  }
  engageAutomaticFlight(takeoff: boolean): void {
    if (!this.running) { this.combat.notify('Resume the simulation before selecting automatic flight.'); return; }
    const error = takeoff ? this.autopilot.engageTakeoff(this.aircraft) : this.autopilot.engageLanding(this.aircraft);
    this.combat.notify(error ?? (takeoff ? `Auto takeoff engaged: runway ${this.autopilot.runway}, full thrust, rotation and climb.`
      : `Return-to-base engaged: runway ${this.autopilot.runway}. Automatic approach, landing and braking.`), 6);
  }
  changeTimeScale(direction: number): void {
    if (!this.running) return;
    const next = Math.min(Math.max(this.timeScaleIndex + direction, 0), TIME_SCALES.length - 1);
    if (next > this.timeScaleIndex) {
      const blocker = compressionBlocker(this.aircraft, this.autopilot, this.combat);
      if (blocker) { this.combat.notify(`Time compression unavailable: ${blocker}.`, 4); return; }
    }
    if (next === this.timeScaleIndex) return;
    this.timeScaleIndex = next;
    this.combat.notify(this.timeScale === 1 ? 'Time compression off: real time.' : `Time compression ${this.timeScale}×. Autopilot flying.`, 3);
    this.changes.detectChanges();
  }
  cycleTimeScale(): void {
    if (this.timeScaleIndex === TIME_SCALES.length - 1) this.changeTimeScale(-this.timeScaleIndex);
    else this.changeTimeScale(1);
  }
  commandGoAround(): void {
    if (!this.running || this.autopilot.mode !== 'landing' || this.autopilot.landingStage === 'rollout') return;
    this.autopilot.goAround();
    this.combat.notify('Go-around commanded. Climbing to rejoin the approach.', 6);
  }
  disconnectAutopilot(reason = 'Autopilot disconnected. Manual control.'): void {
    if (!this.autopilot.active) return;
    this.autopilot.disengage();
    this.combat.notify(reason, 4);
  }
  setAutopilotTarget(event: Event, field: 'heading' | 'altitude' | 'speed'): void {
    const input = event.target as HTMLInputElement;
    const ranges = { heading: [0, 359], altitude: [1000, 30000], speed: [220, 550] };
    const [min, max] = ranges[field];
    const value = input.valueAsNumber;
    if (!Number.isFinite(value) || value < min || value > max) {
      input.value = String(this.autopilot[field]);
      this.combat.notify(`Autopilot ${field} must be between ${min} and ${max}.`, 5);
      return;
    }
    this.autopilot[field] = Math.round(value);
  }
  openMenu(): void { this.clearCrashRadio(); this.releaseControls(); this.sound.stopCrash(); this.radioVoice.stop(); this.menu = true; }
  togglePause(): void { if (!this.started || this.menu || this.help) return; this.paused = !this.paused; if (this.paused) this.radioVoice.stop(); this.releaseControls(); }
  showHelp(): void { this.clearCrashRadio(); this.releaseControls(); this.sound.stopCrash(); this.radioVoice.stop(); this.help = true; }
  setThrottle(event: Event): void { this.disconnectAutopilot('Autopilot disconnected: manual throttle override.'); this.aircraft.controls.throttle = Number((event.target as HTMLInputElement).value) / 100; }
  toggleGear(): void {
    if (this.aircraft.phase !== 'airborne') { this.combat.notify('Landing gear locked while on ground'); return; }
    if (this.autopilot.automaticFlight) this.disconnectAutopilot('Autopilot disconnected: manual gear override.');
    this.aircraft.gear = !this.aircraft.gear;
    this.combat.notify(this.aircraft.gear ? 'Landing gear down' : 'Landing gear retracted');
  }
  toggleFlaps(): void { if (this.autopilot.automaticFlight) this.disconnectAutopilot('Autopilot disconnected: manual flap override.'); this.aircraft.flaps = !this.aircraft.flaps; this.combat.notify(this.aircraft.flaps ? 'Flaps extended' : 'Flaps retracted'); }
  toggleCamera(): void {
    this.cockpit = !this.cockpit;
    if (this.graphics) this.graphics.cockpit = this.cockpit;
  }
  launch(): void { if (this.running && this.combat.launch(this.aircraft)) this.sound.playMissile(); }
  flare(): void { if (this.running) this.combat.releaseFlares(this.aircraft); }
  target(): void { if (this.running) this.combat.cycleTarget(); }
  async fullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else this.combat.notify('Fullscreen is managed by your chat app.');
    } catch (error: unknown) {
      console.warn('Fullscreen unavailable', error);
      this.combat.notify('This host does not allow fullscreen.');
    }
  }
  reload(): void { window.location.reload(); }

  private frame = (timestamp: number): void => {
    const frameStart = this.diagnostics.active ? performance.now() : 0;
    this.frameCount++;
    if (this.diagnostics.active && this.last) this.frameCosts.maxIntervalMs = Math.max(this.frameCosts.maxIntervalMs, timestamp - this.last);
    this.music.setPlaying(this.running);
    const dt = this.last ? Math.min((timestamp - this.last) / 1000, 0.1) : 0;
    this.last = timestamp;
    if (this.running || this.networkLive) {
      this.accumulator += dt * this.timeScale;
      while (this.accumulator >= STEP) {
        this.physicsCount++;
        const wasRunning = this.running;
        this.updateControls(STEP);
        this.aircraft.step(STEP);
        const roundsBefore = this.combat.rounds;
        this.combat.step(STEP, this.aircraft);
        this.updateCombatRadio();
        for (const strike of this.combat.strikes) {
          if (strike.target !== 'player' || strike.id <= this.lastPlayerStrikeId) continue;
          this.lastPlayerStrikeId = strike.id;
          if (wasRunning) this.announceMissileHit();
        }
        for (const explosion of this.combat.explosions) {
          if (explosion.id <= this.lastCombatExplosionId) continue;
          this.lastCombatExplosionId = explosion.id;
          if (explosion.kind === 'missile') this.sound.playImpact();
        }
        if (this.combat.rounds < roundsBefore) this.sound.playGun();
        if (this.activeScenario === 'training') this.instructor.update(this.aircraft, this.autopilot, STEP, this.combat);
        this.recordPilotStats();
        this.accumulator -= STEP;
        if (this.completeLanding()) { this.accumulator = 0; break; }
        if (this.timeScaleIndex) {
          const blocker = compressionBlocker(this.aircraft, this.autopilot, this.combat);
          if (blocker) {
            this.timeScaleIndex = 0;
            this.accumulator = Math.min(this.accumulator, STEP);
            if (this.autopilot.active && this.aircraft.phase !== 'crashed') this.combat.notify(`Time compression off: ${blocker}.`, 4);
          }
        }
        if (this.aircraft.phase === 'crashed') {
          this.autopilot.disengage();
          if (this.crashRadioTimer === null) this.radioVoice.stop();
          this.sound.playCrash();
          this.accumulator = 0;
          break;
        }
      }
    } else this.accumulator = 0;
    if (!this.running && !this.welcomingBack && this.crashRadioTimer === null) this.radioVoice.stop();
    if (this.aircraft.phase === 'crashed' && dt > 0) this.combat.step(dt, this.aircraft);
    this.updateNetworkStatus();
    this.network.tick(timestamp / 1000, this.aircraft, this.combat);
    this.recordPilotStats();
    this.completeLanding();
    this.sound.setPlaying(this.running, (this.welcomingBack || this.crashRadioTimer !== null)
      && !this.menu && !this.help && !this.paused && !this.error);
    this.sound.update(this.aircraft, this.combat.incoming);
    const renderStart = this.diagnostics.active ? performance.now() : 0;
    if (this.graphics && !this.error && this.diagnostics3dEnabled) {
      this.targets = this.graphics.draw(this.aircraft, this.combat, this.running ? dt : 0);
      this.flightPath = this.graphics.projectVelocity(this.aircraft);
    }
    const uiStart = this.diagnostics.active ? performance.now() : 0;
    if (timestamp - this.lastUi > 75) {
      this.updateRadar();
      this.persistResult();
      this.changes.detectChanges();
      this.lastUi = timestamp;
    }
    if (this.diagnostics.active) {
      const frameEnd = performance.now();
      this.frameCosts.simulationMs += renderStart - frameStart;
      this.frameCosts.renderMs += uiStart - renderStart;
      this.frameCosts.uiMs += frameEnd - uiStart;
      this.frameCosts.totalMs += frameEnd - frameStart;
      this.frameCosts.maxTotalMs = Math.max(this.frameCosts.maxTotalMs, frameEnd - frameStart);
    }
    this.animation = requestAnimationFrame(this.frame);
  };

  private clearCrashRadio(): void {
    if (this.crashRadioTimer !== null) clearTimeout(this.crashRadioTimer);
    this.crashRadioTimer = null;
  }

  private announceMissileHit(): void {
    this.radioVoice.stop();
    this.radioQueue.splice(0, this.radioQueue.length, ...this.radioQueue.filter(line => line !== WINGMAN_MISSILE_CLEAR));
    this.radioNextAt = this.combat.time + 4;
    this.combat.notify(RADIO_CLIPS.hit.line, 4);
    if (!this.sound.enabled || this.sound.volume <= 0) return;
    if (this.aircraft.phase === 'crashed') {
      this.clearCrashRadio();
      this.sound.setPlaying(false, true);
      this.crashRadioTimer = setTimeout(() => {
        this.crashRadioTimer = null;
        this.radioVoice.stop();
      }, 5000);
    }
    this.radioVoice.speak(RADIO_CLIPS.hit.line, this.sound.volume);
  }

  private updateCombatRadio(): void {
    if (this.activeScenario === 'training' || !this.running) return;
    const script = this.activeScenario === 'intercept' ? INTERCEPT_RADIO_SCRIPT
      : this.activeScenario === 'network' ? NETWORK_RADIO_SCRIPT : COMBAT_RADIO_SCRIPT;

    while ((!this.combat.complete || this.activeScenario === 'intercept') && this.radioScriptIndex < script.length
      && this.combat.time >= script[this.radioScriptIndex].at) {
      this.radioQueue.push(script[this.radioScriptIndex].line);
      this.radioScriptIndex++;
    }

    while (this.radioKills < this.combat.kills) {
      this.radioKills++;
      if (!this.combat.complete) {
        this.radioQueue.push(
          this.activeScenario === 'intercept' ? splashLine(this.combat.hostiles.length) : RADIO_CLIPS.splash.line,
          RADIO_CLIPS.confirmed.line,
        );
      }
    }

    const incoming = this.combat.incoming > 0;
    if (incoming && !this.radioIncoming) {
      const clearIndex = this.radioQueue.indexOf(WINGMAN_MISSILE_CLEAR);
      if (clearIndex !== -1) this.radioQueue.splice(clearIndex, 1);
      const warning = RADIO_CLIPS.missile.line;
      this.radioVoice.stop();
      this.combat.notify(warning, 4);
      if (this.running && this.sound.enabled && this.sound.volume > 0) this.radioVoice.speak(warning, this.sound.volume);
      this.radioNextAt = this.combat.time + 4;
    } else if (!incoming && this.radioIncoming) {
      this.radioQueue.push(WINGMAN_MISSILE_CLEAR);
    }
    this.radioIncoming = incoming;

    if (this.combat.complete && !this.radioComplete) {
      if (this.activeScenario !== 'intercept') {
        this.radioQueue.splice(0, this.radioQueue.length,
          ...this.radioQueue.filter(line => !script.some(entry => entry.line === line)));
      }
      this.radioQueue.push(
        this.combat.network?.competitive ? RADIO_CLIPS.victory.line : RADIO_CLIPS.secure.line,
        RADIO_CLIPS.return.line,
      );
      this.radioComplete = true;
    }

    if (this.radioQueue.length && this.combat.time >= this.radioNextAt) {
      const line = this.radioQueue.shift();
      if (line) {
        this.combat.notify(line, 4);
        if (this.running && this.sound.enabled && this.sound.volume > 0) this.radioVoice.speak(line, this.sound.volume);
        this.radioNextAt = this.combat.time + 3.5;
      }
    }
  }

  private completeLanding(): boolean {
    if (!this.running || this.aircraft.phase !== 'landed'
      || !(this.activeScenario === 'training' ? this.instructor.graduated : this.combat.complete)) return false;
    this.persistResult();
    this.releaseControls();
    this.radioVoice.stop();
    this.autopilot.disengage();
    this.network.leave();
    this.started = false;
    this.welcomingBack = true;
    this.sound.setPlaying(false, true);
    if (this.sound.enabled && this.sound.volume > 0) this.radioVoice.speak(RADIO_CLIPS.welcome.line, this.sound.volume);
    this.changes.detectChanges();
    this.welcomeTimer = setTimeout(() => {
      this.welcomeTimer = null;
      this.welcomingBack = false;
      this.openMenu();
      this.changes.detectChanges();
    }, 5000);
    return true;
  }

  private updateNetworkStatus(): void {
    const inCampaign = this.started && this.activeScenario === 'network' && !!this.network.session;
    this.network.airframe = this.menu ? this.selectedAirframe.id : this.aircraft.airframe.id;
    this.network.status = inCampaign && this.aircraft.phase !== 'crashed' ? 'flying' : this.menu ? 'briefing' : inCampaign ? 'down' : 'solo';
  }

  private keyAxis(positive: string, positiveAlt: string, negative: string, negativeAlt: string): number {
    const held = (code: string): number => this.keys.has(code) ? 1 : 0;
    return held(positive) + held(positiveAlt) - held(negative) - held(negativeAlt);
  }

  private updateControls(dt: number): void {
    const held = (code: string): number => this.keys.has(code) ? 1 : 0;
    const pitch = keyboardResponse(this.keyAxis('ArrowDown', 'KeyS', 'ArrowUp', 'KeyW'));
    const roll = keyboardResponse(this.keyAxis('ArrowRight', 'KeyD', 'ArrowLeft', 'KeyA'));
    const pilotPitch = clamp(pitch + stickResponse(this.stickY), -1, 1);
    if (this.autopilot.active) this.flyByWire.capture(this.aircraft);
    this.aircraft.controls.pitch = this.flyByWire.command(this.aircraft, pilotPitch);
    this.aircraft.controls.roll = clamp(roll + stickResponse(this.stickX), -1, 1);
    this.aircraft.controls.yaw = clamp(keyboardResponse(held('KeyE') - held('KeyQ'), 0.25) + this.rudder, -1, 1);
    this.aircraft.controls.throttle = clamp(this.aircraft.controls.throttle + (held('ShiftLeft') + held('ShiftRight') - held('ControlLeft') - held('ControlRight')) * dt * 0.30, 0, 1);
    this.aircraft.controls.brake = this.keys.has('KeyB');
    this.combat.firing = this.keys.has('Space') || this.gunPointer !== null;
    const throttleInput = ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight'].some(code => this.keys.has(code));
    if (Math.abs(pilotPitch) > 0.02 || Math.abs(this.aircraft.controls.roll) > 0.02
      || Math.abs(this.aircraft.controls.yaw) > 0.02 || throttleInput || this.aircraft.controls.brake) {
      this.disconnectAutopilot('Autopilot disconnected: manual flight-control override.');
    }
    const autopilotMessage = this.autopilot.step(this.aircraft, dt);
    if (autopilotMessage) this.combat.notify(autopilotMessage, 6);
  }

  cycleRadarRange(direction = 1): void {
    this.radarRangeIndex = (this.radarRangeIndex + direction + this.radarRanges.length) % this.radarRanges.length;
    if (this.running) this.updateRadar();
    this.changes.detectChanges();
  }

  private updateRadar(): void {
    const inverse = this.aircraft.attitude.clone().invert();
    const base = new Vector3(0, terrainHeight(0, 0), 0).sub(this.aircraft.position).applyQuaternion(inverse);
    const baseRange = Math.hypot(base.x, base.z);
    const baseScale = Math.max(this.radarRangeKm * 1000, baseRange);
    this.radarBase = { x: 50 + base.x / baseScale * 43, y: 50 + base.z / baseScale * 43, pinned: baseRange > this.radarRangeKm * 1000 };
    this.radar = this.combat.alive.map(b => {
      const relative = b.position.clone().sub(this.aircraft.position).applyQuaternion(inverse);
      const scale = Math.max(this.radarRangeKm * 1000, Math.hypot(relative.x, relative.z));
      return {
        id: b.id, x: 50 + relative.x / scale * 43, y: 50 + relative.z / scale * 43, selected: b.id === this.combat.selected,
        peer: !!b.peer, friendly: !!b.peer && !this.combat.network?.competitive,
      };
    });
    const incoming = this.combat.projectiles.filter(projectile => projectile.kind === 'hostile' && !projectile.decoyed);
    const activeIds = new Set(incoming.map(projectile => projectile.id));
    for (const id of this.missileRadarHistory.keys()) {
      if (!activeIds.has(id)) this.missileRadarHistory.delete(id);
    }
    this.radarMissiles = incoming.map(projectile => {
      const history = this.missileRadarHistory.get(projectile.id) ?? [];
      if (!history.length || history[history.length - 1].distanceToSquared(projectile.position) >= 900) {
        history.push(projectile.position.clone());
        if (history.length > 10) history.shift();
        this.missileRadarHistory.set(projectile.id, history);
      }
      const toRadar = (position: Vector3): { x: number; y: number } => {
        const relative = position.clone().sub(this.aircraft.position).applyQuaternion(inverse);
        const scale = Math.max(this.radarRangeKm * 1000, Math.hypot(relative.x, relative.z));
        return { x: 50 + relative.x / scale * 43, y: 50 + relative.z / scale * 43 };
      };
      return {
        id: projectile.id,
        ...toRadar(projectile.position),
        trail: history.length > 1 ? history.map(position => {
          const point = toRadar(position);
          return `${point.x},${point.y}`;
        }).join(' ') : '',
      };
    });
  }

  private persistResult(): void {
    if (!this.started || (!this.combat.complete && this.aircraft.phase !== 'crashed' && this.aircraft.phase !== 'landed')) return;
    const recordScore = Math.max(0, this.score - this.bestScoreBaseline);
    if (recordScore <= this.best) return;
    this.best = recordScore;
    try { localStorage.setItem('machstrike-best', String(this.best)); }
    catch (error: unknown) {
      console.warn('Unable to save flight record', error);
      this.combat.notify('Flight record could not be saved in this host.', 5);
    }
  }

  @HostListener('window:keydown', ['$event'])
  keyDown(event: KeyboardEvent): void {
    if (this.diagnostics.active && event.repeat) {
      const repeats = this.repeatedKeys[event.code] ??= { count: 0, firstTimestampMs: event.timeStamp, lastTimestampMs: event.timeStamp, outcomes: {} };
      repeats.count++;
      repeats.lastTimestampMs = event.timeStamp;
    }
    if (this.diagnostics.active && !event.repeat) console.debug('[keydown]', {
      ...keyboardEventTiming(event), trusted: event.isTrusted,
      key: event.key, code: event.code, repeat: event.repeat,
      alt: event.altKey, meta: event.metaKey, shift: event.shiftKey, ctrl: event.ctrlKey,
      target: event.target instanceof HTMLElement ? event.target.tagName : null,
    }, this.inputSnapshot());
    this.syncModifiers(event);
    // OS shortcuts (Cmd/Alt/Super combos) often swallow the keyup of keys already held, leaving a control stuck.
    if (event.altKey || event.metaKey || event.code.startsWith('Meta') || event.code.startsWith('OS')) {
      this.keys.clear();
      this.recordKeyboardOutcome(event, 'modifier shortcut: controls cleared');
      return;
    }
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
      if (this.diagnostics.active && !event.repeat) console.debug('[keydown ignored] input focused');
      this.recordKeyboardOutcome(event, 'input focused');
      return;
    }
    const flightKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Space', 'KeyB', 'KeyM', 'KeyF', 'KeyG', 'KeyL', 'KeyV', 'KeyP', 'KeyH', 'KeyR', 'KeyT', 'KeyZ', 'BracketLeft', 'BracketRight', 'Backslash', 'Comma', 'Period', 'Tab', 'Escape'];
    if (!flightKeys.includes(event.code)) {
      if (this.diagnostics.active && !event.repeat) console.debug('[keydown ignored] unrecognized code', event.code);
      this.recordKeyboardOutcome(event, 'unrecognized code');
      return;
    }
    event.preventDefault();
    if (event.code === 'Escape' && !event.repeat) { if (this.help) this.help = false; else if (this.menu && this.started) this.resume(); else this.togglePause(); this.recordKeyboardOutcome(event, 'menu shortcut'); return; }
    if (event.code === 'KeyP' && !event.repeat) { this.togglePause(); this.recordKeyboardOutcome(event, 'pause shortcut'); return; }
    if (!this.running) {
      if (this.diagnostics.active && !event.repeat) console.debug('[keydown ignored] flight not running');
      this.recordKeyboardOutcome(event, 'flight not running');
      return;
    }
    if (event.code === 'BracketLeft' || event.code === 'BracketRight' || event.code === 'Backslash') { this.adjustHeldPath(event.code); this.recordKeyboardOutcome(event, 'flight-path trim'); return; }
    const directions = DIRECTIONAL_KEYS.find(axis => axis.some(direction => direction.includes(event.code)));
    if (directions) {
      // A fresh direction overrides missed releases; repeats cannot revive an overridden key.
      if (event.repeat && !this.keys.has(event.code)) {
        this.recordKeyboardOutcome(event, 'repeat without held key');
        return;
      }
      if (!event.repeat) {
        for (const direction of directions) {
          if (!direction.includes(event.code)) for (const code of direction) this.keys.delete(code);
        }
      }
    }
    this.keys.add(event.code);
    this.recordKeyboardOutcome(event, 'accepted');
    if (this.diagnostics.active && !event.repeat) console.debug('[keydown accepted]', event.code, [...this.keys]);
    if (event.repeat) return;
    switch (event.code) {
      case 'KeyM': this.launch(); break;
      case 'KeyF': this.flare(); break;
      case 'Tab': this.target(); break;
      case 'KeyG': this.toggleGear(); break;
      case 'KeyL': this.toggleFlaps(); break;
      case 'KeyV': this.toggleCamera(); break;
      case 'KeyH': if (this.autopilot.active) this.disconnectAutopilot(); else this.engageAutopilot(); break;
      case 'KeyR': this.engageAutopilot(true); break;
      case 'KeyT': this.engageStallRecovery(); break;
      case 'KeyZ': this.cycleRadarRange(event.shiftKey ? -1 : 1); break;
      case 'Period': this.changeTimeScale(1); break;
      case 'Comma': this.changeTimeScale(-1); break;
    }
  }

  private adjustHeldPath(code: string): void {
    if (this.aircraft.phase !== 'airborne') return;
    this.disconnectAutopilot('Autopilot disconnected: manual flight-path trim.');
    if (code === 'Backslash') this.flyByWire.heldPath = 0;
    else this.flyByWire.adjustHeldPath((code === 'BracketRight' ? 1 : -1) * Math.PI / 180);
  }

  @HostListener('window:keyup', ['$event'])
  keyUp(event: KeyboardEvent): void {
    if (this.diagnostics.active) console.debug('[keyup received]', {
      ...keyboardEventTiming(event), trusted: event.isTrusted,
      key: event.key, code: event.code, repeat: event.repeat,
    }, this.inputSnapshot());
    this.syncModifiers(event);
    // macOS suppresses keyup for other keys while Cmd is held.
    if (event.code.startsWith('Meta') || event.code.startsWith('OS')) this.keys.clear();
    else this.keys.delete(event.code);
    if (this.diagnostics.active) this.lastKeyboardEvent = {
      ...keyboardEventTiming(event), key: event.key, code: event.code, outcome: 'keyup',
      keys: [...this.keys], rollInput: this.stickKnobX, appliedRoll: this.aircraft.controls.roll,
    };
    if (this.diagnostics.active) console.debug('[keyup]', { key: event.key, code: event.code }, [...this.keys]);
  }
  private syncModifiers(event: KeyboardEvent): void {
    if (!event.shiftKey) { this.keys.delete('ShiftLeft'); this.keys.delete('ShiftRight'); }
    if (!event.ctrlKey) { this.keys.delete('ControlLeft'); this.keys.delete('ControlRight'); }
  }
  @HostListener('window:blur', ['$event'])
  @HostListener('window:pagehide', ['$event'])
  @HostListener('window:contextmenu', ['$event'])
  blur(event?: Event): void { this.releaseControls(event?.type ?? 'blur'); }
  @HostListener('document:visibilitychange')
  visibility(): void {
    if (this.diagnostics.active) console.log('[visibility]', { hidden: document.hidden });
    if (document.hidden) this.releaseControls('visibility hidden');
  }

  stickStart(event: PointerEvent): void {
    if (!this.running || this.stickPointer !== null) return;
    this.stickPointer = event.pointerId;
    this.stickElement = event.currentTarget as HTMLElement;
    this.stickElement.setPointerCapture(event.pointerId);
    this.stickMove(event);
  }
  stickMove(event: PointerEvent): void {
    if (event.pointerId !== this.stickPointer || !this.stickElement) return;
    const rect = this.stickElement.getBoundingClientRect();
    let x = (event.clientX - rect.left - rect.width / 2) / (rect.width * 0.38);
    let y = (event.clientY - rect.top - rect.height / 2) / (rect.height * 0.38);
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    this.stickX = Math.abs(x) < 0.06 ? 0 : x;
    this.stickY = Math.abs(y) < 0.06 ? 0 : y;
  }
  stickEnd(event: PointerEvent): void {
    if (event.pointerId !== this.stickPointer) return;
    this.stickPointer = null;
    this.stickX = this.stickY = 0;
    this.stickElement = null;
  }
  rudderStart(event: PointerEvent, direction: number): void {
    if (!this.running || this.rudderPointer !== null) return;
    this.rudderPointer = event.pointerId;
    this.rudderElement = event.currentTarget as HTMLElement;
    this.rudderElement.setPointerCapture(event.pointerId);
    this.rudder = direction;
  }
  rudderEnd(event: PointerEvent): void {
    if (event.pointerId !== this.rudderPointer) return;
    this.rudder = 0;
    this.rudderPointer = null;
    this.rudderElement = null;
  }
  gunStart(event: PointerEvent): void {
    if (!this.running) return;
    this.gunPointer = event.pointerId;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  gunEnd(event: PointerEvent): void { if (event.pointerId === this.gunPointer) this.gunPointer = null; }
  brakeStart(event: PointerEvent): void {
    if (!this.running) return;
    this.keys.add('KeyB');
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  brakeEnd(): void { this.keys.delete('KeyB'); }
  private releaseControls(reason = 'application reset'): void {
    if (this.diagnostics.active) console.log('[controls released]', reason, this.inputSnapshot());
    this.keys.clear();
    this.stickX = this.stickY = this.rudder = 0;
    this.stickPointer = this.rudderPointer = this.gunPointer = null;
    this.stickElement = this.rudderElement = null;
    this.aircraft.controls.pitch = this.aircraft.controls.roll = this.aircraft.controls.yaw = 0;
    this.aircraft.controls.brake = this.combat.firing = false;
  }
  ngOnDestroy(): void {
    this.clearCrashRadio();
    if (this.diagnosticsTimer !== null) clearInterval(this.diagnosticsTimer);
    this.diagnostics.stop();
    if (this.welcomeTimer !== null) clearTimeout(this.welcomeTimer);
    this.radioVoice.dispose();
    this.network.dispose(); cancelAnimationFrame(this.animation); this.graphics?.dispose(); this.music.dispose(); this.sound.dispose();
  }
}
