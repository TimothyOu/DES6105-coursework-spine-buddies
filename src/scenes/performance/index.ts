import type { createAudio } from '../../audio';
import type { CameraSession } from '../../camera-session';
import { createArmRaise } from '../../pose-gestures';
import type { GameScene, SceneAreas } from '../../scene';
import { createStage } from '../../stage';
import markup from './markup.html?raw';
import sideMarkup from './sidebar.html?raw';
import { mountWakeControls } from './wake-controls';
import { createWakeDetector, DEFAULT_WAKE_THRESHOLDS, type WakeThresholds } from './wake-detection';
import './style.css';

const PARTS = [
  {
    name: '颈椎 C1–C7', color: '#78a95f', trackColor: '#3c632d',
    instrument: '颈椎 · 树懒', track: '01 树懒 · 颈椎 7节 · 旋律',
    animal: '树懒', wakeAction: '点头', note: '♪', cue: '树懒（颈椎）唱起高音旋律',
  },
  {
    name: '胸椎 T1–T12', color: '#d99043', trackColor: '#874c18',
    instrument: '胸椎 · 长颈鹿', track: '02 长颈鹿 · 胸椎 12节 · 节奏',
    animal: '长颈鹿', wakeAction: '扩胸', note: '♫', cue: '长颈鹿（胸椎）奏响节奏',
  },
  {
    name: '腰椎 L1–L5', color: '#5a9cbd', trackColor: '#2b647d',
    instrument: '腰椎 · 大象', track: '03 大象 · 腰椎 5节 · 低音',
    animal: '大象', wakeAction: '扭腰', note: '♩', cue: '大象（腰椎）加入低音声部',
  },
  {
    name: '骶骨 S1–S5', color: '#ad80c6', trackColor: '#754990',
    instrument: '骶骨 · 鳐鱼', track: '04 鳐鱼 · 骶骨 5节融合 · 鼓点',
    animal: '鳐鱼', wakeAction: '微蹲或重心转移', note: '♬', cue: '鳐鱼（骶骨）打出基础节拍',
  },
] as const;

const QUESTIONS = [
  {
    prompt: '普通坐姿或背书包，是青少年特发性脊柱侧弯已证实的直接病因吗？',
    choices: ['是', '不是'], correct: 1, feedback: '病因尚未完全明确，不必因此自责。',
  },
  {
    prompt: '身体轻轻侧倾，就等于结构性脊柱侧弯吗？',
    choices: ['不等于', '等于'], correct: 0, feedback: '正常身体运动与结构性侧弯不同。',
  },
  {
    prompt: '颈椎有多少节？',
    choices: ['7节', '12节'], correct: 0, feedback: '颈椎7节，胸椎12节，腰椎5节。',
  },
  {
    prompt: '游戏摄像头能诊断脊柱侧弯吗？',
    choices: ['能', '不能'], correct: 1, feedback: '医学诊断需要专业检查。',
  },
  {
    prompt: '侧弯后是否所有人都不能运动？',
    choices: ['不是', '是'], correct: 0, feedback: '适宜活动应结合个人情况和医嘱。',
  },
] as const;

const PART_INDICES = [0, 1, 2, 3] as const;
type PartIndex = typeof PART_INDICES[number];
type VoiceValues = [number, number, number, number];
type Choice = 0 | 1;

