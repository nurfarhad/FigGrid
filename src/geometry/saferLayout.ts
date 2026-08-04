import type { SaferSettings } from '../shared/types';
import type { Bounds, Point } from './types';

export type SaferReferenceSize = {
  width: number;
  height: number;
};

export type SaferCell = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type SaferLayout = {
  margin: number;
  logoBounds: SaferCell;
  outerBounds: SaferCell;
  cornerCells: SaferCell[];
};

const MIN_MARGIN = 0.01;

export function createSaferLayout(
  bounds: Bounds,
  safer: SaferSettings,
  offset: Point,
  reference?: SaferReferenceSize
): SaferLayout {
  const margin = calculateSaferMargin(bounds, safer, reference);
  const logoBounds = {
    x: bounds.minX + offset.x,
    y: bounds.minY + offset.y,
    width: bounds.width,
    height: bounds.height
  };
  const outerBounds = {
    x: logoBounds.x - margin,
    y: logoBounds.y - margin,
    width: logoBounds.width + margin * 2,
    height: logoBounds.height + margin * 2
  };

  return {
    margin,
    logoBounds,
    outerBounds,
    cornerCells: [
      { x: outerBounds.x, y: outerBounds.y, width: margin, height: margin },
      { x: logoBounds.x + logoBounds.width, y: outerBounds.y, width: margin, height: margin },
      { x: outerBounds.x, y: logoBounds.y + logoBounds.height, width: margin, height: margin },
      { x: logoBounds.x + logoBounds.width, y: logoBounds.y + logoBounds.height, width: margin, height: margin }
    ]
  };
}

export function calculateSaferMargin(
  bounds: Bounds,
  safer: SaferSettings,
  reference?: SaferReferenceSize
): number {
  if (safer.spacingMode === 'element' && reference) {
    const referenceDimension = safer.referenceAxis === 'width' ? reference.width : reference.height;
    const multiplier = Number.isFinite(safer.referenceMultiplier) ? safer.referenceMultiplier : 1;
    return Math.max(MIN_MARGIN, referenceDimension * Math.max(0.5, multiplier));
  }

  const percentage = Number.isFinite(safer.marginPercent) ? safer.marginPercent : 0.25;
  return Math.max(MIN_MARGIN, Math.min(bounds.width, bounds.height) * Math.max(0.05, percentage));
}

export function formatSaferPercentageLabel(marginPercent: number): string {
  const percentage = Number.isFinite(marginPercent) ? marginPercent : 0.25;
  return `${Math.round(Math.min(1, Math.max(0.05, percentage)) * 100)}%`;
}
