import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type Coordinates = readonly [number, number, number];
const EXPRESSION_COLOR = '#362622';
const EYELID_COLOR = '#64574e';
const OPEN_EYE = 'Open eye';
const CLOSED_EYE = 'Closed eye';
const WAKE_DURATION_MS = 420;
const animalGradient = new THREE.DataTexture(
  new Uint8Array([80, 80, 80, 80, 170, 170, 255, 255]), 8, 1, THREE.RedFormat,
);
animalGradient.minFilter = THREE.NearestFilter;
animalGradient.magFilter = THREE.NearestFilter;
animalGradient.generateMipmaps = false;
animalGradient.needsUpdate = true;

export function disposeAnimalGradient() {
  animalGradient.dispose();
}

function addMesh(
  group: THREE.Group,
  color: string,
  geometry: THREE.BufferGeometry,
  position: Coordinates,
) {
  const material = color === EXPRESSION_COLOR || color === EYELID_COLOR
    ? new THREE.MeshBasicMaterial({ color })
    : new THREE.MeshToonMaterial({ color, gradientMap: animalGradient });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

export function rounded(
  group: THREE.Group, color: string, position: Coordinates, size: Coordinates, radius = 0.2,
) {
  return addMesh(group, color, new RoundedBoxGeometry(...size, 4, radius), position);
}

export function oval(group: THREE.Group, color: string, position: Coordinates, radii: Coordinates) {
  const geometry = new THREE.SphereGeometry(1, 24, 16);
  geometry.scale(...radii);
  return addMesh(group, color, geometry, position);
}

export function profile(
  group: THREE.Group,
  color: string,
  outline: THREE.Shape,
  centerZ: number,
  depth: number,
  bevel: number,
) {
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 5,
    curveSegments: 12,
    steps: 1,
  });
  return addMesh(group, color, toCreasedNormals(geometry, Math.PI / 3), [0, 0, centerZ - depth / 2]);
}

export function tube(
  group: THREE.Group,
  color: string,
  points: readonly Coordinates[],
  startRadius: number,
  endRadius = startRadius,
) {
  const path = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  const spans = 24;
  const sides = 12;
  const geometry = new THREE.TubeGeometry(path, spans, startRadius, sides);
  const positions = geometry.getAttribute('position');
  const center = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let span = 0; span <= spans; span++) {
    const t = span / spans;
    const ratio = THREE.MathUtils.lerp(startRadius, endRadius, t) / startRadius;
    path.getPointAt(t, center);
    for (let side = 0; side <= sides; side++) {
      const index = span * (sides + 1) + side;
      vertex.fromBufferAttribute(positions, index).sub(center).multiplyScalar(ratio).add(center);
      positions.setXYZ(index, vertex.x, vertex.y, vertex.z);
    }
  }

  const mesh = addMesh(group, color, geometry, [0, 0, 0]);
  oval(group, color, points[0]!, [startRadius, startRadius, startRadius]);
  oval(group, color, points[points.length - 1]!, [endRadius, endRadius, endRadius]);
  return mesh;
}

export function eye(group: THREE.Group, x: number, y: number, z: number, radius = 0.047, sleepingEyes = false) {
  const open = oval(group, EXPRESSION_COLOR, [x, y, z], [radius, radius * 1.04, radius * 0.38]);
  if (sleepingEyes) {
    open.name = OPEN_EYE;
    const closed = new THREE.Group();
    closed.name = CLOSED_EYE;
    closed.visible = false;
    smile(closed, x, y + radius * 0.2, z + radius * 0.2, radius * 2.9, EYELID_COLOR);
    group.add(closed);
  }
  return open;
}

export function smile(group: THREE.Group, x: number, y: number, z: number, width = 0.14, color = EXPRESSION_COLOR) {
  const radius = width * 0.075;
  tube(group, color, [
    [x - width / 2, y, z],
    [x - width * 0.32, y - width * 0.22, z],
    [x, y - width * 0.30, z],
    [x + width * 0.32, y - width * 0.22, z],
    [x + width / 2, y, z],
  ], radius);
}

export function createWakeAnimation(animal: THREE.Group) {
  const openEyes: THREE.Object3D[] = [];
  const closedEyes: THREE.Object3D[] = [];
  const paints: { color: THREE.Color; awake: THREE.Color; asleep: THREE.Color }[] = [];
  const hsl = { h: 0, s: 0, l: 0 };

  animal.traverse((object) => {
    if (object.name === OPEN_EYE) openEyes.push(object);
    if (object.name === CLOSED_EYE) closedEyes.push(object);
    if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshToonMaterial)) return;
    const { color } = object.material;
    color.getHSL(hsl, THREE.SRGBColorSpace);
    paints.push({
      color,
      awake: color.clone(),
      asleep: new THREE.Color().setHSL(hsl.h, hsl.s * 0.28, hsl.l + (1 - hsl.l) * 0.25, THREE.SRGBColorSpace),
    });
  });

  function apply(progress: number) {
    const eyesOpen = progress >= 0.5;
    for (const eye of openEyes) eye.visible = eyesOpen;
    for (const eye of closedEyes) eye.visible = !eyesOpen;
    for (const { color, awake, asleep } of paints) color.lerpColors(awake, asleep, 1 - progress);
  }

  apply(0);
  let startedAt: number | undefined;
  let complete = false;

  return {
    wake() {
      startedAt ??= performance.now();
    },
    update(time: number, reduceMotion: boolean) {
      if (startedAt === undefined || complete) return;
      const progress = reduceMotion ? 1 : THREE.MathUtils.clamp((time - startedAt) / WAKE_DURATION_MS, 0, 1);
      apply(progress * progress * (3 - 2 * progress));
      complete = progress === 1;
    },
  };
}
