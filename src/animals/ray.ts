import { Group, Shape } from 'three';
import { eye, oval, profile, smile, tube } from './mesh';

const LAVENDER = '#b69ad8';
const BELLY = '#f4e1e8';

export function createRay({ sleepingEyes = false } = {}) {
  const group = new Group();

  const wings = new Shape();
  wings.moveTo(-1.08, -0.05);
  wings.bezierCurveTo(-1.04, 0.04, -0.78, 0.13, -0.64, 0.27);
  wings.bezierCurveTo(-0.47, 0.46, -0.36, 0.52, 0, 0.52);
  wings.bezierCurveTo(0.36, 0.52, 0.48, 0.46, 0.65, 0.27);
  wings.bezierCurveTo(0.80, 0.13, 1.04, 0.04, 1.08, -0.05);
  wings.bezierCurveTo(1.12, -0.15, 0.88, -0.23, 0.67, -0.27);
  wings.bezierCurveTo(0.27, -0.37, -0.27, -0.37, -0.67, -0.27);
  wings.bezierCurveTo(-0.88, -0.23, -1.12, -0.15, -1.08, -0.05);
  wings.closePath();
  profile(group, LAVENDER, wings, 0, 0.48, 0.09);

  const belly = new Shape();
  belly.moveTo(-0.62, -0.18);
  belly.bezierCurveTo(-0.54, -0.07, -0.42, -0.10, -0.27, -0.14);
  belly.bezierCurveTo(-0.09, -0.19, 0.09, -0.19, 0.27, -0.14);
  belly.bezierCurveTo(0.46, -0.10, 0.55, -0.08, 0.62, -0.18);
  belly.bezierCurveTo(0.65, -0.23, 0.54, -0.33, 0.35, -0.35);
  belly.bezierCurveTo(0.13, -0.37, -0.13, -0.37, -0.35, -0.35);
  belly.bezierCurveTo(-0.54, -0.33, -0.65, -0.23, -0.62, -0.18);
  belly.closePath();
  profile(group, BELLY, belly, 0.331, 0.032, 0.016);

  eye(group, -0.25, 0.10, 0.342, 0.047, sleepingEyes);
  eye(group, 0.25, 0.10, 0.342, 0.047, sleepingEyes);
  smile(group, 0, 0.035, 0.35, 0.15);

  const largerSpot = oval(group, '#dfc9ed', [0.32, 0.38, 0.325], [0.13, 0.060, 0.014]);
  largerSpot.rotation.z = -0.24;
  const smallerSpot = oval(group, '#dfc9ed', [0.48, 0.28, 0.325], [0.074, 0.045, 0.013]);
  smallerSpot.rotation.z = -0.24;

  tube(group, LAVENDER, [
    [0.04, -0.22, -0.25],
    [0.20, -0.40, -0.14],
    [0.40, -0.54, 0.04],
    [0.64, -0.55, 0.22],
    [0.78, -0.48, 0.28],
    [0.76, -0.39, 0.28],
  ], 0.092, 0.043);

  return group;
}
