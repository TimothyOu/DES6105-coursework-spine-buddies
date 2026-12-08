import { DEFAULT_WAKE_THRESHOLDS, type WakeReadings, type WakeThreshold, type createWakeDetector } from './wake-detection';

const FIELDS = [
  { name: 'nodDegrees', label: '点头 · 俯仰变化', min: 4, max: 28, unit: '°' },
  { name: 'chestSpreadPercent', label: '扩胸 · 双肘外展', min: 3, max: 30, unit: '%' },
  { name: 'twistDegrees', label: '扭腰 · 肩髋角变化', min: 5, max: 38, unit: '°' },
  { name: 'squatDropPercent', label: '微蹲 · 骨盆下降', min: 3, max: 24, unit: '%' },
  { name: 'shiftPercent', label: '重心转移 · 骨盆侧移', min: 5, max: 35, unit: '%' },
] as const satisfies readonly { name: WakeThreshold; label: string; min: number; max: number; unit: string }[];

const READING_STATUS = {
  missing: '关键点不足',
  calibrating: '采集动作数据',
  below: '未达阈值',
  blocked: '条件未满足',
  holding: '确认动作中',
  matched: '已达标',
};

function setText(element: HTMLElement, value: string) {
  if (element.textContent !== value) element.textContent = value;
}

function formatReading(value: number, unit: string) {
  return `${Math.round(value * 10) / 10}${unit}`;
}

export function mountWakeControls(
  panel: HTMLDetailsElement,
  detector: ReturnType<typeof createWakeDetector>,
  signal: AbortSignal,
) {
  const fields = panel.querySelector<HTMLElement>('#wake-threshold-fields')!;
  const resetButton = panel.querySelector<HTMLButtonElement>('#reset-wake-thresholds')!;
  const info = panel.querySelector<HTMLElement>('#wake-measurement-status')!;
  let latest: WakeReadings | null = null;
  let latestMessage: string | undefined;

  const controls = FIELDS.map(({ name, label, min, max, unit }) => {
    const row = document.createElement('div');
    row.className = 'wake-threshold-item';
    row.dataset.measurement = name;
    const inputId = `wake-threshold-${name}`;
    row.innerHTML = `
      <label class="wake-threshold-field" for="${inputId}">
        <span>${label}</span>
        <output aria-hidden="true"></output>
        <input id="${inputId}" type="range" name="${name}" min="${min}" max="${max}" step="1">
      </label>
      <div class="wake-reading" data-status="idle">
        <span class="wake-reading-value">实测 —</span>
        <span class="wake-reading-status"></span>
        <span class="wake-reading-threshold"></span>
      </div>`;
    const input = row.querySelector<HTMLInputElement>('input')!;
    const output = row.querySelector<HTMLOutputElement>('output')!;
    const readout = row.querySelector<HTMLElement>('.wake-reading')!;
    const readingValue = row.querySelector<HTMLElement>('.wake-reading-value')!;
    const readingStatus = row.querySelector<HTMLElement>('.wake-reading-status')!;
    const readingThreshold = row.querySelector<HTMLElement>('.wake-reading-threshold')!;

    function applyValue() {
      output.value = `${input.value}${unit}`;
      input.setAttribute('aria-valuetext', output.value);
      detector.setThreshold(name, input.valueAsNumber);
    }

    function setValue(value: number) {
      input.value = String(value);
      applyValue();
    }

    setValue(detector.getThreshold(name));
    input.addEventListener('input', applyValue, { signal });
    fields.append(row);

    return {
      reset: () => setValue(DEFAULT_WAKE_THRESHOLDS[name]),
      render(readings: WakeReadings | null) {
        const reading = readings?.[name];
        const state = reading?.status ?? 'idle';
        if (readout.dataset.status !== state) readout.dataset.status = state;
        setText(readingValue, reading && reading.value !== null
          ? `实测 ${formatReading(reading.value, reading.unit)}` : '实测 —');
        setText(readingStatus, reading ? (reading.reason ?? READING_STATUS[reading.status]) : '');
        setText(readingThreshold, reading && reading.unit !== unit
          ? `画面阈值 ${formatReading(reading.threshold, reading.unit)}` : '');
      },
    };
  });

  function render() {
    const message = latestMessage ?? (latest === null ? '开启摄像头后显示实测值' : '');
    setText(info, message);
    if (info.hidden !== !message) info.hidden = !message;
    for (const control of controls) control.render(latest);
  }

  resetButton.addEventListener('click', () => {
    for (const control of controls) control.reset();
  }, { signal });
  panel.addEventListener('toggle', () => {
    if (panel.open) render();
  }, { signal });

  return {
    update(readings: WakeReadings | null, message?: string) {
      latest = readings;
      latestMessage = message;
      if (panel.open) render();
    },
  };
}
