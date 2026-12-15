import { Quaternion, Vector3 } from 'three';
import type { Bogey } from './combat';
import { clamp, terrainHeight } from './flight';

const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, -1);

export function enemyAttitude(bogey: Bogey, attitude = new Quaternion()): Quaternion {
  attitude.setFromUnitVectors(FORWARD, bogey.forward);
  return attitude.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), bogey.bank ?? 0));
}

/** Coordinated, bounded flight rather than sliding a mesh toward its quarry. */
export function flyEnemy(bogey: Bogey, target: Vector3, targetVelocity: Vector3, cruise: number, agility: number, dt: number): void {
  const speed = Math.max(1, bogey.velocity.length());
  const range = bogey.position.distanceTo(target);
  bogey.breakTime = Math.max(0, (bogey.breakTime ?? 0) - dt);
  if (range < 650 && bogey.breakTime === 0) bogey.breakTime = 7;
  const aim = target.clone().addScaledVector(targetVelocity, Math.min(3, range / (speed + 180)));
  const desired = aim.sub(bogey.position);
  if (bogey.breakTime > 0) {
    const heading = new Vector3(bogey.forward.x, 0, bogey.forward.z).normalize();
    desired.copy(heading.applyAxisAngle(UP, (bogey.id % 2 ? 1 : -1) * 0.6)).multiplyScalar(1500);
    desired.y = 250;
  }
  let safeAltitude = terrainHeight(bogey.position.x, bogey.position.z) + 220;
  for (const seconds of [1, 2, 3, 4]) {
    safeAltitude = Math.max(safeAltitude,
      terrainHeight(bogey.position.x + bogey.forward.x * speed * seconds,
        bogey.position.z + bogey.forward.z * speed * seconds) + 220);
  }
  const horizontal = Math.max(1, Math.hypot(desired.x, desired.z));
  let desiredPitch = clamp(Math.atan2(desired.y, horizontal), -0.25, 0.4);
  const clearance = bogey.position.y - safeAltitude;
  if (clearance < 160) desiredPitch = Math.max(desiredPitch, clamp((160 - clearance) / 500, 0, 0.55));
  const heading = Math.atan2(-bogey.forward.x, -bogey.forward.z);
  const desiredHeading = Math.atan2(-desired.x, -desired.z);
  const error = Math.atan2(Math.sin(desiredHeading - heading), Math.cos(desiredHeading - heading));
  const bankLimit = Math.min(1.13, Math.atan(agility * speed / 9.81));
  const bankTarget = clearance < 0 ? 0 : clamp(error * 1.4, -bankLimit, bankLimit);
  const bank = bogey.bank ?? 0;
  const rollRate = Math.min(1, 0.25 + agility * 0.9);
  bogey.bank = bank + clamp(bankTarget - bank, -rollRate * dt, rollRate * dt);
  const turn = 9.81 * Math.tan(bogey.bank) / speed;
  const pitch = Math.asin(clamp(bogey.forward.y, -1, 1));
  const nextPitch = pitch + clamp(desiredPitch - pitch, -0.18 * dt, 0.18 * dt);
  const nextHeading = heading + turn * dt;
  bogey.forward.set(-Math.sin(nextHeading) * Math.cos(nextPitch), Math.sin(nextPitch),
    -Math.cos(nextHeading) * Math.cos(nextPitch));
  const targetSpeed = cruise + (bogey.breakTime > 0 ? 20 : 0);
  const nextSpeed = speed + clamp(targetSpeed - speed, -12 * dt, 18 * dt);
  bogey.throttle = targetSpeed - speed > 5 ? 1 : 0.8;
  bogey.velocity.copy(bogey.forward).multiplyScalar(nextSpeed);
  bogey.position.addScaledVector(bogey.velocity, dt);
}
