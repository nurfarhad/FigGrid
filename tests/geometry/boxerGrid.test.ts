import { describe, expect, it } from 'vitest';
import { createBoxerGridLayout } from '../../src/geometry/boxerGrid';
import { DEFAULT_SETTINGS } from '../../src/shared/defaults';
import type { Bounds } from '../../src/geometry/types';

const bounds: Bounds = {
  x: 0,
  y: 0,
  width: 100,
  height: 50,
  minX: 0,
  minY: 0,
  maxX: 100,
  maxY: 50,
  centerX: 50,
  centerY: 25
};

describe('createBoxerGridLayout', () => {
  it('sizes percentage-based boxes relative to the width', () => {
    const layout = createBoxerGridLayout(bounds, {
      ...DEFAULT_SETTINGS.boxer,
      sizeMode: 'percentage',
      boxSizePercent: 0.2,
      axis: 'width',
      extendPercent: 0
    }, { x: 0, y: 0 });

    expect(layout.boxSize).toBe(20);
    expect(layout.verticalPositions).toHaveLength(6);
    expect(layout.horizontalPositions).toHaveLength(3);
  });

  it('sizes percentage-based boxes relative to the height', () => {
    const layout = createBoxerGridLayout(bounds, {
      ...DEFAULT_SETTINGS.boxer,
      sizeMode: 'percentage',
      boxSizePercent: 0.2,
      axis: 'height',
      extendPercent: 0
    }, { x: 0, y: 0 });

    expect(layout.boxSize).toBe(10);
    expect(layout.verticalPositions).toHaveLength(11);
    expect(layout.horizontalPositions).toHaveLength(6);
  });

  it('honors the 2% minimum without forcing a four-pixel cell', () => {
    const layout = createBoxerGridLayout(bounds, {
      ...DEFAULT_SETTINGS.boxer,
      sizeMode: 'percentage',
      boxSizePercent: 0.02,
      axis: 'width',
      extendPercent: 0
    }, { x: 0, y: 0 });

    expect(layout.boxSize).toBe(2);
    expect(layout.verticalPositions).toHaveLength(51);
  });

  it('creates an exact number of square boxes across the width', () => {
    const layout = createBoxerGridLayout(bounds, {
      ...DEFAULT_SETTINGS.boxer,
      sizeMode: 'count',
      boxCount: 10,
      axis: 'width',
      extendPercent: 0
    }, { x: 0, y: 0 });

    expect(layout.boxSize).toBe(10);
    expect(layout.verticalPositions).toHaveLength(11);
    expect(layout.horizontalPositions).toHaveLength(6);
    expect(layout.startX).toBe(0);
    expect(layout.endX).toBe(100);
  });

  it('creates an exact number of square boxes across the height', () => {
    const layout = createBoxerGridLayout(bounds, {
      ...DEFAULT_SETTINGS.boxer,
      sizeMode: 'count',
      boxCount: 5,
      axis: 'height',
      extendPercent: 0
    }, { x: 20, y: 30 });

    expect(layout.boxSize).toBe(10);
    expect(layout.verticalPositions).toHaveLength(11);
    expect(layout.horizontalPositions).toHaveLength(6);
    expect(layout.startY).toBe(30);
    expect(layout.endY).toBe(80);
  });

  it('centers whole cells on the unconstrained axis', () => {
    const tallBounds = { ...bounds, height: 55, maxY: 55, centerY: 27.5 };
    const layout = createBoxerGridLayout(tallBounds, {
      ...DEFAULT_SETTINGS.boxer,
      sizeMode: 'count',
      boxCount: 10,
      axis: 'width',
      extendPercent: 0
    }, { x: 0, y: 0 });

    expect(layout.horizontalPositions).toHaveLength(7);
    expect(layout.startY).toBe(-2.5);
    expect(layout.endY).toBe(57.5);
  });
});
