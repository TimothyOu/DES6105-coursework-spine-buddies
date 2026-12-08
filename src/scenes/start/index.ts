import * as THREE from 'three';
import { createElephant } from '../../animals/elephant';
import { createGiraffe } from '../../animals/giraffe';
import { createRay } from '../../animals/ray';
import { createSloth } from '../../animals/sloth';
import type { CameraSession } from '../../camera-session';
import type { GameScene, SceneAreas } from '../../scene';
import './style.css';

const ANIMALS = [
  { name: 'sloth', create: createSloth, yaw: 0.18, tilt: -0.19 },
  { name: 'giraffe', create: createGiraffe, yaw: -0.17, tilt: -0.22 },
  { name: 'ray', create: createRay, yaw: 0.12, tilt: -0.14 },
  { name: 'elephant', create: createElephant, yaw: -0.17, tilt: 0.15 },
];

const ARM_LANDMARKS = [[11, 15], [12, 16]] as const;
const RAISED_ARM_HOLD_MS = 400;
const MAX_POSE_GAP_MS = 250;
const FLIGHT_DURATION_MS = 940;
const FLIGHT_STAGGER_MS = 115;

function mountAnimals(sceneElement: HTMLElement) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  } catch {
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.domElement.className = 'start-scene__canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  sceneElement.append(renderer.domElement);
  sceneElement.classList.add('start-scene--with-animals');

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 5000);
  camera.position.z = 3000;

  const key = new THREE.DirectionalLight(0xfff5e9, 2.3);
  key.position.set(-4, 6, 7);
  const rim = new THREE.DirectionalLight(0xfff3e8, 1.6);
  rim.position.set(3, 5, -4);
  scene.add(key, rim, new THREE.HemisphereLight(0xfff7f0, 0xcebfdb, 2.1));

  const animals = ANIMALS.map(({ name, create, yaw, tilt }) => {
    const slot = sceneElement.querySelector<HTMLElement>(`.start-scene__animal--${name}`)!;
    const model = create();
    model.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshToonMaterial)) return;
      const toon = object.material;
      object.material = new THREE.MeshStandardMaterial({ color: toon.color, roughness: 0.82 });
      toon.dispose();
    });

    model.rotation.set(0.05, yaw, tilt);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    model.position.copy(bounds.getCenter(new THREE.Vector3())).negate();

    const pivot = new THREE.Group();
    pivot.add(model);
    scene.add(pivot);
    return { slot, pivot, size, x: 0, y: 0, halfWidth: 0, bob: 0, flying: false };
  });

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const flightStart = performance.now();
  let frame = 0;
  let stageWidth = 0;
  let stageHeight = 0;

  function render(time: number) {
    for (const [index, animal] of animals.entries()) {
      const progress = reducedMotion.matches ? 1 : THREE.MathUtils.clamp(
        (time - flightStart - index * FLIGHT_STAGGER_MS) / FLIGHT_DURATION_MS, 0, 1,
      );
      const travel = 1 - (1 - progress) ** 3;
      const arc = Math.sin(travel * Math.PI);
      const entryX = stageWidth / 2 + animal.halfWidth;
      const x = THREE.MathUtils.lerp(entryX, animal.x, travel);
      const y = animal.y * travel + stageHeight * 0.052 * arc;
      const phase = time / 1000 * 1.35 + index * 1.8;
      const bob = reducedMotion.matches ? 0 : Math.sin(phase) * animal.bob * travel;
      animal.pivot.position.set(x, y + bob, 0);
      animal.pivot.rotation.z = reducedMotion.matches ? 0 : -0.17 * arc + Math.sin(phase * 0.67) * 0.024 * travel;

      if (progress < 1 || animal.flying) {
        animal.slot.style.setProperty('--shadow-flight-x', `${x - animal.x}px`);
        animal.slot.style.setProperty('--shadow-flight-y', `${animal.y - y}px`);
        animal.slot.style.setProperty('--shadow-opacity', String(travel));
        animal.flying = progress < 1;
      }
    }
    renderer.render(scene, camera);
  }

  function animate(time: number) {
    render(time);
    frame = requestAnimationFrame(animate);
  }

  function updateMotion() {
    cancelAnimationFrame(frame);
    render(performance.now());
    if (!reducedMotion.matches) frame = requestAnimationFrame(animate);
  }

  function resize() {
    const { x, y, width, height } = sceneElement.getBoundingClientRect();
    if (!width || !height) return;
    stageWidth = width;
    stageHeight = height;
    renderer.setSize(width, height, false);
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();

    for (const animal of animals) {
      const slot = animal.slot.getBoundingClientRect();
      const scale = Math.min(slot.width / animal.size.x, slot.height / animal.size.y);
      const modelHeight = animal.size.y * scale;
      animal.pivot.scale.setScalar(scale);
      animal.x = slot.x - x + (slot.width - width) / 2;
      animal.y = (height - slot.height) / 2 - (slot.y - y);
      animal.halfWidth = animal.size.x * scale / 2;
      animal.bob = modelHeight * 0.025;
      animal.slot.style.setProperty('--shadow-width', `${animal.size.x * scale * 0.71}px`);
      animal.slot.style.setProperty('--shadow-top', `${(slot.height + modelHeight) / 2 + animal.bob * 1.4}px`);
    }
    render(performance.now());
  }

  const observer = new ResizeObserver(resize);
  observer.observe(sceneElement);
  reducedMotion.addEventListener('change', updateMotion);
  resize();
  if (!reducedMotion.matches) frame = requestAnimationFrame(animate);

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    reducedMotion.removeEventListener('change', updateMotion);
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) material.dispose();
    });
    renderer.dispose();
    renderer.forceContextLoss();
  };
}

