/** 雪の計算で何度も使う関数。Math から名前だけを取り出し、式を短く読めるようにする */
export const { abs, ceil, cos, exp, floor, hypot, max, min, round, sin, sqrt } = Math;

export const TAU = Math.PI * 2;

export const clamp = (value: number, low: number, high: number): number =>
  max(low, min(high, value));

/** 毎秒 rate の速さで目標へ寄せるとき、dt 秒で縮める差の割合 */
export const ease = (dt: number, rate: number): number => 1 - exp(-dt * rate);
