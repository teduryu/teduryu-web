import { describe, expect, it } from 'vitest';
import { NONE, pile } from '../../src/lib/snow-bed';
import { bridge, roomOn } from '../../src/lib/snow-caps';

const flat = (width: number, y = 10) => Array.from({ length: width }, () => y);

describe('snow-caps', () => {
  it('文字のないところと急な斜面には積もらない', () => {
    const slope = Array.from({ length: 10 }, (_, i) => 10 + i * 2.5);
    const room = [...roomOn(Float32Array.from([NONE, NONE, ...slope, NONE]), 4)];
    expect(room.every((most) => most === 0)).toBe(true);
  });

  it('平らな面は真ん中が厚く、両端は薄い', () => {
    const room = roomOn(Float32Array.from([NONE, ...flat(21), NONE]), 4);
    expect(room[11]).toBeCloseTo(4);
    expect(room[1]).toBeLessThan(2);
    expect(room[21]).toBeCloseTo(room[1] ?? 0);
  });

  it('文字の間の狭いすき間は渡り、それより広いすき間は真ん中まで空けておく', () => {
    const row = Float32Array.from([
      ...flat(8),
      NONE,
      NONE,
      ...flat(8),
      ...flat(9, NONE),
      ...flat(8),
    ]);
    const bridged = [...bridge(row, 3, 2)];
    expect(bridged.slice(0, 18).every((y) => y === 10)).toBe(true);
    expect(bridged.slice(18, 22).every((y) => y === NONE)).toBe(true);
  });

  it('高さの違う字の間には渡さず、宙に浮かせない', () => {
    const row = Float32Array.from([...flat(8, 4), NONE, NONE, ...flat(8, 12)]);
    expect([...bridge(row, 3, 2)]).toEqual([...row]);
  });

  it('縦の線の先のような小さな段は、またいで積もる', () => {
    const row = Float32Array.from([...flat(10, 12), ...flat(3, 9), ...flat(10, 12)]);
    const room = roomOn(row, 5);
    const top = (i: number) => (row[i] ?? 0) - (room[i] ?? 0);
    expect(Math.min(...room)).toBeGreaterThan(0);
    expect(Math.abs(top(8) - top(11))).toBeLessThan(2.5);
  });

  it('細い線の上は、広い面より低い', () => {
    const thin = Math.max(...roomOn(Float32Array.from([NONE, ...flat(3), NONE]), 4));
    expect(thin).toBeGreaterThan(0);
    expect(thin).toBeLessThan(3);
  });

  it('段のちがう面は分けて、段の角を薄くする', () => {
    const room = roomOn(Float32Array.from([...flat(12, 4), ...flat(12, 14)]), 4);
    expect(room[11]).toBeLessThan(room[6] ?? 0);
    expect(room[12]).toBeLessThan(room[18] ?? 0);
  });

  it('降り続けても上限をこえず、文字のないところに広がらない', () => {
    const ground = Float32Array.from([NONE, NONE, ...flat(9), NONE, NONE]);
    const room = roomOn(ground, 4);
    const depth = new Float32Array(room.length);
    for (let n = 0; n < 300; n += 1) {
      pile({ step: 1, ground, room, depth, keep: 0.3 }, n % room.length, 5);
    }
    depth.forEach((snow, i) => {
      expect(snow).toBeLessThanOrEqual(room[i] ?? 0);
    });
    expect(depth[1]).toBe(0);
    expect(depth[6]).toBeGreaterThan(2);
  });
});
