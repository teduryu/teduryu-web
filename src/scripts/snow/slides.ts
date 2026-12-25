/**
 * 積もりすぎた端の雪が、重さに耐えきれずに崩れて落ちる（ADR 0011）。崩れた分は粉になって、
 * 下の台に積もるか、画面の外へ落ちる。
 */
import { breakOff, endLoad, STEP } from '../../lib/snow-drift';
import type { Puffs } from './dust';
import { type Ledge, type Ledges, startOf, wake } from './ledges';
import { rand } from './random';

const LIMIT = 0.6; // 端の厚みが上限のこの割合をこえると、崩れることがある
const RATE = 0.35; // こえた分に応じて、1 秒に崩れる見込み
const REST = 25; // 一度崩れたら、次に崩れるまでの秒数。続けて落ちるとわざとらしい
const LUMP = 26; // 一緒に落ちるかたまりの量（px²）

export function createSlides(ledges: Ledges, puffs: Puffs) {
  let restUntil = 0;

  function slide(ledge: Ledge, left: boolean): void {
    let loose = 0;
    for (const [i, taken] of breakOff(ledge.drift, left, Math.round(rand(14, 34)))) {
      loose += taken * STEP;
      while (loose > 0) {
        const lump = LUMP * rand(0.2, 1.6);
        if (loose < lump) break;
        loose -= lump;
        const y = ledge.rect.top - rand(0, taken);
        const size = 0.8 + (lump / LUMP) * 1.1;
        // 雪の面ごと滑り落ちるので、はね上がらずに外と下へ動きだす
        puffs.add(startOf(ledge) + i * STEP, y, left ? -14 : 14, rand(56, 110), lump, size, ledge);
      }
    }
    wake(ledge, true);
  }

  return {
    step(dt: number, t: number): void {
      if (t < restUntil) return;
      for (const ledge of ledges.visible()) {
        for (const left of [true, false]) {
          const over = endLoad(ledge.drift, left) - LIMIT;
          if (Math.random() >= over * RATE * dt) continue;
          slide(ledge, left);
          restUntil = t + REST;
          return;
        }
      }
    },
  };
}
