import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type Coordinates = readonly [number, number, number];
const EXPRESSION_COLOR = '#362622';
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
  const material = color === EXPRESSION_COLOR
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

export function eye(group: THREE.Group, x: number, y: number, z: number, radius = 0.047) {
  return oval(group, EXPRESSION_COLOR, [x, y, z], [radius, radius * 1.04, radius * 0.38]);
}

export function smile(group: THREE.Group, x: number, y: number, z: number, width = 0.14) {
  const radius = width * 0.075;
  tube(group, EXPRESSION_COLOR, [
    [x - width / 2, y, z],
    [x - width * 0.32, y - width * 0.22, z],
    [x, y - width * 0.30, z],
    [x + width * 0.32, y - width * 0.22, z],
    [x + width / 2, y, z],
  ], radius);
}
