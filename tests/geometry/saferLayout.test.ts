import { describe, expect, it } from 'vitest';
import { createSaferLayout, formatSaferPercentageLabel } from '../../src/geometry/saferLayout';
import { DEFAULT_SETTINGS } from '../../src/shared/defaults';
import type { Bounds } from '../../src/geometry/types';

const bounds: Bounds = {
  x: 10,
  y: 20,
  width: 200,
  height: 80,
  minX: 10,
  minY: 20,
  maxX: 210,
  maxY: 100,
  centerX: 110,
  centerY: 60
};

describe('createSaferLayout', () => {
  it('uses a reference element dimension and multiplier as the clear space', () => {
    const layout = createSaferLayout(bounds, {
      ...DEFAULT_SETTINGS.safer,
      spacingMode: 'element',
      referenceAxis: 'height',
      referenceMultiplier: 2
    }, { x: 0, y: 0 }, { width: 30, height: 20 });

    expect(layout.margin).toBe(40);
    expect(layout.outerBounds).toEqual({ x: -30, y: -20, width: 280, height: 160 });
    expect(layout.cornerCells).toHaveLength(4);
    expect(layout.cornerCells[3]).toEqual({ x: 210, y: 100, width: 40, height: 40 });
  });

  it('can measure X from the reference width', () => {
    const layout = createSaferLayout(bounds, {
      ...DEFAULT_SETTINGS.safer,
      spacingMode: 'element',
      referenceAxis: 'width',
      referenceMultiplier: 1
    }, { x: 5, y: -5 }, { width: 30, height: 20 });

    expect(layout.margin).toBe(30);
    expect(layout.logoBounds.x).toBe(15);
    expect(layout.logoBounds.y).toBe(15);
  });

  it('retains percentage sizing as a fallback', () => {
    const layout = createSaferLayout(bounds, {
      ...DEFAULT_SETTINGS.safer,
      spacingMode: 'percentage',
      marginPercent: 0.25
    }, { x: 0, y: 0 });

    expect(layout.margin).toBe(20);
    expect(layout.outerBounds).toEqual({ x: -10, y: 0, width: 240, height: 120 });
    expect(formatSaferPercentageLabel(0.25)).toBe('25%');
    expect(formatSaferPercentageLabel(0.5)).toBe('50%');
  });
});
