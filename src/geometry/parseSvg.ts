import type { AnchorPoint, HandlePair, LogoGeometry, OutlineSegment, ParsedPath, Point } from './types';
import { computeGeometryBounds, fallbackBounds } from './bounds';
import { segmentExtrema } from './bezier';
import { parsePathData } from './parsePath';
import { applyMatrix, IDENTITY_MATRIX, multiplyMatrix, normalizationMatrix, parseTransform, type Matrix } from './transforms';

type ParseTargetBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type SvgAttributeMap = Record<string, string>;

type ShapeBuildInput = {
  pathIndex: number;
  source: string;
  matrix: Matrix;
};

const SVG_TAG_PATTERN = /<\s*(\/?)([a-zA-Z][\w:-]*)([^<>]*?)(\/?)\s*>/g;
const SKIP_TAGS = new Set(['defs', 'clipPath', 'mask', 'pattern', 'symbol', 'style', 'metadata', 'title', 'desc']);
const KAPPA = 0.5522847498307936;

export function parseSvg(svgText: string, targetBounds: ParseTargetBounds): LogoGeometry {
  const rootAttributes = extractRootSvgAttributes(svgText);
  const viewBox = extractViewBox(rootAttributes, targetBounds);
  const baseMatrix = normalizationMatrix(viewBox, targetBounds);
  const paths: ParsedPath[] = [];
  const warnings: string[] = [];
  const transformStack: Matrix[] = [baseMatrix];
  const skipStack: boolean[] = [];
  let skipDepth = 0;

  let match: RegExpExecArray | null;
  while ((match = SVG_TAG_PATTERN.exec(svgText)) !== null) {
    const closing = match[1] === '/';
    const tagName = match[2];
    const tag = tagName.toLowerCase();
    const rawAttributes = match[3] || '';
    const selfClosing = match[4] === '/' || rawAttributes.trim().endsWith('/');

    if (closing) {
      if (skipStack.pop()) skipDepth = Math.max(0, skipDepth - 1);
      if (transformStack.length > 1) transformStack.pop();
      continue;
    }

    const attributes = parseAttributes(rawAttributes);
    const hidden = isHidden(attributes);
    const localTransform = parseTransform(attributes.transform);
    const currentMatrix = multiplyMatrix(transformStack[transformStack.length - 1] || IDENTITY_MATRIX, localTransform);
    const startsSkipScope = SKIP_TAGS.has(tag) || hidden;
    const shouldSkip = skipDepth > 0 || startsSkipScope;

    if (!shouldSkip) {
      const pathIndex = paths.length;
      if (tag === 'path' && attributes.d) {
        paths.push(parsePathData(attributes.d, pathIndex, currentMatrix, 'path'));
      } else if (tag === 'rect') {
        const path = buildRect(attributes, { pathIndex, source: 'rect', matrix: currentMatrix });
        if (path) paths.push(path);
      } else if (tag === 'circle') {
        const path = buildEllipse(attributes, { pathIndex, source: 'circle', matrix: currentMatrix }, true);
        if (path) paths.push(path);
      } else if (tag === 'ellipse') {
        const path = buildEllipse(attributes, { pathIndex, source: 'ellipse', matrix: currentMatrix }, false);
        if (path) paths.push(path);
      } else if (tag === 'line') {
        const path = buildLine(attributes, { pathIndex, source: 'line', matrix: currentMatrix });
        if (path) paths.push(path);
      } else if (tag === 'polyline' || tag === 'polygon') {
        const path = buildPolyline(attributes, { pathIndex, source: tag, matrix: currentMatrix }, tag === 'polygon');
        if (path) paths.push(path);
      }
    }

    if (!selfClosing) {
      transformStack.push(currentMatrix);
      skipStack.push(startsSkipScope);
      if (startsSkipScope) skipDepth += 1;
    }
  }

  for (const path of paths) {
    const extrema = path.segments.flatMap(segmentExtrema);
    path.keyPoints.push(...extrema);
    warnings.push(...path.warnings);
  }

  const anchors = paths.flatMap((path) => path.anchors);
  const handles = paths.flatMap((path) => path.handles);
  const outlineSegments = paths.flatMap((path) => path.segments);
  const keyPoints = [
    ...paths.flatMap((path) => path.keyPoints),
    ...shapeCenters(paths)
  ];
  const fallback = fallbackBounds(targetBounds.x, targetBounds.y, targetBounds.width, targetBounds.height);
  const bounds = computeGeometryBounds(outlineSegments, [...keyPoints, ...anchors.map((anchor) => anchor.point)], fallback);
  const commandCount = outlineSegments.length;
  const estimatedComplexity = estimateComplexity(paths.length, commandCount, anchors.length);

  if (paths.length === 0) warnings.push('No supported SVG paths or shapes were found.');

  return {
    bounds,
    paths,
    anchors,
    handles,
    outlineSegments,
    keyPoints,
    warnings,
    stats: {
      pathCount: paths.length,
      commandCount,
      anchorCount: anchors.length,
      handleCount: handles.length,
      warningCount: warnings.length,
      estimatedComplexity
    }
  };
}

