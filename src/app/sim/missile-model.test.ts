import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Vector3 } from 'three';
import { Projectile } from './combat';
import { MissileModels } from './missile-model';
import { AIRFRAMES } from './airframes';
import { Aircraft } from './flight';
import { Combat } from './combat';

describe('missile visuals', () => {
  it('empties each fired rail and restores every mounted missile when replenished for all aircraft', () => {
    const models = new MissileModels();
    for (const airframe of AIRFRAMES) {
      const rack = models.createRack(airframe, airframe.loadout.missiles);
      expect(rack.children).toHaveLength(airframe.loadout.missiles);
      for (let fired = 0; fired <= rack.children.length; fired++) {
        models.updateRack(rack, rack.children.length - fired);
        rack.children.forEach((station, index) => {
          expect(station.getObjectByName('missile')!.visible).toBe(index >= fired);
          expect(station.getObjectByName('launchRail')!.visible).toBe(true);
          expect(station.getObjectByName('pylon')!.visible).toBe(true);
        });
      }
      models.updateRack(rack, rack.children.length);
      expect(rack.children.every(station => station.getObjectByName('missile')!.visible)).toBe(true);
      const mounted = rack.children[0].getObjectByName('body') as Mesh;
      const flying = models.create().getObjectByName('body') as Mesh;
      expect(mounted.geometry).toBe(flying.geometry);
      expect(mounted.material).not.toBe(flying.material);
    }
    models.dispose();
  });

  it('launches from the exact visible mounted position without replacing missiles on spent rails', () => {
    const models = new MissileModels();
    const plane = new Aircraft(), combat = new Combat();
    plane.attitude.setFromAxisAngle(new Vector3(0, 1, 0), 1.2);
    combat.reset('intercept', plane);
    const rack = models.createRack(plane.airframe, combat.loadout.missiles);
    rack.position.copy(plane.position);
    rack.quaternion.copy(plane.attitude);
    rack.updateMatrixWorld(true);
    for (let index = 0; index < combat.loadout.missiles; index++) {
      const mounted = rack.children[index].getObjectByName('missile')!;
      const expected = mounted.getWorldPosition(new Vector3());
      combat.lock = 1;
      expect(combat.launch(plane)).toBe(true);
      const projectile = combat.projectiles.at(-1)!;
      expect(projectile.position.distanceTo(expected)).toBeLessThan(1e-10);
      models.updateRack(rack, combat.missiles);
      expect(mounted.visible).toBe(false);
      combat.step(0.81, plane);
    }
    expect(rack.children.every(station => !station.getObjectByName('missile')!.visible)).toBe(true);
    expect(combat.launch(plane)).toBe(false);
    models.dispose();
  });
  it('has a metre-scale missile body, seeker, eight fins and a rear nozzle, not a sphere', () => {
    const models = new MissileModels(), missile = models.create();
    const size = new Box3().setFromObject(missile.getObjectByName('body')!).getSize(new Vector3());
    expect(size.z).toBeCloseTo(2.3);
    expect(size.x).toBeCloseTo(0.22);
    expect(missile.children.filter(part => part.name === 'fin')).toHaveLength(8);
    expect(missile.getObjectByName('seeker')!.position.z).toBeLessThan(-1);
    expect(missile.getObjectByName('nozzle')!.position.z).toBeGreaterThan(1);
    expect(missile.getObjectByName('exhaust')!.visible).toBe(false);
    models.dispose();
  });

  it('orients the body along launch then flight direction and ignites a tapered tail behind it', () => {
    const models = new MissileModels(), missile = models.create();
    const projectile: Projectile = {
      id: 1, kind: 'missile', position: new Vector3(12, 100, 3), velocity: new Vector3(0, -8, -200),
      life: 18, target: 1, decoyed: false, age: 0.1, release: new Vector3(0, 0, -1),
    };
    models.update(missile, projectile, 0.1);
    expect(missile.position.equals(projectile.position)).toBe(true);
    expect(new Vector3(0, 0, -1).applyQuaternion(missile.quaternion).distanceTo(projectile.release!)).toBeLessThan(1e-10);
    const tail = missile.getObjectByName('exhaust')!;
    expect(tail.visible).toBe(false);
    projectile.age = 1.7;
    projectile.velocity.set(300, 50, -200);
    models.update(missile, projectile, 0.4);
    expect(tail.visible).toBe(true);
    expect(tail.scale.z).toBeGreaterThan(3);
    expect(tail.position.z).toBeGreaterThan(1.2);
    expect(new Vector3(0, 0, -1).applyQuaternion(missile.quaternion)
      .distanceTo(projectile.velocity.clone().normalize())).toBeLessThan(1e-10);
    const second = models.create();
    expect((second.getObjectByName('body') as Mesh).geometry).toBe((missile.getObjectByName('body') as Mesh).geometry);
    expect(second.getObjectByName('exhaust')!.visible).toBe(false);
    models.dispose();
  });
});
