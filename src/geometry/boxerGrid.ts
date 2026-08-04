import { BOXER_COUNT_MAX, BOXER_COUNT_MIN } from '../shared/defaults';
import type { BoxerSettings } from '../shared/types';
import type { Bounds, Point } from './types';

export type BoxerGridLayout = {
  boxSize: number;
  verticalPositions: number[];
  horizontalPositions: number[];
  startX: number;
  endX: number;
  startY: number;
  endY: number;
};

const MIN_BOX_SIZE = 0.01;

export function createBoxerGridLayout(bounds: Bounds, boxer: BoxerSettings, offset: Point): BoxerGridLayout {
  if (boxer.sizeMode === 'count') return createCountLayout(bounds, boxer, offset);
  return createPercentageLayout(bounds, boxer, offset);
}

function createPercentageLayout(bounds: Bounds, boxer: BoxerSettings, offset: Point): BoxerGridLayout {
  const sizeDimension = boxer.axis === 'height' ? bounds.height : bounds.width;
  const percentage = Number.isFinite(boxer.boxSizePercent) && boxer.boxSizePercent > 0
    ? boxer.boxSizePercent
    : 0.1;
  const boxSize = Math.max(MIN_BOX_SIZE, sizeDimension * percentage);
  const baseDimension = Math.min(bounds.width, bounds.height);
  const extend = Math.max(0, baseDimension * (boxer.extendPercent || 0));
  const startX = bounds.minX + offset.x - extend;
  const endX = bounds.maxX + offset.x + extend;
  const startY = bounds.minY + offset.y - extend;
  const endY = bounds.maxY + offset.y + extend;

  return {
    boxSize,
    verticalPositions: steppedPositions(startX, endX, boxSize),
    horizontalPositions: steppedPositions(startY, endY, boxSize),
    startX,
    endX,
    startY,
    endY
  };
}

function createCountLayout(bounds: Bounds, boxer: BoxerSettings, offset: Point): BoxerGridLayout {
  const count = clampInteger(boxer.boxCount, BOXER_COUNT_MIN, BOXER_COUNT_MAX);
  const countDimension = boxer.axis === 'height' ? bounds.height : bounds.width;
  const boxSize = Math.max(MIN_BOX_SIZE, countDimension / count);
  const columns = boxer.axis === 'width' ? count : Math.max(1, Math.ceil(bounds.width / boxSize));
  const rows = boxer.axis === 'height' ? count : Math.max(1, Math.ceil(bounds.height / boxSize));
  const coreWidth = columns * boxSize;
  const coreHeight = rows * boxSize;
  const baseDimension = Math.min(bounds.width, bounds.height);
  const extend = Math.max(0, baseDimension * (boxer.extendPercent || 0));
  const extraCells = Math.ceil(extend / boxSize);
  const totalColumns = columns + extraCells * 2;
  const totalRows = rows + extraCells * 2;
  const startX = bounds.centerX + offset.x - coreWidth / 2 - extraCells * boxSize;
  const startY = bounds.centerY + offset.y - coreHeight / 2 - extraCells * boxSize;
  const endX = startX + totalColumns * boxSize;
  const endY = startY + totalRows * boxSize;

  return {
    boxSize,
    verticalPositions: fixedPositions(startX, totalColumns, boxSize),
    horizontalPositions: fixedPositions(startY, totalRows, boxSize),
    startX,
    endX,
    startY,
    endY
  };
}

function steppedPositions(start: number, end: number, step: number): number[] {
  const intervalCount = Math.max(0, Math.floor((end - start + 0.5) / step));
  return fixedPositions(start, intervalCount, step);
}

function fixedPositions(start: number, intervalCount: number, step: number): number[] {
  return Array.from({ length: intervalCount + 1 }, (_, index) => start + index * step);
}

function clampInteger(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}
