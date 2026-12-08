import { createAudio } from './audio';
import { createCameraSession } from './camera-session';
import { switchScene, type GameScene, type SceneAreas } from './scene';
import { createPerformanceScene } from './scenes/performance';
import { createStartScene } from './scenes/start';
import './style.css';

const areas: SceneAreas = {
  game: document.querySelector<HTMLElement>('#area-game')!,
  side: document.querySelector<HTMLElement>('#area-side')!,
  debug: document.querySelector<HTMLElement>('#area-debug')!,
};
const audio = createAudio();
const camera = createCameraSession({
  preview: document.querySelector<HTMLElement>('#camera-preview')!,
  action: document.querySelector<HTMLButtonElement>('#action-camera')!,
  error: areas.debug.querySelector<HTMLElement>('#error')!,
});
const startScene = createStartScene(areas, camera, enterPerformance, audio.init);
const performanceScene = createPerformanceScene(areas, camera, audio, returnToStart);
const sidebar = document.querySelector<HTMLElement>('#sidebar')!;
const sidebarAction = document.querySelector<HTMLButtonElement>('#action-sidebar')!;

sidebarAction.addEventListener('click', () => {
  sidebar.hidden = !sidebar.hidden;
  sidebarAction.setAttribute('aria-expanded', String(!sidebar.hidden));
  sidebarAction.textContent = sidebar.hidden ? '显示侧栏' : '隐藏侧栏';
});

function navigate(scene: GameScene, focusTarget: string) {
  switchScene(scene);
  areas.game.querySelector<HTMLElement>(focusTarget)?.focus({ preventScroll: true });
}

function enterPerformance() {
  navigate(performanceScene, '#back-to-start');
}

function returnToStart() {
  camera.stop();
  navigate(startScene, '#start-game');
}

switchScene(startScene);

window.addEventListener('pagehide', (event) => {
  camera.stop();
  if (!event.persisted) {
    switchScene(null);
    audio.dispose();
  }
});
