/**
 * 積もりすぎた端の雪が、重さに耐えきれずに崩れて落ちる（ADR 0011）。崩れた分は粉になって、
 * 下の台に積もるか、画面の外へ落ちる。
 */
import { round } from '../../lib/math';
import { breakOff, endLoad } from '../../lib/snow-bed';
import { type Bed, type Beds, rectOf, startOf, wake } from './beds';
import type { Puffs } from './dust';
import { rand } from './random';

const LIMIT = 0.6; // 端の厚みが上限のこの割合をこえると、崩れることがある
const RATE = 0.35; // こえた分に応じて、1 秒に崩れる見込み
const REST = 25; // 一度崩れたら、次に崩れるまでの秒数。続けて落ちるとわざとらしい
const LUMP = 26; // 一緒に落ちるかたまりの量（px²）

export function createSlides(beds: Beds, puffs: Puffs) {
  let restUntil = 0;

  function slide(bed: Bed, left: boolean): void {
    let loose = 0;
    for (const [i, taken] of breakOff(bed, left, round(rand(14, 34)))) {
      loose += taken;
      while (loose > 0) {
        const lump = LUMP * rand(0.2, 1.6);
        if (loose < lump) break;
        loose -= lump;
        const y = rectOf(bed).top - rand(0, 8);
        const size = 0.8 + (lump / LUMP) * 1.1;
        // 雪の面ごと滑り落ちるので、はね上がらずに外と下へ動きだす
        puffs.add(startOf(bed) + i * bed.step, y, left ? -14 : 14, rand(56, 110), lump, size, bed);
      }
    }
    wake(bed);
  }

  return {
    step(dt: number, t: number): void {
      if (t < restUntil) return;
      for (const bed of beds.flats()) {
        if (rectOf(bed).top < 0) continue;
        for (const left of [true, false]) {
          const over = endLoad(bed, left) - LIMIT;
          if (Math.random() >= over * RATE * dt) continue;
          slide(bed, left);
          restUntil = t + REST;
          return;
        }
      }
    },
  };
}
