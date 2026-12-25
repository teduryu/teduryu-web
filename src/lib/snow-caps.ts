/**
 * 文字の上に積もる雪の形を扱う純粋関数（ADR 0012）。行ごとに、左から 1px ずつの並びで持つ。
 * ground は文字の上端の y（文字のないところは Infinity）、room はそこに積もれる厚みの上限。
 */

/** となりとの高さの差がこれをこえたら、別の面とみなす。急な斜面には積もらない */
const STEEP = 1.2;
/** これより狭い面には積もらない（px） */
const NARROW = 2;
/** 1 粒が着いたときに、まわりへ分ける割合 */
const SPREAD = [0.15, 0.45, 0.8, 1, 0.8, 0.45, 0.15];

const at = (row: Float32Array, i: number): number => row[i] ?? 0;

const window = (row: Float32Array, reach: number, pick: (...ys: number[]) => number) =>
  row.map((_, i) => pick(...row.subarray(Math.max(0, i - reach), i + reach + 1)));

/** となり合う文字の狭いすき間を埋め、雪がひと続きに渡るようにする。reach は埋める幅の半分（px） */
export const bridge = (ground: Float32Array, reach: number): Float32Array =>
  window(window(ground, reach, Math.min), reach, Math.max);

/** 文字の上端から、積もれる厚みを決める。面ごとに両端を丸く薄くし、細い線の上は低くする */
export function roomOn(ground: Float32Array, deepest: number): Float32Array {
  const room = new Float32Array(ground.length);
  let start = 0;
  for (let i = 1; i <= ground.length; i += 1) {
    // 文字のないところでは差が Infinity か NaN になり、どちらも面の切れ目になる
    if (i < ground.length && Math.abs(at(ground, i) - at(ground, i - 1)) <= STEEP) continue;
    const width = i - start;
    if (width >= NARROW && Number.isFinite(ground[start])) {
      const peak = deepest * Math.min(1, Math.sqrt(width / (deepest * 4)));
      const shoulder = Math.min(width / 2, deepest * 1.2);
      for (let k = start; k < i; k += 1) {
        const fromEnd = Math.min(1, (Math.min(k - start, i - 1 - k) + 0.5) / shoulder);
        room[k] = peak * Math.sqrt(1 - (1 - fromEnd) ** 2);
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
