import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import sampleUrl from '../assets/pose-sample.png';
import { drawPose } from './overlay';
import { createPoseDetector, readPose, type PoseFrame, type PoseMode } from './pose';
import './style.css';

const sample = document.querySelector<HTMLImageElement>('#sample')!;
const video = document.querySelector<HTMLVideoElement>('#video')!;
const canvas = document.querySelector<HTMLCanvasElement>('#overlay')!;
const stage = document.querySelector<HTMLDivElement>('#stage')!;
const sampleButton = document.querySelector<HTMLButtonElement>('#sample-button')!;
const cameraButton = document.querySelector<HTMLButtonElement>('#camera-button')!;
const cameraLabel = document.querySelector('#camera-label')!;
const sourceLabel = document.querySelector('#source-label')!;
const sourceIndicator = document.querySelector('#stage-indicator')!;
const statusPill = document.querySelector<HTMLElement>('#status-pill')!;
const statusLabel = document.querySelector('#tracking-status')!;
const statusDetail = document.querySelector<HTMLElement>('#status-detail')!;
const lumbarBend = document.querySelector('#lumbar-bend')!;
const spineBend = document.querySelector('#spine-bend')!;
const jointCount = document.querySelector('#joint-count')!;
const torsoAngle = document.querySelector('#torso-angle')!;
const overlayToggle = document.querySelector<HTMLInputElement>('#overlay-toggle')!;
const mirrorToggle = document.querySelector<HTMLInputElement>('#mirror-toggle')!;

type Status = 'loading' | 'tracking' | 'searching' | 'error';
type Input = 'sample' | 'camera';
interface Issue {
  title: string;
  detail: string;
}

let input: Input = 'sample';
let inputRevision = 0;
let stream: MediaStream | null = null;
let animationFrame = 0;
let samplePose: PoseFrame | null | undefined;
let currentPose: PoseFrame | null = null;
let model = Promise.resolve<{ detector: PoseLandmarker; mode: PoseMode } | null>(null);

sample.src = sampleUrl;

function setText(element: Element, text: string) {
  if (element.textContent !== text) element.textContent = text;
}

function setAngle(element: Element, angle: number | null | undefined) {
  setText(element, angle?.toFixed(1) ?? '—');
  element.nextElementSibling?.toggleAttribute('hidden', angle == null);
}

function setStatus(state: Status, label: string, detail = '') {
  statusPill.dataset.state = state;
  setText(statusLabel, label);
  setText(statusDetail, detail);
  statusDetail.hidden = !detail;
}

function renderPose(pose: PoseFrame | null, width: number, height: number) {
  currentPose = pose;
  setText(jointCount, pose ? String(pose.visibleCount) : '—');
  setAngle(torsoAngle, pose?.torso?.angle);
  setAngle(lumbarBend, pose?.spineBend.lumbar);
  setAngle(spineBend, pose?.spineBend.overall);
  if (overlayToggle.checked) {
    drawPose(canvas, pose, width, height, stage.classList.contains('mirrored'));
  }
}

function redrawOverlay() {
  if (!overlayToggle.checked) return;
  const width = input === 'camera' ? video.videoWidth : sample.naturalWidth;
  const height = input === 'camera' ? video.videoHeight : sample.naturalHeight;
  drawPose(canvas, currentPose, width || 300, height || 150, stage.classList.contains('mirrored'));
}

function stopCapture() {
  cancelAnimationFrame(animationFrame);

  if (stream) {
    for (const track of stream.getTracks()) track.stop();
    stream = null;
    video.pause();
    video.srcObject = null;
  }

  sourceIndicator.classList.remove('live');
}

function selectInput(nextInput: Input) {
  const revision = ++inputRevision;
  stopCapture();
  input = nextInput;

  const cameraSelected = input === 'camera';
  sample.hidden = cameraSelected;
  video.hidden = !cameraSelected;
  sampleButton.setAttribute('aria-pressed', String(!cameraSelected));
  cameraButton.setAttribute('aria-pressed', String(cameraSelected));
  cameraLabel.textContent = cameraSelected ? '停止摄像头' : '开启摄像头';
  sourceLabel.textContent = cameraSelected ? '摄像头' : '示例图片';
  mirrorToggle.disabled = !cameraSelected;
  updateMirror();
  renderPose(null, 300, 150);
  return revision;
}

function updateMirror() {
  stage.classList.toggle('mirrored', input === 'camera' && mirrorToggle.checked);
}

