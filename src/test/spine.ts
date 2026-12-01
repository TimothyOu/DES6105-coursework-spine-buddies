export interface Point {
  x: number;
  y: number;
}

interface SpatialPoint extends Point {
  z: number;
}

type PointPair = [SpatialPoint, SpatialPoint];
type SpatialSpine = {
  cervical: SpatialPoint | null;
  thoracic: SpatialPoint | null;
  lumbar: SpatialPoint | null;
  sacrum: SpatialPoint | null;
};

export type SpineNodes = { [Segment in keyof SpatialSpine]: Point | null };

export interface SpineBend {
  lumbar: number | null;
  overall: number | null;
}

const EPSILON = 1e-6;

function difference(from: SpatialPoint, to: SpatialPoint): SpatialPoint {
  return { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
}

function offset(point: SpatialPoint, direction: SpatialPoint, distance: number): SpatialPoint {
  return {
    x: point.x + direction.x * distance,
    y: point.y + direction.y * distance,
    z: point.z + direction.z * distance,
  };
}

function interpolate(from: SpatialPoint, to: SpatialPoint, fraction: number): SpatialPoint {
  return offset(from, difference(from, to), fraction);
}

function length({ x, y, z }: SpatialPoint) {
  return Math.hypot(x, y, z);
}

function dot(a: SpatialPoint, b: SpatialPoint) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function unit(vector: SpatialPoint): SpatialPoint | null {
  const magnitude = length(vector);
  return magnitude > EPSILON ? {
    x: vector.x / magnitude,
    y: vector.y / magnitude,
    z: vector.z / magnitude,
  } : null;
}

function perpendicular(direction: SpatialPoint, lateral: SpatialPoint | null): SpatialPoint | null {
  if (!lateral) return null;
  const projected = offset(direction, lateral, -dot(direction, lateral));
  return length(projected) > 0.15 ? unit(projected) : null;
}

function bilateralUp(hips: PointPair, knees: PointPair | null, lateral: SpatialPoint | null) {
  if (!knees) return null;
  const left = unit(difference(knees[0], hips[0]));
  const right = unit(difference(knees[1], hips[1]));
  if (!left || !right) return null;

  // Fade out the thigh reference for asymmetric poses such as a single-leg stance.
  const agreement = Math.max(0, (dot(left, right) - 0.82) / 0.18);
  const up = perpendicular(interpolate(left, right, 0.5), lateral);
  return up && agreement > 0 ? { up, weight: 0.65 * Math.min(agreement, 1) } : null;
}

function bezier(
  start: SpatialPoint,
  lowerControl: SpatialPoint,
  upperControl: SpatialPoint,
  end: SpatialPoint,
  t: number,
): SpatialPoint {
  const lower = interpolate(start, lowerControl, t);
  const middle = interpolate(lowerControl, upperControl, t);
  const upper = interpolate(upperControl, end, t);
  return interpolate(interpolate(lower, middle, t), interpolate(middle, upper, t), t);
}

function estimateNodes(pointAt: (index: number) => SpatialPoint | null) {
  const pair = (leftIndex: number, rightIndex: number): PointPair | null => {
    const left = pointAt(leftIndex);
    const right = pointAt(rightIndex);
    return left && right ? [left, right] : null;
  };

  const ears = pair(7, 8);
  const shoulders = pair(11, 12);
  const hips = pair(23, 24);
  const shoulderCenter = shoulders && interpolate(...shoulders, 0.5);
  const hipCenter = hips && interpolate(...hips, 0.5);
  const nodes: SpatialSpine = {
    cervical: ears && shoulderCenter ? interpolate(shoulderCenter, interpolate(...ears, 0.5), 0.3) : null,
    thoracic: null,
    lumbar: null,
    sacrum: hipCenter,
  };
  if (!shoulders || !hips || !shoulderCenter || !hipCenter) {
    return { nodes, hasGirdleDirections: false };
  }

  const trunk = difference(hipCenter, shoulderCenter);
  const direction = unit(trunk);
  if (!direction) return { nodes, hasGirdleDirections: false };

  const pelvisAxis = unit(difference(...hips));
  const pelvisUp = perpendicular(direction, pelvisAxis);
  const shoulderUp = perpendicular(direction, unit(difference(...shoulders)));
  const thighs = bilateralUp(hips, pair(25, 26), pelvisAxis);
  let lower = pelvisUp ?? direction;

  if (thighs) {
    const alignment = Math.max(0, Math.min(1, (dot(thighs.up, lower) + 0.25) / 0.5));
    lower = unit(interpolate(lower, thighs.up, thighs.weight * alignment)) ?? lower;
  }

  const handle = length(trunk) / 3;
  const lowerControl = offset(hipCenter, lower, handle);
  const upperControl = offset(shoulderCenter, shoulderUp ?? direction, -handle);
  nodes.lumbar = bezier(hipCenter, lowerControl, upperControl, shoulderCenter, 0.25);
  nodes.thoracic = bezier(hipCenter, lowerControl, upperControl, shoulderCenter, 0.7);
  return { nodes, hasGirdleDirections: !!pelvisUp && !!shoulderUp };
}

function changeOfDirection(lower: SpatialPoint, joint: SpatialPoint, upper: SpatialPoint) {
  const incoming = unit(difference(lower, joint));
  const outgoing = unit(difference(joint, upper));
  if (!incoming || !outgoing) return null;
  return Math.acos(Math.max(-1, Math.min(1, dot(incoming, outgoing)))) * (180 / Math.PI);
}

function toImagePoint(point: SpatialPoint | null, width: number, height: number): Point | null {
  if (!point || point.x < 0 || point.x > width || point.y < 0 || point.y > height) return null;
  return { x: point.x / width, y: point.y / height };
}

export function readSpine(
  visiblePoints: (SpatialPoint | null)[],
  worldPoints: SpatialPoint[],
  width: number,
  height: number,
): { spine: SpineNodes; spineBend: SpineBend } {
  const dimensionsValid = width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height);
  const image = estimateNodes((index) => {
    const point = visiblePoints[index];
    return point && dimensionsValid ? {
      x: point.x * width,
      y: point.y * height,
      z: Number.isFinite(point.z) ? point.z * width : 0,
    } : null;
  }).nodes;
  const world = estimateNodes((index) => {
    const point = worldPoints[index];
    if (!visiblePoints[index] || !point) return null;
    return [point.x, point.y, point.z].every(Number.isFinite) ? point : null;
  });
  const { sacrum, lumbar, thoracic, cervical } = world.nodes;
  let lowerBend: number | null = null;
  let overallBend: number | null = null;
  if (world.hasGirdleDirections && sacrum && lumbar && thoracic) {
    lowerBend = changeOfDirection(sacrum, lumbar, thoracic);
    const upperBend = cervical && changeOfDirection(lumbar, thoracic, cervical);
    if (lowerBend !== null && upperBend !== null) overallBend = lowerBend + upperBend;
  }

  return {
    spine: {
      cervical: toImagePoint(image.cervical, width, height),
      thoracic: toImagePoint(image.thoracic, width, height),
      lumbar: toImagePoint(image.lumbar, width, height),
      sacrum: toImagePoint(image.sacrum, width, height),
    },
    spineBend: { lumbar: lowerBend, overall: overallBend },
  };
}
