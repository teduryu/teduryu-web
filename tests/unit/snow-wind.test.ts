import { describe, expect, it } from 'vitest';
import { windAt } from '../../src/lib/snow-wind';

const speeds = Array.from({ length: 6000 }, (_, i) => windAt(i * 0.1, 0));

describe('snow-wind', () => {
  it('強弱があり、強くても吹雪にはならない', () => {
    expect(Math.min(...speeds)).toBeLessThan(-45);
    expect(Math.min(...speeds)).toBeGreaterThan(-90);
    expect(Math.max(...speeds)).toBeGreaterThan(0);
    expect(Math.max(...speeds)).toBeLessThan(15);
  });

  it('急に向きや強さが変わらない', () => {
    const jumps = speeds.slice(1).map((v, i) => Math.abs(v - (speeds[i] ?? v)));
    expect(Math.max(...jumps)).toBeLessThan(2.5);
  });

  it('同じ風が、少し遅れて左の端にも届く', () => {
    expect(windAt(10, 1000)).toBeCloseTo(windAt(11.2, 0));
  });
});
