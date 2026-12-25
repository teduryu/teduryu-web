/**
 * 文字の上に積もる雪の形を扱う純粋関数（ADR 0012）。行ごとに、左から 1px ずつの並びで持つ。
 * ground は文字の上端の y（文字のないところは Infinity）、room はそこに積もれる厚みの上限。
 */

/** 1px でこれより下がり続けるところは急な斜面とみなし、積もらせない */
const STEEP = 1.2;
/** これより狭い面には積もらない（px） */
const NARROW = 2;
/** 1 粒が着いたときに、まわりへ分ける割合 */
const SPREAD = [0.1, 0.25, 0.5, 0.75, 0.95, 1, 0.95, 0.75, 0.5, 0.25, 0.1];

/** 文字のないところの ground */
export const NONE = Number.POSITIVE_INFINITY;

const at = (row: Float32Array, i: number): number => row[i] ?? 0;
const edge = (row: Float32Array, i: number): number => row[i] ?? NONE;

/**
 * となり合う文字の狭いすき間に、雪をひと続きに渡す。両側の高さが level より違うところは、
 * 片側だけに支えられて宙に浮いて見えるので渡さない。reach は渡す幅（px）
 */
export function bridge(ground: Float32Array, reach: number, level: number): Float32Array {
  return ground.map((own, i) => {
    let top = own;
    for (let back = 0; back <= reach; back += 1) {
      const left = Math.min(...ground.subarray(Math.max(0, i - back), i + 1));
      const right = Math.min(...ground.subarray(i, i + reach - back + 1));
      if (Math.abs(left - right) <= level) top = Math.min(top, Math.max(left, right));
    }
    return top;
  });
}

/** 縦の線の先のような小さな段をならした、雪の下地の高さ */
function smooth(ground: Float32Array, i: number, start: number, end: number, reach: number) {
  let sum = 0;
  let weights = 0;
  for (let k = Math.max(start, i - reach); k < Math.min(end, i + reach + 1); k += 1) {
    const weight = reach + 1 - Math.abs(k - i);
    sum += at(ground, k) * weight;
    weights += weight;
  }
  return sum / weights;
}

/**
 * 文字の上端から、積もれる厚みを決める。
 * 小さな段はまたいで積もり、大きな段・急な斜面・すき間で切れる。両端は丸く、細い線の上は低い
 */
export function roomOn(ground: Float32Array, deepest: number): Float32Array {
  const room = new Float32Array(ground.length);
  /** i とその左の間で、雪が切れるか。差が Infinity や NaN になるすき間でも切れる */
  const splits = (i: number) => !(Math.abs(edge(ground, i) - edge(ground, i - 1)) <= deepest * 0.8);
  const steep = (i: number) => {
    const before = edge(ground, i) - edge(ground, i - 1);
    const after = edge(ground, i + 1) - edge(ground, i);
    return Math.min(before, after) > STEEP || Math.max(before, after) < -STEEP;
  };
  let start = 0;
  for (let i = 1; i <= ground.length; i += 1) {
    if (i < ground.length && !splits(i) && !steep(i) && !steep(i - 1)) continue;
    const width = i - start;
    if (width >= NARROW && Number.isFinite(ground[start])) {
      const peak = deepest * Math.min(1, Math.sqrt(width / (deepest * 4)));
      const shoulder = Math.min(width / 2, deepest * 1.2);
      const reach = Math.round(deepest);
      for (let k = start; k < i; k += 1) {
        const fromEnd = Math.min(1, (Math.min(k - start, i - 1 - k) + 0.5) / shoulder);
        const most = peak * Math.sqrt(1 - (1 - fromEnd) ** 2);
        const level = at(ground, k) - smooth(ground, k, start, i, reach);
        room[k] = Math.max(most * 0.4, Math.min(most * 1.4, most + level));
      }
    }
    start = i;
  }
  return room;
}

/** 雪を足す。上限に近いほど増え方がゆるみ、積もれないところには足さない */
export function addSnow(
  depth: Float32Array,
  room: Float32Array,
  center: number,
  amount: number,
): void {
  const half = (SPREAD.length - 1) / 2;
  SPREAD.forEach((share, k) => {
    const i = center + k - half;
    const most = at(room, i);
    if (most <= 0) return;
    const now = at(depth, i);
    depth[i] = Math.min(most, now + amount * share * (1 - now / most));
  });
}
