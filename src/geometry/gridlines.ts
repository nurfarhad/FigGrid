import type { GenerationSettings } from '../shared/types';
import { distance } from './bezier';
import { expandedBounds } from './bounds';
import type { Gridline, LogoGeometry, OutlineSegment, Point } from './types';

export function generateGridlines(geometry: LogoGeometry, settings: GenerationSettings): Gridline[] {
  const expanded = expandedBounds(geometry.bounds, settings.gridlines.extendPercent);
  const lines: Gridline[] = [];
  let lineIdCounter = 0;

  // 1. Edge-based Construction Lines (All angles: horizontal, vertical, 45 deg, 30 deg, etc.)
  const edgeLines = detectEdgeConstructionLines(geometry.outlineSegments, expanded, geometry.bounds);
  for (const line of edgeLines) {
    lines.push({
      id: `grid-edge-${lineIdCounter++}`,
      kind: line.angleKind,
      from: line.from,
      to: line.to,
      score: line.score,
      source: 'edge'
    });
  }

  // 2. Bounding Box Lines (minX, maxX, minY, maxY)
  if (settings.gridlines.includeBounds) {
    const boundsLines: Array<{ kind: 'vertical' | 'horizontal'; from: Point; to: Point; val: number }> = [
      { kind: 'vertical', val: geometry.bounds.minX, from: { x: geometry.bounds.minX, y: expanded.minY }, to: { x: geometry.bounds.minX, y: expanded.maxY } },
      { kind: 'vertical', val: geometry.bounds.maxX, from: { x: geometry.bounds.maxX, y: expanded.minY }, to: { x: geometry.bounds.maxX, y: expanded.maxY } },
      { kind: 'horizontal', val: geometry.bounds.minY, from: { x: expanded.minX, y: geometry.bounds.minY }, to: { x: expanded.maxX, y: geometry.bounds.minY } },
      { kind: 'horizontal', val: geometry.bounds.maxY, from: { x: expanded.minX, y: geometry.bounds.maxY }, to: { x: expanded.maxX, y: geometry.bounds.maxY } },
    ];

    for (const bl of boundsLines) {
      const isDuplicate = lines.some((l) => {
        if (bl.kind === 'vertical' && l.kind === 'vertical') {
          return Math.abs(l.from.x - bl.val) < 1.5;
        }
        if (bl.kind === 'horizontal' && l.kind === 'horizontal') {
          return Math.abs(l.from.y - bl.val) < 1.5;
        }
        return false;
      });

      if (!isDuplicate) {
        lines.push({
          id: `grid-bounds-${lineIdCounter++}`,
          kind: bl.kind,
          value: bl.val,
          from: bl.from,
          to: bl.to,
          score: 10,
          source: 'bounds'
        });
      }
    }
  }

  // 3. Center Lines (centerX, centerY)
  if (settings.gridlines.includeCenters) {
    const centerLines: Array<{ kind: 'vertical' | 'horizontal'; from: Point; to: Point; val: number }> = [
      { kind: 'vertical', val: geometry.bounds.centerX, from: { x: geometry.bounds.centerX, y: expanded.minY }, to: { x: geometry.bounds.centerX, y: expanded.maxY } },
      { kind: 'horizontal', val: geometry.bounds.centerY, from: { x: expanded.minX, y: geometry.bounds.centerY }, to: { x: expanded.maxX, y: geometry.bounds.centerY } },
    ];

    for (const cl of centerLines) {
      const isDuplicate = lines.some((l) => {
        if (cl.kind === 'vertical' && l.kind === 'vertical') {
          return Math.abs(l.from.x - cl.val) < 1.5;
        }
        if (cl.kind === 'horizontal' && l.kind === 'horizontal') {
          return Math.abs(l.from.y - cl.val) < 1.5;
        }
        return false;
      });

      if (!isDuplicate) {
        lines.push({
          id: `grid-center-${lineIdCounter++}`,
          kind: cl.kind,
          value: cl.val,
          from: cl.from,
          to: cl.to,
          score: 9,
          source: 'center'
        });
      }
    }
  }

  // 4. Box Diagonals (Corner to Corner) if includeDiagonals is enabled
  if (settings.gridlines.includeDiagonals) {
    lines.push({
      id: `grid-diag-box-1`,
      kind: 'diagonal',
      from: { x: expanded.minX, y: expanded.minY },
      to: { x: expanded.maxX, y: expanded.maxY },
      score: 8,
      source: 'diagonal'
    });
    lines.push({
      id: `grid-diag-box-2`,
      kind: 'diagonal',
      from: { x: expanded.minX, y: expanded.maxY },
      to: { x: expanded.maxX, y: expanded.minY },
      score: 8,
      source: 'diagonal'
    });
  }

  return lines.slice(0, settings.gridlines.maxLines);
}

interface EdgeCandidate {
  from: Point;
  to: Point;
  angleDeg: number;
  distFromOrigin: number;
  length: number;
  angleKind: 'horizontal' | 'vertical' | 'diagonal';
  score: number;
}

