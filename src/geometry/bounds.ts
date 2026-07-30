import type { Bounds, LogoGeometry, OutlineSegment, Point } from './types';
import { segmentExtrema } from './bezier';

export function boundsFromPoints(points: Point[], fallback: Bounds): Bounds {
  if (points.length === 0) return fallback;

  const minX = Math.min(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxX = Math.max(...points.map((point) => point.x));
  const maxY = Math.max(...points.map((point) => point.y));

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
    minX,
    minY,
    maxX,
    maxY,
    centerX: minX + (maxX - minX) / 2,
    centerY: minY + (maxY - minY) / 2
  };
}

export function fallbackBounds(x: number, y: number, width: number, height: number): Bounds {
  return {
    x,
    y,
    width,
    height,
    minX: x,
    minY: y,
    maxX: x + width,
    maxY: y + height,
    centerX: x + width / 2,
    centerY: y + height / 2
  };
}

export function pointsFromSegment(segment: OutlineSegment): Point[] {
  if (segment.kind === 'line') return [segment.from, segment.to];
  if (segment.kind === 'quadratic') return [segment.from, segment.cp, segment.to, ...segmentExtrema(segment)];
  return [segment.from, segment.cp1, segment.cp2, segment.to, ...segmentExtrema(segment)];
}

export function computeGeometryBounds(segments: OutlineSegment[], keyPoints: Point[], fallback: Bounds): Bounds {
  return boundsFromPoints([...segments.flatMap(pointsFromSegment), ...keyPoints], fallback);
}

export function expandedBounds(bounds: Bounds, percent: number): Bounds {
  const extendX = bounds.width * percent;
  const extendY = bounds.height * percent;
  return fallbackBounds(bounds.minX - extendX, bounds.minY - extendY, bounds.width + extendX * 2, bounds.height + extendY * 2);
}

export function geometryPointCount(geometry: LogoGeometry): number {
  return geometry.anchors.length + geometry.handles.length * 2 + geometry.keyPoints.length;
}
