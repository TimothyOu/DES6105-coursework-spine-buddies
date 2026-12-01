import { isVisible, POSE_CONNECTIONS, type PoseFrame, type SpineNodes } from './pose';

const SPINE_LABELS = {
  cervical: '颈椎',
  thoracic: '胸椎',
  lumbar: '腰椎',
  sacrum: '骶骨',
} satisfies Record<keyof SpineNodes, string>;
const SPINE_SEGMENTS = Object.keys(SPINE_LABELS) as (keyof SpineNodes)[];

export function drawPose(
  canvas: HTMLCanvasElement,
  pose: PoseFrame | null,
  width: number,
  height: number,
  mirrored: boolean,
) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  if (!pose) return;

  const scale = Math.min(width, height) / 640;
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.5 * scale;
  ctx.strokeStyle = '#d7ff82';
  ctx.beginPath();

  for (const { start, end } of POSE_CONNECTIONS) {
    const from = pose.landmarks[start];
    const to = pose.landmarks[end];
    if (!isVisible(from) || !isVisible(to)) continue;
    ctx.moveTo(from.x * width, from.y * height);
    ctx.lineTo(to.x * width, to.y * height);
  }

  ctx.stroke();
  ctx.lineWidth = 1.5 * scale;
  ctx.strokeStyle = '#211934';
  ctx.fillStyle = '#e1ff9e';

  for (const point of pose.landmarks.filter(isVisible)) {
    ctx.beginPath();
    ctx.arc(point.x * width, point.y * height, 3.6 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.lineJoin = 'round';
  ctx.beginPath();
  let connected = false;
  for (const segment of SPINE_SEGMENTS) {
    const point = pose.spine[segment];
    if (point) {
      const x = point.x * width;
      const y = point.y * height;
      if (connected) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    connected = point !== null;
  }
  ctx.lineWidth = 6 * scale;
  ctx.strokeStyle = '#211934';
  ctx.stroke();
  ctx.lineWidth = 4 * scale;
  ctx.strokeStyle = '#d0b4ff';
  ctx.stroke();

  ctx.font = `600 ${24 * scale}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#211934';
  ctx.fillStyle = '#efe1ff';
  for (const segment of SPINE_SEGMENTS) {
    const point = pose.spine[segment];
    if (!point) continue;

    const x = point.x * width;
    const y = point.y * height;
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.arc(x, y, 6 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const label = SPINE_LABELS[segment];
    const labelWidth = ctx.measureText(label).width;
    const screenX = mirrored ? width - x : x;
    const gap = 12 * scale;
    const offset = screenX + gap + labelWidth <= width ? gap : -gap - labelWidth;
    ctx.save();
    ctx.translate(x, y);
    if (mirrored) ctx.scale(-1, 1);
    ctx.lineWidth = 3 * scale;
    ctx.strokeText(label, offset, 0);
    ctx.fillText(label, offset, 0);
    ctx.restore();
  }
}
