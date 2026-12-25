import { describe, expect, it } from 'vitest';
import {
  breakOff,
  columnsFor,
  createDrift,
  type Drift,
  depthOf,
  endLoad,
  MAX_DEPTH,
  PILE,
  pileUp,
  relax,
  STEP,
  scrape,
  stretchDrift,
  THIN,
} from '../../src/lib/snow-drift';

const total = (drift: Drift) => drift.reduce((sum, depth) => sum + depth, 0);
const middle = (drift: Drift) => Math.floor(drift.length / 2);

describe('snow-drift', () => {
  it('はじめから薄く積もり、両端は台の角に合わせて薄くなる', () => {
    const drift = createDrift(600, () => 0.5);
    expect(drift).toHaveLength(columnsFor(600));
    expect(depthOf(drift, middle(drift))).toBeGreaterThan(THIN);
    expect(depthOf(drift, 0)).toBe(0);
    expect(depthOf(drift, drift.length - 1)).toBe(0);
  });

  it('幅のない台でも、数にならない値を作らない', () => {
    for (const width of [0, 3, 20]) {
      const drift = createDrift(width);
      pileUp(drift, 1, 5);
      relax(drift);
      expect([...drift].every(Number.isFinite)).toBe(true);
    }
  });

  it('降り続けても上限をこえず、平らな板にならない', () => {
    const drift = createDrift(600, () => 0.5);
    for (let n = 0; n < 200; n += 1) {
      for (let i = 0; i < drift.length; i += 1) pileUp(drift, i, 1);
      relax(drift);
    }
    const inner = [...drift].slice(20, -20);
    expect(Math.max(...inner)).toBeLessThanOrEqual(MAX_DEPTH);
    expect(Math.max(...inner) - Math.min(...inner)).toBeGreaterThan(1);
  });

  it('削っても薄い雪は残り、削れた量を返す', () => {
    const drift = createDrift(600, () => 0.5);
    const at = middle(drift);
    const before = depthOf(drift, at);
    expect(scrape(drift, at, 100)).toBeCloseTo(before - THIN);
    expect(depthOf(drift, at)).toBeCloseTo(THIN);
    expect(scrape(drift, at, 100)).toBeCloseTo(0);
    expect(scrape(drift, -1, 100)).toBe(0);
  });

  it('薄いところに足した量は、PILE で数えた量とほぼ同じになる', () => {
    const drift: Drift = new Float32Array(151);
    pileUp(drift, 75, 0.2);
    expect((total(drift) * STEP) / (0.2 * PILE)).toBeGreaterThan(0.95);
  });

  it('端の雪は積もるほど重くなり、崩すと軽くなって、崩れた量が返る', () => {
    const drift = createDrift(600, () => 0.5);
    const light = endLoad(drift, false);
    for (let n = 0; n < 60; n += 1) {
      for (let i = 0; i < drift.length; i += 1) pileUp(drift, i, 0.5);
    }
    const heavy = endLoad(drift, false);
    expect(heavy).toBeGreaterThan(light);
    expect(heavy).toBeLessThanOrEqual(1);
    const before = total(drift);
    const other = endLoad(drift, true);
    const pieces = breakOff(drift, false, 24);
    expect(before - total(drift)).toBeCloseTo(pieces.reduce((sum, [, taken]) => sum + taken, 0));
    expect(endLoad(drift, false)).toBeLessThan(heavy / 2);
    expect(endLoad(drift, true)).toBe(other);
  });

  it('ならすと段差がゆるみ、台の内側では雪の量が変わらない', () => {
    const drift: Drift = new Float32Array(41);
    drift[20] = 12;
    relax(drift);
    expect(depthOf(drift, 20)).toBeLessThan(12);
    expect(depthOf(drift, 19)).toBeGreaterThan(0);
    expect(total(drift)).toBeCloseTo(12, 4);
  });

  it('幅が変わっても形を保つ', () => {
    const drift = createDrift(600, () => 0.2);
    const wide = stretchDrift(drift, 1200);
    expect(wide).toHaveLength(columnsFor(1200));
    expect(depthOf(wide, middle(wide))).toBeCloseTo(depthOf(drift, middle(drift)));
    expect(stretchDrift(drift, 600)).toEqual(drift);
  });
});
