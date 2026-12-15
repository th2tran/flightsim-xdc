import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const sharedGeometries = new WeakSet<THREE.BufferGeometry>();
const sharedMaterials = new WeakSet<THREE.Material>();
const sharedTextures = new WeakSet<THREE.Texture>();
const disposed = new WeakSet<THREE.Object3D>();
type AssetId = 'f14' | 'f15' | 'f16' | 'f18' | 'f22' | 'f35';
const templates = new Map<AssetId, Promise<THREE.Group>>();
const assets = {
  f16: { path: 'models/f16-block60.glb', rotation: Math.PI / 2, length: 15.2, height: 0.6 },
  f22: { path: 'models/f22-raptor.glb', rotation: -Math.PI / 2, length: 18.9, height: 0.6 },
  f14: { path: 'models/f14-collection.glb', rotation: Math.PI / 2, length: 19.1, height: 0.6 },
  f15: { path: 'models/f15-collection.glb', rotation: Math.PI / 2, length: 19.4, height: 0.6 },
  f18: { path: 'models/f18-collection.glb', rotation: Math.PI / 2, length: 17.1, height: 0.6 },
  f35: { path: 'models/f35-collection.glb', rotation: Math.PI / 2, length: 15.7, height: 0.6 },
};
const collection = (id: AssetId): boolean => ['f14', 'f15', 'f18', 'f35'].includes(id);

function loadTemplate(id: AssetId): Promise<THREE.Group> {
  let template = templates.get(id);
  if (!template) {
    const config = assets[id];
    template = new GLTFLoader().loadAsync(config.path).then(gltf => {
      const model = gltf.scene;
      if (collection(id)) {
        const materials = {
          body: new THREE.MeshStandardMaterial({ color: id === 'f15' || id === 'f35' ? 0x56636a : 0x89969b, roughness: 0.68, metalness: 0.22 }),
          canopy: new THREE.MeshStandardMaterial({ color: 0x233d49, roughness: 0.17, metalness: 0.35 }),
          cockpit: new THREE.MeshStandardMaterial({ color: 0x252d31, roughness: 0.7, metalness: 0.15 }),
          gear: new THREE.MeshStandardMaterial({ color: 0x394147, roughness: 0.75, metalness: 0.3 }),
        };
        model.traverse(part => {
          if (/LandingOn/.test(part.name)) part.visible = false;
          if (!(part instanceof THREE.Mesh)) return;
          const name = part.parent?.name ?? '';
          part.material = /Canopy|InstrGlass|Hud/.test(name) ? materials.canopy
            : /Cockpit/.test(name) ? materials.cockpit : /LandingOn/.test(name) ? materials.gear : materials.body;
        });
      }
      model.rotation.y = config.rotation;
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      if (!Number.isFinite(size.z) || size.z <= 0) throw new Error(`${id} model has invalid dimensions`);
      const scale = config.length / size.z;
      model.scale.setScalar(scale);
      model.updateMatrixWorld(true);
      bounds.setFromObject(model);
      const center = bounds.getCenter(new THREE.Vector3());
      model.position.set(-center.x, -center.y + config.height, -center.z);
      model.traverse(part => {
        if (!(part instanceof THREE.Mesh)) return;
        sharedGeometries.add(part.geometry);
        for (const material of Array.isArray(part.material) ? part.material : [part.material]) {
          sharedMaterials.add(material);
          if (material instanceof THREE.MeshStandardMaterial && material.map) sharedTextures.add(material.map);
        }
      });
      return model;
    }).catch(error => {
      templates.delete(id);
      throw error;
    });
    templates.set(id, template);
  }
  return template;
}

export function attachF16Asset(jet: THREE.Group, hostile: boolean, onReady?: () => void): void {
  attachAircraftAsset(jet, 'f16', hostile, onReady);
}

