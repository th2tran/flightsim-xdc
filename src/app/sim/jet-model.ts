import * as THREE from 'three';
import { AIRFRAMES, Airframe } from './airframes';
import { attachAircraftAsset, attachF16Asset } from './f16-asset';

type Point = readonly [number, number];
interface Design {
  length: number;
  width: number;
  engine: number;
  canopy: number;
  wing: readonly Point[];
  tail: readonly Point[];
  fin: readonly Point[];
}

const DESIGNS: Record<string, Design> = {
  f14: { length: 19.1, width: 1.25, engine: 1.5, canopy: 2.9,
    wing: [[0, -1.5], [5.4, 1.6], [5.8, 2.7], [0, 3.2]],
    tail: [[0, 0], [2.8, 1.4], [2.4, 3], [0, 2.5]],
    fin: [[0, 0], [1.1, 3.2], [2.7, 2.9], [3.4, 0]] },
  f15: { length: 19.4, width: 1.2, engine: 0.85, canopy: 2.7,
    wing: [[0, -2.6], [5.4, 0.7], [5.4, 3.2], [0, 3.5]],
    tail: [[0, 0], [2.9, 1.5], [2.8, 3.2], [0, 2.5]],
    fin: [[0, 0], [0.4, 3.6], [2.2, 3.2], [3.1, 0]] },
  f22: { length: 18.9, width: 1.6, engine: 0.85, canopy: 1.9,
    wing: [[0, -3.4], [5.8, 0.3], [5.3, 2.4], [0, 3.6]],
    tail: [[0, 0], [3.1, 1.4], [2.1, 3.6], [0, 2.7]],
    fin: [[0, 0], [1, 2.7], [2.4, 2.3], [3.2, 0]] },
  yf23: { length: 20.6, width: 1.35, engine: 1.5, canopy: 1.8,
    wing: [[0, -4.5], [5.9, 0], [0, 4.3]],
    tail: [[0, 0], [0, 0.1], [0.1, 0.1]],
    fin: [[0, 0], [1.8, 3.7], [4.5, 2.1], [3.8, 0]] },
};

function finish(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.3 });
}

