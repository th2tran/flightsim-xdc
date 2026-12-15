import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { ChaseCamera } from './chase-camera';
import { Aircraft, terrainHeight } from './flight';

describe('chase camera', () => {
  it('smoothly responds to maneuver rates and afterburner within bounded offsets', () => {
    const aircraft = new Aircraft();
    aircraft.attitude.identity();
    const rig = new ChaseCamera(), position = new Vector3();
    rig.update(aircraft, false, 0, position);
    expect(position.clone().sub(aircraft.position).toArray()).toEqual([0, 4.5, 22]);
    aircraft.rates.set(-20, -20, 20);
    aircraft.controls.throttle = 1;
    rig.update(aircraft, false, 0.1, position);
    expect(position.x).toBeGreaterThan(0);
    expect(position.x).toBeLessThan(2.4);
    expect(position.y - aircraft.position.y).toBeGreaterThan(4.5);
    expect(position.z - aircraft.position.z).toBeGreaterThan(22);
    for (let i = 0; i < 100; i++) rig.update(aircraft, false, 0.1, position);
    const offset = position.sub(aircraft.position);
    expect(offset.x).toBeCloseTo(2.4);
    expect(offset.y).toBeCloseTo(5.7);
    expect(offset.z).toBeCloseTo(24.5);
  });

  it('smoothly transitions both ways, freezes when paused, and snaps on reset', () => {
    const aircraft = new Aircraft();
    aircraft.attitude.identity();
    const rig = new ChaseCamera(), position = new Vector3();
    rig.update(aircraft, false, 0, position);
    aircraft.rates.z = 1;
    aircraft.controls.throttle = 1;
    rig.update(aircraft, false, 0, position);
    expect(position.clone().sub(aircraft.position).toArray()).toEqual([0, 4.5, 22]);
    rig.update(aircraft, true, 0, position);
    expect(position.clone().sub(aircraft.position).toArray()).toEqual([0, 4.5, 22]);
    expect(rig.aircraftVisible).toBe(true);
    for (let i = 0; i < 4; i++) rig.update(aircraft, true, 0.1, position);
    const midpoint = position.clone();
    expect(midpoint.z - aircraft.position.z).toBeGreaterThan(-3);
    expect(midpoint.z - aircraft.position.z).toBeLessThan(22);
    rig.update(aircraft, true, 0, position);
    expect(position.distanceTo(midpoint)).toBeLessThan(1e-10);
    for (let i = 0; i < 6; i++) rig.update(aircraft, true, 0.1, position);
    expect(position.clone().sub(aircraft.position).distanceTo(new Vector3(0, 1.2, -3))).toBeLessThan(1e-10);
    expect(rig.aircraftVisible).toBe(false);
    rig.update(aircraft, false, 0.1, position);
    expect(position.z - aircraft.position.z).toBeGreaterThan(-3);
    expect(position.z - aircraft.position.z).toBeLessThan(24.5);
    for (let i = 0; i < 9; i++) rig.update(aircraft, false, 0.1, position);
    expect(position.clone().sub(aircraft.position).distanceTo(new Vector3(2, 4.5, 24.5))).toBeLessThan(1e-10);
    expect(rig.aircraftVisible).toBe(true);
    aircraft.rates.z = 0;
    aircraft.controls.throttle = 0;
    rig.reset();
    rig.update(aircraft, false, 0, position);
    expect(position.clone().sub(aircraft.position).toArray()).toEqual([0, 4.5, 22]);
  });

  it('reverses an interrupted transition without jumping and is frame-rate independent', () => {
    const aircraft = new Aircraft(), fast = new ChaseCamera(), slow = new ChaseCamera();
    aircraft.attitude.identity();
    const a = new Vector3(), b = new Vector3();
    fast.update(aircraft, false, 0, a);
    slow.update(aircraft, false, 0, b);
    for (let i = 0; i < 24; i++) fast.update(aircraft, true, 1 / 60, a);
    for (let i = 0; i < 12; i++) slow.update(aircraft, true, 1 / 30, b);
    expect(a.distanceTo(b)).toBeLessThan(1e-8);
    const before = a.clone();
    fast.update(aircraft, false, 0, a);
    expect(a.distanceTo(before)).toBeLessThan(1e-10);
    fast.update(aircraft, false, 0.1, a);
    expect(a.z).toBeGreaterThan(before.z);
    expect(a.z).toBeLessThan(aircraft.position.z + 22);
  });

  it('produces the same response at different frame rates and keeps the camera above terrain', () => {
    const aircraft = new Aircraft(), fast = new ChaseCamera(), slow = new ChaseCamera();
    aircraft.attitude.identity();
    const a = new Vector3(), b = new Vector3();
    fast.update(aircraft, false, 0, a);
    slow.update(aircraft, false, 0, b);
    aircraft.rates.set(-0.2, -0.3, 0.4);
    for (let i = 0; i < 60; i++) fast.update(aircraft, false, 1 / 60, a);
    for (let i = 0; i < 30; i++) slow.update(aircraft, false, 1 / 30, b);
    expect(a.distanceTo(b)).toBeLessThan(1e-8);
    aircraft.position.set(0, 2.2, 1150);
    aircraft.attitude.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    fast.reset();
    fast.update(aircraft, false, 0, a);
    expect(a.y).toBeGreaterThanOrEqual(terrainHeight(a.x, a.z) + 1);
  });

  it('keeps projected markers consistent with the camera orientation', () => {
    const aircraft = new Aircraft(), rig = new ChaseCamera(), position = new Vector3();
    aircraft.rates.z = 0.7;
    rig.update(aircraft, false, 0.1, position);
    const camera = new PerspectiveCamera(64, 1.5, 0.5, 65000);
    camera.position.copy(position);
    camera.quaternion.copy(aircraft.attitude);
    camera.updateMatrixWorld();
    const forward = new Vector3(0, 0, -1000).applyQuaternion(camera.quaternion).add(camera.position);
    const projected = forward.project(camera);
    expect(projected.x).toBeCloseTo(0);
    expect(projected.y).toBeCloseTo(0);
  });

  it('curves the approach, changes the lens and bank, and fades before entering the model', () => {
    const aircraft = new Aircraft(), rig = new ChaseCamera(), position = new Vector3();
    aircraft.attitude.identity();
    rig.update(aircraft, false, 0, position);
    expect(rig.aircraftOpacity).toBe(1);
    for (let i = 0; i < 3; i++) rig.update(aircraft, true, 0.1, position);
    expect(position.x - aircraft.position.x).toBeGreaterThan(1);
    expect(rig.roll).toBeGreaterThan(0);
    expect(rig.fov).toBeLessThan(80);
    expect(rig.fov).toBeGreaterThan(64);
    expect(rig.aircraftOpacity).toBeGreaterThan(0);
    expect(rig.aircraftOpacity).toBeLessThan(1);
    const before = { position: position.clone(), roll: rig.roll, fov: rig.fov };
    rig.update(aircraft, false, 0, position);
    expect(position.distanceTo(before.position)).toBeLessThan(1e-10);
    expect(rig.roll).toBe(before.roll);
    expect(rig.fov).toBe(before.fov);
    for (let i = 0; i < 10; i++) rig.update(aircraft, false, 0.1, position);
    expect(rig.roll).toBeCloseTo(0);
    expect(rig.fov).toBeCloseTo(80);
    expect(rig.aircraftOpacity).toBe(1);
    rig.reset();
    rig.update(aircraft, true, 0, position);
    expect(rig.roll).toBe(0);
    expect(rig.fov).toBe(64);
    expect(rig.aircraftOpacity).toBe(0);
  });

  it('moves distant scenery on screen without moving the aircraft and keeps the aim axis centered', () => {
    const aircraft = new Aircraft(), rig = new ChaseCamera(), position = new Vector3();
    aircraft.attitude.identity();
    const initialPosition = aircraft.position.clone();
    const camera = new PerspectiveCamera(64, 1.5, 0.5, 65000);
    const landmark = aircraft.position.clone().add(new Vector3(600, -300, -3000));
    rig.update(aircraft, false, 0, position);
    camera.fov = rig.fov;
    camera.updateProjectionMatrix();
    camera.position.copy(position);
    camera.updateMatrixWorld();
    const initial = landmark.clone().project(camera);
    for (let i = 0; i < 4; i++) rig.update(aircraft, true, 0.1, position);
    camera.position.copy(position);
    camera.quaternion.copy(aircraft.attitude);
    camera.rotateZ(rig.roll);
    camera.fov = rig.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    expect(landmark.clone().project(camera).distanceTo(initial)).toBeGreaterThan(0.02);
    expect(aircraft.position.equals(initialPosition)).toBe(true);
    const aim = camera.position.clone().add(new Vector3(0, 0, -1000));
    expect(Math.abs(aim.clone().project(camera).x)).toBeLessThan(1e-10);
    expect(Math.abs(aim.project(camera).y)).toBeLessThan(1e-10);
  });

  it('steadily zooms out to show more landscape on both sides without banking or sweeping sideways', () => {
    const aircraft = new Aircraft(), rig = new ChaseCamera(), position = new Vector3();
    aircraft.attitude.identity();
    rig.update(aircraft, true, 0, position);
    const camera = new PerspectiveCamera(rig.fov, 1.5, 0.5, 65000);
    const left = new Vector3(-1100, 0, -1000), right = new Vector3(1100, 0, -1000);
    const initialWidth = right.clone().project(camera).x - left.clone().project(camera).x;
    expect(right.clone().project(camera).x).toBeGreaterThan(1);
    let previousFov = rig.fov, previousWidth = initialWidth;
    for (let i = 0; i < 10; i++) {
      rig.update(aircraft, false, 0.1, position);
      expect(rig.fov).toBeGreaterThanOrEqual(previousFov);
      expect(rig.fov).toBeLessThanOrEqual(80);
      expect(rig.roll).toBe(0);
      expect(position.x - aircraft.position.x).toBe(0);
      camera.fov = rig.fov;
      camera.updateProjectionMatrix();
      const width = right.clone().project(camera).x - left.clone().project(camera).x;
      expect(width).toBeLessThanOrEqual(previousWidth);
      previousFov = rig.fov;
      previousWidth = width;
    }
    expect(rig.fov).toBe(80);
    expect(previousWidth / initialWidth).toBeLessThan(0.75);
    expect(Math.abs(left.clone().project(camera).x)).toBeLessThan(1);
    expect(right.clone().project(camera).x).toBeLessThan(1);
    rig.update(aircraft, true, 0.1, position);
    const pausedFov = rig.fov;
    rig.update(aircraft, false, 0, position);
    expect(rig.fov).toBe(pausedFov);
    rig.update(aircraft, false, 0.1, position);
    expect(rig.fov).toBeGreaterThan(pausedFov);
  });
});
