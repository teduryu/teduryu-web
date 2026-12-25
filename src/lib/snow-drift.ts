/**
 * 積もった雪の形を扱う純粋関数（ADR 0011）。形は、左から STEP px ごとの厚みの並びで持つ。
 * 動きと描画は src/scripts/snow/。
 */
export type Drift = Float32Array;

/** 厚み 1 つが受け持つ幅（px） */
export const STEP = 4;
/** 積もる厚みの上限（px）。一覧の行のすき間（10px）を少しこえるところで止める */
export const MAX_DEPTH = 15;
/** はじいたり玉にしたりしても残る、薄い雪の厚み（px） */
export const THIN = 1.4;

const FIRST_DEPTH = 8;
/** 両端で薄くなる区間の長さ（px） */
const SHOULDER = 40;
const MAX_SLOPE = 2;
/** 1 粒が着いたときに、まわりへ分ける割合。なだらかにふくらみ、こぶにならない */
const SPREAD = [0.08, 0.2, 0.42, 0.68, 0.85, 0.68, 0.42, 0.2, 0.08];

/** 1 の厚みを pileUp したときに増える雪の量（px²） */
export const PILE = STEP * SPREAD.reduce((sum, share) => sum + share, 0);
/** 端の重さを見る範囲（列の数） */
const END = 24;

/** その列の厚み。並びの外は 0 */
export const depthOf = (drift: Drift, i: number): number => drift[i] ?? 0;

/** 場所ごとに決まる、ばらばらの値（0..1）。同じ場所ならいつも同じ */
export function scatter(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** 場所ごとに決まる、なめらかなでこぼこ（0..1）。1 ごとに向きが変わる */
export function unevenness(n: number): number {
  const i = Math.floor(n);
  const part = n - i;
  const ease = part * part * (3 - 2 * part);
  return scatter(i) * (1 - ease) + scatter(i + 1) * ease;
}

/** 台の幅に並ぶ列の数 */
export const columnsFor = (width: number): number => Math.max(4, Math.floor(width / STEP) + 1);

/** 台の角が丸いので、両端へ向けて丸く薄くする割合（0..1） */
function taper(i: number, count: number): number {
  const fromEnd = Math.min(1, (Math.min(i, count - 1 - i) * STEP) / SHOULDER);
  return Math.sqrt(1 - (1 - fromEnd) ** 2);
}

/** その列に積もる厚みの上限。ゆるく波打たせて、積もりきっても平らな板に見せない */
function capOf(i: number, count: number): number {
  const wave = 0.8 + 0.13 * Math.sin(i * 0.11) + 0.07 * Math.cos(i * 0.27 + 1);
  return MAX_DEPTH * taper(i, count) * wave;
}

/** はじめに積もっている雪。ゆるく波打つ形を作る */
export function createDrift(width: number, random: () => number = Math.random): Drift {
  const count = columnsFor(width);
  const a = random() * Math.PI * 2;
  const b = random() * Math.PI * 2;
  return Float32Array.from({ length: count }, (_, i) => {
    const u = i / (count - 1);
    const wave = 0.72 + 0.22 * Math.sin(u * 7.2 + a) + 0.12 * Math.cos(u * 16 + b);
    return FIRST_DEPTH * taper(i, count) * wave;
  });
}

/** 台の幅が変わったとき、形を保ったまま引き伸ばす */
export function stretchDrift(drift: Drift, width: number): Drift {
  const count = columnsFor(width);
  const ratio = (drift.length - 1) / (count - 1);
  return Float32Array.from({ length: count }, (_, i) => depthOf(drift, Math.round(i * ratio)));
}

/** 雪を足す。厚いほど増え方がゆるみ、上限で平らに切れない */
export function pileUp(drift: Drift, at: number, amount: number): void {
  const half = (SPREAD.length - 1) / 2;
  SPREAD.forEach((share, k) => {
    const i = at + k - half;
    if (i <= 0 || i >= drift.length - 1) return;
    const cap = capOf(i, drift.length);
    const now = depthOf(drift, i);
    if (now >= cap) return;
    drift[i] = Math.min(cap, now + amount * share * (1 - now / cap));
  });
}

/** 雪を削る。薄い雪は残す。返すのは削れた量 */
export function scrape(drift: Drift, at: number, amount: number): number {
  const taken = Math.min(amount, depthOf(drift, at) - THIN);
  if (taken <= 0) return 0;
  drift[at] = depthOf(drift, at) - taken;
  return taken;
}

/** 端からの順番を、左からの列の番号にする */
const fromEnd = (drift: Drift, left: boolean, k: number) => (left ? k : drift.length - 1 - k);

/** 端の雪の重さ。上限まで積もったときを 1 とする */
export function endLoad(drift: Drift, left: boolean): number {
  let depth = 0;
  let cap = 0;
  for (let k = 2; k < Math.min(END, drift.length); k += 1) {
    const i = fromEnd(drift, left, k);
    depth += depthOf(drift, i);
    cap += capOf(i, drift.length);
  }
  return cap > 0 ? depth / cap : 0;
}

/** 端から count 列の雪を崩す。奥ほど斜めに残る。返すのは、列ごとの [番号, 崩れた厚み] */
export function breakOff(drift: Drift, left: boolean, count: number): [number, number][] {
  return Array.from({ length: Math.min(count, drift.length) }, (_, k) => {
    const i = fromEnd(drift, left, k);
    return [i, scrape(drift, i, depthOf(drift, i) * Math.min(1, ((count - k) / count) * 2.5))];
  });
}

/** 急な段差を、となりへ少しずつ崩してならす */
export function relax(drift: Drift): void {
  const last = drift.length - 1;
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 1; i < last; i += 1) {
      for (const next of [i - 1, i + 1]) {
        const flow = (depthOf(drift, i) - depthOf(drift, next) - MAX_SLOPE) * 0.26;
        if (flow <= 0) continue;
        drift[i] = depthOf(drift, i) - flow;
        drift[next] = depthOf(drift, next) + flow;
      }
    }
  }
  drift[0] = depthOf(drift, 0) * 0.6;
  drift[last] = depthOf(drift, last) * 0.6;
}
