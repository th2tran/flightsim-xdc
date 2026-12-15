import { Vector3 } from 'three';
import { Aircraft, clamp, terrainHeight } from './flight';

const TRANSITION_DURATION = 0.9;
const COCKPIT_FOV = 64;
const CHASE_FOV = 80;

/** Aircraft-relative translation and roll preserve the forward aiming axis. */
export class ChaseCamera {
  private readonly offset = new Vector3();
  private readonly target = new Vector3();
  private readonly transitionStart = new Vector3();
  private transitionTime = TRANSITION_DURATION;
  private initialized = false;
  private previousCockpit = false;
  private startRoll = 0;
  private startFov = CHASE_FOV;
  roll = 0;
  fov = CHASE_FOV;

  get aircraftVisible(): boolean {
    return this.aircraftOpacity > 0;
  }

  get aircraftOpacity(): number {
    const distance = clamp((this.offset.z - 10.5) / 7, 0, 1);
    return distance * distance * (3 - 2 * distance);
  }

  reset(): void {
    this.initialized = false;
  }

  update(aircraft: Aircraft, cockpit: boolean, dt: number, position: Vector3): void {
    const targetFov = cockpit ? COCKPIT_FOV : CHASE_FOV;
    const boost = aircraft.fuel > 0 ? clamp((aircraft.controls.throttle - 0.88) / 0.12, 0, 1) : 0;
    this.target.set(
      cockpit ? 0 : clamp(-aircraft.rates.y * 3 + aircraft.rates.z * 2, -2.4, 2.4),
      cockpit ? 1.2 : 4.5 + clamp(-aircraft.rates.x * 3, -1.2, 1.2),
      cockpit ? -3 : 22 + boost * 2.5,
    );
    if (!this.initialized) {
      this.offset.copy(this.target);
      this.initialized = true;
      this.transitionTime = TRANSITION_DURATION;
      this.roll = 0;
      this.fov = targetFov;
    } else if (cockpit !== this.previousCockpit) {
      this.transitionStart.copy(this.offset);
      this.transitionTime = 0;
      this.startRoll = this.roll;
      this.startFov = this.fov;
    }
    if (this.transitionTime < TRANSITION_DURATION && dt > 0) {
      this.transitionTime = Math.min(TRANSITION_DURATION, this.transitionTime + Math.min(dt, 0.1));
      const progress = this.transitionTime / TRANSITION_DURATION;
      const eased = progress * progress * (3 - 2 * progress);
      const arc = cockpit ? Math.sin(Math.PI * progress) ** 2 : 0;
      this.offset.copy(this.transitionStart).lerp(this.target, eased);
      this.offset.x += arc * 2.5;
      this.offset.y += arc * 2;
      this.roll = this.startRoll * (1 - eased) + arc * 0.035;
      this.fov = this.startFov + (targetFov - this.startFov) * eased;
    } else if (this.transitionTime >= TRANSITION_DURATION && dt > 0 && !cockpit) {
      this.offset.lerp(this.target, 1 - Math.exp(-4 * Math.min(dt, 0.1)));
    }
    this.previousCockpit = cockpit;
    position.copy(this.offset).applyQuaternion(aircraft.attitude).add(aircraft.position);
    if (!cockpit || this.transitionTime < TRANSITION_DURATION) {
      position.y = Math.max(position.y, terrainHeight(position.x, position.z) + 1);
    }
  }
}
