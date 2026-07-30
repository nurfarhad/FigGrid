import { describe, expect, it } from 'vitest';
import { clusterValues } from '../../src/geometry/clustering';

describe('clusterValues', () => {
  it('merges values within threshold', () => {
    const clusters = clusterValues(
      [
        { value: 10, weight: 1, source: 'a' },
        { value: 12, weight: 1, source: 'b' },
        { value: 30, weight: 1, source: 'c' }
      ],
      3
    );
    expect(clusters).toHaveLength(2);
    expect(clusters[0].count).toBe(2);
  });
});
