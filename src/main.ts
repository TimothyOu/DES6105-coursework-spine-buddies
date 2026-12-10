import { createAudio } from './audio';
import { createCameraSession } from './camera-session';
import { getCurrentScene, switchScene, type SceneAreas } from './scene';
import { createPerformanceScene } from './scenes/performance';
import { createShopScene } from './scenes/shop';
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
const scenes = {
  start: {
    label: '开始界面',
    scene: createStartScene(areas, camera, enterPerformance, audio.init),
    focusTarget: '#start-game',
  },
  performance: {
    label: '唤醒动物',
    scene: createPerformanceScene(areas, camera, audio, returnToStart, enterShop),
    focusTarget: '#back-to-start',
  },
  shop: {
    label: '乐器店',
    scene: createShopScene(areas, camera, returnToStart),
    focusTarget: '#shop-back',
  },
};
type SceneId = keyof typeof scenes;

const sceneOrder = Object.keys(scenes) as SceneId[];
const scenePicker = areas.debug.querySelector<HTMLSelectElement>('#debug-scene')!;
const previousScene = areas.debug.querySelector<HTMLButtonElement>('#debug-scene-previous')!;
const nextScene = areas.debug.querySelector<HTMLButtonElement>('#debug-scene-next')!;
const sidebar = document.querySelector<HTMLElement>('#sidebar')!;
const sidebarAction = document.querySelector<HTMLButtonElement>('#action-sidebar')!;

sidebarAction.addEventListener('click', () => {
  sidebar.hidden = !sidebar.hidden;
  sidebarAction.setAttribute('aria-expanded', String(!sidebar.hidden));
  sidebarAction.textContent = sidebar.hidden ? '显示侧栏' : '隐藏侧栏';
});

for (const id of sceneOrder) scenePicker.add(new Option(scenes[id].label, id));
scenePicker.disabled = false;

function syncSceneSwitcher() {
  const current = getCurrentScene();
  const index = sceneOrder.findIndex((id) => scenes[id].scene === current);
  scenePicker.selectedIndex = index;
  previousScene.disabled = index <= 0;
  nextScene.disabled = index < 0 || index === sceneOrder.length - 1;
}

function navigate(id: SceneId, focusGame = true) {
  const { scene, focusTarget } = scenes[id];
  if (scene === getCurrentScene()) return;
  if (id === 'start') camera.stop();
  try {
    switchScene(scene);
  } finally {
    syncSceneSwitcher();
  }
  if (id === 'performance') audio.init();
  if (focusGame) areas.game.querySelector<HTMLElement>(focusTarget)?.focus({ preventScroll: true });
}

function jumpToScene(index: number) {
  const id = sceneOrder[index];
  if (id) navigate(id, false);
}

scenePicker.addEventListener('change', () => jumpToScene(scenePicker.selectedIndex));
previousScene.addEventListener('click', () => jumpToScene(scenePicker.selectedIndex - 1));
nextScene.addEventListener('click', () => jumpToScene(scenePicker.selectedIndex + 1));

function enterPerformance() {
  navigate('performance');
}

function enterShop() {
  navigate('shop');
}

function returnToStart() {
  navigate('start');
}

navigate('start', false);

window.addEventListener('pagehide', (event) => {
  camera.stop();
  if (!event.persisted) {
    switchScene(null);
    audio.dispose();
  }
});
