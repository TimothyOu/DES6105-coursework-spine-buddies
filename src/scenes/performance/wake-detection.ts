import type { Landmark, NormalizedLandmark } from 'spine-opera-mediapipe';

export type WakePart = 0 | 1 | 2 | 3;

export const WAKE_WINDOW_MS = 500;

export const DEFAULT_WAKE_THRESHOLDS = {
  nodDegrees: 10,
  chestSpreadPercent: 10,
  twistDegrees: 12,
  squatDropPercent: 6,
  shiftPercent: 12,
} as const;

export type WakeThreshold = keyof typeof DEFAULT_WAKE_THRESHOLDS;
export type WakeThresholds = Record<WakeThreshold, number>;

export interface WakeReading {
  value: number | null;
  threshold: number;
  unit: '°' | '%';
  status: 'missing' | 'calibrating' | 'below' | 'blocked' | 'holding' | 'matched';
  reason?: string;
  source?: 'world' | 'image';
}

export type WakeReadings = Record<WakeThreshold, WakeReading>;
type Measurement = Pick<WakeReading, 'value' | 'reason' | 'source'>;

const PARTS = [0, 1, 2, 3] as const;
const REFERENCE_SPAN_MS = 80;
const MIN_COMPARISON_MS = 100;
const CONFIRMATION_MS = 40;
const MAX_FRAME_GAP_MS = 250;
const DEG = Math.PI / 180;

type Point = Pick<Landmark, 'x' | 'y' | 'z'>;

function point(points: readonly Landmark[] | undefined, index: number) {
  const value = points?.[index];
  if (!value || !(value.visibility >= 0.55)) return undefined;
  return Number.isFinite(value.x) && Number.isFinite(value.y) && Number.isFinite(value.z)
    ? value : undefined;
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
}

