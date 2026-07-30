import type { OutlineSegment, Point } from './types';

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
}

export function quadraticAt(p0: number, p1: number, p2: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2;
}

export function cubicPoint(from: Point, cp1: Point, cp2: Point, to: Point, t: number): Point {
  return {
    x: cubicAt(from.x, cp1.x, cp2.x, to.x, t),
    y: cubicAt(from.y, cp1.y, cp2.y, to.y, t)
  };
}

export function quadraticPoint(from: Point, cp: Point, to: Point, t: number): Point {
  return {
    x: quadraticAt(from.x, cp.x, to.x, t),
    y: quadraticAt(from.y, cp.y, to.y, t)
  };
}

export function cubicExtremaT(p0: number, p1: number, p2: number, p3: number): number[] {
  const a = -p0 + 3 * p1 - 3 * p2 + p3;
  const b = 2 * (p0 - 2 * p1 + p2);
  const c = -p0 + p1;

  if (Math.abs(a) < 1e-8) {
    if (Math.abs(b) < 1e-8) return [];
    const t = -c / b;
    return t > 0 && t < 1 ? [t] : [];
  }

  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return [];

  const root = Math.sqrt(discriminant);
  return [(-b + root) / (2 * a), (-b - root) / (2 * a)].filter((t) => t > 0 && t < 1);
}

export function quadraticExtremaT(p0: number, p1: number, p2: number): number[] {
  const denominator = p0 - 2 * p1 + p2;
  if (Math.abs(denominator) < 1e-8) return [];
  const t = (p0 - p1) / denominator;
  return t > 0 && t < 1 ? [t] : [];
}

export function segmentExtrema(segment: OutlineSegment): Point[] {
  if (segment.kind === 'line') return [];

  if (segment.kind === 'quadratic') {
    const values = new Set<number>([
      ...quadraticExtremaT(segment.from.x, segment.cp.x, segment.to.x),
      ...quadraticExtremaT(segment.from.y, segment.cp.y, segment.to.y)
    ]);
    return [...values].map((t) => quadraticPoint(segment.from, segment.cp, segment.to, t));
  }

  const values = new Set<number>([
    ...cubicExtremaT(segment.from.x, segment.cp1.x, segment.cp2.x, segment.to.x),
    ...cubicExtremaT(segment.from.y, segment.cp1.y, segment.cp2.y, segment.to.y)
  ]);
  return [...values].map((t) => cubicPoint(segment.from, segment.cp1, segment.cp2, segment.to, t));
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function reflect(point: Point, around: Point): Point {
  return {
    x: around.x * 2 - point.x,
    y: around.y * 2 - point.y
  };
}
