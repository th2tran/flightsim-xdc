import { describe, expect, it } from 'vitest';
import { AIRFRAMES } from './airframes';
import { Aircraft, STEP } from './flight';
import { Autopilot } from './autopilot';
import { makeJet } from './renderer';
import { updateJetExhaust } from './jet-model';
import { Combat } from './combat';
import { Box3, Mesh, ShaderMaterial, Vector3 } from 'three';

describe('selectable airframes', () => {
  it.each(AIRFRAMES)('$label supports departure, hold and return to a stopped landing', profile => {
    const aircraft = new Aircraft(true, profile);
    const ap = new Autopilot();
    expect(aircraft.fuel).toBe(profile.fuel);
    expect(ap.engageTakeoff(aircraft)).toBeNull();
    for (let i = 0; i < 120 * 120 && ap.mode === 'takeoff'; i++) {
      ap.step(aircraft, STEP);
      aircraft.step(STEP);
      expect(aircraft.phase).not.toBe('crashed');
    }
    expect(ap.mode).toBe('hold');
    for (let i = 0; i < 120 * 30; i++) {
      ap.step(aircraft, STEP);
      aircraft.step(STEP);
    }
    expect(ap.mode).toBe('hold');
    expect(Math.abs(aircraft.position.y * 3.28084 - ap.altitude)).toBeLessThan(100);
    expect(ap.engageLanding(aircraft)).toBeNull();
    let message = '';
    for (let i = 0; i < 120 * 1400 && ap.active; i++) {
      message = ap.step(aircraft, STEP) ?? message;
      aircraft.step(STEP);
      expect(aircraft.phase, `${profile.id}: ${message}`).not.toBe('crashed');
    }
    expect(message).toMatch(/landing complete/);
    expect(aircraft.airspeed).toBeLessThan(0.8);
  });

  it.each(AIRFRAMES)('$label provides animated surface and configuration nodes', profile => {
    const jet = makeJet(false, profile);
    for (const name of ['leftWing', 'rightWing', 'leftElevator', 'rightElevator', 'rudder',
      'leftAileron', 'rightAileron', 'gear-1', 'gear1', ...(['f16', 'f35'].includes(profile.id) ? ['gear0', 'exhaust0'] : ['exhaust-1', 'exhaust1'])]) {
      expect(jet.getObjectByName(name), name).toBeDefined();
    }
    const size = new Box3().setFromObject(jet).getSize(new Vector3());
    expect(size.z).toBeGreaterThan(['f16', 'f35'].includes(profile.id) ? 14 : 16);
    expect(size.z).toBeLessThan(25);
    expect(size.x).toBeGreaterThanOrEqual(10);
    expect(size.y).toBeLessThan(8);
    let triangles = 0;
    jet.traverse(object => {
      if (object instanceof Mesh) {
        const geometry = object.geometry;
        triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
      }
    });
    expect(triangles).toBeLessThan(7000);
  });

  it.each(AIRFRAMES)('$label lights its afterburners only above the thrust threshold with fuel', profile => {
    const jet = makeJet(false, profile);
    for (const [throttle, fuel, visible] of [[0.88, 100, false], [0.94, 100, true], [1, 0, false]] as const) {
      updateJetExhaust(jet, throttle, fuel, 3.5);
      for (const side of ['f16', 'f35'].includes(profile.id) ? [0] : [-1, 1]) {
        const flame = jet.getObjectByName(`exhaust${side}`)!;
        expect(flame.visible).toBe(visible);
        const plume = flame.children[0] as Mesh;
        expect(plume.material).toBeInstanceOf(ShaderMaterial);
        const shader = plume.material as ShaderMaterial;
        expect(shader.uniforms['time'].value).toBe(3.5);
        expect(shader.uniforms['power'].value).toBeCloseTo((throttle - 0.88) / 0.12);
      }
    }
  });

  it('gives the F-16 a single centered engine, intake and vertical tail', () => {
    const jet = makeJet();
    const hostile = makeJet(true);
    for (const model of [jet, hostile]) {
      expect(model.getObjectByName('fuselage')).toBeInstanceOf(Mesh);
      expect(model.getObjectByName('canopy')).toBeInstanceOf(Mesh);
      for (const name of ['leftWing', 'rightWing', 'nozzle0', 'intake', 'verticalTail', 'gear0']) {
        expect(model.getObjectByName(name), name).toBeDefined();
      }
      expect(model.getObjectByName('nozzle0')!.position.x).toBe(0);
      expect(model.getObjectByName('nozzle-1')).toBeUndefined();
      expect(model.getObjectByName('exhaust1')).toBeUndefined();
      const body = model.getObjectByName('fuselage') as Mesh;
      const position = body.geometry.getAttribute('position');
      expect(position.getZ(0)).toBeCloseTo(-7.6);
      expect(position.getX(0)).toBeLessThan(0.1);
    }
    const playerHull = (jet.getObjectByName('fuselage') as Mesh).material;
    const hostileHull = (hostile.getObjectByName('fuselage') as Mesh).material;
    expect(playerHull).not.toEqual(hostileHull);
  });

  it.each(AIRFRAMES.filter(profile => !['f16', 'f35'].includes(profile.id)))('$label includes detailed symmetric airframe components', profile => {
    for (const hostile of [false, true]) {
      const jet = makeJet(hostile, profile);
      for (const name of ['fuselage', 'canopy', 'canopyFrame']) {
        expect(jet.getObjectByName(name), name).toBeInstanceOf(Mesh);
      }
      for (const side of [-1, 1]) {
        const wing = jet.getObjectByName(side < 0 ? 'leftWing' : 'rightWing')!;
        expect(wing.getObjectByName(`wingPanels${side}`)).toBeInstanceOf(Mesh);
        const intake = jet.getObjectByName(`intake${side}`)!;
        expect(intake.getObjectByName(`intakeSplitter${side}`)).toBeInstanceOf(Mesh);
        expect(jet.getObjectByName(`nozzle${side}`)).toBeInstanceOf(Mesh);
        const nacelle = jet.getObjectByName(`nacelle${side}`) as Mesh;
        expect(nacelle.geometry.type).toBe(['f22', 'yf23'].includes(profile.id) ? 'SphereGeometry' : 'CylinderGeometry');
        expect(jet.getObjectByName(`exhaust${side}`)!.position.x).toBeCloseTo(side * Math.abs(intake.position.x - 0.2 * side));
      }
    }
  });

  it('profiles produce distinct acceleration and roll response', () => {
    const results = AIRFRAMES.map(profile => {
      const aircraft = new Aircraft(false, profile);
      aircraft.controls.throttle = 1;
      aircraft.controls.roll = 0.1;
      for (let i = 0; i < 60; i++) aircraft.step(STEP);
      return [aircraft.airspeed, aircraft.rates.z];
    });
    expect(new Set(results.map(([speed]) => speed.toFixed(3))).size).toBe(AIRFRAMES.length);
    expect(new Set(results.map(([, roll]) => roll.toFixed(6))).size).toBe(AIRFRAMES.length);
  });

  it.each(AIRFRAMES)('$label applies its own airborne start and loadout', profile => {
    const aircraft = new Aircraft(false, profile);
    expect(aircraft.position.y).toBe(profile.start.altitude);
    expect(aircraft.airspeed).toBe(profile.start.speed);
    const combat = new Combat();
    combat.reset('intercept', aircraft);
    expect([combat.missiles, combat.rounds, combat.flares]).toEqual([profile.loadout.missiles, profile.loadout.rounds, profile.loadout.flares]);
  });
});
