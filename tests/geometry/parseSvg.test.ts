import { describe, expect, it } from 'vitest';
import { parseSvg } from '../../src/geometry/parseSvg';

describe('parseSvg', () => {
  it('parses basic path and normalizes to target bounds', () => {
    const svg = '<svg viewBox="0 0 10 10"><path d="M 0 0 L 10 10"/></svg>';
    const geometry = parseSvg(svg, { x: 100, y: 200, width: 20, height: 40 });
    expect(geometry.stats.pathCount).toBe(1);
    expect(geometry.anchors[0].point).toEqual({ x: 100, y: 200 });
    expect(geometry.anchors[1].point).toEqual({ x: 120, y: 240 });
  });

  it('converts rectangles into anchors and outline segments', () => {
    const svg = '<svg viewBox="0 0 20 20"><rect x="5" y="5" width="10" height="8"/></svg>';
    const geometry = parseSvg(svg, { x: 0, y: 0, width: 20, height: 20 });
    expect(geometry.anchors).toHaveLength(4);
    expect(geometry.outlineSegments).toHaveLength(4);
  });

  it('preserves rounded rectangles as curved outline segments', () => {
    const svg = '<svg viewBox="0 0 20 20"><rect x="2" y="2" width="16" height="12" rx="3" ry="3"/></svg>';
    const geometry = parseSvg(svg, { x: 0, y: 0, width: 20, height: 20 });
    expect(geometry.outlineSegments).toHaveLength(8);
    expect(geometry.outlineSegments.filter((segment) => segment.kind === 'cubic')).toHaveLength(4);
  });

  it('aligns circle path anchors when viewBox is padded for stroke render bounds', () => {
    const k = 50 * 0.5522847498307936;
    const d = [
      'M 50 0',
      `C ${50 + k} 0 100 ${50 - k} 100 50`,
      `C 100 ${50 + k} ${50 + k} 100 50 100`,
      `C ${50 - k} 100 0 ${50 + k} 0 50`,
      `C 0 ${50 - k} ${50 - k} 0 50 0`,
      'Z'
    ].join(' ');
    const svg = `<svg viewBox="-5 -5 110 110"><path d="${d}" stroke="#000" stroke-width="10" fill="none"/></svg>`;
    const geometry = parseSvg(svg, { x: 95, y: 195, width: 110, height: 110 });

    const expected = [
      { x: 150, y: 200 },
      { x: 200, y: 250 },
      { x: 150, y: 300 },
      { x: 100, y: 250 }
    ];
    expected.forEach((point, index) => {
      expect(geometry.anchors[index].point.x).toBeCloseTo(point.x, 2);
      expect(geometry.anchors[index].point.y).toBeCloseTo(point.y, 2);
    });
  });
});