function selectElement<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Spine Opera element missing: ${selector}`);
  return element;
}

function createSlider(index: PartIndex, name: string) {
  const input = document.createElement('input');
  input.type = 'range';
  input.min = '-1';
  input.max = '1';
  input.step = '0.01';
  input.value = '0';
  input.disabled = true;
  input.setAttribute('aria-label', `${PARTS[index].instrument} ${name}`);
  return input;
}

function createPageControls(debug: HTMLElement) {
  const tracks = selectElement(debug, '#tracks');
  const sliders = selectElement(debug, '#sliders');
  const parts = PART_INDICES.map((index) => {
    const part = PARTS[index];
    const track = document.createElement('div');
    track.className = 'track';
    track.style.setProperty('--track-color', part.trackColor);
    track.innerHTML = `<span>${part.track}</span><div class="wave"></div><span class="lamp" aria-hidden="true">●</span>`;
    const wave = track.querySelector('.wave')!;
    for (let barIndex = 0; barIndex < 95; barIndex++) {
      const bar = document.createElement('i');
      bar.style.height = `${4 + Math.abs(Math.sin(barIndex * 2.19 + index) * Math.cos(barIndex * 0.13)) * 24}px`;
      wave.append(bar);
    }
    tracks.append(track);

    const row = document.createElement('div');
    row.className = 'slider-row';
    const label = document.createElement('span');
    label.textContent = part.instrument;
    const bend = createSlider(index, '弯曲');
    const extension = createSlider(index, '伸缩');
    row.append(label, bend, extension);
    sliders.append(row);

    return { track, bend, extension };
  });

  return {
    parts,
    turnButton: selectElement<HTMLButtonElement>(debug, '#turn'),
    quizButton: selectElement<HTMLButtonElement>(debug, '#ask'),
    freeButton: selectElement<HTMLButtonElement>(debug, '#free'),
    noteButtons: debug.querySelectorAll<HTMLButtonElement>('#controls [data-play]'),
    score: selectElement(debug, '#score'),
    musicPaper: selectElement(debug, '#musicpaper'),
    stageError: selectElement(debug, '#stage-error'),
  };
}

export function createPerformanceScene(
  areas: SceneAreas,
  camera: CameraSession,
  audio: ReturnType<typeof createAudio>,
  onBack: () => void,
  onShop: () => void,
): GameScene {
  const controls = createPageControls(areas.debug);
  const wakeThresholds: WakeThresholds = { ...DEFAULT_WAKE_THRESHOLDS };
  let cleanup: (() => void) | undefined;

  return {
    mount() {
      if (cleanup) return;

      const scene = document.createElement('div');
      scene.className = 'performance-scene';
      scene.innerHTML = markup;
      const sidePanel = document.createElement('div');
      sidePanel.className = 'performance-side';
      sidePanel.innerHTML = sideMarkup;
      areas.game.append(scene);
      areas.side.append(sidePanel);

      try {
        cleanup = mountPerformance(scene, sidePanel, controls, camera, audio, wakeThresholds, onBack, onShop);
      } catch (error) {
        scene.remove();
        sidePanel.remove();
        throw error;
      }
    },
    unmount() {
      const dispose = cleanup;
      cleanup = undefined;
      dispose?.();
    },
  };
}

function mountPerformance(
  scene: HTMLElement,
  sidePanel: HTMLElement,
  controls: ReturnType<typeof createPageControls>,
  camera: CameraSession,
  audio: ReturnType<typeof createAudio>,
  wakeThresholds: WakeThresholds,
  onBack: () => void,
  onShop: () => void,
) {
  const events = new AbortController();
  const { signal } = events;

  function select<T extends HTMLElement = HTMLElement>(selector: string): T {
    return selectElement<T>(scene, selector);
  }

  const {
    turnButton, quizButton, freeButton, noteButtons,
    parts: partControls, score, musicPaper, stageError,
  } = controls;
  const initialScore = score.textContent;
  const initialMusic = musicPaper.textContent;
  const muteButton = selectElement<HTMLButtonElement>(sidePanel, '#mute');
  const recalibrateButton = selectElement<HTMLButtonElement>(sidePanel, '#recalibrate-camera');
  const move = select('#move');
  const startCue = move.textContent;
  const shopButton = select<HTMLButtonElement>('#enter-shop');
  const needle = selectElement(sidePanel, '#needle');
  const balanceText = selectElement(sidePanel, '#balanceText');
  const quizPanel = select('#quiz');
  const questionText = select('#question');
  const answerButtons = select('#answers');
  const feedback = select('#feedback');
  const motionRows = selectElement(sidePanel, '#motionRows');

  audio.setMuted(false);
  const flex: VoiceValues = [0, 0, 0, 0];
  const target: VoiceValues = [0, 0, 0, 0];
  const stretch: VoiceValues = [0, 0, 0, 0];
  const torsion: VoiceValues = [0, 0, 0, 0];
  const speed: VoiceValues = [0, 0, 0, 0];
  const awake = [false, false, false, false];
  const shopGesture = createArmRaise(true);
  const wakeDetector = createWakeDetector(wakeThresholds);
  const wakeControls = mountWakeControls(selectElement<HTMLDetailsElement>(sidePanel, '#wake-thresholds'), wakeDetector, signal);
  const lastNote: VoiceValues = [-Infinity, -Infinity, -Infinity, -Infinity];
  let notes = 0;
  let correctAnswers = 0;
  let questionIndex = 0;
  let questionTimer = 0;
  let answerLocked = false;
  let muted = false;
  let cameraReady = false;
  let renderFrame = 0;

  let stage: ReturnType<typeof createStage> | undefined;
  try {
    stage = createStage(select('#stage'));
  } catch (failure) {
    console.error('Spine Opera stage could not start.', failure);
    stageError.textContent = '3D 舞台无法启动。仍可调音、演奏和答题。';
  }

  function createVoiceView(index: PartIndex) {
    const part = PARTS[index];
    const row = document.createElement('div');
    row.className = 'motion-row';
    row.dataset.awake = 'false';
    row.style.setProperty('--voice-color', part.color);
    row.style.setProperty('--voice-ink', part.trackColor);
    row.innerHTML = `
      <span class="motion-name">${part.name}</span>
      <div class="motion-bar"><i></i></div>
      <span class="motion-frequency">—</span>
      <small class="wake-action">${part.wakeAction}</small>
      <small class="wake-state">沉睡</small>`;
    motionRows.append(row);

    return {
      track: partControls[index]!.track,
      row,
      bar: selectElement(row, 'i'),
      hertz: selectElement(row, '.motion-frequency'),
      wakeState: selectElement(row, '.wake-state'),
      noteTimer: 0,
    };
  }

  const voiceViews = PART_INDICES.map(createVoiceView);

  function setPageControlsActive(active: boolean) {
    turnButton.disabled = !active || !stage;
    quizButton.disabled = !active;
    freeButton.disabled = !active;
    for (const button of noteButtons) button.disabled = !active;
    for (const index of PART_INDICES) {
      const { bend, extension } = partControls[index]!;
      bend.disabled = !active;
      extension.disabled = !active || index === 3;
    }
  }

  function updateScore() {
    score.textContent = `音符 ${notes} · 知识 ${correctAnswers}/${QUESTIONS.length}`;
  }

  function play(index: PartIndex) {
    const now = performance.now();
    if (now - lastNote[index] < 350) return;
    lastNote[index] = now;
    notes++;
    updateScore();

    const part = PARTS[index];
    const view = voiceViews[index]!;
    view.track.classList.add('active');
    clearTimeout(view.noteTimer);
    view.noteTimer = window.setTimeout(() => view.track.classList.remove('active'), 700);
    musicPaper.textContent = (`𝄞 ${musicPaper.textContent?.replace(/^𝄞 /, '') ?? ''} ${part.note}`).slice(-110);
    if (!muted) audio.play(index, stretch[index], flex[index]);
    if (shopButton.hidden) move.textContent = part.cue;
  }

  function wakeAnimal(index: PartIndex) {
    if (awake[index]) return;
    awake[index] = true;
    stage?.wake(index);
    const view = voiceViews[index]!;
    view.row.dataset.awake = 'true';
    view.wakeState.textContent = '已唤醒';
    play(index);
    const totalAwake = awake.filter(Boolean).length;
    shopButton.hidden = totalAwake !== PART_INDICES.length;
    if (shopButton.hidden) move.textContent = `${PARTS[index].animal}醒了！已唤醒 ${totalAwake}/4`;
    else showWakeCue();
  }

  function showWakeCue() {
    if (shopButton.hidden) {
      move.textContent = cameraReady ? '试着轻轻点头、扩胸、扭腰、微蹲或转移重心。' : startCue;
    } else {
      move.textContent = cameraReady
        ? '四只动物都醒了。放下手后再抬起，或点击「选乐器」。'
        : '四只动物都醒了。点击「选乐器」。';
    }
  }

  function openShop() {
    if (!signal.aborted && !shopButton.hidden) onShop();
  }

  function renderQuiz() {
    answerLocked = false;
    quizPanel.hidden = false;
    answerButtons.replaceChildren();
    const question = QUESTIONS[questionIndex];
    if (!question) {
      questionText.textContent = '音乐会完成！';
      feedback.textContent = `你演奏了 ${notes} 个音符，答对 ${correctAnswers} 道题。`;
      return;
    }

    questionText.textContent = question.prompt;
    feedback.textContent = '左手举起选择左侧，右手举起选择右侧';
    for (const choice of [0, 1] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = question.choices[choice];
      button.addEventListener('click', () => answer(choice), { signal });
      answerButtons.append(button);
    }
  }

  function answer(choice: Choice) {
    const question = QUESTIONS[questionIndex];
    if (quizPanel.hidden || answerLocked || !question) return;
    answerLocked = true;
    questionIndex++;
    const isCorrect = choice === question.correct;
    if (isCorrect) {
      correctAnswers++;
      PART_INDICES.forEach(play);
    }
    feedback.textContent = `${isCorrect ? '答对了！' : '再认识一下：'}${question.feedback}`;
    updateScore();
    questionTimer = window.setTimeout(renderQuiz, 2600);
  }

  function clearMotion() {
    for (const view of voiceViews) {
      view.bar.style.width = '0%';
      view.hertz.textContent = '—';
    }
  }

  function silence() {
    audio.silence();
    clearMotion();
  }

  function restoreManualPose() {
    wakeDetector.reset();
    shopGesture.reset();
    wakeControls.update(null);
    for (const index of PART_INDICES) {
      const { bend, extension } = partControls[index]!;
      target[index] = bend.valueAsNumber;
      stretch[index] = extension.valueAsNumber;
      torsion[index] = 0;
      voiceViews[index]!.track.classList.remove('active');
    }
  }

  const unbindCamera = camera.bind({
    onStart: audio.init,
    onReady(ready) {
      cameraReady = ready;
      recalibrateButton.disabled = !ready;
      if ((!awake.some(Boolean) || !shopButton.hidden) && quizPanel.hidden) showWakeCue();
    },
    isQuizActive: () => !quizPanel.hidden,
    onQuizAnswer: answer,
    onPose(points, timestamp, world) {
      if (!quizPanel.hidden) return;
      for (const index of wakeDetector.update(points, world, timestamp)) wakeAnimal(index);
      wakeControls.update(wakeDetector.getReadings());
      if (!shopButton.hidden && shopGesture.update(points, timestamp)) queueMicrotask(openShop);
    },
    onMotion(frame) {
      for (const index of PART_INDICES) {
        speed[index] = awake[index] ? frame.speed[index] : 0;
        if (!awake[index]) continue;
        target[index] = frame.target[index];
        stretch[index] = frame.stretch[index];
        torsion[index] = frame.torsion[index];
      }
      const voices = audio.drive(speed, target, stretch);
      voices.forEach(({ activity, frequency }, index) => {
        if (!awake[index]) return;
        const view = voiceViews[index]!;
        view.bar.style.width = `${activity * 100}%`;
        view.hertz.textContent = `${Math.round(frequency)}Hz`;
        view.track.classList.toggle('active', activity > 0.08);
      });
    },
    onSilence: silence,
    onStop: restoreManualPose,
  });
  camera.recalibrate();

  select('#back-to-start').addEventListener('click', onBack, { signal });
  shopButton.addEventListener('click', openShop, { signal });

  recalibrateButton.addEventListener('click', () => {
    camera.recalibrate();
    wakeDetector.reset();
    shopGesture.reset();
    wakeControls.update(null, '等待新的动作数据');
    if (shopButton.hidden) move.textContent = '已清除动作历史，请再做一次动作。';
    else showWakeCue();
  }, { signal });

  muteButton.addEventListener('click', () => {
    muted = !muted;
    audio.setMuted(muted);
    muteButton.textContent = muted ? '恢复声音' : '静音';
    if (muted) clearMotion();
  }, { signal });

  for (const index of PART_INDICES) {
    const { bend, extension } = partControls[index]!;
    bend.addEventListener('input', () => {
      target[index] = bend.valueAsNumber;
      play(index);
    }, { signal });
    extension.addEventListener('input', () => {
      stretch[index] = extension.valueAsNumber;
      play(index);
    }, { signal });
  }

  noteButtons.forEach((button) => {
    const index = PART_INDICES[Number(button.dataset.play)];
    if (index === undefined) return;
    button.addEventListener('click', () => play(index), { signal });
  });
  turnButton.addEventListener('click', () => stage?.turn(), { signal });
  quizButton.addEventListener('click', () => {
    clearTimeout(questionTimer);
    correctAnswers = 0;
    questionIndex = 0;
    wakeDetector.reset();
    shopGesture.reset();
    wakeControls.update(null, '问答期间暂停测算');
    silence();
    renderQuiz();
    updateScore();
  }, { signal });
  freeButton.addEventListener('click', () => {
    clearTimeout(questionTimer);
    quizPanel.hidden = true;
    wakeControls.update(null, cameraReady ? '等待姿态数据' : undefined);
    showWakeCue();
  }, { signal });

  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    const index = PART_INDICES[['1', '2', '3', '4'].indexOf(event.key)];
    if (index !== undefined) play(index);
    if (event.key === 'ArrowLeft') answer(0);
    if (event.key === 'ArrowRight') answer(1);
  }, { signal });

  function render() {
    for (const index of PART_INDICES) {
      flex[index] += (target[index] - flex[index]) * 0.09;
    }
    const displacement = stage?.render(flex, stretch, torsion) ?? 0;
    needle.style.left = `${50 + Math.max(-45, Math.min(45, displacement * 18))}%`;
    const countText = `舞动声部 · ${notes} 音符`;
    if (balanceText.textContent !== countText) balanceText.textContent = countText;
    renderFrame = requestAnimationFrame(render);
  }

  renderFrame = requestAnimationFrame(render);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) silence();
  }, { signal });

  setPageControlsActive(true);

  return () => {
    events.abort();
    cancelAnimationFrame(renderFrame);
    clearTimeout(questionTimer);
    for (const view of voiceViews) clearTimeout(view.noteTimer);
    unbindCamera();
    setPageControlsActive(false);
    for (const { bend, extension, track } of partControls) {
      bend.value = '0';
      extension.value = '0';
      track.classList.remove('active');
    }
    score.textContent = initialScore;
    musicPaper.textContent = initialMusic;
    stageError.textContent = '';
    audio.dispose();
    stage?.dispose();
    scene.remove();
    sidePanel.remove();
  };
}
