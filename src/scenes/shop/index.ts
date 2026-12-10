import type { CameraSession } from '../../camera-session';
import type { GameScene, SceneAreas } from '../../scene';
import drumCorrect from '../../assets/sounds/shop/drum_correct.wav';
import drumWrong from '../../assets/sounds/shop/drum_wrong.wav';
import guitarCorrect from '../../assets/sounds/shop/guitar_correct.wav';
import guitarWrong from '../../assets/sounds/shop/guitar_wrong.wav';
import pianoCorrect from '../../assets/sounds/shop/piano_correct.wav';
import pianoWrong from '../../assets/sounds/shop/piano_wrong.wav';
import saxophoneCorrect from '../../assets/sounds/shop/saxophone_correct.wav';
import saxophoneWrong from '../../assets/sounds/shop/saxophone_wrong.wav';
import trumpetCorrect from '../../assets/sounds/shop/trumpet_correct.wav';
import trumpetWrong from '../../assets/sounds/shop/trumpet_wrong.wav';
import violinCorrect from '../../assets/sounds/shop/violin_correct.wav';
import violinWrong from '../../assets/sounds/shop/violin_wrong.wav';
import { randomSample, shuffle } from '../utils';
import awning from './art/awning.svg';
import clouds from './art/clouds.svg';
import drums from './art/drums.svg';
import gardenBell from './art/garden-bell.svg';
import guitar from './art/guitar.svg';
import keyboard from './art/keyboard.svg';
import saxophone from './art/saxophone.svg';
import shopkeeper from './art/shopkeeper.svg';
import trumpet from './art/trumpet.svg';
import violin from './art/violin.svg';
import { correctKnowledge, wrongKnowledge } from './data/knowledge';
import './style.css';

const INSTRUMENTS = [
  { id: 'keyboard', name: '键盘', art: keyboard, sounds: { correct: pianoCorrect, wrong: pianoWrong } },
  { id: 'guitar', name: '吉他', art: guitar, sounds: { correct: guitarCorrect, wrong: guitarWrong } },
  { id: 'violin', name: '小提琴', art: violin, sounds: { correct: violinCorrect, wrong: violinWrong } },
  { id: 'drums', name: '架子鼓', art: drums, sounds: { correct: drumCorrect, wrong: drumWrong } },
  { id: 'trumpet', name: '小号', art: trumpet, sounds: { correct: trumpetCorrect, wrong: trumpetWrong } },
  { id: 'saxophone', name: '萨克斯', art: saxophone, sounds: { correct: saxophoneCorrect, wrong: saxophoneWrong } },
];

function instrumentIndex({ x, y }: { x: number; y: number }) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return -1;
  const column = Math.min(2, Math.floor(x * 3));
  return (y < 0.5 ? 0 : 3) + column;
}

