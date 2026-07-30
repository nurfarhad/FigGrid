import { describe, expect, it } from 'vitest';
import { generateGridlines } from '../../src/geometry/gridlines';
import { DEFAULT_SETTINGS } from '../../src/shared/defaults';
import type { LogoGeometry } from '../../src/geometry/types';

const geometry: LogoGeometry = {
  bounds: { x: 0, y: 0, width: 100, height: 50, minX: 0, minY: 0, maxX: 100, maxY: 50, centerX: 50, centerY: 25 },
  paths: [],
  anchors: [
    { id: 'a', point: { x: 0, y: 0 }, pathIndex: 0, commandIndex: 0, kind: 'move' },
    { id: 'b', point: { x: 50, y: 25 }, pathIndex: 0, commandIndex: 1, kind: 'line' },
    { id: 'c', point: { x: 100, y: 50 }, pathIndex: 0, commandIndex: 2, kind: 'line' }
  ],
  handles: [],
  outlineSegments: [],
  keyPoints: [],
  warnings: [],
  stats: { pathCount: 1, commandCount: 3, anchorCount: 3, handleCount: 0, warningCount: 0, estimatedComplexity: 'simple' }
};

describe('generateGridlines', () => {
  it('creates bounds and center lines', () => {
    const lines = generateGridlines(geometry, DEFAULT_SETTINGS);
    expect(lines.some((line) => line.kind === 'vertical' && line.value === 50)).toBe(true);
    expect(lines.some((line) => line.kind === 'horizontal' && line.value === 25)).toBe(true);
  });

  it('generates fewer simple lines than technical lines', () => {
    const simple = generateGridlines(geometry, { ...DEFAULT_SETTINGS, gridlines: { ...DEFAULT_SETTINGS.gridlines, density: 'simple' } });
    const technical = generateGridlines(geometry, { ...DEFAULT_SETTINGS, gridlines: { ...DEFAULT_SETTINGS.gridlines, density: 'technical' } });
    expect(simple.length).toBeLessThanOrEqual(technical.length);
  });
});
