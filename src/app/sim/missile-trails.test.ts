import { describe, expect, it } from 'vitest';
import { Points, Vector3 } from 'three';
import { MISSILE_SEPARATION_TIME, Projectile } from './combat';
import { MissileTrails } from './missile-trails';

function missile(id = 1): Projectile {
  return { id, kind: 'missile', position: new Vector3(0, 100, 0), velocity: new Vector3(0, 0, -200),
    life: 18, target: 1, decoyed: false, age: 0, release: new Vector3(0, 0, -1) };
}

describe('missile smoke trails', () => {
  it('starts after ignition, samples the actual curved path, and stays behind instead of following the missile', () => {
    const trails = new MissileTrails(), projectile = missile();
    trails.update([projectile], 0, 900);
    expect(trails.group.children).toHaveLength(0);
    projectile.age = MISSILE_SEPARATION_TIME + 0.1;
    trails.update([projectile], 0.6, 900);
    const points = trails.group.children[0] as Points;
    projectile.position.set(0, 100, -40);
    trails.update([projectile], 0.8, 900);
    projectile.position.set(30, 100, -40);
    trails.update([projectile], 1, 900);
    const positions = points.geometry.getAttribute('position');
    expect(positions.getZ(0)).toBe(0);
    expect(positions.getZ(4)).toBe(-40);
    expect(positions.getX(7)).toBe(30);
    expect(points.position.toArray()).toEqual([0, 0, 0]);
    const births = points.geometry.getAttribute('birth').array.slice();
    trails.update([projectile], 1, 900);
    expect(points.geometry.getAttribute('birth').array).toEqual(births);
    trails.dispose();
  });

  it('lingers after impact, freezes on pause, expires and clears when sortie time resets', () => {
    const trails = new MissileTrails(), projectile = missile();
    projectile.age = 1;
    trails.update([projectile], 1, 900);
    trails.update([], 1, 900);
    trails.update([], 3.9, 900);
    expect(trails.group.children).toHaveLength(1);
    trails.update([], 4, 900);
    expect(trails.group.children).toHaveLength(0);
    trails.update([projectile], 5, 900);
    trails.update([], 0, 900);
    expect(trails.group.children).toHaveLength(0);
    trails.dispose();
  });

  it('bounds particles and trail count and ignores bullets and flares', () => {
    const trails = new MissileTrails();
    const projectiles = Array.from({ length: 60 }, (_, index) => ({ ...missile(index), age: 1 }));
    trails.update(projectiles, 1, 900);
    expect(trails.group.children).toHaveLength(48);
    projectiles.forEach(projectile => projectile.position.z = -10000);
    trails.update(projectiles, 2, 900);
    expect(trails.group.children).toHaveLength(48);
    expect((trails.group.children[0] as Points).geometry.getAttribute('position').count).toBe(160);
    trails.update([{ ...missile(100), kind: 'bullet' }, { ...missile(101), kind: 'flare' }], 6, 900);
    expect(trails.group.children).toHaveLength(0);
    trails.dispose();
  });
});