function detectEdgeConstructionLines(
  segments: OutlineSegment[],
  expanded: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number },
  bounds: { width: number; height: number }
): EdgeCandidate[] {
  const lineSegments = segments.filter((s): s is Extract<OutlineSegment, { kind: 'line' }> => s.kind === 'line');
  const minLength = Math.max(2, Math.min(bounds.width, bounds.height) * 0.02);

  const rawCandidates: Array<{
    p1: Point;
    p2: Point;
    angleDeg: number;
    distFromOrigin: number;
    length: number;
  }> = [];

  for (const seg of lineSegments) {
    const len = distance(seg.from, seg.to);
    if (len < minLength) continue;

    const dx = seg.to.x - seg.from.x;
    const dy = seg.to.y - seg.from.y;
    let rad = Math.atan2(dy, dx);
    let deg = (rad * 180) / Math.PI;

    while (deg < 0) deg += 180;
    while (deg >= 180) deg -= 180;

    const normRad = (deg * Math.PI) / 180;
    const dist = -seg.from.x * Math.sin(normRad) + seg.from.y * Math.cos(normRad);

    rawCandidates.push({
      p1: seg.from,
      p2: seg.to,
      angleDeg: deg,
      distFromOrigin: dist,
      length: len,
    });
  }

  const clusters: Array<{
    angleDeg: number;
    distFromOrigin: number;
    totalLength: number;
    sampleP1: Point;
    sampleP2: Point;
  }> = [];

  const angleTol = 2.0;
  const distTol = Math.max(1.5, Math.max(bounds.width, bounds.height) * 0.008);

  for (const item of rawCandidates) {
    let matched = false;
    for (const c of clusters) {
      let dAngle = Math.abs(item.angleDeg - c.angleDeg);
      if (dAngle > 90) dAngle = 180 - dAngle;

      const dDist = Math.abs(item.distFromOrigin - c.distFromOrigin);

      if (dAngle <= angleTol && dDist <= distTol) {
        c.totalLength += item.length;
        matched = true;
        break;
      }
    }

    if (!matched) {
      clusters.push({
        angleDeg: item.angleDeg,
        distFromOrigin: item.distFromOrigin,
        totalLength: item.length,
        sampleP1: item.p1,
        sampleP2: item.p2,
      });
    }
  }

  clusters.sort((a, b) => b.totalLength - a.totalLength);

  const results: EdgeCandidate[] = [];

  for (const c of clusters) {
    const clipped = extendLineAcrossBox(c.sampleP1, c.sampleP2, expanded);
    if (!clipped) continue;

    let angleKind: 'horizontal' | 'vertical' | 'diagonal' = 'diagonal';
    if (Math.abs(c.angleDeg - 0) < 3 || Math.abs(c.angleDeg - 180) < 3) {
      angleKind = 'horizontal';
    } else if (Math.abs(c.angleDeg - 90) < 3) {
      angleKind = 'vertical';
    }

    results.push({
      from: clipped.from,
      to: clipped.to,
      angleDeg: c.angleDeg,
      distFromOrigin: c.distFromOrigin,
      length: c.totalLength,
      angleKind,
      score: c.totalLength,
    });
  }

  return results;
}

function extendLineAcrossBox(
  p1: Point,
  p2: Point,
  box: { minX: number; minY: number; maxX: number; maxY: number }
): { from: Point; to: Point } | null {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;

  if (Math.hypot(dx, dy) < 1e-6) return null;

  const tValues: number[] = [];

  if (Math.abs(dx) > 1e-6) {
    tValues.push((box.minX - p1.x) / dx);
    tValues.push((box.maxX - p1.x) / dx);
  }
  if (Math.abs(dy) > 1e-6) {
    tValues.push((box.minY - p1.y) / dy);
    tValues.push((box.maxY - p1.y) / dy);
  }

  const validPts: Point[] = [];
  const eps = 0.1;

  for (const t of tValues) {
    const x = p1.x + t * dx;
    const y = p1.y + t * dy;

    if (
      x >= box.minX - eps &&
      x <= box.maxX + eps &&
      y >= box.minY - eps &&
      y <= box.maxY + eps
    ) {
      if (!validPts.some((pt) => Math.hypot(pt.x - x, pt.y - y) < 0.5)) {
        validPts.push({ x, y });
      }
    }
  }

  if (validPts.length < 2) return null;

  let maxDist = -1;
  let pFrom = validPts[0];
  let pTo = validPts[1];

  for (let i = 0; i < validPts.length; i++) {
    for (let j = i + 1; j < validPts.length; j++) {
      const d = Math.hypot(validPts[i].x - validPts[j].x, validPts[i].y - validPts[j].y);
      if (d > maxDist) {
        maxDist = d;
        pFrom = validPts[i];
        pTo = validPts[j];
      }
    }
  }

  return { from: pFrom, to: pTo };
}