export function estimateComplexity(pathCount: number, commandCount: number, anchorCount: number): 'simple' | 'medium' | 'complex' {
  if (anchorCount <= 80 && pathCount <= 10 && commandCount <= 120) return 'simple';
  if (anchorCount <= 250 && pathCount <= 40 && commandCount <= 400) return 'medium';
  return 'complex';
}

function extractRootSvgAttributes(svgText: string): SvgAttributeMap {
  const match = svgText.match(/<svg\b([^>]*)>/i);
  return match ? parseAttributes(match[1]) : {};
}

function extractViewBox(attributes: SvgAttributeMap, targetBounds: ParseTargetBounds) {
  const viewBox = attributes.viewBox || attributes.viewbox;
  if (viewBox) {
    const parts = viewBox.split(/[\s,]+/).filter(Boolean).map(Number);
    if (parts.length >= 4 && parts.every(Number.isFinite)) {
      return { minX: parts[0], minY: parts[1], width: parts[2], height: parts[3] };
    }
  }

  return {
    minX: 0,
    minY: 0,
    width: toNumber(attributes.width, targetBounds.width),
    height: toNumber(attributes.height, targetBounds.height)
  };
}

function parseAttributes(input: string): SvgAttributeMap {
  const attributes: SvgAttributeMap = {};
  const matcher = /([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = matcher.exec(input)) !== null) {
    attributes[match[1]] = match[2] ?? match[3] ?? '';
  }
  return attributes;
}

function isHidden(attributes: SvgAttributeMap): boolean {
  const style = parseStyle(attributes.style);
  return (
    attributes.display === 'none' ||
    attributes.visibility === 'hidden' ||
    style.display === 'none' ||
    style.visibility === 'hidden'
  );
}

function parseStyle(style: string | undefined): Record<string, string> {
  if (!style) return {};
  return Object.fromEntries(
    style
      .split(';')
      .map((part) => part.split(':').map((value) => value.trim()))
      .filter((part): part is [string, string] => part.length === 2 && Boolean(part[0]))
  );
}

function toNumber(input: string | undefined, fallback = 0): number {
  if (!input) return fallback;
  const parsed = Number.parseFloat(input);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function transformPoint(point: Point, matrix: Matrix): Point {
  return applyMatrix(point, matrix);
}

function createAnchor(point: Point, pathIndex: number, commandIndex: number, kind: AnchorPoint['kind']): AnchorPoint {
  return { id: `anchor-${pathIndex}-${commandIndex}`, point, pathIndex, commandIndex, kind };
}

function createPath(pathIndex: number, source: string, anchors: AnchorPoint[], handles: HandlePair[], segments: OutlineSegment[], keyPoints: Point[] = [], warnings: string[] = []): ParsedPath {
  return {
    id: `path-${pathIndex}`,
    pathIndex,
    source,
    anchors,
    handles,
    segments,
    keyPoints,
    warnings
  };
}

function buildRect(attributes: SvgAttributeMap, input: ShapeBuildInput): ParsedPath | undefined {
  const x = toNumber(attributes.x);
  const y = toNumber(attributes.y);
  const width = toNumber(attributes.width);
  const height = toNumber(attributes.height);
  if (width <= 0 || height <= 0) return undefined;

  const rawRx = toNumber(attributes.rx);
  const rawRy = toNumber(attributes.ry);
  const rx = Math.min(width / 2, rawRx || rawRy);
  const ry = Math.min(height / 2, rawRy || rawRx);
  if (rx > 0 && ry > 0) {
    return buildRoundedRect({ x, y, width, height, rx, ry }, input);
  }

  const local = [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height }
  ];
  const points = local.map((point) => transformPoint(point, input.matrix));
  const segments: OutlineSegment[] = [
    { kind: 'line', from: points[0], to: points[1], pathIndex: input.pathIndex, commandIndex: 0 },
    { kind: 'line', from: points[1], to: points[2], pathIndex: input.pathIndex, commandIndex: 1 },
    { kind: 'line', from: points[2], to: points[3], pathIndex: input.pathIndex, commandIndex: 2 },
    { kind: 'line', from: points[3], to: points[0], pathIndex: input.pathIndex, commandIndex: 3 }
  ];
  const anchors = points.map((point, index) => createAnchor(point, input.pathIndex, index, 'shape-derived'));
  const center = transformPoint({ x: x + width / 2, y: y + height / 2 }, input.matrix);
  return createPath(input.pathIndex, input.source, anchors, [], segments, [center]);
}