export function createStartScene(
  { game: host }: SceneAreas,
  camera: CameraSession,
  onStart: () => void,
  onEnableCamera: () => void,
): GameScene {
  let sceneElement: HTMLElement | undefined;
  let disposeAnimals: (() => void) | undefined;
  let disposeControls: (() => void) | undefined;

  return {
    mount() {
      if (sceneElement) return;
      sceneElement = document.createElement('section');
      sceneElement.className = 'start-scene';
      sceneElement.setAttribute('aria-labelledby', 'start-title');
      sceneElement.innerHTML = `
        <div class="start-scene__decor" aria-hidden="true">
          <svg class="start-scene__ribbon start-scene__ribbon--mint" viewBox="0 0 122 68">
            <path fill="#b7d9cf" d="M79 9q22 2 35 31-18-2-31 9z"/>
            <path fill="#cbe6db" d="M3 19c37 5 63-20 92-9l14 29C73 31 54 60 14 59z"/>
          </svg>
          <svg class="start-scene__ribbon start-scene__ribbon--cream" viewBox="0 0 124 78">
            <path fill="#eed4af" d="M83 15q23-5 37 25-18-2-29 11z"/>
            <path fill="#fff0cb" d="M3 41Q63 4 93 13l26 23Q83 28 15 75z"/>
          </svg>
          <svg class="start-scene__ribbon start-scene__ribbon--rose" viewBox="0 0 120 74">
            <path fill="#ee9fa6" d="M108 2l11 21q-32 45-104 48L4 46q55 3 104-44z"/>
            <path fill="#f7b0b3" d="M47 41q19-8 31-15l9 24q-15 8-34 13z"/>
          </svg>
          <svg class="start-scene__ribbon start-scene__ribbon--low" viewBox="0 0 120 66">
            <path fill="#f39fa7" d="M5 5q56 28 111 19l-12 30Q43 65 0 33z"/>
            <path fill="#f9afb5" d="M34 16q12 6 29 9l-3 32q-18-3-32-8z"/>
          </svg>
          <svg class="start-scene__ribbon start-scene__ribbon--edge" viewBox="0 0 122 68">
            <path fill="#9fc4ba" d="M79 9q22 2 35 31-18-2-31 9z"/>
            <path fill="#badad0" d="M3 19c37 5 63-20 92-9l14 29C73 31 54 60 14 59z"/>
          </svg>
        </div>
        ${ANIMALS.map(({ name }) => `<div class="start-scene__animal start-scene__animal--${name}" aria-hidden="true"></div>`).join('')}
        <div class="start-scene__content">
          <h2 id="start-title" lang="en" aria-label="Spine Buddies"><span>Spine</span> <span>Buddies</span></h2>
          <p id="start-instruction" class="start-scene__instruction">抬手开始游戏</p>
        </div>
        <button type="button" id="start-game" class="start-scene__surface" aria-label="开始游戏" aria-describedby="start-instruction"></button>`;
      host.append(sceneElement);
      const mountedScene = sceneElement;
      const startButton = sceneElement.querySelector<HTMLButtonElement>('#start-game')!;
      let started = false;
      let raisedAt: number | undefined;
      let lastRaisedFrame: number | undefined;

      function resetGesture() {
        raisedAt = undefined;
        lastRaisedFrame = undefined;
      }

      function start() {
        if (started || sceneElement !== mountedScene) return;
        started = true;
        onStart();
      }

      startButton.addEventListener('click', start);
      const unbind = camera.bind({
        onStart: onEnableCamera,
        onStop: resetGesture,
        onPose(points, timestamp) {
          if (started) return;
          const armRaised = points && ARM_LANDMARKS.some(([shoulderIndex, wristIndex]) => {
            const shoulder = points[shoulderIndex];
            const wrist = points[wristIndex];
            return shoulder && wrist && shoulder.visibility >= 0.5 && wrist.visibility >= 0.5
              && wrist.y < shoulder.y - 0.065;
          });
          if (!armRaised) {
            resetGesture();
            return;
          }
          if (raisedAt === undefined || lastRaisedFrame === undefined || timestamp - lastRaisedFrame > MAX_POSE_GAP_MS) {
            raisedAt = timestamp;
          }
          lastRaisedFrame = timestamp;
          if (timestamp - raisedAt >= RAISED_ARM_HOLD_MS) queueMicrotask(start);
        },
      });
      disposeControls = () => {
        startButton.removeEventListener('click', start);
        unbind();
      };
      disposeAnimals = mountAnimals(sceneElement);
    },
    unmount() {
      disposeControls?.();
      disposeAnimals?.();
      sceneElement?.remove();
      disposeControls = undefined;
      disposeAnimals = undefined;
      sceneElement = undefined;
    },
  };
}
