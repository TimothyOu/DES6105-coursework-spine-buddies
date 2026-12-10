import type { HandLandmarkerResult, Landmark, NormalizedLandmark } from 'spine-opera-mediapipe';

export interface HandInput {
  x: number;
  y: number;
  grabbed: boolean;
}

const FINGERS = [5, 9, 13, 17] as const;
const PALM = [0, ...FINGERS];
const OPEN_MS = 100;
const CLOSED_MS = 70;
const MAX_GAP_MS = 250;
const MAX_CLOSING_MS = 900;

type Shape = 'open' | 'closed' | 'uncertain';

interface HandSample {
  x: number;
  y: number;
  side?: string;
  shape: Shape;
}

interface Track {
  sample: HandSample;
  shapeSince: number;
  lastOpen: number | undefined;
}

function distance(from: Landmark, to: Landmark) {
  return Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
}

function classify(points: readonly Landmark[]): Shape {
  const wrist = points[0];
  if (!wrist) return 'uncertain';
  let extended = 0;
  let curled = 0;
  for (const base of FINGERS) {
    const mcp = points[base];
    const pip = points[base + 1];
    const dip = points[base + 2];
    const tip = points[base + 3];
    if (!mcp || !pip || !dip || !tip) continue;
    const length = distance(mcp, pip) + distance(pip, dip) + distance(dip, tip);
    const radial = distance(wrist, mcp);
    if (length < 0.001 || radial < 0.001) continue;
    const straightness = distance(mcp, tip) / length;
    const outward = ((tip.x - mcp.x) * (mcp.x - wrist.x)
      + (tip.y - mcp.y) * (mcp.y - wrist.y)
      + (tip.z - mcp.z) * (mcp.z - wrist.z)) / (length * radial);
    if (straightness >= 0.83 && outward > 0.36) extended++;
    if (straightness < 0.78 || outward < 0.12) curled++;
  }
  if (extended >= 3) return 'open';
  if (curled >= 3) return 'closed';
  return 'uncertain';
}

function hasValidCoords(points: readonly Landmark[] | undefined): points is readonly Landmark[] {
  return points?.length === 21 && points.every(({ x, y, z }) =>
    Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
}

function handSamples(result: HandLandmarkerResult): HandSample[] {
  const samples: HandSample[] = [];
  for (const [index, points] of result.landmarks.entries()) {
    if (!hasValidCoords(points)) continue;
    const world = result.worldLandmarks?.[index];
    const handedness = (result.handedness ?? result.handednesses)?.[index]?.[0];
    const center = PALM.reduce((sum, id) => {
      sum.x += points[id]!.x / PALM.length;
      sum.y += points[id]!.y / PALM.length;
      return sum;
    }, { x: 0, y: 0 });
    if (center.x < 0 || center.x > 1 || center.y < 0 || center.y > 1) continue;
    samples.push({
      x: 1 - center.x,
      y: center.y,
      side: handedness && handedness.score >= 0.67 ? handedness.categoryName : undefined,
      shape: classify(hasValidCoords(world) ? world : points),
    });
  }
  return samples;
}

function matchTrack(sample: HandSample, tracks: readonly Track[]) {
  const nearest = tracks.flatMap((track) => {
    if (track.sample.side && sample.side && track.sample.side !== sample.side) return [];
    const distance = Math.hypot(track.sample.x - sample.x, track.sample.y - sample.y);
    return distance <= 0.23 ? [{ track, distance }] : [];
  }).sort((a, b) => a.distance - b.distance);
  const [first, second] = nearest;
  return first && (!second || second.distance - first.distance > 0.035) ? first.track : undefined;
}

export function createHandInput() {
  let tracks: Track[] = [];
  let previousTime: number | undefined;

  function reset() {
    tracks = [];
    previousTime = undefined;
  }

  function update(result: HandLandmarkerResult, timestamp: number): HandInput[] {
    if (previousTime !== undefined && (timestamp < previousTime || timestamp - previousTime > MAX_GAP_MS)) reset();
    previousTime = timestamp;

    const samples = handSamples(result);
    const matches = samples.map((sample) => matchTrack(sample, tracks));
    const inputs: HandInput[] = [];
    tracks = samples.map((sample, index) => {
      const match = matches[index];
      // An ambiguous association discards the old gesture rather than transferring it to another hand.
      const track = match && matches.indexOf(match) === matches.lastIndexOf(match)
        ? match : { sample, shapeSince: timestamp, lastOpen: undefined };
      if (track.sample.shape !== sample.shape) track.shapeSince = timestamp;

      let grabbed = false;
      if (track.lastOpen !== undefined && timestamp - track.lastOpen > MAX_CLOSING_MS) track.lastOpen = undefined;
      if (sample.shape === 'open' && timestamp - track.shapeSince >= OPEN_MS) {
        track.lastOpen = timestamp;
      } else if (sample.shape === 'closed' && track.lastOpen !== undefined && timestamp - track.shapeSince >= CLOSED_MS) {
        grabbed = true;
        track.lastOpen = undefined;
      }

      track.sample = { ...sample, side: sample.side ?? track.sample.side };
      inputs.push({ x: sample.x, y: sample.y, grabbed });
      return track;
    });
    return inputs;
  }

  return { update, reset };
}

export function drawHands(context: CanvasRenderingContext2D, hands: readonly NormalizedLandmark[][]) {
  const { width, height } = context.canvas;
  context.save();
  context.strokeStyle = '#fff0a3';
  context.fillStyle = '#58e4cb';
  context.lineWidth = 2.5;
  const paths = [[0, 1, 2, 3, 4], [0, ...FINGERS, 0], ...FINGERS.map((base) => [base, base + 1, base + 2, base + 3])];
  for (const points of hands) {
    if (!hasValidCoords(points)) continue;
    for (const path of paths) {
      context.beginPath();
      for (const id of path) {
        const point = points[id]!;
        context.lineTo((1 - point.x) * width, point.y * height);
      }
      context.stroke();
    }
    for (const point of points) {
      context.beginPath();
      context.arc((1 - point.x) * width, point.y * height, 3, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.restore();
}
