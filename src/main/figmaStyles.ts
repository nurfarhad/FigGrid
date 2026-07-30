import type { Point } from '../geometry/types';

type StrokeableNode = {
  strokes: readonly Paint[];
  strokeWeight: number | typeof figma.mixed;
};

export function hexToRgb(hex: string): RGB {
  const normalized = hex.replace('#', '').trim();
  const value = normalized.length === 3
    ? normalized.split('').map((character) => character + character).join('')
    : normalized;
  const parsed = Number.parseInt(value, 16);
  if (!Number.isFinite(parsed)) return { r: 0, g: 0, b: 0 };

  return {
    r: ((parsed >> 16) & 255) / 255,
    g: ((parsed >> 8) & 255) / 255,
    b: (parsed & 255) / 255
  };
}

export function solidPaint(hex: string, opacity = 1): SolidPaint {
  return {
    type: 'SOLID',
    color: hexToRgb(hex),
    opacity
  };
}

export function applyStroke(node: StrokeableNode, color: string, width: number, opacity: number): void {
  node.strokes = [solidPaint(color, opacity)];
  node.strokeWeight = width;
}

export function createLineNode(from: Point, to: Point, color: string, width: number, opacity: number): LineNode {
  const line = figma.createLine();
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  line.x = from.x;
  line.y = from.y;
  line.resize(length || 0.01, 0);
  line.rotation = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  applyStroke(line, color, width, opacity);
  return line;
}
