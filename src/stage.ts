import * as THREE from 'three';

const STACK_HEIGHTS = [1.55, 1.95, 1.65, 1.05] as const;
const STACK_ORDER = [3, 2, 1, 0] as const;
const SIDES = [-1, 1] as const;

function material(color: THREE.ColorRepresentation) {
  return new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
}

function cube(
  group: THREE.Group,
  color: string,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

function faceEye(group: THREE.Group, x: number, y: number, z: number, size: number) {
  cube(group, '#fff1cd', x, y, z, size, size, 0.15);
  cube(group, '#30271d', x, y, z + 0.10, size * 0.48, size * 0.55, 0.08);
}

function sloth() {
  const group = new THREE.Group();
  cube(group, '#a5aa59', 0, -0.25, 0, 0.48, 0.78, 0.55);
  cube(group, '#d5d38b', 0, -0.22, 0.29, 0.32, 0.65, 0.08);
  cube(group, '#b9b65c', 0, 0.30, 0, 1.12, 0.53, 0.72);
  cube(group, '#e9ce89', 0, 0.16, 0.38, 0.85, 0.36, 0.20);

  for (const side of SIDES) {
    cube(group, '#a6a854', side * 0.54, 0.34, 0, 0.31, 0.32, 0.32);
    faceEye(group, side * 0.57, 0.42, 0.38, 0.29);
    cube(group, '#e8c78e', side * 0.26, 0.04, 0.53, 0.20, 0.13, 0.10);
  }

  cube(group, '#883f73', 0, 0.30, 0.58, 0.40, 0.27, 0.30);
  cube(group, '#4b2824', 0, 0, 0.51, 0.58, 0.16, 0.10);
  for (const side of SIDES) {
    cube(group, '#fff0cc', side * 0.09, 0.065, 0.58, 0.15, 0.12, 0.05);
  }
  cube(group, '#ce775b', 0, -0.065, 0.58, 0.24, 0.06, 0.06);
  return group;
}

function giraffe() {
  const group = new THREE.Group();
  cube(group, '#e8aa43', 0, -0.22, 0, 0.56, 0.83, 0.58);
  cube(group, '#f4b748', 0, 0.29, 0, 0.92, 0.48, 0.77);
  cube(group, '#f6ca70', 0, 0.06, 0.45, 0.58, 0.35, 0.48);

  for (const side of SIDES) {
    const ear = cube(group, '#dc8b38', side * 0.63, 0.25, 0, 0.46, 0.15, 0.33);
    ear.rotation.z = side * 0.25;
    cube(group, '#a96b35', side * 0.25, 0.63, 0, 0.12, 0.25, 0.13);
    cube(group, '#f0b54b', side * 0.25, 0.76, 0, 0.21, 0.16, 0.20);
    faceEye(group, side * 0.25, 0.35, 0.43, 0.23);
    cube(group, '#75452e', side * 0.15, 0.01, 0.70, 0.10, 0.10, 0.05);
  }

  for (let spot = 0; spot < 5; spot += 1) {
    cube(group, '#b66d37', spot % 2 === 0 ? -0.15 : 0.15, -0.55 + spot * 0.17, 0.30, 0.19, 0.12, 0.04);
  }
  return group;
}

function elephant() {
  const group = new THREE.Group();
  cube(group, '#83a9ac', 0, -0.10, 0, 0.95, 1.04, 0.75);
  cube(group, '#93b7b8', 0, 0.22, 0.02, 1.05, 0.76, 0.83);

  for (const side of SIDES) {
    const ear = cube(group, '#e69b9d', side * 0.81, 0.16, 0, 0.68, 0.68, 0.24);
    ear.rotation.z = side * 0.12;
    faceEye(group, side * 0.25, 0.31, 0.47, 0.23);
    cube(group, '#eed5a9', side * 0.35, -0.13, 0.48, 0.15, 0.28, 0.23);
  }

  const trunk = cube(group, '#83a9ac', 0, -0.13, 0.57, 0.29, 0.60, 0.34);
  trunk.rotation.x = -0.27;
  cube(group, '#759b9d', 0, -0.43, 0.72, 0.31, 0.18, 0.32);
  return group;
}

function ray() {
  const group = new THREE.Group();
  cube(group, '#b28db5', 0, 0.03, 0, 0.94, 0.72, 0.77);

  for (const side of SIDES) {
    const wing = cube(group, '#b58cbb', side * 0.83, -0.02, 0, 0.94, 0.20, 0.68);
    wing.rotation.z = side * 0.25;
    faceEye(group, side * 0.24, 0.13, 0.43, 0.22);

    for (let mark = 0; mark < 2; mark += 1) {
      cube(group, '#edc6a2', side * (0.72 + mark * 0.27), 0.12 + mark * 0.06, 0.20, 0.13, 0.05, 0.13);
    }
  }

  cube(group, '#623b55', 0, -0.16, 0.43, 0.35, 0.11, 0.05);
  const tail = cube(group, '#a67cac', 0, -0.36, -0.36, 0.20, 0.18, 0.68);
  tail.rotation.x = 0.30;
  return group;
}

export function createStage(host: HTMLElement) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#25231b');
  scene.fog = new THREE.Fog('#25231b', 20, 40);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 5, 17);
  camera.lookAt(0, 4.4, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xe8d8b0, 0x282c21, 1.25));
  const light = new THREE.DirectionalLight(0xffe0a0, 2.2);
  light.position.set(-4, 8, 6);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.camera.left = -9;
  light.shadow.camera.right = 9;
  scene.add(light);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 80), material('#80613e'));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const podium = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.8, 0.22, 32), material('#d9ad86'));
  podium.position.y = 0.11;
  podium.receiveShadow = true;
  scene.add(podium);

  const animals = [sloth(), giraffe(), elephant(), ray()] as const;
  animals.forEach((animal, index) => {
    const spotlightTarget = new THREE.Group();
    spotlightTarget.add(animal);

    const spotlight = new THREE.SpotLight(0xffdb94, 90, 20, 0.31, 0.65, 2);
    spotlight.position.set((index - 1.5) * 3.15, 7, 2);
    spotlight.target = spotlightTarget;

    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 8, 0.15),
      material(index % 2 ? '#33291f' : '#3b3023'),
    );
    panel.position.set((index - 1.5) * 3.15, 3.8, -3);
    scene.add(spotlightTarget, spotlight, panel);
  });

  const resize = () => {
    const { clientWidth, clientHeight } = host;
    if (!clientWidth || !clientHeight) return;

    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(clientWidth, clientHeight);
  };
  resize();
  window.addEventListener('resize', resize);

  let rotation = 0;
  return {
    render(flex: readonly number[], stretch: readonly number[], torsion: readonly number[]) {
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

      renderer.render(scene, camera);
      return x;
    },
    turn() {
      rotation = (rotation + Math.PI) % (2 * Math.PI);
    },
    dispose() {
      window.removeEventListener('resize', resize);
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const existingMaterial of materials) existingMaterial.dispose();
      });
      light.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
