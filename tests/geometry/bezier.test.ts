import { describe, expect, it } from 'vitest';
import { cubicExtremaT, quadraticExtremaT, segmentExtrema } from '../../src/geometry/bezier';

describe('bezier utilities', () => {
  it('finds quadratic extrema', () => {
    expect(quadraticExtremaT(0, 10, 0)).toEqual([0.5]);
  });

  it('finds cubic extrema inside the curve', () => {
    const values = cubicExtremaT(0, 10, -10, 0);
    expect(values.length).toBeGreaterThan(0);
    expect(values.every((value) => value > 0 && value < 1)).toBe(true);
  });

  it('returns extrema points for cubic segments', () => {
    const points = segmentExtrema({
      kind: 'cubic',
      from: { x: 0, y: 0 },
      cp1: { x: 10, y: 20 },
      cp2: { x: 20, y: -20 },
      to: { x: 30, y: 0 },
      pathIndex: 0,
      commandIndex: 0
    });
    expect(points.length).toBeGreaterThan(0);
  });
});
