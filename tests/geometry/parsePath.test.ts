import { describe, expect, it } from 'vitest';
import { parsePathData } from '../../src/geometry/parsePath';

describe('parsePathData', () => {
  it('extracts anchors and line segments from a simple path', () => {
    const path = parsePathData('M 0 0 L 10 0 L 10 10 Z');
    expect(path.anchors).toHaveLength(4);
    expect(path.segments).toHaveLength(3);
    expect(path.anchors[1].point).toEqual({ x: 10, y: 0 });
  });

  it('extracts cubic handles', () => {
    const path = parsePathData('M 0 0 C 10 0 10 20 20 20');
    expect(path.anchors).toHaveLength(2);
    expect(path.handles).toHaveLength(2);
    expect(path.segments[0].kind).toBe('cubic');
  });

  it('infers smooth cubic handles', () => {
    const path = parsePathData('M 0 0 C 10 0 10 20 20 20 S 30 40 40 20');
    expect(path.handles).toHaveLength(4);
    expect(path.segments[1]).toMatchObject({ kind: 'cubic' });
  });

  it('extracts quadratic handles', () => {
    const path = parsePathData('M 0 0 Q 10 20 20 0 T 40 0');
    expect(path.handles).toHaveLength(4);
    expect(path.segments).toHaveLength(2);
  });
});
