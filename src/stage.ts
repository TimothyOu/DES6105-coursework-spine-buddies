import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { createElephant } from './animals/elephant';
import { createGiraffe } from './animals/giraffe';
import { createWakeAnimation, disposeAnimalGradient } from './animals/mesh';
import { createRay } from './animals/ray';
import { createSloth } from './animals/sloth';
import stageBackdropUrl from './assets/stage-landscape.svg';

const STACK_HEIGHTS = [1.55, 1.95, 1.65, 1.05] as const;
const STACK_ORDER = [3, 2, 1, 0] as const;

function material(color: THREE.ColorRepresentation) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
}

export function createStage(host: HTMLElement) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#fbd1d1');

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  let disposed = false;
  const backdrop = new THREE.TextureLoader().load(stageBackdropUrl, () => {
    if (disposed) return;
    scene.background = backdrop;
    fitBackdrop();
  });
  backdrop.colorSpace = THREE.SRGBColorSpace;

  function fitBackdrop() {
    const image = backdrop.image as HTMLImageElement | undefined;
    if (!image?.naturalWidth || !image.naturalHeight) return;

    const imageAspect = image.naturalWidth / image.naturalHeight;
    // Fit the full width and extend the sky upward on taller stages.
    backdrop.repeat.set(1, imageAspect / camera.aspect);
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  host.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xfff4ea, 0xa88098, 1.15));
  const light = new THREE.DirectionalLight(0xffeee1, 2.2);
  light.position.set(-4, 8, 6);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.camera.left = -9;
  light.shadow.camera.right = 9;
  scene.add(light);

  const fill = new THREE.DirectionalLight(0xe2edff, 0.45);
  fill.position.set(5, 3, 5);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xffe7df, 0.65);
  rim.position.set(2, 7, -4);
  scene.add(rim);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 22),
    new THREE.ShadowMaterial({ color: '#a25274', opacity: 0.19 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const podium = new THREE.Mesh(
    new THREE.LatheGeometry([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(1.56, 0),
      new THREE.Vector2(1.72, 0.03),
      new THREE.Vector2(1.78, 0.085),
      new THREE.Vector2(1.77, 0.13),
      new THREE.Vector2(1.69, 0.178),
      new THREE.Vector2(0, 0.178),
    ], 64),
    material('#ed88a6'),
  );
  podium.castShadow = true;

  const podiumTop = new THREE.Mesh(
    new THREE.CylinderGeometry(1.59, 1.65, 0.06, 64),
    material('#ffdbcd'),
  );
  podiumTop.position.y = 0.19;
  podiumTop.receiveShadow = true;
  scene.add(podium, podiumTop);

  const options = { sleepingEyes: true };
  const animals = [createSloth(options), createGiraffe(options), createElephant(options), createRay(options)] as const;
  const wakeAnimations = animals.map(createWakeAnimation);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  scene.add(...animals);

  const composer = new EffectComposer(renderer);
  const outline = new OutlinePass(new THREE.Vector2(), scene, camera, [...animals]);
  outline.visibleEdgeColor.set(0xffffff);
  outline.hiddenEdgeColor.set(0x000000);
  outline.edgeStrength = 2.1;
  outline.edgeThickness = 1;
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(outline);
  composer.addPass(new OutputPass());

  const resize = () => {
    const { clientWidth, clientHeight } = host;
    if (!clientWidth || !clientHeight) return;

    camera.aspect = clientWidth / clientHeight;
    // Leave room for the camera preview and the motion panels on narrow stages.
    const narrowView = THREE.MathUtils.clamp((1 - camera.aspect) / 0.45, 0, 1);
    const centerY = 3.55 - narrowView * 0.75;
    camera.zoom = 1 - narrowView * 0.16;
    camera.position.set(0, centerY + 1.55, 15);
    camera.lookAt(0, centerY, 0);
    camera.updateProjectionMatrix();
    fitBackdrop();
    renderer.setSize(clientWidth, clientHeight);
    composer.setSize(clientWidth, clientHeight);
  };
  resize();
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);

  let rotation = 0;
  return {
    render(flex: readonly number[], stretch: readonly number[], torsion: readonly number[]) {
      const time = performance.now();
      for (const animation of wakeAnimations) animation.update(time, reducedMotion.matches);
      let y = 0.23;
      let x = 0;

      for (const index of STACK_ORDER) {
        const animal = animals[index];
        const bend = flex[index] ?? 0;
        const extension = stretch[index] ?? 0;
        const height = STACK_HEIGHTS[index] * (1 + (index === 3 ? 0 : extension * 0.26));
        const sweep = Math.sin(bend);

        animal.position.set(x + sweep * 0.30, y + height * 0.5, 0);
        animal.rotation.set(0, (torsion[index] ?? 0) + rotation, -bend * 0.48);
        animal.scale.set(1 - extension * 0.08, height / 1.3, 1);
        y += height;
        x += sweep * 0.55;
      }

      composer.render();
      return x;
    },
    wake(index: number) {
      wakeAnimations[index]?.wake();
    },
    turn() {
      rotation = (rotation + Math.PI) % (2 * Math.PI);
    },
    dispose() {
      disposed = true;
      resizeObserver.disconnect();
      for (const pass of composer.passes) pass.dispose();
      composer.dispose();
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const existingMaterial of materials) existingMaterial.dispose();
      });
      backdrop.dispose();
      disposeAnimalGradient();
      light.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
