/**
 * 雪を流す風（ADR 0011）。降る雪も舞う粉も同じ風に従わせ、向きがばらばらに見えないようにする。
 * 時刻 t（秒）と画面の x（px）から、横向きの速さ（px/秒。負は左向き）を決める純粋関数。
 */
import { max, sin } from './math';

/** 風が変わるのは風上の右からで、左の端へは少し遅れて届く（1px あたりの秒数） */
const DELAY = 0.0012;
const GUST = 50; // 突風で増える速さの上限

export function windAt(t: number, x: number): number {
  const at = t + x * DELAY;
  const breeze = 14 * sin(at * 0.26) + 6 * sin(at * 0.71 + 1.3) - 12;
  // 周期の違う波が重なったときだけ、強く吹く
  const swell = max(0, sin(at * 0.19 + 0.6) * sin(at * 0.083 + 2.1));
  return breeze - GUST * swell ** 2;
}
