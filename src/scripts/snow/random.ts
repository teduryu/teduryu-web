import { floor, TAU } from '../../lib/math';

export const rand = (low: number, high: number): number => low + Math.random() * (high - low);

export const randomAngle = (): number => rand(0, TAU);

/** 雪片の形の番号 */
export const randomLook = (): number => floor(rand(0, 1000));

/** make を count 回呼んで、並べて返す */
export const several = <T>(count: number, make: (i: number) => T): T[] =>
  Array.from({ length: count }, (_, i) => make(i));
