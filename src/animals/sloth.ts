import * as THREE from 'three';
import { eye, oval, profile, rounded, smile } from './mesh';

const BODY = '#a4bd84';
const TUFT = '#aec991';
const MASK = '#f7e2bd';
const ARMS = '#67a7a3';
const FEET = '#ead5b0';
const NOSE = '#9f6974';

function faceMask() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.086);
  shape.bezierCurveTo(-0.056, 0.086, -0.121, 0.221, -0.261, 0.214);
  shape.bezierCurveTo(-0.389, 0.207, -0.446, 0.111, -0.445, -0.012);
  shape.bezierCurveTo(-0.444, -0.166, -0.326, -0.233, 0, -0.233);
  shape.bezierCurveTo(0.326, -0.233, 0.444, -0.166, 0.445, -0.012);
  shape.bezierCurveTo(0.446, 0.111, 0.389, 0.207, 0.261, 0.214);
  shape.bezierCurveTo(0.121, 0.221, 0.056, 0.086, 0, 0.086);
  shape.closePath();
  return shape;
}

export function createSloth({ sleepingEyes = false } = {}): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Sloth';

  rounded(group, BODY, [0, -0.04, 0], [1.2, 1.02, 0.74], 0.25);

  const tallTuft = oval(group, TUFT, [-0.093, 0.5, 0.016], [0.097, 0.157, 0.09]);
  tallTuft.rotation.z = 0.39;
  const shortTuft = oval(group, BODY, [0.097, 0.492, 0.025], [0.092, 0.14, 0.092]);
  shortTuft.rotation.z = -0.65;

  for (const side of [-1, 1] as const) {
    const arm = oval(group, ARMS, [side * 0.583, -0.266, 0.044], [0.14, 0.302, 0.16]);
    arm.rotation.z = side * 0.26;
    oval(group, FEET, [side * 0.239, -0.511, 0.077], [0.137, 0.128, 0.175]);
  }

  profile(group, MASK, faceMask(), 0.355, 0.048, 0.031);
  for (const side of [-1, 1] as const) {
    eye(group, side * 0.235, -0.021, 0.413, 0.041, sleepingEyes);
  }
  oval(group, NOSE, [0, -0.014, 0.418], [0.112, 0.07, 0.067]);
  smile(group, 0, -0.115, 0.419, 0.115);

  return group;
}
