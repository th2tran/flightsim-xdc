import * as THREE from 'three';
import { MISSILE_SEPARATION_TIME, MISSILE_THRUST_RAMP_TIME, Projectile } from './combat';
import type { Airframe } from './airframes';
import { missileStations } from './weapon-stations';

/** Shared, metre-scale missile geometry; local -Z is the nose. */
export class MissileModels {
  private readonly body = new THREE.CylinderGeometry(0.11, 0.11, 2.3, 12).rotateX(Math.PI / 2);
  private readonly nose = new THREE.ConeGeometry(0.11, 0.65, 12).rotateX(-Math.PI / 2);
  private readonly band = new THREE.CylinderGeometry(0.113, 0.113, 0.07, 12).rotateX(Math.PI / 2);
  private readonly nozzle = new THREE.CylinderGeometry(0.075, 0.1, 0.15, 12).rotateX(Math.PI / 2);
  private readonly rail = new THREE.BoxGeometry(0.12, 0.12, 2);
  private readonly pylon = new THREE.BoxGeometry(0.12, 0.55, 0.7);
  private readonly fin = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([
    0.09, 0, -0.3, 0.42, 0, 0.22, 0.09, 0, 0.35,
    0.42, 0, 0.22, 0.42, 0, 0.35, 0.09, 0, 0.35,
  ], 3));
  private readonly flame = new THREE.ConeGeometry(1, 1, 12).translate(0, 0.5, 0).rotateX(Math.PI / 2);
  private readonly paint = new THREE.MeshStandardMaterial({ color: 0xdadcd4, roughness: 0.5, metalness: 0.25 });
  private readonly metal = new THREE.MeshStandardMaterial({ color: 0x363b40, roughness: 0.4, metalness: 0.7 });
  private readonly marking = new THREE.MeshStandardMaterial({ color: 0xcdaa36, roughness: 0.6 });
  private readonly finPaint = new THREE.MeshStandardMaterial({ color: 0x939b9f, side: THREE.DoubleSide, metalness: 0.4 });
  private readonly fire = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float time;
      varying vec2 vUv;
      void main() {
        float turbulence = 0.65 + 0.35 * sin(vUv.y * 45.0 - time * 70.0
          + 2.0 * sin(vUv.x * 40.0 + time * 30.0));
        float fade = (1.0 - smoothstep(0.1, 1.0, vUv.y)) * turbulence;
        vec3 color = mix(vec3(1.0, 0.95, 0.65), vec3(1.0, 0.18, 0.015),
          smoothstep(0.0, 0.6, vUv.y));
        gl_FragColor = vec4(color, fade * 0.75);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  private readonly core = new THREE.MeshBasicMaterial({
    color: 0xfff1b0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
  });

  constructor() {
    this.fin.computeVertexNormals();
  }

  create(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'missile';
    const add = (name: string, geometry: THREE.BufferGeometry, material: THREE.Material, z: number): THREE.Mesh => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      mesh.position.z = z;
      group.add(mesh);
      return mesh;
    };
    add('body', this.body, this.paint, 0);
    add('seeker', this.nose, this.metal, -1.475);
    add('warhead-band', this.band, this.marking, -0.85);
    add('motor-band', this.band, this.marking, 0.55);
    add('nozzle', this.nozzle, this.metal, 1.2);
    for (const z of [-0.5, 0.8]) {
      for (let i = 0; i < 4; i++) {
        const fin = add('fin', this.fin, this.finPaint, z);
        fin.rotation.z = i * Math.PI / 2 + Math.PI / 4;
        if (z < 0) fin.scale.set(0.7, 1, 0.7);
      }
    }
    add('exhaust', this.flame, this.fire, 1.275).visible = false;
    add('exhaust-core', this.flame, this.core, 1.275).visible = false;
    return group;
  }

  createRack(airframe: Airframe, count: number): THREE.Group {
    const rack = new THREE.Group();
    rack.name = 'weaponRack';
    // The rack owns its finishes so aircraft fading cannot affect flying missiles.
    const finishes = new Map<THREE.Material, THREE.Material>();
    for (const [index, position] of missileStations(airframe, count).entries()) {
      const station = new THREE.Group();
      station.name = `missileStation${index}`;
      station.position.copy(position);
      const rail = new THREE.Mesh(this.rail, this.metal);
      rail.name = 'launchRail';
      rail.position.y = 0.2;
      const pylon = new THREE.Mesh(this.pylon, this.metal);
      pylon.name = 'pylon';
      pylon.position.y = 0.5;
      const missile = this.create();
      station.add(rail, pylon, missile);
      rack.add(station);
    }
    rack.traverse(part => {
      if (!(part instanceof THREE.Mesh)) return;
      const clone = (material: THREE.Material): THREE.Material => {
        let finish = finishes.get(material);
        if (!finish) { finish = material.clone(); finishes.set(material, finish); }
        return finish;
      };
      part.material = Array.isArray(part.material) ? part.material.map(clone) : clone(part.material);
    });
    return rack;
  }

  updateRack(rack: THREE.Group, remaining: number): void {
    const launched = rack.children.length - remaining;
    rack.children.forEach((station, index) => {
      station.getObjectByName('missile')!.visible = index >= launched;
    });
  }

  update(group: THREE.Group, projectile: Projectile, time: number): void {
    this.fire.uniforms['time'].value = time;
    group.position.copy(projectile.position);
    const separating = !!projectile.release && (projectile.age ?? 0) <= MISSILE_SEPARATION_TIME;
    const direction = separating ? projectile.release! : projectile.velocity;
    if (direction.lengthSq() > 0.0001) {
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), direction.clone().normalize());
    }
    const burn = projectile.release
      ? THREE.MathUtils.clamp(((projectile.age ?? 0) - MISSILE_SEPARATION_TIME) / MISSILE_THRUST_RAMP_TIME, 0, 1) : 1;
    const flicker = 1 + 0.12 * Math.sin(time * 83 + projectile.id * 2.1);
    const flame = group.getObjectByName('exhaust')!;
    const core = group.getObjectByName('exhaust-core')!;
    flame.visible = core.visible = burn > 0;
    flame.scale.set(0.23 * flicker, 0.23 * flicker, 4.2 * burn * flicker);
    core.scale.set(0.105, 0.105, 2.4 * burn / flicker);
  }

  dispose(): void {
    for (const geometry of [this.body, this.nose, this.band, this.nozzle, this.fin, this.flame, this.rail, this.pylon]) geometry.dispose();
    for (const material of [this.paint, this.metal, this.marking, this.finPaint, this.fire, this.core]) material.dispose();
  }
}
