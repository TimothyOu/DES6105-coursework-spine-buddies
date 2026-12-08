import * as THREE from 'three';
import { eye, oval, profile, rounded, smile, tube } from './mesh';

const COAT = '#f3c871';
const HEAD = '#f8d17a';
const OCHRE = '#ba895e';
const SPOT = '#d19a5e';
const EAR = '#e8a279';
const MUZZLE = '#fff0d0';
const SIDES = [-1, 1] as const;

function addSpot(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  rotation: number,
) {
  const outline = new THREE.Shape();
  outline.moveTo(-width * 0.48, -height * 0.05);
  outline.bezierCurveTo(-width * 0.56, height * 0.24, -width * 0.23, height * 0.53, width * 0.06, height * 0.48);
  outline.bezierCurveTo(width * 0.37, height * 0.46, width * 0.55, height * 0.15, width * 0.48, -height * 0.11);
  outline.bezierCurveTo(width * 0.42, -height * 0.43, width * 0.13, -height * 0.51, -width * 0.13, -height * 0.46);
  outline.bezierCurveTo(-width * 0.38, -height * 0.43, -width * 0.50, -height * 0.25, -width * 0.48, -height * 0.05);

  const spot = profile(group, SPOT, outline, z, 0.038, 0.006);
  spot.position.x = x;
  spot.position.y = y;
  spot.rotation.z = rotation;
}

export function createGiraffe({ sleepingEyes = false } = {}): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Giraffe';

  rounded(group, COAT, [0, -0.25, 0], [1.14, 0.60, 0.70], 0.17);
  rounded(group, COAT, [0, 0.08, 0], [0.43, 0.28, 0.48], 0.12);

  for (const side of SIDES) {
    rounded(group, OCHRE, [side * 0.29, -0.535, 0.19], [0.23, 0.24, 0.25], 0.10);
    rounded(group, OCHRE, [side * 0.33, -0.522, -0.19], [0.22, 0.23, 0.25], 0.10);

    const ear = oval(group, EAR, [side * 0.43, 0.385, 0.015], [0.19, 0.106, 0.107]);
    ear.rotation.z = side * 0.16;
    rounded(group, OCHRE, [side * 0.156, 0.50, 0.012], [0.098, 0.18, 0.096], 0.04);
    oval(group, OCHRE, [side * 0.156, 0.584, 0.012], [0.088, 0.084, 0.083]);
  }

  rounded(group, HEAD, [0, 0.29, 0.015], [0.72, 0.42, 0.56], 0.16);
  oval(group, MUZZLE, [0, 0.174, 0.282], [0.252, 0.106, 0.081]);
  for (const side of SIDES) eye(group, side * 0.165, 0.302, 0.296, 0.043, sleepingEyes);
  smile(group, 0, 0.183, 0.360, 0.128);

  addSpot(group, -0.232, -0.164, 0.344, 0.232, 0.211, -0.26);
  addSpot(group, 0.174, -0.306, 0.345, 0.254, 0.217, 0.28);
  addSpot(group, -0.292, -0.368, 0.343, 0.165, 0.143, -0.21);
  addSpot(group, -0.207, -0.283, -0.345, 0.267, 0.185, 0.29);
  addSpot(group, 0.230, -0.202, -0.342, 0.216, 0.211, -0.44);

  tube(group, COAT, [
    [0.43, -0.36, -0.17],
    [0.58, -0.29, -0.14],
    [0.655, -0.20, -0.12],
    [0.683, -0.125, -0.099],
  ], 0.051, 0.041);
  const tailTip = oval(group, OCHRE, [0.689, -0.102, -0.096], [0.084, 0.105, 0.082]);
  tailTip.rotation.z = -0.42;

  return group;
}