export function createShopScene(areas: SceneAreas, camera: CameraSession, onBack: () => void): GameScene {
  let dispose: (() => void) | undefined;
  const knowledgeData = shuffle([...randomSample(correctKnowledge, 3), ...randomSample(wrongKnowledge, 3)]);

  return {
    mount() {
      if (dispose) return;

      const scene = document.createElement('section');
      scene.className = 'shop-scene';
      scene.setAttribute('aria-labelledby', 'shop-title');
      scene.innerHTML = `
        <img class="shop-art shop-clouds" src="${clouds}" alt="">
        <img class="shop-art shop-awning" src="${awning}" alt="">
        <img class="shop-art shop-keeper" src="${shopkeeper}" alt="">
        <img class="shop-art shop-bell" src="${gardenBell}" alt="">
        <p class="shop-greeting">欢迎光临！</p>
        <button type="button" id="shop-back">返回开始</button>
        <div class="shop-display">
          <h2 id="shop-title">乐器</h2>
          <p id="shop-instructions">移动手掌查看知识，张开后抓握选定</p>
          <div class="shop-instruments" role="group" aria-labelledby="shop-title" aria-describedby="shop-instructions">
            ${INSTRUMENTS.map(({ id, name, art }) => `
              <button type="button" class="shop-instrument" data-instrument="${id}" data-hovered="false" aria-pressed="false"
                aria-labelledby="shop-name-${id}" aria-describedby="shop-knowledge-${id}">
                <img src="${art}" alt="" draggable="false">
                <span id="shop-name-${id}" class="shop-instrument-name">${name}</span>
                <span id="shop-knowledge-${id}" class="shop-knowledge" role="tooltip"></span>
                <span class="shop-selected-mark" aria-hidden="true">✓</span>
              </button>`).join('')}
          </div>
          <div class="shop-feedback">
            <span id="shop-hand-status" aria-live="polite"></span>
            <button type="button" id="shop-sound-retry" hidden>播放反馈音</button>
            <span id="shop-selection" role="status">已选 0 件</span>
          </div>
        </div>`;

      const controls = new AbortController();
      const { signal } = controls;
      const instruments = [...scene.querySelectorAll<HTMLButtonElement>('.shop-instrument')].map((button, index) => {
        const knowledge = knowledgeData[index]!;
        button.querySelector<HTMLElement>('.shop-knowledge')!.textContent = knowledge.text;
        const { sounds } = INSTRUMENTS[index]!;
        return { button, sound: knowledge.isCorrect ? sounds.correct : sounds.wrong };
      });
      const count = scene.querySelector<HTMLElement>('#shop-selection')!;
      const status = scene.querySelector<HTMLElement>('#shop-hand-status')!;
      const selected = new Set<HTMLButtonElement>();
      const back = scene.querySelector<HTMLButtonElement>('#shop-back')!;
      const retrySound = scene.querySelector<HTMLButtonElement>('#shop-sound-retry')!;
      const idleStatus = window.matchMedia('(pointer: coarse)').matches
        ? '点一次查看知识，再点选定' : '悬停查看知识，点击选定';
      const player = new Audio();
      const soundQueue: string[] = [];
      let touchPreview: HTMLButtonElement | undefined;
      let unbind: (() => void) | undefined;

      function playNextSound() {
        const sound = soundQueue[0];
        if (!sound) return;
        retrySound.hidden = true;
        player.src = sound;
        void player.play().catch((error: unknown) => {
          if (signal.aborted) return;
          if (error instanceof DOMException && error.name === 'NotAllowedError') {
            retrySound.hidden = false;
          } else {
            finishSound();
          }
        });
      }

      function finishSound() {
        soundQueue.shift();
        playNextSound();
      }

      function previewOnTouch(button?: HTMLButtonElement) {
        touchPreview?.removeAttribute('data-previewed');
        touchPreview = button;
        if (button) button.dataset.previewed = 'true';
      }

      function setSelected({ button, sound }: (typeof instruments)[number], value: boolean) {
        if (selected.has(button) === value) return;
        if (value) {
          selected.add(button);
          if (touchPreview === button) previewOnTouch();
          soundQueue.push(sound);
          if (soundQueue.length === 1 || !retrySound.hidden) playNextSound();
        } else {
          selected.delete(button);
        }
        button.setAttribute('aria-pressed', String(value));
        count.textContent = `已选 ${selected.size} 件`;
      }

      function highlight(targets: ReadonlySet<HTMLButtonElement>) {
        for (const { button } of instruments) {
          const next = String(targets.has(button));
          if (button.dataset.hovered !== next) button.dataset.hovered = next;
        }
      }

      function showHandStatus(message: string) {
        if (status.textContent !== message) status.textContent = message;
      }

      showHandStatus(idleStatus);
      player.addEventListener('ended', finishSound, { signal });
      retrySound.addEventListener('click', playNextSound, { signal });
      scene.addEventListener('pointerdown', (event) => {
        if (touchPreview && event.target instanceof Node && !touchPreview.contains(event.target)) previewOnTouch();
      }, { signal });
      for (const instrument of instruments) {
        const { button } = instrument;
        button.addEventListener('click', (event) => {
          const wasSelected = selected.has(button);
          if (!wasSelected && touchPreview !== button && event instanceof PointerEvent && event.pointerType === 'touch') {
            previewOnTouch(button);
            return;
          }
          setSelected(instrument, !wasSelected);
        }, { signal });
      }
      back.addEventListener('click', onBack, { signal });

      areas.game.append(scene);
      dispose = () => {
        controls.abort();
        player.pause();
        player.removeAttribute('src');
        player.load();
        unbind?.();
        scene.remove();
      };
      unbind = camera.bind({
        onHands(hands) {
          const targets = new Set<HTMLButtonElement>();
          for (const hand of hands) {
            const instrument = instruments[instrumentIndex(hand)];
            if (!instrument) continue;
            targets.add(instrument.button);
            if (hand.grabbed) setSelected(instrument, true);
          }
          highlight(targets);
        },
        onHandStatus: showHandStatus,
        onStop() {
          highlight(new Set());
          showHandStatus(idleStatus);
        },
      });
    },
    unmount() {
      dispose?.();
      dispose = undefined;
    },
  };
}
