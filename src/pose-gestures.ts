import type { NormalizedLandmark } from 'spine-opera-mediapipe';

const ARM_LANDMARKS = [[11, 15], [12, 16]] as const;
const MAX_POSE_GAP_MS = 250;
const RAISE_MS = 400;
const LOWER_MS = 100;

function readArmPose(points: readonly NormalizedLandmark[] | undefined) {
  let armVisible = false;
  for (const [shoulderIndex, wristIndex] of ARM_LANDMARKS) {
    const shoulder = points?.[shoulderIndex];
    const wrist = points?.[wristIndex];
    if (!shoulder || !wrist || !(shoulder.visibility >= 0.5 && wrist.visibility >= 0.5)) continue;
    armVisible = true;
    if (wrist.y < shoulder.y - 0.065) return 'raised';
  }
  return armVisible ? 'lowered' : 'missing';
}

export function createArmRaise(requireLowering = false) {
  let armed = !requireLowering;
  let lastFrame: number | undefined;
  let raisedAt: number | undefined;
  let loweredAt: number | undefined;

  function reset() {
    armed = !requireLowering;
    lastFrame = undefined;
    raisedAt = undefined;
    loweredAt = undefined;
  }

  function update(points: readonly NormalizedLandmark[] | undefined, timestamp: number) {
    if (!Number.isFinite(timestamp) || timestamp === lastFrame) return false;
    if (lastFrame !== undefined && (timestamp < lastFrame || timestamp - lastFrame > MAX_POSE_GAP_MS)) reset();
    lastFrame = timestamp;
    const pose = readArmPose(points);
    if (pose === 'missing') {
      reset();
      return false;
    }
    if (pose === 'lowered') {
      raisedAt = undefined;
      loweredAt ??= timestamp;
      if (timestamp - loweredAt >= LOWER_MS) armed = true;
      return false;
    }

    loweredAt = undefined;
    if (!armed) return false;
    raisedAt ??= timestamp;
    if (timestamp - raisedAt < RAISE_MS) return false;
    armed = false;
    raisedAt = undefined;
    return true;
  }

  return { update, reset };
}
