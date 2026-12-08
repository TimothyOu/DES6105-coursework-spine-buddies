import { createCamera, type CameraOptions } from './camera';

interface CameraElements {
  preview: HTMLElement;
  action: HTMLButtonElement;
  error: HTMLElement;
}

interface CameraSceneHandlers extends Partial<Pick<CameraOptions,
  'onPose' | 'isQuizActive' | 'onQuizAnswer' | 'onMotion' | 'onSilence'
>> {
  onStart?(): void;
  onReady?(ready: boolean): void;
  onStop?(): void;
}

type CameraState = 'off' | 'starting' | 'active';

export type CameraSession = ReturnType<typeof createCameraSession>;

export function createCameraSession({ preview, action, error }: CameraElements) {
  const video = preview.querySelector<HTMLVideoElement>('video')!;
  const canvas = preview.querySelector<HTMLCanvasElement>('#bones')!;
  const status = preview.querySelector<HTMLElement>('#status')!;
  let handlers: CameraSceneHandlers | null = null;
  let state: CameraState = 'off';
  let revision = 0;

  function setState(next: CameraState) {
    state = next;
    action.textContent = next === 'off' ? '开启摄像头' : '关闭摄像头';
    handlers?.onReady?.(next === 'active');
  }

  function markStopped() {
    revision++;
    setState('off');
    handlers?.onStop?.();
  }

  const camera = createCamera({
    video,
    canvas,
    setStatus(text) {
      if (status.textContent !== text) status.textContent = text;
    },
    onPose: (points, timestamp, world) => handlers?.onPose?.(points, timestamp, world),
    isQuizActive: () => handlers?.isQuizActive?.() ?? false,
    onQuizAnswer: (choice) => handlers?.onQuizAnswer?.(choice),
    onMotion: (frame) => handlers?.onMotion?.(frame),
    onSilence: () => handlers?.onSilence?.(),
    onDisconnect: markStopped,
  });

  function stop() {
    if (state !== 'off') {
      markStopped();
      camera.stop();
    }
    error.textContent = '';
    status.textContent = '摄像头未开启';
  }

  action.disabled = true;
  action.addEventListener('click', async () => {
    if (!handlers) return;
    if (state !== 'off') {
      stop();
      return;
    }

    const request = ++revision;
    setState('starting');
    error.textContent = '';
    try {
      handlers.onStart?.();
      await camera.start();
      if (request === revision) setState('active');
    } catch (failure) {
      if (request !== revision) return;
      markStopped();
      const message = failure instanceof Error ? failure.message : String(failure);
      error.textContent = `${message}。仍可用按键演奏。`;
    }
  });

  function bind(sceneHandlers: CameraSceneHandlers) {
    handlers = sceneHandlers;
    action.disabled = false;
    sceneHandlers.onReady?.(state === 'active');
    return () => {
      if (handlers !== sceneHandlers) return;
      handlers = null;
      action.disabled = true;
    };
  }

  return { bind, stop, recalibrate: camera.recalibrate };
}