function buildRoundedRect(rect: { x: number; y: number; width: number; height: number; rx: number; ry: number }, input: ShapeBuildInput): ParsedPath {
  const { x, y, width, height, rx, ry } = rect;
  const right = x + width;
  const bottom = y + height;
  const localSegments: OutlineSegment[] = [
    { kind: 'line', from: { x: x + rx, y }, to: { x: right - rx, y }, pathIndex: input.pathIndex, commandIndex: 0 },
    {
      kind: 'cubic',
      from: { x: right - rx, y },
      cp1: { x: right - rx + rx * KAPPA, y },
      cp2: { x: right, y: y + ry - ry * KAPPA },
      to: { x: right, y: y + ry },
      pathIndex: input.pathIndex,
      commandIndex: 1
    },
    { kind: 'line', from: { x: right, y: y + ry }, to: { x: right, y: bottom - ry }, pathIndex: input.pathIndex, commandIndex: 2 },
    {
      kind: 'cubic',
      from: { x: right, y: bottom - ry },
      cp1: { x: right, y: bottom - ry + ry * KAPPA },
      cp2: { x: right - rx + rx * KAPPA, y: bottom },
      to: { x: right - rx, y: bottom },
      pathIndex: input.pathIndex,
      commandIndex: 3
    },
    { kind: 'line', from: { x: right - rx, y: bottom }, to: { x: x + rx, y: bottom }, pathIndex: input.pathIndex, commandIndex: 4 },
    {
      kind: 'cubic',
      from: { x: x + rx, y: bottom },
      cp1: { x: x + rx - rx * KAPPA, y: bottom },
      cp2: { x, y: bottom - ry + ry * KAPPA },
      to: { x, y: bottom - ry },
      pathIndex: input.pathIndex,
      commandIndex: 5
    },
    { kind: 'line', from: { x, y: bottom - ry }, to: { x, y: y + ry }, pathIndex: input.pathIndex, commandIndex: 6 },
    {
      kind: 'cubic',
      from: { x, y: y + ry },
      cp1: { x, y: y + ry - ry * KAPPA },
      cp2: { x: x + rx - rx * KAPPA, y },
      to: { x: x + rx, y },
      pathIndex: input.pathIndex,
      commandIndex: 7
    }
  ];
  const segments = localSegments.map((segment) => transformSegment(segment, input.matrix));
  const anchors = segments.map((segment, index) => createAnchor(segment.to, input.pathIndex, index, segment.kind === 'line' ? 'line' : 'curve'));
  const handles: HandlePair[] = segments.flatMap((segment, index) => {
    if (segment.kind !== 'cubic') return [];
    return [
      { id: `handle-${input.pathIndex}-${index}-out`, anchor: segment.from, handleOut: segment.cp1, pathIndex: input.pathIndex, commandIndex: index },
      { id: `handle-${input.pathIndex}-${index}-in`, anchor: segment.to, handleIn: segment.cp2, pathIndex: input.pathIndex, commandIndex: index }
    ];
  });
  const center = transformPoint({ x: x + width / 2, y: y + height / 2 }, input.matrix);
  return createPath(input.pathIndex, input.source, anchors, handles, segments, [center]);
}

function transformSegment(segment: OutlineSegment, matrix: Matrix): OutlineSegment {
  if (segment.kind === 'line') {
    return { ...segment, from: transformPoint(segment.from, matrix), to: transformPoint(segment.to, matrix) };
  }
  if (segment.kind === 'quadratic') {
    return { ...segment, from: transformPoint(segment.from, matrix), cp: transformPoint(segment.cp, matrix), to: transformPoint(segment.to, matrix) };
  }
  return {
    ...segment,
    from: transformPoint(segment.from, matrix),
    cp1: transformPoint(segment.cp1, matrix),
    cp2: transformPoint(segment.cp2, matrix),
    to: transformPoint(segment.to, matrix)
  };
}

