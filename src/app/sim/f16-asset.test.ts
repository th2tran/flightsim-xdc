import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

const loader = vi.hoisted(() => ({ loadAsync: vi.fn() }));
vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class { loadAsync = loader.loadAsync; },
}));

describe('F-16 asset', () => {
  beforeEach(() => {
    vi.resetModules();
    loader.loadAsync.mockReset();
  });

  it('shares the model, preserves gear and exhaust, and ignores disposed aircraft', async () => {
    const source = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(20, 4, 10), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    source.add(mesh);
    const bakedMissile = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    bakedMissile.name = 'Object_7';
    source.add(bakedMissile);
    let resolve!: (value: { scene: THREE.Group }) => void;
    loader.loadAsync.mockReturnValue(new Promise(res => { resolve = res; }));
    const { attachF16Asset, disposeVisual } = await import('./f16-asset');
    const jet = new THREE.Group();
    const body = new THREE.Group(); body.name = 'fuselage';
    const gear = new THREE.Group(); gear.name = 'gear0';
    const flame = new THREE.Group(); flame.name = 'exhaust0';
    const rack = new THREE.Group(); rack.name = 'weaponRack';
    jet.add(body, gear, flame, rack);
    const retired = new THREE.Group();
    const ready = vi.fn();
    attachF16Asset(jet, false, ready);
    attachF16Asset(retired, false, vi.fn());
    disposeVisual(retired);
    resolve({ scene: source });
    await vi.waitFor(() => expect(ready).toHaveBeenCalledOnce());
    expect(loader.loadAsync).toHaveBeenCalledOnce();
    expect(body.visible).toBe(false);
    expect(gear.visible).toBe(true);
    expect(rack.visible).toBe(true);
    expect(flame.position.z).toBeCloseTo(6.25);
    expect(jet.getObjectByName('f16Asset')).toBeDefined();
    expect(jet.getObjectByName('f16Asset')!.getObjectByName('Object_7')!.visible).toBe(false);
    expect(bakedMissile.visible).toBe(true);
    expect(retired.getObjectByName('f16Asset')).toBeUndefined();
    const disposeGeometry = vi.spyOn(mesh.geometry, 'dispose');
    disposeVisual(jet);
    expect(disposeGeometry).not.toHaveBeenCalled();
  });

  it('reports loading failure and retains the procedural aircraft', async () => {
    loader.loadAsync.mockRejectedValue(new Error('missing model'));
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const { attachF16Asset } = await import('./f16-asset');
      const jet = new THREE.Group();
      const body = new THREE.Group();
      jet.add(body);
      attachF16Asset(jet, false);
      await vi.waitFor(() => expect(warning).toHaveBeenCalledOnce());
      expect(body.visible).toBe(true);
      expect(jet.getObjectByName('f16Asset')).toBeUndefined();
    } finally {
      warning.mockRestore();
    }
  });

  it('loads the F-22 separately and preserves its twin exhausts', async () => {
    const source = new THREE.Group();
    source.add(new THREE.Mesh(new THREE.BoxGeometry(20, 4, 10), new THREE.MeshStandardMaterial()));
    loader.loadAsync.mockResolvedValue({ scene: source });
    const { attachAircraftAsset, disposeVisual } = await import('./f16-asset');
    const jet = new THREE.Group();
    const body = new THREE.Group(); body.name = 'fuselage';
    const left = new THREE.Group(); left.name = 'exhaust-1';
    const right = new THREE.Group(); right.name = 'exhaust1';
    jet.add(body, left, right);
    const ready = vi.fn();
    attachAircraftAsset(jet, 'f22', false, ready);
    await vi.waitFor(() => expect(ready).toHaveBeenCalledOnce());
    expect(loader.loadAsync).toHaveBeenCalledWith('models/f22-raptor.glb');
    expect(body.visible).toBe(false);
    expect(left.visible).toBe(true);
    expect(right.visible).toBe(true);
    expect(left.position.toArray()).toEqual([-0.85, -0.2, 7.8]);
    expect(right.position.toArray()).toEqual([0.85, -0.2, 7.8]);
    expect(jet.getObjectByName('f22Asset')).toBeDefined();
    disposeVisual(jet);
  });

  it('switches the collection landing gear without showing procedural gear', async () => {
    const source = new THREE.Group();
    const down = new THREE.Group(); down.name = 'F-18LandingOn_24';
    const up = new THREE.Group(); up.name = 'F-18LandingOff_23';
    source.add(new THREE.Mesh(new THREE.BoxGeometry(20, 4, 10), new THREE.MeshStandardMaterial()), down, up);
    loader.loadAsync.mockResolvedValue({ scene: source });
    const { attachAircraftAsset, disposeVisual, updateAircraftGear } = await import('./f16-asset');
    const jet = new THREE.Group();
    const gear = new THREE.Group(); gear.name = 'gear-1'; jet.add(gear);
    const ready = vi.fn();
    attachAircraftAsset(jet, 'f18', false, ready);
    await vi.waitFor(() => expect(ready).toHaveBeenCalledOnce());
    const asset = jet.getObjectByName('f18Asset')!;
    updateAircraftGear(jet, true);
    expect(gear.visible).toBe(false);
    expect(asset.getObjectByName('F-18LandingOn_24')!.visible).toBe(true);
    expect(asset.getObjectByName('F-18LandingOff_23')!.visible).toBe(false);
    updateAircraftGear(jet, false);
    expect(asset.getObjectByName('F-18LandingOn_24')!.visible).toBe(false);
    expect(asset.getObjectByName('F-18LandingOff_23')!.visible).toBe(true);
    disposeVisual(jet);
  });
});