function difference(a: Point, b: Point): Point {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function dot(a: Point, b: Point) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function magnitude(v: Point) {
  return Math.hypot(v.x, v.y, v.z);
}

function angleDelta(angle: number, reference: number) {
  const delta = angle - reference;
  return Math.atan2(Math.sin(delta), Math.cos(delta));
}

function readTorso(points: readonly Landmark[] | undefined, minSize: number) {
  const leftShoulder = point(points, 11);
  const rightShoulder = point(points, 12);
  const leftHip = point(points, 23);
  const rightHip = point(points, 24);
  if (!leftShoulder || !rightShoulder || !leftHip || !rightHip) return undefined;

  const shoulders = midpoint(leftShoulder, rightShoulder);
  const hips = midpoint(leftHip, rightHip);
  const down = difference(hips, shoulders);
  const length = magnitude(down);
  const shoulderAxis = difference(rightShoulder, leftShoulder);
  const hipAxis = difference(rightHip, leftHip);
  const width = Math.hypot(shoulderAxis.x, shoulderAxis.z);
  if (length < minSize || width < minSize * 0.65 || Math.hypot(hipAxis.x, hipAxis.z) < minSize * 0.55) {
    return undefined;
  }

  return {
    leftShoulder,
    rightShoulder,
    shoulders,
    hips,
    down,
    length,
    shoulderAxis,
    width,
    yaw: Math.atan2(shoulderAxis.z, shoulderAxis.x),
    hipYaw: Math.atan2(hipAxis.z, hipAxis.x),
  };
}

type Torso = NonNullable<ReturnType<typeof readTorso>>;

function readNod(points: readonly Landmark[] | undefined, torso: Torso, spatial: boolean) {
  const nose = point(points, 0);
  if (!nose) return undefined;
  const leftEar = point(points, 7);
  const rightEar = point(points, 8);
  if (leftEar && rightEar) {
    const ears = midpoint(leftEar, rightEar);
    const face = difference(nose, ears);
    const down = dot(face, torso.down) / torso.length;
    const length = magnitude(face);
    if (spatial && length > 0.04) {
      return { value: Math.asin(Math.max(-1, Math.min(1, down / length))), source: 'world' };
    }
    if (!spatial) return { value: face.y / torso.length, source: 'ears' };
  }
  if (!spatial) return { value: (nose.y - torso.shoulders.y) / torso.length, source: 'shoulders' };
  return undefined;
}

function readChest(points: readonly Landmark[] | undefined, torso: Torso) {
  const leftElbow = point(points, 13);
  const rightElbow = point(points, 14);
  const leftWrist = point(points, 15);
  const rightWrist = point(points, 16);
  if (!leftElbow || !rightElbow || !leftWrist || !rightWrist) return undefined;
  const wristsHigh = leftWrist.y < torso.leftShoulder.y - torso.length * 0.10
    || rightWrist.y < torso.rightShoulder.y - torso.length * 0.10;

  const leftArm = difference(leftElbow, torso.leftShoulder);
  const rightArm = difference(rightElbow, torso.rightShoulder);
  const { shoulderAxis: axis, width, length, yaw } = torso;
  return {
    left: -(leftArm.x * axis.x + leftArm.z * axis.z) / (width * length),
    right: (rightArm.x * axis.x + rightArm.z * axis.z) / (width * length),
    elbowsNearChest: [leftArm, rightArm].every(({ y }) => y > -0.24 * length && y < 0.60 * length),
    wristsHigh,
    yaw,
  };
}

function readSupport(points: readonly Landmark[], torso: Torso) {
  const left = point(points, 27);
  const right = point(points, 28);
  if (!left || !right) return undefined;

  const span = Math.abs(right.x - left.x);
  if (span < torso.length * 0.22) return undefined;
  const feet = midpoint(left, right);
  return {
    left,
    right,
    length: torso.length,
    hipFromFeetX: torso.hips.x - feet.x,
    hipFromFeetY: torso.hips.y - feet.y,
  };
}

type Chest = NonNullable<ReturnType<typeof readChest>>;
type Support = NonNullable<ReturnType<typeof readSupport>>;

function feetStayPlanted(sample: Support, reference: Support) {
  const moved = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const maxDrift = reference.length * 0.15;
  return moved(sample.left, reference.left) <= maxDrift && moved(sample.right, reference.right) <= maxDrift;
}

export function createWakeDetector(thresholds: WakeThresholds = { ...DEFAULT_WAKE_THRESHOLDS }) {
  function limit(key: WakeThreshold, source?: WakeReading['source']) {
    if (key === 'nodDegrees' && source === 'image') {
      return { unit: '%' as const, threshold: 5.5 * thresholds.nodDegrees / DEFAULT_WAKE_THRESHOLDS.nodDegrees };
    }
    const unit = key === 'nodDegrees' || key === 'twistDegrees' ? '°' : '%';
    return { unit, threshold: thresholds[key] } as const;
  }

  function emptyReading(key: WakeThreshold): WakeReading {
    return { ...limit(key), value: null, status: 'missing' };
  }

  function emptyReadings(): WakeReadings {
    return {
      nodDegrees: emptyReading('nodDegrees'),
      chestSpreadPercent: emptyReading('chestSpreadPercent'),
      twistDegrees: emptyReading('twistDegrees'),
      squatDropPercent: emptyReading('squatDropPercent'),
      shiftPercent: emptyReading('shiftPercent'),
    };
  }

  let readings = emptyReadings();

  function createAction<T>(
    keys: readonly WakeThreshold[],
    measure: (sample: T, reference: T, source: WakeReading['source']) => readonly [WakeThreshold, Measurement][],
  ) {
    const history: { sample: T; timestamp: number }[] = [];
    const matchedSince = new Map<WakeThreshold, number>();
    let reported = false;
    let source: string | undefined;

    function resetConfirmation(key: WakeThreshold) {
      matchedSince.delete(key);
    }

    function resetTracking() {
      history.length = 0;
      matchedSince.clear();
    }

    function reset() {
      resetTracking();
      source = undefined;
      reported = false;
    }

    function update(sample: T | undefined, timestamp: number, nextSource?: string, missingReason?: string) {
      const formatSource = nextSource ?? source;
      const coordinateSource = formatSource === undefined ? undefined : formatSource === 'world' ? 'world' : 'image';
      if (sample === undefined) {
        resetTracking();
        for (const key of keys) {
          readings[key] = {
            ...limit(key, coordinateSource),
            value: null,
            status: missingReason ? 'blocked' : 'missing',
            source: coordinateSource,
            reason: missingReason,
          };
        }
        return false;
      }
      if (source !== nextSource) {
        resetTracking();
        source = nextSource;
      }
      while (history[0] && timestamp - history[0].timestamp > WAKE_WINDOW_MS) history.shift();
      const earliest = history[0]?.timestamp ?? timestamp;
      const references = history.filter((frame, index) => timestamp - frame.timestamp >= MIN_COMPARISON_MS
        && (index < 2 || frame.timestamp - earliest <= REFERENCE_SPAN_MS));
      history.push({ sample, timestamp });
      if (references.length < 2) {
        for (const key of keys) {
          readings[key] = {
            ...limit(key, coordinateSource),
            value: null,
            status: 'calibrating',
            source: coordinateSource,
          };
        }
        return false;
      }

      const estimates = references.flatMap((frame) => measure(sample, frame.sample, coordinateSource));
      let qualified = false;
      for (const key of keys) {
        const comparisons = estimates.filter(([candidate]) => candidate === key).map(([, value]) => value);
        const comparable = comparisons.filter((value): value is Measurement & { value: number } => value.value !== null);
        // A median comparison keeps one noisy reference frame from looking like a movement.
        comparable.sort((a, b) => a.value - b.value);
        const measurement = comparable[Math.floor((comparable.length - 1) / 2)] ?? comparisons[0]!;
        const rowLimit = limit(key, measurement.source);
        let status: WakeReading['status'] = 'missing';
        if (measurement.value !== null) {
          if (measurement.value <= rowLimit.threshold) status = 'below';
          else if (measurement.reason) status = 'blocked';
          else {
            const firstMatch = matchedSince.get(key) ?? timestamp;
            matchedSince.set(key, firstMatch);
            status = timestamp - firstMatch >= CONFIRMATION_MS ? 'matched' : 'holding';
          }
        }
        if (status === 'matched') qualified = true;
        if (status !== 'matched' && status !== 'holding') resetConfirmation(key);
        readings[key] = {
          ...measurement,
          ...rowLimit,
          status,
          reason: status === 'blocked' || status === 'missing' ? measurement.reason : undefined,
        };
      }

      if (!qualified || reported) return false;
      reported = true;
      return true;
    }

    return { update, reset, resetTracking, resetConfirmation };
  }

  const nod = createAction<{ value: number; source: string }>(
    ['nodDegrees'],
    (a, b, source) => [['nodDegrees', {
      value: (a.value - b.value) * (source === 'world' ? 1 / DEG : 100),
      source,
    }]],
  );
  const chest = createAction<Chest>(
    ['chestSpreadPercent'],
    (a, b, source) => {
      let reason: string | undefined;
      if (!a.elbowsNearChest) reason = '肘部高度不合适';
      else if (Math.min(a.left, a.right) <= 0.16) reason = '双肘外展幅度不足';
      else if (Math.abs(angleDelta(a.yaw, b.yaw)) >= 16 * DEG) reason = '肩部转动过大';
      return [['chestSpreadPercent', {
        value: Math.min(a.left - b.left, a.right - b.right) * 100,
        source,
        reason,
      }]];
    },
  );
  const twist = createAction<number>(
    ['twistDegrees'],
    (a, b, source) => [['twistDegrees', { value: Math.abs(angleDelta(a, b)) / DEG, source }]],
  );
  const support = createAction<Support>(
    ['squatDropPercent', 'shiftPercent'],
    (a, b) => {
      const feetReason = feetStayPlanted(a, b) ? undefined : '双脚移动';
      return [
        ['squatDropPercent', {
          value: (a.hipFromFeetY - b.hipFromFeetY) / b.length * 100,
          reason: feetReason,
          source: 'image',
        }],
        ['shiftPercent', {
          value: Math.abs(a.hipFromFeetX - b.hipFromFeetX) / b.length * 100,
          reason: feetReason,
          source: 'image',
        }],
      ];
    },
  );
  const actions = {
    nodDegrees: nod,
    chestSpreadPercent: chest,
    twistDegrees: twist,
    squatDropPercent: support,
    shiftPercent: support,
  };
  let lastFrame: number | undefined;

  function setThreshold(key: WakeThreshold, value: number) {
    if (!Number.isFinite(value) || value <= 0 || thresholds[key] === value) return;
    thresholds[key] = value;
    actions[key].resetConfirmation(key);
    readings[key] = { ...readings[key], ...limit(key, readings[key].source) };
  }

  function reset() {
    lastFrame = undefined;
    nod.reset();
    chest.reset();
    twist.reset();
    support.reset();
    readings = emptyReadings();
  }

  function update(points: readonly NormalizedLandmark[] | undefined, world: readonly Landmark[] | undefined, timestamp: number): WakePart[] {
    if (!Number.isFinite(timestamp)) return [];
    if (lastFrame !== undefined && (timestamp < lastFrame || timestamp - lastFrame > MAX_FRAME_GAP_MS)) {
      nod.resetTracking();
      chest.resetTracking();
      twist.resetTracking();
      support.resetTracking();
    }
    if (timestamp === lastFrame) return [];
    lastFrame = timestamp;

    const screenTorso = readTorso(points, 0.075);
    const worldTorso = screenTorso && readTorso(world, 0.12);
    const spatialNod = worldTorso && readNod(world, worldTorso, true);
    const nodSample = spatialNod ?? (screenTorso && readNod(points, screenTorso, false));
    const worldChest = worldTorso && readChest(world, worldTorso);
    const screenChest = (!worldChest || worldChest.wristsHigh) && screenTorso && readChest(points, screenTorso);
    const validWorldChest = worldChest?.wristsHigh ? undefined : worldChest;
    const validScreenChest = screenChest && !screenChest.wristsHigh ? screenChest : undefined;
    const chestSample = validWorldChest ?? validScreenChest;
    const chestReason = !chestSample && (worldChest?.wristsHigh || (screenChest && screenChest.wristsHigh))
      ? '手腕抬高'
      : undefined;
    const torso = worldTorso ?? screenTorso;
    const floor = screenTorso && points && readSupport(points, screenTorso);
    const woke = [
      nod.update(nodSample, timestamp, nodSample?.source),
      chest.update(chestSample, timestamp, validWorldChest ? 'world' : 'screen', chestReason),
      twist.update(torso && angleDelta(torso.yaw, torso.hipYaw), timestamp, worldTorso ? 'world' : 'screen'),
      support.update(floor, timestamp),
    ];
    return PARTS.filter((index) => woke[index]);
  }

  return { update, reset, setThreshold, getThreshold: (key: WakeThreshold) => thresholds[key], getReadings: () => readings };
}
