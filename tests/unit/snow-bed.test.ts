import { describe, expect, it } from 'vitest';
import {
  at,
  type Bed,
  breakOff,
  endLoad,
  flatBed,
  MAX_DEPTH,
  pile,
  relax,
  scrape,
  stretch,
} from '../../src/lib/snow-bed';

const half = () => 0.5;
const volume = ({ depth, step }: Bed) => depth.reduce((sum, snow) => sum + snow, 0) * step;
const middle = ({ depth }: Bed) => Math.floor(depth.length / 2);
const empty = (bed: Bed): Bed => ({ ...bed, depth: bed.depth.map(() => 0) });

describe('snow-bed', () => {
  it('はじめから薄く積もり、両端は枠の角に合わせて薄くなる', () => {
    const bed = flatBed(600, half);
    expect(at(bed.depth, middle(bed))).toBeGreaterThan(3);
    expect(at(bed.depth, 0)).toBe(0);
    expect(at(bed.depth, bed.depth.length - 1)).toBe(0);
  });

  it('幅のない台でも、数にならない値を作らない', () => {
    for (const width of [-16, 0, 3, 20]) {
      const bed = flatBed(width);
      pile(bed, 1, 60);
      relax(bed);
      breakOff(bed, true, 24);
      expect([...bed.depth].every(Number.isFinite)).toBe(true);
    }
  });

  it('降り続けても上限をこえず、平らな板にならない', () => {
    const bed = flatBed(600, half);
    for (let n = 0; n < 200; n += 1) {
      for (let i = 0; i < bed.depth.length; i += 1) pile(bed, i, 12);
      relax(bed);
    }
    const inner = [...bed.depth].slice(20, -20);
    expect(Math.max(...inner)).toBeLessThanOrEqual(MAX_DEPTH);
    expect(Math.max(...inner) - Math.min(...inner)).toBeGreaterThan(1);
  });

  it('薄いところに足した量は、ほぼそのまま増える', () => {
    const bed = empty(flatBed(600, half));
    pile(bed, middle(bed), 3);
    expect(volume(bed) / 3).toBeGreaterThan(0.95);
    expect(volume(bed) / 3).toBeLessThan(1.001);
  });

  it('削っても薄い雪は残り、削れた量を返す', () => {
    const bed = flatBed(600, half);
    const i = middle(bed);
    const before = volume(bed);
    const taken = scrape(bed, i, 100);
    expect(before - volume(bed)).toBeCloseTo(taken, 3);
    expect(at(bed.depth, i)).toBeCloseTo(at(bed.room, i) * bed.keep);
    expect(scrape(bed, i, 100)).toBeCloseTo(0);
    expect(scrape(bed, -1, 100)).toBe(0);
  });

  it('端の雪は積もるほど重くなり、崩すと軽くなって、崩れた量が返る', () => {
    const bed = flatBed(600, half);
    const light = endLoad(bed, false);
    for (let n = 0; n < 60; n += 1) {
      for (let i = 0; i < bed.depth.length; i += 1) pile(bed, i, 7);
    }
    const heavy = endLoad(bed, false);
    expect(heavy).toBeGreaterThan(light);
    expect(heavy).toBeLessThanOrEqual(1);
    const before = volume(bed);
    const other = endLoad(bed, true);
    const pieces = breakOff(bed, false, 24);
    expect(before - volume(bed)).toBeCloseTo(
      pieces.reduce((sum, [, taken]) => sum + taken, 0),
      2,
    );
    expect(endLoad(bed, false)).toBeLessThan(heavy / 2);
    expect(endLoad(bed, true)).toBe(other);
  });

  it('ならすと段差がゆるみ、台の内側では雪の量が変わらない', () => {
    const bed = empty(flatBed(160));
    bed.depth[20] = 12;
    relax(bed);
    expect(at(bed.depth, 20)).toBeLessThan(12);
    expect(at(bed.depth, 19)).toBeGreaterThan(0);
    expect(volume(bed)).toBeCloseTo(48, 3);
  });

  it('幅が変わっても形を保つ', () => {
    const bed = flatBed(600, () => 0.2);
    const wide = stretch(bed, 1200);
    expect(wide.depth).toHaveLength(flatBed(1200).depth.length);
    expect(at(wide.depth, middle(wide))).toBeCloseTo(at(bed.depth, middle(bed)));
    expect(stretch(bed, 600).depth).toEqual(bed.depth);
  });
});
