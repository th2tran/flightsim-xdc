import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Aircraft, STEP } from './flight';
import { Combat, InterceptDifficulty, MISSILE_SEPARATION_TIME, segmentDistance } from './combat';
import { AIRFRAMES } from './airframes';
import { missileStations } from './weapon-stations';

function advance(combat: Combat, plane: Aircraft, seconds: number): void {
  for (let i = 0; i < seconds / STEP; i++) combat.step(STEP, plane);
}
function fixture(): { plane: Aircraft; combat: Combat } {
  const plane = new Aircraft();
  plane.attitude.identity();
  const combat = new Combat();
  combat.reset('intercept', plane);
  return { plane, combat };
}

describe('combat scenarios', () => {
  it('drops slowly relative to the aircraft and progressively builds thrust without an ignition speed jump', () => {
    const { plane, combat } = fixture();
    combat.lock = 1;
    combat.launch(plane);
    const missile = combat.projectiles[0], start = missile.position.clone(), initialSpeed = missile.velocity.length();
    combat.step(0.4, plane);
    const relative = missile.position.clone().sub(start).addScaledVector(plane.velocity, -0.4);
    expect(relative.y).toBeCloseTo(-0.48);
    expect(relative.z).toBeCloseTo(-1.2);
    expect(missile.velocity.length()).toBeCloseTo(initialSpeed);
    combat.step(0.05, plane);
    expect(missile.velocity.length()).toBeCloseTo(initialSpeed);
    const gains: number[] = [];
    for (let i = 0; i < 3; i++) {
      const before = missile.velocity.length();
      advance(combat, plane, 0.3);
      gains.push(missile.velocity.length() - before);
    }
    expect(gains[0]).toBeCloseTo(4.5);
    expect(gains[1]).toBeCloseTo(13.5);
    expect(gains[2]).toBeCloseTo(22.5);
    expect(missile.velocity.length()).toBeLessThan(initialSpeed + 41);
    advance(combat, plane, 1);
    expect(missile.velocity.length()).toBeGreaterThan(initialSpeed + 150);
  });

  it('releases missiles from alternating aircraft-relative stations before motor acceleration', () => {
    for (const airframe of AIRFRAMES) {
      const { plane, combat } = fixture();
      plane.airframe = airframe;
      plane.attitude.setFromAxisAngle(new Vector3(0, 0, 1), 0.6);
      combat.reset('intercept', plane);
      combat.lock = 1;
      const velocity = plane.velocity.clone();
      expect(combat.launch(plane)).toBe(true);
      const missile = combat.projectiles[0];
      const local = missile.position.clone().sub(plane.position).applyQuaternion(plane.attitude.clone().invert());
      expect(local.y).toBeCloseTo(-1.1);
      expect(local.distanceTo(missileStations(airframe)[0])).toBeLessThan(1e-10);
      expect(local.x).toBeLessThan(0);
      expect(missile.velocity.clone().sub(velocity).applyQuaternion(plane.attitude.clone().invert())
        .distanceTo(new Vector3(0, -1.2, -3))).toBeLessThan(1e-10);
      expect(missile.release!.distanceTo(plane.forward)).toBeLessThan(1e-10);
      const start = missile.position.clone();
      combat.step(MISSILE_SEPARATION_TIME / 2, plane);
      expect(missile.velocity.distanceTo(velocity.clone().add(new Vector3(0, -1.2, -3).applyQuaternion(plane.attitude)))).toBeLessThan(1e-10);
      expect(missile.position.distanceTo(start)).toBeGreaterThan(0);
      const speed = missile.velocity.length();
      advance(combat, plane, 0.8);
      expect(missile.velocity.length()).toBeGreaterThan(speed + 5);
      expect(missile.velocity.length()).toBeLessThan(speed + 30);
      combat.lock = 1;
      expect(combat.launch(plane)).toBe(true);
      const second = combat.projectiles.at(-1)!;
      expect(second.position.clone().sub(plane.position).applyQuaternion(plane.attitude.clone().invert()).x).toBeCloseTo(-local.x);
    }
  });

  it('preserves separation on a remote missile while accepting legacy powered launches', () => {
    const { plane, combat } = fixture();
    const position = plane.position.clone().add(new Vector3(0, 0, -2000));
    const velocity = new Vector3(0, 0, 200), release = new Vector3(0, 0, 1);
    combat.incomingMissile(position, velocity, 50, 'peer', release);
    combat.incomingMissile(position, velocity, 50);
    combat.step(0.1, plane);
    expect(combat.projectiles[0].velocity.length()).toBe(200);
    expect(combat.projectiles[1].velocity.length()).toBeGreaterThan(200);
  });
  it('applies coastal difficulty to speed, turns and initial and repeat attack delays', () => {
    const profiles: { difficulty: InterceptDifficulty; speed: number; initial: number; spacing: number; repeat: number }[] = [
      { difficulty: 'easy', speed: 140, initial: 60, spacing: 15, repeat: 60 },
      { difficulty: 'medium', speed: 145, initial: 12, spacing: 5, repeat: 28 },
      { difficulty: 'hard', speed: 190, initial: 5, spacing: 2, repeat: 14 },
    ];
    const turnAmounts: number[] = [];
    for (const profile of profiles) {
      const { plane, combat } = fixture();
      combat.reset('intercept', plane, undefined, profile.difficulty);
      expect(combat.bogeys.map(b => b.velocity.length())).toEqual([profile.speed, profile.speed, profile.speed]);
      expect(combat.bogeys.map(b => b.cooldown)).toEqual([
        profile.initial, profile.initial + profile.spacing, profile.initial + 2 * profile.spacing,
      ]);

      const bogey = combat.bogeys[0];
      combat.bogeys.slice(1).forEach(b => { b.health = 0; });
      bogey.position.copy(plane.position).add(new Vector3(2000, 0, 0));
      bogey.forward.set(0, 0, 1);
      advance(combat, plane, 1);
      expect(bogey.velocity.length()).toBeCloseTo(profile.speed);
      expect(bogey.cooldown).toBeCloseTo(profile.initial - 1);
      turnAmounts.push(-bogey.forward.x);
      expect(combat.incoming).toBe(0);

      bogey.position.copy(plane.position).add(new Vector3(0, 0, -2000));
      bogey.forward.set(0, 0, 1);
      bogey.cooldown = 0;
      combat.step(STEP, plane);
      expect(combat.incoming).toBe(1);
      expect(bogey.cooldown).toBe(profile.repeat);
    }
    expect(turnAmounts[0]).toBeLessThan(turnAmounts[1]);
    expect(turnAmounts[1]).toBeLessThan(turnAmounts[2]);
  });

  it('defaults to medium and does not apply intercept difficulty to other sorties', () => {
    const { plane, combat } = fixture();
    combat.reset('intercept', plane, undefined, 'easy');
    combat.reset('intercept', plane);
    expect(combat.bogeys[0].velocity.length()).toBe(145);
    expect(combat.bogeys[0].cooldown).toBe(12);
    combat.reset('furball', plane, undefined, 'easy');
    expect(combat.bogeys[0].velocity.length()).toBe(180);
    combat.step(STEP, plane);
    expect(combat.bogeys[0].velocity.length()).toBeCloseTo(180);
    combat.reset('network', plane, {
      bogeys: 1, origin: plane.position, network: { authority: true, competitive: false },
    }, 'easy');
    expect(combat.bogeys[0].velocity.length()).toBe(160);
    expect(combat.bogeys[0].cooldown).toBe(14);
  });

  it('populates each scenario and resets stores', () => {
    const { plane, combat } = fixture();
    expect(combat.alive.length).toBe(3);
    combat.reset('furball', plane);
    expect(combat.alive.length).toBe(5);
    combat.missiles = 0;
    combat.reset('training', plane);
    expect(combat.alive.length).toBe(0);
    expect(combat.missiles).toBe(6);
    expect(combat.complete).toBe(false);
  });

  it('cycles live targets and handles an empty range', () => {
    const { plane, combat } = fixture();
    const first = combat.selected;
    combat.cycleTarget();
    expect(combat.selected).not.toBe(first);
    combat.target!.health = 0;
    combat.cycleTarget();
    expect(combat.target!.health).toBeGreaterThan(0);
    combat.reset('training', plane);
    expect(() => combat.cycleTarget()).not.toThrow();
    expect(combat.selected).toBe(0);
  });

  it('requires alignment, range and dwell for missile lock', () => {
    const { plane, combat } = fixture();
    combat.target!.position.copy(plane.position).add(new Vector3(0, 0, -3000));
    combat.target!.forward.set(0, 0, -1);
    expect(combat.launch(plane)).toBe(false);
    advance(combat, plane, 1);
    expect(combat.lock).toBeGreaterThan(0.5);
    expect(combat.lock).toBeLessThan(1);
    advance(combat, plane, 1);
    expect(combat.lock).toBe(1);
    expect(combat.launch(plane)).toBe(true);
    expect(combat.missiles).toBe(5);
    expect(combat.launch(plane)).toBe(false);
    combat.target!.position.copy(plane.position).add(new Vector3(8000, 0, 0));
    advance(combat, plane, 1);
    expect(combat.lock).toBe(0);
  });

  it('homing missiles destroy a bandit and consume one store', () => {
    const { plane, combat } = fixture();
    const target = combat.target!;
    target.position.copy(plane.position).add(new Vector3(0, 0, -1800));
    target.forward.set(0, 0, 1);
    combat.lock = 1;
    expect(combat.launch(plane)).toBe(true);
    for (let i = 0; i < 8 / STEP && target.health > 0; i++) combat.step(STEP, plane);
    expect(combat.kills).toBeGreaterThanOrEqual(1);
    expect(target.health).toBeLessThanOrEqual(0);
    expect(combat.missiles).toBe(5);
    const strike = combat.strikes.find(effect => effect.target === target.id);
    expect(strike).toBeDefined();
    expect(strike!.localPosition.z).toBeLessThan(0);
    const impact = strike!.localPosition;
    expect((impact.x / 6) ** 2 + (impact.y / 1.5) ** 2 + (impact.z / 10) ** 2).toBeCloseTo(1);
    expect(combat.explosions.some(effect => effect.kind === 'missile' && effect.duration > 2)).toBe(true);
  });

  it('places missile strikes at the aircraft surface closest to the actual hit', () => {
    const { plane, combat } = fixture();
    combat.projectiles.push({
      id: 1000, kind: 'hostile', position: plane.position.clone().add(new Vector3(25, 0, 0)),
      velocity: new Vector3(-720, 0, 0), life: 2, target: 0, decoyed: false,
    });
    combat.step(STEP, plane);
    const strike = combat.strikes.find(effect => effect.target === 'player');
    expect(strike).toBeDefined();
    expect(Math.abs(strike!.localPosition.x)).toBeGreaterThan(5);
    expect(Math.abs(strike!.localPosition.z)).toBeLessThan(1);
  });

  it('supports held cannon fire with bounded fire rate and ammunition', () => {
    const { plane, combat } = fixture();
    combat.firing = true;
    advance(combat, plane, 1);
    expect(combat.rounds).toBeGreaterThanOrEqual(620);
    expect(combat.rounds).toBeLessThanOrEqual(623);
    combat.rounds = 0;
    advance(combat, plane, 1);
    expect(combat.rounds).toBe(0);
    combat.firing = false;
    combat.rounds = 10;
    advance(combat, plane, 1);
    expect(combat.rounds).toBe(10);
  });

  it('tests projectile swept paths instead of only their end position', () => {
    expect(segmentDistance(new Vector3(0, 0, -5), new Vector3(), new Vector3(0, 0, -10))).toBe(0);
    expect(segmentDistance(new Vector3(3, 0, -5), new Vector3(), new Vector3(0, 0, -10))).toBe(3);
    expect(segmentDistance(new Vector3(0, 0, 5), new Vector3(), new Vector3(0, 0, -10))).toBe(5);
  });

  it('deploys finite paired flares and decoys a nearby hostile missile', () => {
    const { plane, combat } = fixture();
    combat.projectiles.push({ id: 1000, kind: 'hostile', position: plane.position.clone().add(new Vector3(0, 0, 1000)), velocity: new Vector3(0, 0, -400), life: 15, target: 0, decoyed: false });
    expect(combat.incoming).toBe(1);
    expect(combat.releaseFlares(plane)).toBe(true);
    expect(combat.releaseFlares(plane)).toBe(false);
    expect(combat.flares).toBe(22);
    advance(combat, plane, 0.3);
    expect(combat.projectiles.find(p => p.kind === 'hostile')!.decoyed).toBe(true);
    expect(combat.incoming).toBe(0);
  });

  it('applies hostile damage and destroys an exhausted airframe', () => {
    const { plane, combat } = fixture();
    plane.health = 30;
    combat.projectiles.push({ id: 1000, kind: 'hostile', position: plane.position.clone().add(new Vector3(0, 0, 25)), velocity: new Vector3(0, 0, -600), life: 3, target: 0, decoyed: false });
    advance(combat, plane, 0.1);
    expect(plane.phase).toBe('crashed');
    expect(plane.health).toBe(0);
    expect(combat.strikes).toHaveLength(1);
    expect(combat.strikes[0].target).toBe('player');
    expect(combat.strikes[0].localPosition.z).toBeGreaterThan(8);
    expect(combat.explosions[0].kind).toBe('missile');
    expect(combat.explosions[0].duration).toBeGreaterThan(2);
  });

  it('does not show missile damage when a hostile projectile misses', () => {
    const { plane, combat } = fixture();
    combat.projectiles.push({
      id: 1000, kind: 'hostile', position: plane.position.clone().add(new Vector3(40, 0, 25)),
      velocity: new Vector3(0, 0, -600), life: 3, target: 0, decoyed: false,
    });
    combat.step(STEP, plane);
    expect(plane.health).toBe(100);
    expect(combat.strikes).toHaveLength(0);
  });

  it('AI engages with incoming missiles and expired effects are removed', () => {
    const { plane, combat } = fixture();
    for (let i = 0; i < 120 * 20 && !combat.incoming; i++) combat.step(STEP, plane);
    expect(combat.incoming).toBeGreaterThan(0);
    combat.projectiles.forEach(p => { p.life = -1; });
    combat.step(STEP, plane);
    expect(combat.projectiles.length).toBe(0);
  });
});