export function attachAircraftAsset(jet: THREE.Group, id: AssetId, hostile: boolean, onReady?: () => void): void {
  void loadTemplate(id).then(model => {
    if (disposed.has(jet)) return;
    for (const part of jet.children) {
      const keep = collection(id) ? ['exhaust-1', 'exhaust0', 'exhaust1']
        : ['gear-1', 'gear0', 'gear1', 'exhaust-1', 'exhaust0', 'exhaust1'];
      if (!keep.includes(part.name) && part.name !== 'weaponRack') part.visible = false;
    }
    const asset = model.clone();
    asset.name = `${id}Asset`;
    if (id === 'f16' && jet.getObjectByName('weaponRack')) {
      // This asset groups its fixed wing missiles by material, not by station.
      for (const name of ['Object_7', 'Object_8', 'Object_9', 'Object_11', 'Object_12', 'Object_13', 'Object_14']) {
        const store = asset.getObjectByName(name);
        if (store) store.visible = false;
      }
    }
    if (hostile) {
      const finishes = new Map<THREE.Material, THREE.Material>();
      asset.traverse(part => {
        if (!(part instanceof THREE.Mesh)) return;
        const tint = (material: THREE.Material): THREE.Material => {
          let finish = finishes.get(material);
          if (!finish) {
            finish = material.clone();
            if (finish instanceof THREE.MeshStandardMaterial) finish.color.multiplyScalar(0.7);
            finishes.set(material, finish);
          }
          return finish;
        };
        part.material = Array.isArray(part.material) ? part.material.map(tint) : tint(part.material);
      });
    }
    const flame = jet.getObjectByName('exhaust0');
    if (id === 'f16' && flame) flame.position.set(0, -0.6, 6.25);
    if (id === 'f22') {
      for (const side of [-1, 1]) {
        const exhaust = jet.getObjectByName(`exhaust${side}`);
        if (exhaust) exhaust.position.set(side * 0.85, -0.2, 7.8);
      }
    }
    if (collection(id)) {
      for (const side of id === 'f35' ? [0] : [-1, 1]) {
        const exhaust = jet.getObjectByName(`exhaust${side}`);
        const rear = assets[id].length * (id === 'f18' || id === 'f35' ? 0.34 : 0.37);
        if (exhaust) exhaust.position.set(side * (id === 'f14' ? 1.5 : 0.85), -0.3, rear);
      }
    }
    jet.add(asset);
    onReady?.();
  }).catch(error => console.warn(`${id.toUpperCase()} model could not be loaded; using procedural aircraft.`, error));
}

export function updateAircraftGear(jet: THREE.Group, down: boolean): void {
  for (const id of ['f14', 'f15', 'f18', 'f35']) {
    const asset = jet.getObjectByName(`${id}Asset`);
    if (!asset) continue;
    for (const side of [-1, 0, 1]) {
      const gear = jet.getObjectByName(`gear${side}`);
      if (gear) gear.visible = false;
    }
    asset.traverse(part => {
      if (/LandingOn/.test(part.name)) part.visible = down;
      if (/LandingOff/.test(part.name)) part.visible = !down;
    });
  }
}

export function disposeVisual(object: THREE.Object3D): void {
  object.traverse(part => {
    disposed.add(part);
    if (!(part instanceof THREE.Mesh)) return;
    if (!sharedGeometries.has(part.geometry)) part.geometry.dispose();
    for (const material of Array.isArray(part.material) ? part.material : [part.material]) {
      if (sharedMaterials.has(material)) continue;
      if ((material instanceof THREE.MeshBasicMaterial || material instanceof THREE.MeshStandardMaterial)
        && material.map && !sharedTextures.has(material.map)) material.map.dispose();
      if (material instanceof THREE.ShaderMaterial) (material.uniforms['map']?.value as THREE.Texture | null)?.dispose();
      material.dispose();
    }

  });
}

export function isSharedAircraftMaterial(material: THREE.Material): boolean {
  return sharedMaterials.has(material);
}
