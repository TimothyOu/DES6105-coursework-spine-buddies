import type { HandLandmarker, Landmark, NormalizedLandmark, PoseLandmarker } from 'spine-opera-mediapipe';
import simdLoader from 'spine-opera-mediapipe-wasm/vision_wasm_internal.js?url&no-inline';
import simdBinary from 'spine-opera-mediapipe-wasm/vision_wasm_internal.wasm?url&no-inline';
import basicLoader from 'spine-opera-mediapipe-wasm/vision_wasm_nosimd_internal.js?url&no-inline';
import basicBinary from 'spine-opera-mediapipe-wasm/vision_wasm_nosimd_internal.wasm?url&no-inline';
import poseModelUrl from './assets/pose-landmarker-lite.task?url';
import handModelUrl from './assets/hand-landmarker.task?url';
import { createHandInput, drawHands, type HandInput } from './hand-input';

type VoiceValues = [number, number, number, number];
type Features = [
  headSide: number,
  neckPitch: number,
  shoulderRoll: number,
  shoulderAngle: number,
  waistLean: number,
  twist: number,
  hipRoll: number,
  hipAngle: number,
  hipX: number,
  hipY: number,
];

interface MotionFrame {
  target: VoiceValues;
  stretch: VoiceValues;
  torsion: VoiceValues;
  speed: VoiceValues;
}

export interface CameraOptions {
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  setStatus(text: string): void;
  onPose?(
    points: readonly NormalizedLandmark[] | undefined,
    timestamp: number,
    world: readonly Landmark[] | undefined,
  ): void;
  onHands?(hands: readonly HandInput[], timestamp: number): void;
  onHandStatus?(message: string): void;
  isQuizActive(): boolean;
  onQuizAnswer(choice: 0 | 1): void;
  onMotion(frame: MotionFrame): void;
  onSilence(): void;
  onDisconnect?(): void;
}

interface Point {
  x: number;
  y: number;
}

interface BodyAnchors {
  nose: NormalizedLandmark;
  leftShoulder: NormalizedLandmark;
  rightShoulder: NormalizedLandmark;
  leftHip: NormalizedLandmark;
  rightHip: NormalizedLandmark;
}

const BONE_EDGES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24],
  [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [0, 11], [0, 12],
] as const;

const SPINE_REGIONS = [
  { name: '颈椎 C1–C7', color: '#c8d985' },
  { name: '胸椎 T1–T12', color: '#f0b35b' },
  { name: '腰椎 L1–L5', color: '#7ed0d8' },
  { name: '骶骨 S1–S5', color: '#c9a0e8' },
] as const;

const ANGULAR_FEATURES = [3, 5, 7];

function midpoint(from: Point, to: Point): Point {
  return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
}

function interpolate(from: Point, to: Point, fraction: number): Point {
  return {
    x: from.x + (to.x - from.x) * fraction,
    y: from.y + (to.y - from.y) * fraction,
  };
}

function visible(point: NormalizedLandmark | undefined, threshold: number): point is NormalizedLandmark {
  return !!point && point.visibility >= threshold;
}

function bodyAnchors(points: NormalizedLandmark[]): BodyAnchors | null {
  const nose = points[0];
  const leftShoulder = points[11];
  const rightShoulder = points[12];
  const leftHip = points[23];
  const rightHip = points[24];
  if (
    visible(nose, 0.5) && visible(leftShoulder, 0.5) && visible(rightShoulder, 0.5)
    && visible(leftHip, 0.5) && visible(rightHip, 0.5)
  ) {
    return { nose, leftShoulder, rightShoulder, leftHip, rightHip };
  }
  return null;
}

