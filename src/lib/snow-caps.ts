/**
 * 文字の形から、雪の積もる下地（ground）と厚みの上限（room）を決める純粋関数（ADR 0012）。
 * どちらも行ごとに、左から 1px ずつの並びで持つ。
 */
import { abs, clamp, max, min, round, sqrt } from './math';
import { at, NONE } from './snow-bed';

/** 1px でこれより下がり続けるところは急な斜面とみなし、積もらせない */
const STEEP = 1.2;
/** これより狭い面には積もらない（px） */
const NARROW = 2;
const edge = (row: Float32Array, i: number): number => row[i] ?? NONE;

/**
 * となり合う文字の狭いすき間に、雪をひと続きに渡す。両側の高さが level より違うところは、
 * 片側だけに支えられて宙に浮いて見えるので渡さない。reach は渡す幅（px）
 */
export function bridge(ground: Float32Array, reach: number, level: number): Float32Array {
  return ground.map((own, i) => {
    let top = own;
    for (let back = 0; back <= reach; back += 1) {
      const left = min(...ground.subarray(max(0, i - back), i + 1));
      const right = min(...ground.subarray(i, i + reach - back + 1));
      if (abs(left - right) <= level) top = min(top, max(left, right));
    }
    return top;
  });
}

/** 縦の線の先のような小さな段をならした、雪の下地の高さ */
function smooth(ground: Float32Array, i: number, start: number, end: number, reach: number) {
  let sum = 0;
  let weights = 0;
  for (let k = max(start, i - reach); k < min(end, i + reach + 1); k += 1) {
    const weight = reach + 1 - abs(k - i);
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
  const splits = (i: number) => !(abs(edge(ground, i) - edge(ground, i - 1)) <= deepest * 0.8);
  const steep = (i: number) => {
    const before = edge(ground, i) - edge(ground, i - 1);
    const after = edge(ground, i + 1) - edge(ground, i);
    return min(before, after) > STEEP || max(before, after) < -STEEP;
  };
  let start = 0;
  for (let i = 1; i <= ground.length; i += 1) {
    if (i < ground.length && !splits(i) && !steep(i) && !steep(i - 1)) continue;
    const width = i - start;
    if (width >= NARROW && Number.isFinite(ground[start])) {
      const peak = deepest * min(1, sqrt(width / (deepest * 4)));
      const shoulder = min(width / 2, deepest * 1.2);
      const reach = round(deepest);
      for (let k = start; k < i; k += 1) {
        const fromEnd = min(1, (min(k - start, i - 1 - k) + 0.5) / shoulder);
        const most = peak * sqrt(1 - (1 - fromEnd) ** 2);
        const level = at(ground, k) - smooth(ground, k, start, i, reach);
        room[k] = clamp(most + level, most * 0.4, most * 1.4);
      }
    }
    start = i;
  }
  return room;
}
