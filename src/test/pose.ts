import {
  PoseLandmarker,
  type Landmark,
  type NormalizedLandmark,
  type PoseLandmarkerResult,
} from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url&no-inline';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url&no-inline';
import modelAssetPath from '../assets/pose-landmarker-lite.task?url';
import { readSpine, type Point, type SpineBend, type SpineNodes } from './spine';

export type { SpineNodes } from './spine';

export const POSE_CONNECTIONS = PoseLandmarker.POSE_CONNECTIONS;
export type PoseMode = 'IMAGE' | 'VIDEO';

export interface PoseFrame {
  landmarks: NormalizedLandmark[];
  worldLandmarks: Landmark[];
  visibleCount: number;
  torso: { shoulders: Point; hips: Point; angle: number } | null;
  spine: SpineNodes;
  spineBend: SpineBend;
}

export function createPoseDetector(runningMode: PoseMode): Promise<PoseLandmarker> {
  return PoseLandmarker.createFromOptions(
    { wasmLoaderPath, wasmBinaryPath },
    { baseOptions: { modelAssetPath, delegate: 'CPU' }, runningMode, numPoses: 1 },
  );
}

export function isVisible(point: NormalizedLandmark | undefined): point is NormalizedLandmark {
  return !!point && point.visibility >= 0.5 &&
    point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;
}

function midpoint(left: Point | null | undefined, right: Point | null | undefined) {
  return left && right ? { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 } : null;
}

export function readPose(result: PoseLandmarkerResult, width: number, height: number): PoseFrame | null {
  const landmarks = result.landmarks[0];
  if (!landmarks?.length) return null;

  const worldLandmarks = result.worldLandmarks[0] ?? [];
  const visiblePoints = landmarks.map((point) => isVisible(point) ? point : null);
  const shoulders = midpoint(visiblePoints[11], visiblePoints[12]);
  const hips = midpoint(visiblePoints[23], visiblePoints[24]);
  let torso: PoseFrame['torso'] = null;

  if (shoulders && hips) {
    const dx = (shoulders.x - hips.x) * width;
    const dy = (hips.y - shoulders.y) * height;

    if (Math.hypot(dx, dy) > 0) {
      torso = { shoulders, hips, angle: Math.atan2(Math.abs(dx), dy) * (180 / Math.PI) };
    }
  }

  return {
    landmarks,
    worldLandmarks,
    visibleCount: visiblePoints.filter(Boolean).length,
    torso,
    ...readSpine(visiblePoints, worldLandmarks, width, height),
  };
}
