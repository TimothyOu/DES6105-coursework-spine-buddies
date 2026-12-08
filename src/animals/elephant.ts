import { Group, Shape } from 'three';
import { eye, oval, profile, rounded, tube } from './mesh';

const BODY = '#a3c4e5';
const EAR = '#efa7ac';
const TOES = '#f1e2c6';
const SIDES = [-1, 1] as const;

function earOutline(side: -1 | 1) {
  const ear = new Shape();
  ear.moveTo(side * 0.49, 0.35);
  ear.bezierCurveTo(side * 0.62, 0.48, side * 0.80, 0.48, side * 0.89, 0.35);
  ear.bezierCurveTo(side * 0.98, 0.23, side * 0.98, 0.03, side * 0.91, -0.15);
  ear.bezierCurveTo(side * 0.85, -0.30, side * 0.73, -0.35, side * 0.62, -0.32);
  ear.bezierCurveTo(side * 0.52, -0.30, side * 0.49, -0.25, side * 0.49, -0.17);
  ear.bezierCurveTo(side * 0.51, -0.02, side * 0.53, 0.15, side * 0.48, 0.27);
  ear.quadraticCurveTo(side * 0.46, 0.32, side * 0.49, 0.35);
  ear.closePath();
  return ear;
}

export function createElephant({ sleepingEyes = false } = {}): Group {
  const elephant = new Group();
  rounded(elephant, BODY, [0, 0.045, 0], [1.23, 1.14, 0.81], 0.29);

  for (const side of SIDES) {
    profile(elephant, EAR, earOutline(side), 0.16, 0.13, 0.078);
    eye(elephant, side * 0.235, 0.085, 0.403, 0.041, sleepingEyes);

    for (const facing of SIDES) {
      rounded(elephant, BODY, [side * 0.275, -0.548, facing * 0.225], [0.27, 0.204, 0.285], 0.084);
      oval(elephant, TOES, [side * 0.275, -0.565, facing * 0.353], [0.105, 0.075, 0.053]);
    }
  }

  tube(elephant, '#a6c9e9', [
    [-0.055, 0.01, 0.395],
    [-0.083, -0.095, 0.488],
    [-0.109, -0.214, 0.554],
    [-0.083, -0.316, 0.604],
    [-0.003, -0.361, 0.637],
    [0.071, -0.333, 0.652],
  ], 0.151, 0.087);

  tube(elephant, BODY, [
    [0.024, -0.263, -0.365],
    [0.026, -0.332, -0.438],
    [0.003, -0.414, -0.494],
    [-0.045, -0.47, -0.492],
  ], 0.034, 0.022);
  oval(elephant, '#86aed0', [-0.05, -0.478, -0.49], [0.044, 0.054, 0.039]);

  return elephant;
}
