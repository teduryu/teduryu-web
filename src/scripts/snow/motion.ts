import { min } from '../../lib/math';

export interface Moving {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** 空気の流れ（vx・vy）に、横は毎秒 kx、縦は毎秒 ky の割合でなじませる */
export function steer(p: Moving, dt: number, vx: number, kx: number, vy: number, ky: number): void {
  p.vx += (vx - p.vx) * min(1, dt * kx);
  p.vy += (vy - p.vy) * min(1, dt * ky);
}

export function advance(p: Moving, dt: number): void {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}
