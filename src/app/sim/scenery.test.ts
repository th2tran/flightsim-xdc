import { describe, expect, it, vi } from 'vitest';
import { Mesh } from 'three';
import { terrainHeight } from './flight';
import { createClouds, forestDensity, inAirfieldClearZone, treePositions } from './scenery';

describe('scenery', () => {
  it('plants deterministic woodland clear of the airfield and lakes', () => {
    const trees = treePositions();
    expect(trees.length).toBeGreaterThan(3000);
    expect(treePositions().map(tree => tree.toArray())).toEqual(trees.map(tree => tree.toArray()));
    for (const tree of trees) {
      expect(inAirfieldClearZone(tree.x, tree.z)).toBe(false);
      expect(Math.abs(tree.x) < 100 && Math.abs(tree.z) < 2000).toBe(false);
      expect(forestDensity(tree.x, tree.z)).toBeGreaterThanOrEqual(0.5);
      expect(tree.y).toBeCloseTo(terrainHeight(tree.x, tree.z));
    }
  });

  it('keeps cloud clusters deterministic and reduces puff count on narrow screens', () => {
    const gradient = { addColorStop: vi.fn() };
    const context = { createRadialGradient: () => gradient, fillRect: vi.fn(), fillStyle: '' };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
    try {
      const full = createClouds();
      const compact = createClouds(true);
      const repeated = createClouds();
      expect(full.children).toHaveLength(46);
      expect(compact.children).toHaveLength(46);
      expect(repeated.children.map(cloud => cloud.position.toArray())).toEqual(full.children.map(cloud => cloud.position.toArray()));
      const vertices = (clouds: typeof full) => clouds.children.reduce((sum, cloud) =>
        sum + (cloud as Mesh).geometry.getAttribute('position').count, 0);
      expect(vertices(compact)).toBeLessThan(vertices(full));
      expect(vertices(compact)).toBeGreaterThan(46 * 14 * 4);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
