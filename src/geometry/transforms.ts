import type { Point } from './types';

export type Matrix = {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
};

export const IDENTITY_MATRIX: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

export function multiplyMatrix(left: Matrix, right: Matrix): Matrix {
  return {
    a: left.a * right.a + left.c * right.b,
    b: left.b * right.a + left.d * right.b,
    c: left.a * right.c + left.c * right.d,
    d: left.b * right.c + left.d * right.d,
    e: left.a * right.e + left.c * right.f + left.e,
    f: left.b * right.e + left.d * right.f + left.f
  };
}

export function applyMatrix(point: Point, matrix: Matrix): Point {
  return {
    x: point.x * matrix.a + point.y * matrix.c + matrix.e,
    y: point.x * matrix.b + point.y * matrix.d + matrix.f
  };
}

export function translateMatrix(x: number, y: number): Matrix {
  return { a: 1, b: 0, c: 0, d: 1, e: x, f: y };
}

export function scaleMatrix(x: number, y = x): Matrix {
  return { a: x, b: 0, c: 0, d: y, e: 0, f: 0 };
}

export function rotateMatrix(degrees: number): Matrix {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { a: cos, b: sin, c: -sin, d: cos, e: 0, f: 0 };
}

export function skewXMatrix(degrees: number): Matrix {
  return { a: 1, b: 0, c: Math.tan((degrees * Math.PI) / 180), d: 1, e: 0, f: 0 };
}

export function skewYMatrix(degrees: number): Matrix {
  return { a: 1, b: Math.tan((degrees * Math.PI) / 180), c: 0, d: 1, e: 0, f: 0 };
}

export function parseTransform(transform: string | undefined): Matrix {
  if (!transform) return IDENTITY_MATRIX;

  const matcher = /([a-zA-Z]+)\(([^)]*)\)/g;
  let result = IDENTITY_MATRIX;
  let match: RegExpExecArray | null;

  while ((match = matcher.exec(transform)) !== null) {
    const name = match[1].toLowerCase();
    const values = match[2]
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    let next = IDENTITY_MATRIX;

    if (name === 'matrix' && values.length >= 6) {
      next = { a: values[0], b: values[1], c: values[2], d: values[3], e: values[4], f: values[5] };
    } else if (name === 'translate') {
      next = translateMatrix(values[0] || 0, values.length > 1 ? values[1] : 0);
    } else if (name === 'scale') {
      next = scaleMatrix(values[0] || 1, values.length > 1 ? values[1] : values[0] || 1);
    } else if (name === 'rotate') {
      const rotation = rotateMatrix(values[0] || 0);
      if (values.length >= 3) {
        next = multiplyMatrix(
          multiplyMatrix(translateMatrix(values[1], values[2]), rotation),
          translateMatrix(-values[1], -values[2])
        );
      } else {
        next = rotation;
      }
    } else if (name === 'skewx') {
      next = skewXMatrix(values[0] || 0);
    } else if (name === 'skewy') {
      next = skewYMatrix(values[0] || 0);
    }

    result = multiplyMatrix(result, next);
  }

  return result;
}

export function normalizationMatrix(viewBox: { minX: number; minY: number; width: number; height: number }, target: BoundsLike): Matrix {
  const scaleX = target.width / (viewBox.width || target.width || 1);
  const scaleY = target.height / (viewBox.height || target.height || 1);

  return {
    a: scaleX,
    b: 0,
    c: 0,
    d: scaleY,
    e: target.x - viewBox.minX * scaleX,
    f: target.y - viewBox.minY * scaleY
  };
}

type BoundsLike = {
  x: number;
  y: number;
  width: number;
  height: number;
};
