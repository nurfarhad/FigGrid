import type { ComplexityLevel } from '../shared/types';

export type Point = {
  x: number;
  y: number;
};

export type Bounds = {
  x: number;
  y: number;
  width: number;
  height: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  centerX: number;
  centerY: number;
};

export type AnchorPoint = {
  id: string;
  point: Point;
  pathIndex: number;
  commandIndex: number;
  kind: 'move' | 'line' | 'curve' | 'close' | 'shape-derived';
};

export type HandlePair = {
  id: string;
  anchor: Point;
  handleIn?: Point;
  handleOut?: Point;
  pathIndex: number;
  commandIndex: number;
};

export type OutlineSegment =
  | { kind: 'line'; from: Point; to: Point; pathIndex: number; commandIndex: number }
  | { kind: 'cubic'; from: Point; cp1: Point; cp2: Point; to: Point; pathIndex: number; commandIndex: number }
  | { kind: 'quadratic'; from: Point; cp: Point; to: Point; pathIndex: number; commandIndex: number };

export type ParsedPath = {
  id: string;
  pathIndex: number;
  source: string;
  sourceD?: string;
  anchors: AnchorPoint[];
  handles: HandlePair[];
  segments: OutlineSegment[];
  keyPoints: Point[];
  warnings: string[];
};

export type GeometryStats = {
  pathCount: number;
  commandCount: number;
  anchorCount: number;
  handleCount: number;
  warningCount: number;
  estimatedComplexity: ComplexityLevel;
};

export type LogoGeometry = {
  bounds: Bounds;
  paths: ParsedPath[];
  anchors: AnchorPoint[];
  handles: HandlePair[];
  outlineSegments: OutlineSegment[];
  keyPoints: Point[];
  stats: GeometryStats;
  warnings: string[];
};

export type Gridline = {
  id: string;
  kind: 'vertical' | 'horizontal' | 'diagonal';
  value?: number;
  from: Point;
  to: Point;
  score: number;
  source: string;
};
