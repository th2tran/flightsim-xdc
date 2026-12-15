import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Bogey } from './combat';
import { enemyAttitude, flyEnemy } from './enemy-flight';
import { terrainHeight } from './flight';

function enemy(): Bogey {
  return { id: 1, position: new Vector3(0, 1100, 0), velocity: new Vector3(0, 0, -160),
    forward: new Vector3(0, 0, -1), health: 100, cooldown: 10 };
}

describe('enemy flight', () => {
  it('banks into a turn before changing heading, maintains a forward velocity and respects roll/speed limits', () => {
    const bogey = enemy(), target = new Vector3(3000, 1100, -1000);
    const before = bogey.position.clone();
    flyEnemy(bogey, target, new Vector3(), 180, 0.45, 1 / 120);
    expect(bogey.bank).toBeLessThan(0);
    expect(Math.abs(bogey.bank!)).toBeLessThanOrEqual(0.8 / 120);
    expect(bogey.forward.x).toBeGreaterThan(0);
    expect(bogey.position.distanceTo(before)).toBeLessThan(2);
    expect(bogey.velocity.length()).toBeCloseTo(160 + 18 / 120);
    for (let i = 0; i < 360; i++) flyEnemy(bogey, target, new Vector3(), 180, 0.45, 1 / 120);
    expect(Math.abs(bogey.bank!)).toBeLessThanOrEqual(1.13);
    expect(bogey.velocity.clone().normalize().distanceTo(bogey.forward)).toBeLessThan(1e-10);
    const attitude = enemyAttitude(bogey);
    expect(new Vector3(0, 0, -1).applyQuaternion(attitude).distanceTo(bogey.forward)).toBeLessThan(1e-10);
    expect(new Vector3(1, 0, 0).applyQuaternion(attitude).y).toBeLessThan(0);
  });

  it('climbs away from the runway predictively without snapping to a terrain floor', () => {
    const bogey = enemy();
    bogey.position.set(0, 180, 1100);
    const target = new Vector3(0, 2, 0);
    let last = bogey.position.clone();
    for (let i = 0; i < 1200; i++) {
      flyEnemy(bogey, target, new Vector3(), 160, 0.45, 1 / 120);
      expect(bogey.position.distanceTo(last)).toBeLessThan(2);
      expect(bogey.position.y).toBeGreaterThan(terrainHeight(bogey.position.x, bogey.position.z));
      last.copy(bogey.position);
    }
    expect(bogey.position.y).toBeGreaterThan(250);
    expect(bogey.position.distanceTo(new Vector3(0, 180, 1100))).toBeGreaterThan(1000);
  });

  it('breaks away after a close pass rather than orbiting the quarry at a crawl', () => {
    const bogey = enemy(), target = new Vector3(0, 1100, -300);
    flyEnemy(bogey, target, new Vector3(), 160, 0.45, 1 / 120);
    expect(bogey.breakTime).toBe(7);
    for (let i = 0; i < 720; i++) flyEnemy(bogey, target, new Vector3(), 160, 0.45, 1 / 120);
    expect(bogey.position.distanceTo(target)).toBeGreaterThan(650);
    expect(bogey.velocity.length()).toBeCloseTo(180);
  });

  it('has frame-rate independent speed and bounded near-identical flight paths', () => {
    const fast = enemy(), slow = enemy(), target = new Vector3(3000, 1500, -4000);
    for (let i = 0; i < 120; i++) flyEnemy(fast, target, new Vector3(), 190, 0.45, 1 / 120);
    for (let i = 0; i < 60; i++) flyEnemy(slow, target, new Vector3(), 190, 0.45, 1 / 60);
    expect(fast.velocity.length()).toBeCloseTo(slow.velocity.length());
    expect(fast.position.distanceTo(slow.position)).toBeLessThan(1);
    const before = fast.position.clone();
    flyEnemy(fast, target, new Vector3(), 190, 0.45, 0);
    expect(fast.position.equals(before)).toBe(true);
  });

  it('keeps normal fighters moving safely through extended runway and hillside engagements', () => {
    for (const origin of [new Vector3(0, 500, 2000), new Vector3(4500, 900, 4000)]) {
      const bogey = enemy();
      bogey.position.copy(origin);
      const target = new Vector3(0, 2.2, 1100);
      let travelled = 0, previous = bogey.position.clone();
      for (let i = 0; i < 60 * 120; i++) {
        flyEnemy(bogey, target, new Vector3(), 160, 0.45, 1 / 120);
        expect(bogey.position.y).toBeGreaterThan(terrainHeight(bogey.position.x, bogey.position.z));
        expect(bogey.velocity.length()).toBeGreaterThanOrEqual(159.99);
        expect(Number.isFinite(bogey.position.length())).toBe(true);
        travelled += previous.distanceTo(bogey.position);
        previous.copy(bogey.position);
      }
      expect(travelled).toBeGreaterThan(9500);
    }
  });
});
