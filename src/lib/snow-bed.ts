/**
 * 積もった雪の形を扱う純粋関数（ADR 0011・0012）。枠の上の辺に積もる雪も、文字の上に積もる雪も、
 * 左から step px ごとの列の並びで同じように持つ。動きと描画は src/scripts/snow/。
 */
import { cos, floor, max, min, round, sin, sqrt, TAU } from './math';

export interface Bed {
  /** 列 1 つが受け持つ幅（px） */
  step: number;
  /** 雪の下地の y。雪の乗らないところは NONE */
  ground: Float32Array;
  /** 積もれる厚みの上限（px）。0 のところには積もらない */
  room: Float32Array;
  /** いまの厚み（px） */
  depth: Float32Array;
  /** はじいても残る、薄い雪の厚み（room に対する割合） */
  keep: number;
}

/** 雪の乗らないところの ground */
export const NONE = Number.POSITIVE_INFINITY;
/** 枠に積もる厚みの上限（px）。一覧の行のすき間（10px）を少しこえるところで止める */
export const MAX_DEPTH = 15;

const FLAT_STEP = 4;
/** 枠の両端で薄くなる区間の長さ（px） */
const SHOULDER = 40;
const MAX_SLOPE = 2;
/** 1 粒が着いたときに、まわりの列へ分ける割合。なだらかにふくらみ、こぶにならない */
const SPREAD = [0.02, 0.06, 0.12, 0.19, 0.22, 0.19, 0.12, 0.06, 0.02];
/** 端の重さを見る範囲（列の数） */
const END = 24;

export const at = (row: Float32Array, i: number): number => row[i] ?? 0;

/** 場所ごとに決まる、ばらばらの値（0..1）。同じ場所ならいつも同じ */
export function scatter(n: number): number {
  const v = sin(n * 127.1 + 311.7) * 43758.5453;
  return v - floor(v);
}

/** 場所ごとに決まる、なめらかなでこぼこ（0..1）。1 ごとに向きが変わる */
export function unevenness(n: number): number {
  const i = floor(n);
  const part = n - i;
  const ease = part * part * (3 - 2 * part);
  return scatter(i) * (1 - ease) + scatter(i + 1) * ease;
}

/** 枠の上の、平らな台。両端は角丸に合わせて丸く薄くし、上限も波打たせて平らな板に見せない */
export function flatBed(width: number, random: () => number = Math.random): Bed {
  const count = max(4, floor(width / FLAT_STEP) + 1);
  const room = Float32Array.from({ length: count }, (_, i) => {
    const fromEnd = min(1, (min(i, count - 1 - i) * FLAT_STEP) / SHOULDER);
    const wave = 0.8 + 0.13 * sin(i * 0.11) + 0.07 * cos(i * 0.27 + 1);
    return MAX_DEPTH * sqrt(1 - (1 - fromEnd) ** 2) * wave;
  });
  const [a, b] = [random() * TAU, random() * TAU];
  const depth = room.map((most, i) => {
    const u = i / (count - 1);
    return most * (0.48 + 0.15 * sin(u * 7.2 + a) + 0.08 * cos(u * 16 + b));
  });
  return { step: FLAT_STEP, ground: new Float32Array(count), room, depth, keep: 0.11 };
}

/** 台の幅が変わったとき、雪の形を保ったまま引き伸ばす */
export function stretch({ depth }: Bed, width: number): Bed {
  const bed = flatBed(width);
  const ratio = (depth.length - 1) / (bed.depth.length - 1);
  bed.depth = bed.depth.map((_, i) => at(depth, round(i * ratio)));
  return bed;
}

/** 雪を volume（px²）だけ足す。上限に近いほど増え方がゆるみ、積もれないところには足さない */
export function pile({ step, room, depth }: Bed, center: number, volume: number): void {
  SPREAD.forEach((share, k) => {
    const i = center + k - 4;
    const most = at(room, i);
    if (most <= 0) return;
    const now = at(depth, i);
    depth[i] = min(most, now + ((volume * share) / step) * (1 - now / most));
  });
}

/** 雪を amount（px）だけ削る。薄い雪は残す。返すのは削れた量（px²） */
export function scrape({ step, room, depth, keep }: Bed, i: number, amount: number): number {
  const taken = min(amount, at(depth, i) - at(room, i) * keep);
  if (!(taken > 0)) return 0;
  depth[i] = at(depth, i) - taken;
  return taken * step;
}

/** 急な段差を、となりへ少しずつ崩してならす */
export function relax({ depth }: Bed): void {
  const last = depth.length - 1;
  for (let i = 1; i < last * 2; i += 1) {
    const from = i % last;
    if (from === 0) continue;
    for (const next of [from - 1, from + 1]) {
      const flow = max(0, at(depth, from) - at(depth, next) - MAX_SLOPE) * 0.26;
      depth[from] = at(depth, from) - flow;
      depth[next] = at(depth, next) + flow;
    }
  }
  depth[0] = at(depth, 0) * 0.6;
  depth[last] = at(depth, last) * 0.6;
}

/** 端からの順番を、左からの列の番号にする */
const fromEnd = ({ depth }: Bed, left: boolean, k: number) => (left ? k : depth.length - 1 - k);

/** 端の雪の重さ。上限まで積もったときを 1 とする */
export function endLoad(bed: Bed, left: boolean): number {
  let depth = 0;
  let room = 0;
  for (let k = 0; k < END; k += 1) {
    const i = fromEnd(bed, left, k);
    depth += at(bed.depth, i);
    room += at(bed.room, i);
  }
  return depth / room;
}

/** 端から count 列の雪を崩す。奥ほど斜めに残る。返すのは、列ごとの [番号, 崩れた量（px²）] */
export function breakOff(bed: Bed, left: boolean, count: number): [number, number][] {
  return Array.from({ length: count }, (_, k) => {
    const i = fromEnd(bed, left, k);
    return [i, scrape(bed, i, at(bed.depth, i) * min(1, ((count - k) / count) * 2.5))];
  });
}