function drawBones(context: CanvasRenderingContext2D, points: NormalizedLandmark[]) {
  const { width, height } = context.canvas;
  context.save();
  context.translate(width, 0);
  context.scale(-1, 1);
  context.strokeStyle = '#fff0a3';
  context.lineWidth = 3;
  for (const [start, end] of BONE_EDGES) {
    const from = points[start];
    const to = points[end];
    if (!visible(from, 0.45) || !visible(to, 0.45)) continue;
    context.beginPath();
    context.moveTo(from.x * width, from.y * height);
    context.lineTo(to.x * width, to.y * height);
    context.stroke();
  }
  context.fillStyle = '#58e4cb';
  for (const point of points) {
    if (!visible(point, 0.45)) continue;
    context.beginPath();
    context.arc(point.x * width, point.y * height, 4, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawSpine(context: CanvasRenderingContext2D, points: NormalizedLandmark[], anchors: BodyAnchors) {
  const { width, height } = context.canvas;
  const shoulder = midpoint(anchors.leftShoulder, anchors.rightShoulder);
  const hip = midpoint(anchors.leftHip, anchors.rightHip);
  const leftEar = points[7];
  const rightEar = points[8];
  const head = leftEar && rightEar && leftEar.visibility > 0.5 && rightEar.visibility > 0.5
    ? midpoint(leftEar, rightEar)
    : anchors.nose;
  const chain = [interpolate(head, shoulder, 0.48), shoulder, interpolate(shoulder, hip, 0.60),
  interpolate(shoulder, hip, 0.88), hip];

  for (const [index, region] of SPINE_REGIONS.entries()) {
    const from = chain[index]!;
    const to = chain[index + 1]!;
    context.save();
    context.strokeStyle = region.color;
    context.lineWidth = 12;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo((1 - from.x) * width, from.y * height);
    context.lineTo((1 - to.x) * width, to.y * height);
    context.stroke();
    context.restore();
  }

  for (const [index, region] of SPINE_REGIONS.entries()) {
    const center = midpoint(chain[index]!, chain[index + 1]!);
    const x = (1 - center.x) * width;
    const y = center.y * height;
    const labelY = Math.max(30, Math.min(height - 40, y));
    const onLeft = x < width / 2;
    const labelX = onLeft ? Math.min(width - 185, x + 45) : Math.max(10, x - 180);
    context.strokeStyle = region.color;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(onLeft ? labelX : labelX + 135, labelY);
    context.stroke();
    context.fillStyle = '#192019';
    context.fillRect(labelX, labelY - 12, 135, 24);
    context.fillStyle = region.color;
    context.font = 'bold 15px sans-serif';
    context.fillText(region.name, labelX + 6, labelY + 5);
  }
}

function angleDelta(angle: number, baseline: number) {
  const difference = angle - baseline;
  return Math.atan2(Math.sin(difference), Math.cos(difference));
}

function readFeatures(anchors: BodyAnchors, world: Landmark[] | undefined): Features {
  const { nose, leftShoulder, rightShoulder, leftHip, rightHip } = anchors;
  const shoulder = midpoint(leftShoulder, rightShoulder);
  const hip = midpoint(leftHip, rightHip);
  const width = Math.max(0.08, Math.abs(leftShoulder.x - rightShoulder.x));
  let neckPitch = (nose.y - shoulder.y) / width;
  let shoulderAngle = 0;
  let hipAngle = 0;

  const worldNose = world?.[0];
  const worldLeftShoulder = world?.[11];
  const worldRightShoulder = world?.[12];
  const worldLeftHip = world?.[23];
  const worldRightHip = world?.[24];
  if (worldLeftShoulder && worldRightShoulder) {
    const shoulderX = worldRightShoulder.x - worldLeftShoulder.x;
    const shoulderZ = worldRightShoulder.z - worldLeftShoulder.z;
    shoulderAngle = Math.atan2(shoulderZ, shoulderX);
    if (worldNose) {
      const shoulderDepth = (worldLeftShoulder.z + worldRightShoulder.z) / 2;
      neckPitch = (worldNose.z - shoulderDepth) / Math.max(0.1, Math.hypot(shoulderX, shoulderZ));
    }
  }
  if (worldLeftHip && worldRightHip) {
    hipAngle = Math.atan2(worldRightHip.z - worldLeftHip.z, worldRightHip.x - worldLeftHip.x);
  }

  return [
    (nose.x - shoulder.x) / width,
    neckPitch,
    (leftShoulder.y - rightShoulder.y) / width,
    shoulderAngle,
    (shoulder.x - hip.x) / width,
    angleDelta(shoulderAngle, hipAngle),
    (leftHip.y - rightHip.y) / width,
    hipAngle,
    hip.x / width,
    hip.y / width,
  ];
}

function featureDifferences(features: Features, baseline: Features): Features {
  return features.map((value, index) => {
    const reference = baseline[index]!;
    return ANGULAR_FEATURES.includes(index) ? angleDelta(value, reference) : value - reference;
  }) as Features;
}

function clamp(value: number) {
  return Math.max(-1, Math.min(1, value));
}

function motionFrame(delta: Features, movement: Features, timeStep: number): MotionFrame {
  const [headSide, neckPitch, shoulderRoll, shoulderAngle, waistLean, twist, hipRoll, hipAngle, hipX, hipY] = movement;
  return {
    target: [
      clamp(delta[0] * 3),
      clamp((delta[2] - delta[6]) * 3),
      clamp(delta[4] * 3),
      clamp(delta[6] * 3),
    ],
    stretch: [clamp(-delta[1] * 2.4), clamp(delta[2] * 1.5), clamp(delta[9] * 0.5), 0],
    torsion: [clamp(delta[0] * 2), clamp(delta[5] * 1.8), clamp(delta[5] * 1.2), clamp(delta[7] * 1.5)],
    speed: [
      Math.max(Math.abs(headSide), Math.abs(neckPitch)) / timeStep,
      Math.max(Math.abs(shoulderRoll), Math.abs(shoulderAngle)) / timeStep,
      Math.max(Math.abs(waistLean), Math.abs(twist)) / timeStep,
      Math.max(Math.abs(hipRoll), Math.abs(hipAngle), Math.abs(hipX), Math.abs(hipY)) / timeStep,
    ],
  };
}

function visionFiles(simd: boolean) {
  return {
    wasmLoaderPath: simd ? simdLoader : basicLoader,
    wasmBinaryPath: simd ? simdBinary : basicBinary,
  };
}

export function createCamera(options: CameraOptions) {
  const {
    video, canvas, setStatus, onPose, onHands, onHandStatus,
    isQuizActive, onQuizAnswer, onMotion, onSilence, onDisconnect,
  } = options;
  const context = canvas.getContext('2d');
  const handInput = createHandInput();
  let detector: PoseLandmarker | null = null;
  let hands: HandLandmarker | null = null;
  let handMode = false;
  let handsRequested = false;
  let handRevision = 0;
  let lastHandStatus = '';
  let stream: MediaStream | null = null;
  let pending: Promise<void> | null = null;
  let pendingPose: Promise<void> | null = null;
  let frameId: number | null = null;
  let session = 0;
  let lastVideoTime = -1;
  let heldFrames = 0;
  let baseline: Features | null = null;
  let previous: Features | null = null;
  let previousTime = 0;

  function recalibrate() {
    baseline = null;
    previous = null;
    previousTime = 0;
  }

  function setHandStatus(message: string) {
    if (message === lastHandStatus) return;
    lastHandStatus = message;
    setStatus(message);
    onHandStatus?.(message);
  }

  function releaseHands() {
    handRevision++;
    handsRequested = false;
    lastHandStatus = '';
    handInput.reset();
    hands?.close();
    hands = null;
  }

  function setHandMode(enabled: boolean) {
    if (enabled === handMode) return;
    handMode = enabled;
    if (!enabled) releaseHands();
    heldFrames = 0;
    lastVideoTime = -1;
    recalibrate();
    context?.clearRect(0, 0, canvas.width, canvas.height);
  }

  function stop() {
    session++;
    pending = null;
    pendingPose = null;
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
    video.srcObject = null;
    detector?.close();
    detector = null;
    releaseHands();
    lastVideoTime = -1;
    heldFrames = 0;
    recalibrate();
    context?.clearRect(0, 0, canvas.width, canvas.height);
    onSilence();
  }

  async function createPoseDetector(revision: number) {
    const { FilesetResolver, PoseLandmarker } = await import('spine-opera-mediapipe');
    const simd = await FilesetResolver.isSimdSupported();
    if (revision !== session) return;
    const instance = await PoseLandmarker.createFromOptions(visionFiles(simd), {
      baseOptions: { modelAssetPath: poseModelUrl }, runningMode: 'VIDEO', numPoses: 1,
    }).catch((error: unknown) => {
      if (error instanceof Event) throw new Error('姿态识别加载脚本无法读取', { cause: error });
      throw error;
    });
    if (revision !== session) {
      instance.close();
      return;
    }
    detector = instance;
  }

  function loadPoseDetector(revision: number) {
    if (detector) return Promise.resolve();
    pendingPose ??= createPoseDetector(revision).finally(() => {
      if (revision === session) pendingPose = null;
    });
    return pendingPose;
  }

  async function requestHandDetector() {
    handsRequested = true;
    const request = handRevision;
    setHandStatus('加载手部识别…');
    try {
      const { FilesetResolver, HandLandmarker } = await import('spine-opera-mediapipe');
      const simd = await FilesetResolver.isSimdSupported();
      if (request !== handRevision) return;
      const instance = await HandLandmarker.createFromOptions(visionFiles(simd), {
        baseOptions: { modelAssetPath: handModelUrl }, runningMode: 'VIDEO', numHands: 2,
      });
      if (request !== handRevision) {
        instance.close();
        return;
      }
      hands = instance;
    } catch (failure) {
      if (request !== handRevision) return;
      console.error('Hand recognition could not start.', failure);
      setHandStatus('手部识别暂不可用，可点击乐器选择。');
    }
  }

  function drawHandFrame(timestamp: number) {
    if (!hands) {
      if (!handsRequested) void requestHandDetector();
      return;
    }
    try {
      const result = hands.detectForVideo(video, timestamp);
      const inputs = handInput.update(result, timestamp);
      if (context) drawHands(context, result.landmarks);
      setHandStatus(inputs.length ? '手部识别已连接' : '请将手伸入画面');
      onHands?.(inputs, timestamp);
    } catch (failure) {
      console.error('Hand recognition interrupted.', failure);
      releaseHands();
      handsRequested = true;
      setHandStatus('手部识别暂不可用，可点击乐器选择。');
      onHands?.([], timestamp);
    }
  }

  function drawPoseFrame(instance: PoseLandmarker, timestamp: number) {
    const result = instance.detectForVideo(video, timestamp);
    const points = result.landmarks[0];
    const world = result.worldLandmarks[0];
    if (points && context) drawBones(context, points);

    const revision = session;
    onPose?.(points, timestamp, world);
    if (revision !== session || handMode) return;

    const anchors = points && bodyAnchors(points);
    if (!points || !anchors) {
      heldFrames = 0;
      setStatus(points ? '请保持头部、肩部与骨盆可见' : '请进入画面');
      onSilence();
      return;
    }

    setStatus('四段体表代理区域已连接');
    if (context) drawSpine(context, points, anchors);
    if (isQuizActive()) {
      onSilence();
      if (revision !== session) return;
      const left = points[15];
      const right = points[16];
      const leftRaised = !!left && left.visibility > 0.5 && left.y < anchors.leftShoulder.y - 0.07;
      const rightRaised = !!right && right.visibility > 0.5 && right.y < anchors.rightShoulder.y - 0.07;
      heldFrames = leftRaised !== rightRaised ? heldFrames + 1 : 0;
      if (heldFrames === 14) onQuizAnswer(leftRaised ? 0 : 1);
      return;
    }
    heldFrames = 0;

    const features = readFeatures(anchors, world);
    baseline ??= features;
    const timeStep = Math.max(0.035, Math.min(0.25, (timestamp - previousTime) / 1000));
    const frame = motionFrame(
      featureDifferences(features, baseline),
      featureDifferences(features, previous ?? features),
      timeStep,
    );
    previous = features;
    previousTime = timestamp;
    onMotion(frame);
  }

  function drawFrame(timestamp: number) {
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;
    context?.clearRect(0, 0, canvas.width, canvas.height);
    if (handMode) {
      drawHandFrame(timestamp);
    } else if (detector) {
      drawPoseFrame(detector, timestamp);
    } else if (!pendingPose) {
      const revision = session;
      setStatus('加载识别模型…');
      void loadPoseDetector(revision).catch((failure) => handlePoseFailure(revision, failure));
    }
  }

  function handlePoseFailure(revision: number, error: unknown) {
    if (revision !== session) return;
    console.error('Spine Opera pose detection failed.', error);
    stop();
    setStatus('识别中断');
    onDisconnect?.();
  }

  function track(timestamp: number) {
    const revision = session;
    frameId = null;
    try {
      drawFrame(timestamp);
      if (revision === session) frameId = requestAnimationFrame(track);
    } catch (error) {
      handlePoseFailure(revision, error);
    }
  }

  async function connect(revision: number) {
    setStatus('加载识别模型…');
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('当前页面无法访问摄像头');
    const capture = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false });
    if (revision !== session) {
      for (const track of capture.getTracks()) track.stop();
      return;
    }
    stream = capture;
    for (const track of capture.getVideoTracks()) {
      track.addEventListener('ended', () => {
        if (revision !== session) return;
        stop();
        setStatus('摄像头已断开');
        onDisconnect?.();
      }, { once: true });
    }
    video.srcObject = capture;
    await video.play();
    if (revision !== session) return;

    if (!handMode) await loadPoseDetector(revision);
    if (revision !== session) return;
    frameId = requestAnimationFrame(track);
  }

  function start() {
    if (pending) return pending;
    if (stream) return Promise.resolve();
    const revision = ++session;
    pending = connect(revision).catch((error: unknown) => {
      if (revision !== session) return;
      stop();
      setStatus('识别未启动');
      throw error;
    }).finally(() => {
      if (revision === session) pending = null;
    });
    return pending;
  }

  return { start, recalibrate, stop, setHandMode };
}
