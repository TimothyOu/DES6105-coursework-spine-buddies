import { createAudio } from './audio';
import { createCamera } from './camera';
import { createStage } from './stage';
import './style.css';

const PARTS = [
  {
    name: '颈椎 C1–C7', color: '#78a95f', trackColor: '#3c632d',
    instrument: '颈椎 · 树懒', track: '01 树懒 · 颈椎 7节 · 旋律',
    note: '♪', cue: '树懒（颈椎）唱起高音旋律',
  },
  {
    name: '胸椎 T1–T12', color: '#d99043', trackColor: '#874c18',
    instrument: '胸椎 · 长颈鹿', track: '02 长颈鹿 · 胸椎 12节 · 节奏',
    note: '♫', cue: '长颈鹿（胸椎）奏响节奏',
  },
  {
    name: '腰椎 L1–L5', color: '#5a9cbd', trackColor: '#2b647d',
    instrument: '腰椎 · 大象', track: '03 大象 · 腰椎 5节 · 低音',
    note: '♩', cue: '大象（腰椎）加入低音声部',
  },
  {
    name: '骶骨 S1–S5', color: '#ad80c6', trackColor: '#754990',
    instrument: '骶骨 · 鳐鱼', track: '04 鳐鱼 · 骶骨 5节融合 · 鼓点',
    note: '♬', cue: '鳐鱼（骶骨）打出基础节拍',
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

function select<T extends HTMLElement = HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Spine Opera element missing: ${selector}`);
  return element;
}

const startButton = select<HTMLButtonElement>('#start');
const muteButton = select<HTMLButtonElement>('#mute');
const status = select('#status');
const error = select('#error');
const move = select('#move');
const score = select('#score');
const needle = select('#needle');
const balanceText = select('#balanceText');
const musicPaper = select('#musicpaper');
const quizPanel = select('#quiz');
const questionText = select('#question');
const answerButtons = select('#answers');
const feedback = select('#feedback');
const tracks = select('#tracks');
const motionRows = select('#motionRows');
const sliders = select('#sliders');

const audio = createAudio();
const flex: VoiceValues = [0, 0, 0, 0];
let target: VoiceValues = [0, 0, 0, 0];
let stretch: VoiceValues = [0, 0, 0, 0];
let torsion: VoiceValues = [0, 0, 0, 0];
const lastNote: VoiceValues = [-Infinity, -Infinity, -Infinity, -Infinity];
let notes = 0;
let correctAnswers = 0;
let questionIndex = 0;
let questionTimer = 0;
let answerLocked = false;
let muted = false;
let cameraActive = false;
let cameraRevision = 0;
let renderFrame = 0;

let stage: ReturnType<typeof createStage> | undefined;
try {
  stage = createStage(select('#stage'));
} catch (failure) {
  console.error('Spine Opera stage could not start.', failure);
  select('#stage-error').textContent = '3D 舞台无法启动。仍可调音、演奏和答题。';
  select<HTMLButtonElement>('#turn').disabled = true;
}

function createVoiceView(index: PartIndex) {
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
  row.className = 'motion-row';
  row.style.setProperty('--voice-color', part.color);
  row.style.setProperty('--voice-ink', part.trackColor);
  row.innerHTML = `<span class="motion-name">${part.name}</span><div class="motion-bar"><i></i></div><span>—</span>`;
  motionRows.append(row);

  const sliderRow = document.createElement('div');
  sliderRow.className = 'slider-row';
  const label = document.createElement('span');
  label.textContent = part.instrument;
  sliderRow.append(
    label,
    createSlider(index, '弯曲', (value) => { target[index] = value; }),
    createSlider(index, '伸缩', (value) => { stretch[index] = value; }, index === 3),
  );
  sliders.append(sliderRow);

  return {
    track,
    bar: row.querySelector<HTMLElement>('i')!,
    hertz: row.querySelector<HTMLElement>('span:last-child')!,
    noteTimer: 0,
  };
}

function createSlider(index: PartIndex, name: string, update: (value: number) => void, disabled = false) {
  const input = document.createElement('input');
  input.type = 'range';
  input.min = '-1';
  input.max = '1';
  input.step = '0.01';
  input.value = '0';
  input.disabled = disabled;
  input.setAttribute('aria-label', `${PARTS[index].instrument} ${name}`);
  input.addEventListener('input', () => {
    update(input.valueAsNumber);
    play(index);
  });
  return input;
}

const voiceViews = PART_INDICES.map(createVoiceView);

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
  audio.play(index, stretch[index], flex[index]);
  move.textContent = part.cue;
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
    button.addEventListener('click', () => answer(choice));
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

function resetCameraButton() {
  cameraRevision++;
  cameraActive = false;
  startButton.disabled = false;
  startButton.textContent = '开启摄像头';
}

const camera = createCamera({
  video: select<HTMLVideoElement>('#camera video'),
  canvas: select<HTMLCanvasElement>('#bones'),
  setStatus(text) {
    if (status.textContent !== text) status.textContent = text;
  },
  isQuizActive: () => !quizPanel.hidden,
  onQuizAnswer: answer,
  onMotion(frame) {
    target = frame.target;
    stretch = frame.stretch;
    torsion = frame.torsion;
    const voices = audio.drive(frame.speed, target, stretch);
    voices.forEach(({ activity, frequency }, index) => {
      const view = voiceViews[index]!;
      view.bar.style.width = `${activity * 100}%`;
      view.hertz.textContent = `${Math.round(frequency)}Hz`;
      view.track.classList.toggle('active', activity > 0.08);
    });
  },
  onSilence: silence,
  onDisconnect: resetCameraButton,
});

startButton.addEventListener('click', async () => {
  if (cameraActive) {
    camera.recalibrate();
    return;
  }

  const revision = ++cameraRevision;
  startButton.disabled = true;
  error.textContent = '';
  audio.init();
  try {
    await camera.start();
    if (revision !== cameraRevision) return;
    cameraActive = true;
    startButton.textContent = '重新校准';
  } catch (failure) {
    if (revision !== cameraRevision) return;
    const message = failure instanceof Error ? failure.message : String(failure);
    error.textContent = `${message}。仍可用按键演奏。`;
  } finally {
    if (revision === cameraRevision) startButton.disabled = false;
  }
});

muteButton.addEventListener('click', () => {
  muted = !muted;
  audio.setMuted(muted);
  muteButton.textContent = muted ? '恢复声音' : '静音';
  if (muted) clearMotion();
});

document.querySelectorAll<HTMLButtonElement>('[data-play]').forEach((button) => {
  const index = PART_INDICES[Number(button.dataset.play)];
  if (index === undefined) return;
  button.addEventListener('click', () => play(index));
});
select('#turn').addEventListener('click', () => stage?.turn());
select('#ask').addEventListener('click', () => {
  clearTimeout(questionTimer);
  correctAnswers = 0;
  questionIndex = 0;
  silence();
  renderQuiz();
  updateScore();
});
select('#free').addEventListener('click', () => {
  clearTimeout(questionTimer);
  quizPanel.hidden = true;
});

window.addEventListener('keydown', (event) => {
  const index = PART_INDICES[['1', '2', '3', '4'].indexOf(event.key)];
  if (index !== undefined) play(index);
  if (event.key === 'ArrowLeft') answer(0);
  if (event.key === 'ArrowRight') answer(1);
});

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
});
window.addEventListener('pagehide', (event) => {
  camera.stop();
  resetCameraButton();
  status.textContent = '摄像头未开启';
  if (!event.persisted) {
    cancelAnimationFrame(renderFrame);
    clearTimeout(questionTimer);
    stage?.dispose();
    audio.dispose();
  }
});
