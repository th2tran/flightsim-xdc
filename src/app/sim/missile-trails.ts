import * as THREE from 'three';
import { MISSILE_SEPARATION_TIME, Projectile } from './combat';

const CAPACITY = 160;
const LIFETIME = 3;
const SPACING = 10;
const MAX_TRAILS = 48;

interface Trail {
  points: THREE.Points;
  positions: Float32Array;
  births: Float32Array;
  cursor: number;
  previous: THREE.Vector3;
  lastTime: number;
}

export class MissileTrails {
  readonly group = new THREE.Group();
  private readonly trails = new Map<number, Trail>();
  private readonly material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, pixelHeight: { value: 900 } },
    vertexShader: `
      attribute float birth;
      uniform float time;
      uniform float pixelHeight;
      varying float vOpacity;
      void main() {
        float age = max(0.0, time - birth);
        float alive = step(0.0, birth) * (1.0 - step(3.0, age));
        vOpacity = alive * 0.42 * pow(max(0.0, 1.0 - age / 3.0), 1.5);
        vec3 drift = vec3(sin(birth * 7.0) * age * 0.5, age * 0.6, cos(birth * 9.0) * age * 0.5);
        vec4 viewPosition = modelViewMatrix * vec4(position + drift, 1.0);
        gl_Position = projectionMatrix * viewPosition;
        gl_PointSize = clamp((12.0 + age * 4.0) * pixelHeight * projectionMatrix[1][1]
          / max(1.0, -viewPosition.z), 1.0, 96.0);
      }`,
    fragmentShader: `
      varying float vOpacity;
      void main() {
        float radius = length(gl_PointCoord * 2.0 - 1.0);
        float softness = exp(-radius * radius * 4.0) * (1.0 - smoothstep(0.75, 1.0, radius));
        float alpha = vOpacity * softness;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(vec3(0.92, 0.95, 0.97), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  update(projectiles: readonly Projectile[], time: number, pixelHeight: number): void {
    this.material.uniforms['time'].value = time;
    this.material.uniforms['pixelHeight'].value = pixelHeight;
    for (const [id, trail] of this.trails) {
      if (time < trail.lastTime || time - trail.lastTime >= LIFETIME) this.remove(id);
    }
    for (const projectile of projectiles) {
      if (projectile.kind !== 'missile' && projectile.kind !== 'hostile') continue;
      if (projectile.release && (projectile.age ?? 0) <= MISSILE_SEPARATION_TIME) continue;
      let trail = this.trails.get(projectile.id);
      if (!trail) {
        if (this.trails.size >= MAX_TRAILS) this.remove(this.trails.keys().next().value!);
        const positions = new Float32Array(CAPACITY * 3), births = new Float32Array(CAPACITY).fill(-1);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
        geometry.setAttribute('birth', new THREE.BufferAttribute(births, 1).setUsage(THREE.DynamicDrawUsage));
        const points = new THREE.Points(geometry, this.material);
        points.frustumCulled = false;
        this.group.add(points);
        trail = { points, positions, births, cursor: 0, previous: projectile.position.clone(), lastTime: time };
        this.trails.set(projectile.id, trail);
        this.append(trail, projectile.position, time);
      }
      const distance = trail.previous.distanceTo(projectile.position);
      const samples = Math.min(CAPACITY, Math.floor(distance / SPACING));
      if (samples > 0) {
        const start = trail.previous.clone();
        for (let index = 1; index <= samples; index++) {
          this.append(trail, start.clone().lerp(projectile.position, index / samples), time);
        }
        trail.previous.copy(projectile.position);
      }
      trail.lastTime = time;
    }
  }

  private append(trail: Trail, position: THREE.Vector3, time: number): void {
    position.toArray(trail.positions, trail.cursor * 3);
    trail.births[trail.cursor] = time;
    trail.cursor = (trail.cursor + 1) % CAPACITY;
    trail.points.geometry.getAttribute('position').needsUpdate = true;
    trail.points.geometry.getAttribute('birth').needsUpdate = true;
  }

  private remove(id: number): void {
    const trail = this.trails.get(id)!;
    this.group.remove(trail.points);
    trail.points.geometry.dispose();
    this.trails.delete(id);
  }

  dispose(): void {
    for (const id of this.trails.keys()) this.remove(id);
    this.material.dispose();
  }
}
