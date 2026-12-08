/** 场景负责挂载界面，以及清理自己创建的内容和资源。 */
export interface GameScene {
  mount(): void;
  unmount(): void;
}

export interface SceneAreas {
  game: HTMLElement;
  side: HTMLElement;
  debug: HTMLElement;
}

let currentScene: GameScene | null = null;

export function switchScene(scene: GameScene | null): void {
  if (scene === currentScene) return;

  const previous = currentScene;
  currentScene = null;
  previous?.unmount();
  if (!scene) return;

  try {
    scene.mount();
    currentScene = scene;
  } catch (error) {
    scene.unmount();
    throw error;
  }
}

export function getCurrentScene(): GameScene | null {
  return currentScene;
}