function aircraftPaint(color: number): THREE.MeshStandardMaterial {
  const material = finish(color);
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaintPosition;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaintPosition = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaintPosition;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float paintPatch = sin(vPaintPosition.x * 1.4 + vPaintPosition.z * 0.42)
          * sin(vPaintPosition.z * 1.1 - vPaintPosition.x * 0.7);
        float grain = fract(sin(dot(floor(vPaintPosition.xz * 50.0), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb *= 0.96 + 0.035 * smoothstep(-0.2, 0.5, paintPatch) + 0.015 * grain;`);
  };
  return material;
}

function exhaustMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, power: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float time;
      uniform float power;
      varying vec2 vUv;
      void main() {
        float distanceAlong = vUv.y;
        float flicker = 0.9 + 0.1 * sin(time * 23.0 + distanceAlong * 24.0);
        float width = mix(0.8, 0.08, distanceAlong) * flicker;
        float edge = 1.0 - smoothstep(width * 0.3, width, abs(vUv.x * 2.0 - 1.0));
        float fade = (1.0 - smoothstep(0.25, 1.0, distanceAlong)) * edge;
        float diamonds = pow(max(0.0, cos(distanceAlong * 30.0 - time * 9.0)), 8.0);
        vec3 color = mix(vec3(0.35, 0.45, 1.0), vec3(1.0, 0.52, 0.3), distanceAlong);
        color += vec3(1.0, 0.75, 0.65) * (0.65 + 0.45 * diamonds) * (1.0 - distanceAlong);
        gl_FragColor = vec4(color, fade * power * 0.8);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function updateJetExhaust(jet: THREE.Group, throttle: number, fuel: number, time: number): void {
  const power = THREE.MathUtils.clamp((throttle - 0.88) / 0.12, 0, 1);
  for (const side of [-1, 0, 1]) {
    const exhaust = jet.getObjectByName(`exhaust${side}`);
    if (!exhaust) continue;
    exhaust.visible = power > 0 && fuel > 0;
    exhaust.scale.z = 0.35 + power * 0.65;
    exhaust.traverse(part => {
      if (part instanceof THREE.Mesh && part.material instanceof THREE.ShaderMaterial) {
        part.material.uniforms['time'].value = time;
        part.material.uniforms['power'].value = power;
      }
    });
  }
}

function makeF16(hostile: boolean, airframe: Airframe): THREE.Group {
  const jet = new THREE.Group();
  jet.name = airframe.id;
  const hull = aircraftPaint(hostile ? 0x69717a : 0x9ca5a7);
  const panels = aircraftPaint(hostile ? 0x7d848a : 0xb0b6b5);
  const seams = finish(hostile ? 0x505b63 : 0x707d80);
  const dark = finish(0x202c32);
  const metal = finish(0x555d60);
  metal.metalness = 0.48;
  metal.roughness = 0.42;
  const glass = new THREE.MeshStandardMaterial({ color: 0x344c56, roughness: 0.16, metalness: 0.28 });
  const exhaust = exhaustMaterial();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = jet): THREE.Mesh => {
    const part = new THREE.Mesh(geometry, material);
    parent.add(part);
    return part;
  };
  const plate = (points: readonly Point[], thickness: number, material: THREE.Material, parent: THREE.Object3D): THREE.Mesh => {
    const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, -thickness / 2, 0);
    return add(geometry, material, parent);
  };
  const loft = (sections: readonly (readonly [number, number, number, number])[], material: THREE.Material): THREE.Mesh => {
    const vertices: number[] = [], indices: number[] = [];
    const sides = 16;
    for (const [z, width, height, centerY] of sections) {
      for (let i = 0; i < sides; i++) {
        const angle = i * Math.PI * 2 / sides;
        vertices.push(Math.cos(angle) * width, centerY + Math.sin(angle) * height, z);
      }
    }
    for (let row = 0; row < sections.length - 1; row++) {
      for (let i = 0; i < sides; i++) {
        const a = row * sides + i, b = row * sides + (i + 1) % sides;
        indices.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return add(geometry, material);
  };
  const stripe = (points: readonly Point[], width: number, parent: THREE.Object3D): void => {
    const vertices: number[] = [], indices: number[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const [x1, z1] = points[i], [x2, z2] = points[i + 1];
      const length = Math.hypot(x2 - x1, z2 - z1);
      const dx = (z2 - z1) * width / (2 * length), dz = (x1 - x2) * width / (2 * length);
      const base = vertices.length / 3;
      vertices.push(x1 + dx, 0.085, z1 + dz, x1 - dx, 0.085, z1 - dz,
        x2 + dx, 0.085, z2 + dz, x2 - dx, 0.085, z2 - dz);
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    add(geometry, seams, parent);
  };

  const fuselage = loft([
    [-7.6, 0.025, 0.025, 0.02], [-6.5, 0.22, 0.17, 0],
    [-5, 0.48, 0.31, 0.02], [-3.6, 0.7, 0.48, 0.04],
    [-2, 0.83, 0.62, 0], [0, 0.95, 0.72, -0.02],
    [2.8, 0.93, 0.65, -0.08], [5.4, 0.78, 0.52, -0.12],
    [7.0, 0.65, 0.42, -0.15],
  ], hull);
  fuselage.name = 'fuselage';
  const canopyBase = add(new THREE.SphereGeometry(1, 24, 16), seams);
  canopyBase.position.set(0, 0.55, -3.2);
  canopyBase.scale.set(0.66, 0.55, 1.75);
  const canopy = add(new THREE.SphereGeometry(1, 24, 16), glass);
  canopy.name = 'canopy';
  canopy.position.set(0, 0.63, -3.2);
  canopy.scale.set(0.6, 0.54, 1.65);
  const spine = add(new THREE.SphereGeometry(1, 20, 12), hull);
  spine.position.set(0, 0.40, -0.5);
  spine.scale.set(0.65, 0.32, 2.8);

  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.name = side < 0 ? 'leftWing' : 'rightWing';
    wing.position.set(side * 0.75, 0, 0);
    const mirror = (points: readonly Point[]): Point[] => points.map(([x, z]) => [x * side, z]);
    plate(mirror([[0, -3.2], [1.0, -1.8], [4.25, 0.45], [4.25, 1.6], [1.2, 2.3], [0, 2.8]]), 0.14, hull, wing);
    const wingPanel = plate(mirror([[1.0, -1.55], [4.0, 0.55], [3.7, 0.85], [1.0, -0.95]]), 0.008, panels, wing);
    wingPanel.position.y = 0.077;
    stripe(mirror([[1.1, -0.9], [1.7, 1.95], [3.8, 1.4]]), 0.025, wing);
    stripe(mirror([[2.5, -0.35], [2.8, 1.7]]), 0.018, wing);
    jet.add(wing);

    const aileron = new THREE.Group();
    aileron.name = side < 0 ? 'leftAileron' : 'rightAileron';
    aileron.position.set(side * 3.1, 0, 1.4);
    plate(mirror([[0, 0], [1.65, -0.25], [1.65, 0.2], [0, 0.5]]), 0.08, panels, aileron);
    jet.add(aileron);

    const elevator = new THREE.Group();
    elevator.name = side < 0 ? 'leftElevator' : 'rightElevator';
    elevator.position.set(side * 0.65, 0.05, 4.5);
    plate(mirror([[0, -1.0], [2.3, 0.35], [2.1, 1.0], [0, 1.25]]), 0.11, hull, elevator);
    jet.add(elevator);

    const gear = new THREE.Group();
    gear.name = `gear${side}`;
    gear.position.set(side * 1.1, -0.4, 1.3);
    const strut = add(new THREE.CylinderGeometry(0.08, 0.08, 1.35, 8), metal, gear);
    strut.position.y = -0.7;
    const wheel = add(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12), dark, gear);
    wheel.position.y = -1.45;
    wheel.rotation.z = Math.PI / 2;
    jet.add(gear);
    const light = add(new THREE.SphereGeometry(0.08, 6, 4),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff3333 : 0x55ff88 }));
    light.name = `navigation${side}`;
    light.position.set(side * 5, 0, 1);
  }
  const intake = add(new THREE.SphereGeometry(1, 20, 12), hull);
  intake.name = 'intake';
  intake.position.set(0, -0.75, -1.3);
  intake.scale.set(0.68, 0.55, 2.0);
  const inlet = add(new THREE.CircleGeometry(0.62, 24), dark);
  inlet.position.set(0, -0.82, -2.75);
  inlet.rotation.y = Math.PI;
  inlet.scale.set(1, 0.7, 1);
  const nozzle = add(new THREE.CylinderGeometry(0.62, 0.72, 1.2, 24, 1, true), metal);
  nozzle.position.set(0, -0.15, 6.7);
  nozzle.rotation.x = Math.PI / 2;
  const nozzleInterior = add(new THREE.CircleGeometry(0.59, 24), dark);
  nozzleInterior.position.set(0, -0.15, 7.32);
  const rim = add(new THREE.TorusGeometry(0.64, 0.045, 6, 24), seams);
  rim.name = 'nozzle0';
  rim.position.set(0, -0.15, 7.33);
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const rib = add(new THREE.BoxGeometry(0.035, 0.035, 1.1), seams);
    rib.position.set(Math.cos(angle) * 0.66, -0.15 + Math.sin(angle) * 0.66, 6.7);
  }
  const flame = new THREE.Group();
  flame.name = 'exhaust0';
  flame.position.set(0, -0.15, 7.34);
  flame.visible = false;
  const flameGeometry = new THREE.PlaneGeometry(1.5, 4.2);
  flameGeometry.translate(0, 2.1, 0);
  flameGeometry.rotateX(Math.PI / 2);
  add(flameGeometry, exhaust, flame);
  add(flameGeometry, exhaust, flame).rotation.z = Math.PI / 2;
  jet.add(flame);
  const tail = new THREE.Group();
  tail.name = 'verticalTail';
  tail.position.set(0, 0.4, 3.1);
  const fin = plate([[0, 0], [0.65, 3.2], [1.0, 3.25], [2.25, 0]], 0.12, hull, tail);
  fin.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  jet.add(tail);
  const noseGear = new THREE.Group();
  noseGear.name = 'gear0';
  noseGear.position.set(0, -0.5, -3.2);
  const noseStrut = add(new THREE.CylinderGeometry(0.07, 0.07, 1.25, 8), metal, noseGear);
  noseStrut.position.y = -0.65;
  const noseWheel = add(new THREE.CylinderGeometry(0.27, 0.27, 0.18, 12), dark, noseGear);
  noseWheel.position.y = -1.32;
  noseWheel.rotation.z = Math.PI / 2;
  jet.add(noseGear);
  const rudder = new THREE.Group();
  rudder.name = 'rudder';
  const surface = plate([[0, 0], [0.35, 1.8], [0.6, 1.8], [1.3, 0]], 0.06, panels, rudder);
  surface.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  rudder.position.set(0, 0.65, 4.1);
  rudder.add(surface);
  jet.add(rudder);
  return jet;
}

export function makeJet(hostile = false, airframe: Airframe = AIRFRAMES[0], onReady?: () => void): THREE.Group {
  if (airframe.id === 'f16' || airframe.id === 'fa27' || airframe.id === 'f35') {
    const jet = makeF16(hostile, airframe);
    if (airframe.id === 'f35') attachAircraftAsset(jet, 'f35', hostile, onReady);
    else attachF16Asset(jet, hostile, onReady);
    return jet;
  }
  const design = DESIGNS[airframe.id] ?? DESIGNS.f15;
  const jet = new THREE.Group();
  jet.name = airframe.id;
  const hull = aircraftPaint(hostile ? 0x696b71 : airframe.color);
  const edge = aircraftPaint(hostile ? 0x8c7775 : airframe.id === 'yf23' ? 0x687078 : 0x78838b);
  const radome = finish(hostile ? 0x555d63 : airframe.id === 'yf23' ? 0x383f46 : 0x727d80);
  const seam = finish(hostile ? 0x596168 : airframe.id === 'yf23' ? 0x343e47 : 0x68747a);
  const dark = finish(0x1b242c);
  const metal = finish(0x45464a);
  metal.roughness = 0.43;
  metal.metalness = 0.55;
  const glass = new THREE.MeshStandardMaterial({
    color: airframe.id === 'f22' ? 0x8d7348 : 0x294959, roughness: 0.18, metalness: 0.65,
  });
  const exhaust = exhaustMaterial();
  const mesh = (geometry: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = jet): THREE.Mesh => {
    const part = new THREE.Mesh(geometry, mat);
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  };
  const panel = (points: readonly Point[], thickness: number, mat: THREE.Material): THREE.Mesh => {
    const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, -thickness / 2, 0);
    return new THREE.Mesh(geometry, mat);
  };
  const wingLines = (segments: readonly (readonly [Point, Point])[], side: number): THREE.Mesh => {
    const positions: number[] = [], indices: number[] = [];
    for (const [[x1, z1], [x2, z2]] of segments) {
      const length = Math.hypot(x2 - x1, z2 - z1);
      const dx = (z2 - z1) * 0.012 / length;
      const dz = (x1 - x2) * 0.012 / length;
      const offset = positions.length / 3;
      positions.push(side * (x1 + dx), 0.076, z1 + dz, side * (x1 - dx), 0.076, z1 - dz,
        side * (x2 + dx), 0.076, z2 + dz, side * (x2 - dx), 0.076, z2 - dz);
      if (side > 0) indices.push(offset, offset + 1, offset + 2, offset + 1, offset + 3, offset + 2);
      else indices.push(offset, offset + 2, offset + 1, offset + 1, offset + 2, offset + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, seam);
  };
  const panelLines: Record<string, readonly (readonly [Point, Point])[]> = {
    f14: [[[1, -0.5], [1.8, 2.7]], [[2.3, 0.25], [2.8, 2.55]], [[3.8, 1.1], [4, 2.45]], [[1, 2.65], [5.1, 2.4]]],
    f15: [[[1, -1.65], [1.45, 2.85]], [[2.45, -0.75], [2.8, 2.75]], [[4.05, 0.2], [4.25, 2.55]], [[1, 2.75], [5, 2.35]]],
    f22: [[[1, -2.35], [1.4, 2.85]], [[2.55, -1.35], [2.9, 2.5]], [[4.15, -0.3], [4.35, 2.15]], [[1, 2.75], [4.8, 1.95]]],
    yf23: [[[0.7, -3.2], [1.1, 3.25]], [[2.05, -2.8], [2.35, 2.45]], [[3.9, -1.45], [4.1, 1.1]], [[0.8, 2.65], [4.6, 0.65]]],
  };
  const half = design.length / 2;
  // Elliptical sections give the nose, cockpit shoulders and aft body distinct taper.
  const sections = [
    [-half, 0.025, 0.025], [-half + 1.2, 0.22, 0.19], [-half + 2.4, 0.44, 0.36],
    [-half + 3.8, 0.65, 0.52], [-half + 5.2, design.width * 0.85, 0.62],
    [-half + 6.5, design.width, 0.65], [1.5, design.width, 0.6],
    [half - 2, design.width * 0.85, 0.5], [half - 0.7, design.width * 0.7, 0.38],
  ];
  const vertices: number[] = [];
  const indices: number[] = [];
  const segments = airframe.id === 'f22' || airframe.id === 'yf23' ? 8 : 16;
  for (const [z, width, height] of sections) {
    for (let i = 0; i < segments; i++) {
      const angle = i / segments * Math.PI * 2;
      vertices.push(Math.cos(angle) * width, Math.sin(angle) * height, z);
    }
  }
  for (let row = 0; row < sections.length - 1; row++) {
    for (let i = 0; i < segments; i++) {
      const a = row * segments + i, b = row * segments + (i + 1) % segments;
      indices.push(a, b, a + segments, b, b + segments, a + segments);
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  body.setIndex(indices);
  body.addGroup(0, segments * 2 * 6, 1);
  body.addGroup(segments * 2 * 6, indices.length - segments * 2 * 6, 0);
  body.computeVertexNormals();
  const fuselage = new THREE.Mesh(body, [hull, radome]);
  fuselage.name = 'fuselage';
  jet.add(fuselage);
  const canopyBase = mesh(new THREE.SphereGeometry(1, 24, 16), seam, 0, 0.57, -half + 5.2);
  canopyBase.scale.set(0.65, 0.58, design.canopy + 0.12);
  const canopy = mesh(new THREE.SphereGeometry(1, 24, 16), glass, 0, 0.62, -half + 5.2);
  canopy.name = 'canopy';
  canopy.scale.set(0.58, 0.58, design.canopy);
  const canopyFrame: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const angle = i * Math.PI / 16;
    canopyFrame.push(new THREE.Vector3(Math.cos(angle) * 0.57, 0.62 + Math.sin(angle) * 0.56, -half + 5.2));
  }
  const frame = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(canopyFrame), 20, 0.028, 5), seam);
  frame.name = 'canopyFrame';
  const spine = mesh(new THREE.SphereGeometry(1, 20, 12), hull, 0, 0.42, -0.5);
  spine.scale.set(airframe.id === 'f14' ? 1.15 : 0.8, 0.45, airframe.id === 'f14' ? 3.5 : 2.7);

  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.name = side < 0 ? 'leftWing' : 'rightWing';
    wing.position.set(side * (airframe.id === 'f14' ? 1.5 : 0.8), 0, 0);
    wing.add(panel(design.wing.map(([x, z]) => [x * side, z]), 0.13, hull));
    const markings = wingLines(panelLines[airframe.id] ?? panelLines.f15, side);
    markings.name = `wingPanels${side}`;
    wing.add(markings);
    jet.add(wing);
    const aileron = new THREE.Group();
    aileron.name = side < 0 ? 'leftAileron' : 'rightAileron';
    aileron.position.set(side * 3.7, 0, 2.1);
    aileron.add(panel([[0, 0], [side * 1.1, -0.15], [side * 1.1, 0.45], [0, 0.65]], 0.07, edge));
    jet.add(aileron);

    const elevator = new THREE.Group();
    elevator.name = side < 0 ? 'leftElevator' : 'rightElevator';
    elevator.position.set(side * 1, 0, half - 4.2);
    if (airframe.id !== 'yf23') elevator.add(panel(design.tail.map(([x, z]) => [x * side, z]), 0.1, hull));
    jet.add(elevator);
    const fin = panel(design.fin, 0.12, hull);
    // Panel local X becomes aft and local Z becomes vertical.
    fin.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
    const tail = new THREE.Group();
    tail.position.set(side * (airframe.id === 'yf23' ? 1.6 : 1.1), 0.35, half - 4.5);
    tail.rotation.z = -side * airframe.tail;
    tail.add(fin);
    const finDetail = panel([[0.55, 0.18], [0.83, 2.45], [1.0, 2.45], [1.13, 0.18]], 0.01, edge);
    finDetail.rotation.copy(fin.rotation);
    finDetail.position.x = side * 0.07;
    tail.add(finDetail);
    if (airframe.id === 'yf23') elevator.add(tail);
    else jet.add(tail);
    if (airframe.id === 'yf23') tail.position.z = -0.3;

    if (airframe.id === 'f22' || airframe.id === 'yf23') {
      const nacelle = mesh(new THREE.SphereGeometry(1, 16, 10), hull,
        side * design.engine, -0.3, half / 2 - 0.1);
      nacelle.name = `nacelle${side}`;
      nacelle.scale.set(0.76, 0.43, (half - 0.5) / 2);
    } else {
      const nacelle = mesh(new THREE.CylinderGeometry(0.65, 0.78, half - 0.5, 20), hull,
        side * design.engine, -0.38, half / 2 - 0.1);
      nacelle.name = `nacelle${side}`;
      nacelle.rotation.x = Math.PI / 2;
    }
    if (airframe.id === 'f22' || airframe.id === 'yf23') {
      const chine = panel([[0, -4], [side * 1.3, -2.3], [side * 1.8, 3], [0, half - 1]], 0.3, hull);
      chine.position.x = side * 0.7;
      jet.add(chine);
    }
    const intakeGroup = new THREE.Group();
    intakeGroup.name = `intake${side}`;
    intakeGroup.position.set(side * (design.engine + 0.2), -0.3, -2.2);
    intakeGroup.rotation.y = side * (airframe.id === 'f22' ? -0.25 : -0.08);
    jet.add(intakeGroup);
    mesh(new THREE.BoxGeometry(1.12, 0.9, 1.8), hull, 0, 0, 0, intakeGroup);
    const mouth = mesh(new THREE.PlaneGeometry(0.88, 0.67), dark, 0, 0, -0.905, intakeGroup);
    mouth.rotation.y = Math.PI;
    const splitter = mesh(new THREE.BoxGeometry(0.07, 0.7, 1.8), seam, -side * 0.48, 0, -0.1, intakeGroup);
    splitter.name = `intakeSplitter${side}`;
    if (airframe.id === 'f22') {
      const nozzle = mesh(new THREE.BoxGeometry(1.35, 0.5, 1.3), metal, side * design.engine, -0.25, half - 0.5);
      nozzle.name = `nozzle${side}`;
      mesh(new THREE.BoxGeometry(1.1, 0.26, 0.05), dark, side * design.engine, -0.25, half + 0.17);
      for (let i = -2; i <= 2; i++) {
        mesh(new THREE.BoxGeometry(0.025, 0.025, 1.15), seam, side * design.engine + i * 0.22, 0.01, half - 0.5);
      }
    } else if (airframe.id === 'yf23') {
      const nozzle = mesh(new THREE.BoxGeometry(1.25, 0.12, 2.7), metal, side * design.engine, -0.05, half - 1.2);
      nozzle.name = `nozzle${side}`;
      mesh(new THREE.BoxGeometry(0.95, 0.25, 0.3), dark, side * design.engine, -0.2, half - 1.3);
      for (let i = -2; i <= 2; i++) {
        mesh(new THREE.BoxGeometry(0.035, 0.025, 2.45), seam, side * design.engine + i * 0.22, 0.02, half - 1.2);
      }
    } else {
      mesh(new THREE.CylinderGeometry(0.57, 0.67, 1.2, 24, 1, true), metal,
        side * design.engine, -0.38, half - 0.8).rotation.x = Math.PI / 2;
      const nozzle = mesh(new THREE.CircleGeometry(0.5, 24), dark, side * design.engine, -0.38, half - 0.18);
      nozzle.rotation.y = 0;
      const rim = mesh(new THREE.TorusGeometry(0.57, 0.045, 6, 24), edge, side * design.engine, -0.38, half - 0.16);
      rim.name = `nozzle${side}`;
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6;
        mesh(new THREE.BoxGeometry(0.028, 0.028, 1.05), seam,
          side * design.engine + Math.cos(angle) * 0.62, -0.38 + Math.sin(angle) * 0.62, half - 0.8);
      }
    }
    const flame = new THREE.Group();
    flame.name = `exhaust${side}`;
    flame.position.set(side * design.engine, -0.38, half - 0.15);
    flame.visible = false;
    const flameGeometry = new THREE.PlaneGeometry(1.5, 4.2);
    flameGeometry.translate(0, 2.1, 0);
    flameGeometry.rotateX(Math.PI / 2);
    mesh(flameGeometry, exhaust, 0, 0, 0, flame);
    mesh(flameGeometry, exhaust, 0, 0, 0, flame).rotation.z = Math.PI / 2;
    jet.add(flame);
    const gear = new THREE.Group();
    gear.name = `gear${side}`;
    gear.position.set(side * 1.1, -0.4, 1.3);
    mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.35, 8), metal, 0, -0.7, 0, gear);
    mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12), dark, 0, -1.45, 0, gear).rotation.z = Math.PI / 2;
    jet.add(gear);
    const light = mesh(new THREE.SphereGeometry(0.08, 6, 4),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff3333 : 0x55ff88 }), side * 6, 0, 1.4);
    light.name = `navigation${side}`;
  }
  const rudder = new THREE.Group();
  rudder.name = 'rudder';
  const rudderSurface = panel([[0, 0], [0.2, 1.8], [0.8, 1.6], [0.8, 0]], 0.08, edge);
  rudderSurface.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  rudder.position.set(1.1, 0.4, half - 2);
  rudder.rotation.z = -airframe.tail;
  rudder.add(rudderSurface);
  if (airframe.id === 'yf23') rudder.visible = false;
  jet.add(rudder);
  if (airframe.id === 'f22' || airframe.id === 'f14' || airframe.id === 'f15' || airframe.id === 'f18') {
    attachAircraftAsset(jet, airframe.id, hostile, onReady);
  }
  return jet;
}