function buildEllipse(attributes: SvgAttributeMap, input: ShapeBuildInput, circle: boolean): ParsedPath | undefined {
  const cx = toNumber(attributes.cx);
  const cy = toNumber(attributes.cy);
  const rx = circle ? toNumber(attributes.r) : toNumber(attributes.rx);
  const ry = circle ? rx : toNumber(attributes.ry);
  if (rx <= 0 || ry <= 0) return undefined;

  const top = { x: cx, y: cy - ry };
  const right = { x: cx + rx, y: cy };
  const bottom = { x: cx, y: cy + ry };
  const left = { x: cx - rx, y: cy };
  const localSegments = [
    {
      from: top,
      cp1: { x: cx + rx * KAPPA, y: cy - ry },
      cp2: { x: cx + rx, y: cy - ry * KAPPA },
      to: right
    },
    {
      from: right,
      cp1: { x: cx + rx, y: cy + ry * KAPPA },
      cp2: { x: cx + rx * KAPPA, y: cy + ry },
      to: bottom
    },
    {
      from: bottom,
      cp1: { x: cx - rx * KAPPA, y: cy + ry },
      cp2: { x: cx - rx, y: cy + ry * KAPPA },
      to: left
    },
    {
      from: left,
      cp1: { x: cx - rx, y: cy - ry * KAPPA },
      cp2: { x: cx - rx * KAPPA, y: cy - ry },
      to: top
    }
  ];

  const segments: OutlineSegment[] = localSegments.map((segment, index) => ({
    kind: 'cubic',
    from: transformPoint(segment.from, input.matrix),
    cp1: transformPoint(segment.cp1, input.matrix),
    cp2: transformPoint(segment.cp2, input.matrix),
    to: transformPoint(segment.to, input.matrix),
    pathIndex: input.pathIndex,
    commandIndex: index
  }));
  const cardinal = [top, right, bottom, left].map((point) => transformPoint(point, input.matrix));
  const anchors = cardinal.map((point, index) => createAnchor(point, input.pathIndex, index, 'shape-derived'));
  const handles: HandlePair[] = segments.flatMap((segment, index) => {
    if (segment.kind !== 'cubic') return [];
    return [
      { id: `handle-${input.pathIndex}-${index}-out`, anchor: segment.from, handleOut: segment.cp1, pathIndex: input.pathIndex, commandIndex: index },
      { id: `handle-${input.pathIndex}-${index}-in`, anchor: segment.to, handleIn: segment.cp2, pathIndex: input.pathIndex, commandIndex: index }
    ];
  });
  return createPath(input.pathIndex, input.source, anchors, handles, segments, [transformPoint({ x: cx, y: cy }, input.matrix)]);
}

function buildLine(attributes: SvgAttributeMap, input: ShapeBuildInput): ParsedPath | undefined {
  const from = transformPoint({ x: toNumber(attributes.x1), y: toNumber(attributes.y1) }, input.matrix);
  const to = transformPoint({ x: toNumber(attributes.x2), y: toNumber(attributes.y2) }, input.matrix);
  const segments: OutlineSegment[] = [{ kind: 'line', from, to, pathIndex: input.pathIndex, commandIndex: 0 }];
  return createPath(
    input.pathIndex,
    input.source,
    [createAnchor(from, input.pathIndex, 0, 'shape-derived'), createAnchor(to, input.pathIndex, 1, 'shape-derived')],
    [],
    segments
  );
}

function buildPolyline(attributes: SvgAttributeMap, input: ShapeBuildInput, closed: boolean): ParsedPath | undefined {
  const points = parsePoints(attributes.points).map((point) => transformPoint(point, input.matrix));
  if (points.length < 2) return undefined;

  const segments: OutlineSegment[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    segments.push({ kind: 'line', from: points[index], to: points[index + 1], pathIndex: input.pathIndex, commandIndex: index });
  }
  if (closed) {
    segments.push({ kind: 'line', from: points[points.length - 1], to: points[0], pathIndex: input.pathIndex, commandIndex: points.length - 1 });
  }

  return createPath(
    input.pathIndex,
    input.source,
    points.map((point, index) => createAnchor(point, input.pathIndex, index, 'shape-derived')),
    [],
    segments
  );
}

function parsePoints(input: string | undefined): Point[] {
  if (!input) return [];
  const values = input
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  const points: Point[] = [];
  for (let index = 0; index < values.length - 1; index += 2) {
    points.push({ x: values[index], y: values[index + 1] });
  }
  return points;
}

function shapeCenters(paths: ParsedPath[]): Point[] {
  return paths.flatMap((path) => path.keyPoints.filter((_, index) => index === 0 && ['circle', 'ellipse', 'rect'].includes(path.source)));
}
