import { Vector3 } from 'three';
import type { Airframe } from './airframes';

/** Visible gameplay rails, arranged in alternating left/right launch order. */
export function missileStations(airframe: Airframe, count = airframe.loadout.missiles): Vector3[] {
  const width = airframe.id === 'f16' ? 3.5 : airframe.id === 'f35' ? 3.2 : 4.4;
  return Array.from({ length: count }, (_, index) => {
    const pair = Math.floor(index / 2);
    return new Vector3((index % 2 ? 1 : -1) * (width - pair * 0.85), -1.1, -0.8 + pair * 0.25);
  });
}