function prepareDetector(mode: PoseMode) {
  // Serialize MediaPipe graph changes when the input changes during initialization.
  const nextModel = model.then(async (pending) => {
    if (!pending) return { detector: await createPoseDetector(mode), mode };
    const { detector } = pending;
    if (pending.mode !== mode) {
      try {
        await detector.setOptions({ runningMode: mode });
      } catch (error) {
        detector.close();
        throw error;
      }
    }
    return { detector, mode };
  });
  model = nextModel.catch(() => null);
  return nextModel.then(({ detector }) => detector);
}

async function showSample(issue?: Issue) {
  const revision = selectInput('sample');
  setStatus('loading', '加载模型');

  try {
    await sample.decode();
    if (revision !== inputRevision) return;

    if (samplePose === undefined) {
      const detector = await prepareDetector('IMAGE');
      if (revision !== inputRevision) return;
      samplePose = readPose(detector.detect(sample), sample.naturalWidth, sample.naturalHeight);
    }

    renderPose(samplePose, sample.naturalWidth, sample.naturalHeight);
    if (issue) {
      setStatus('error', issue.title, issue.detail);
    } else {
      setStatus(samplePose ? 'tracking' : 'searching', samplePose ? '识别成功' : '未检测到人体');
    }
  } catch (error) {
    if (revision !== inputRevision) return;
    console.error('Sample pose detection failed:', error);
    setStatus('error', '加载失败', '请重新点击「示例图片」重试。');
  }
}

function cameraIssue(error: unknown): Issue {
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'NotAllowedError':
        return { title: '摄像头未授权', detail: '请在浏览器的站点设置中允许访问摄像头，再重试。' };
      case 'NotFoundError':
        return { title: '找不到摄像头', detail: '请连接摄像头，或查看当前的示例图片。' };
      case 'NotReadableError':
        return { title: '摄像头不可用', detail: '请检查系统权限和是否有其他应用正在使用摄像头。' };
    }
  }
  return { title: '摄像头启动失败', detail: '请再次开启摄像头重试。' };
}

async function startCamera() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    await showSample({ title: '无法访问摄像头', detail: '请从 localhost 或 HTTPS 页面打开 Demo。' });
    return;
  }

  const revision = selectInput('camera');
  setStatus('loading', '等待摄像头');

  try {
    const capture = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } },
    });

    if (revision !== inputRevision) {
      for (const track of capture.getTracks()) track.stop();
      return;
    }

    stream = capture;
    for (const track of capture.getVideoTracks()) {
      track.addEventListener('ended', () => {
        if (revision === inputRevision) {
          void showSample({ title: '摄像头已断开', detail: '请检查摄像头连接，再重新开启。' });
        }
      }, { once: true });
    }
    video.srcObject = capture;
    await video.play();
  } catch (error) {
    if (revision === inputRevision) void showSample(cameraIssue(error));
    return;
  }

  if (revision !== inputRevision) return;
  sourceIndicator.classList.add('live');
  setStatus('loading', '加载模型');

  try {
    const detector = await prepareDetector('VIDEO');
    if (revision !== inputRevision) return;
    trackCamera(detector);
  } catch (error) {
    if (revision !== inputRevision) return;
    console.error('Camera pose model failed:', error);
    void showSample({ title: '模型加载失败', detail: '请再次开启摄像头重试。' });
  }
}

function trackCamera(detector: PoseLandmarker) {
  let lastVideoTime = -1;
  let lastDetectionTime = -Infinity;

  const detect = (timestamp: number) => {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
      video.currentTime !== lastVideoTime && timestamp - lastDetectionTime >= 1000 / 30) {
      lastVideoTime = video.currentTime;
      lastDetectionTime = timestamp;

      try {
        const result = detector.detectForVideo(video, timestamp);
        const pose = readPose(result, video.videoWidth, video.videoHeight);
        renderPose(pose, video.videoWidth, video.videoHeight);
        setStatus(pose ? 'tracking' : 'searching', pose ? '正在追踪' : '未检测到人体');
      } catch (error) {
        console.error('Camera pose detection failed:', error);
        void showSample({ title: '识别中断', detail: '请再次开启摄像头重试。' });
        return;
      }
    }

    animationFrame = requestAnimationFrame(detect);
  };

  animationFrame = requestAnimationFrame(detect);
}

sampleButton.addEventListener('click', () => void showSample());
cameraButton.addEventListener('click', () => {
  if (input === 'camera') void showSample();
  else void startCamera();
});

overlayToggle.addEventListener('change', () => {
  canvas.hidden = !overlayToggle.checked;
  redrawOverlay();
});
mirrorToggle.addEventListener('change', () => {
  updateMirror();
  redrawOverlay();
});
window.addEventListener('pagehide', () => {
  ++inputRevision;
  stopCapture();
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) void showSample();
});

void showSample();
