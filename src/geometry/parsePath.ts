import type { AnchorPoint, HandlePair, OutlineSegment, ParsedPath, Point } from './types';
import { applyMatrix, IDENTITY_MATRIX, type Matrix } from './transforms';
import { reflect } from './bezier';

const TOKEN_PATTERN = /[AaCcHhLlMmQqSsTtVvZz]|[-+]?(?:(?:\d*\.\d+)|(?:\d+\.?))(?:[eE][-+]?\d+)?/g;
const COMMANDS = new Set(['M', 'L', 'H', 'V', 'C', 'S', 'Q', 'T', 'A', 'Z']);

export function parsePathData(d: string, pathIndex = 0, matrix: Matrix = IDENTITY_MATRIX, source = 'path'): ParsedPath {
  const tokens = d.match(TOKEN_PATTERN) || [];
  let index = 0;
  let command = '';
  let commandIndex = 0;
  let current: Point = { x: 0, y: 0 };
  let subpathStart: Point = { x: 0, y: 0 };
  let previousCubicControl: Point | undefined;
  let previousQuadraticControl: Point | undefined;
  let previousWasCubic = false;
  let previousWasQuadratic = false;

  const anchors: AnchorPoint[] = [];
  const handles: HandlePair[] = [];
  const segments: OutlineSegment[] = [];
  const warnings: string[] = [];

  const isCommand = (token: string | undefined) => Boolean(token && /^[A-Za-z]$/.test(token));
  const hasNumber = () => index < tokens.length && !isCommand(tokens[index]);
  const read = () => Number(tokens[index++]);
  const toPoint = (x: number, y: number, relative: boolean): Point =>
    relative ? { x: current.x + x, y: current.y + y } : { x, y };
  const tx = (point: Point) => applyMatrix(point, matrix);
  const addAnchor = (point: Point, kind: AnchorPoint['kind']) => {
    anchors.push({
      id: `anchor-${pathIndex}-${commandIndex}-${anchors.length}`,
      point: tx(point),
      pathIndex,
      commandIndex,
      kind
    });
  };
  const addHandle = (anchor: Point, control: Point, direction: 'in' | 'out') => {
    handles.push({
      id: `handle-${pathIndex}-${commandIndex}-${handles.length}`,
      anchor: tx(anchor),
      handleIn: direction === 'in' ? tx(control) : undefined,
      handleOut: direction === 'out' ? tx(control) : undefined,
      pathIndex,
      commandIndex
    });
  };
  const resetPrevious = () => {
    previousCubicControl = undefined;
    previousQuadraticControl = undefined;
    previousWasCubic = false;
    previousWasQuadratic = false;
  };

  while (index < tokens.length) {
    if (isCommand(tokens[index])) command = tokens[index++];
    if (!command) break;

    const upper = command.toUpperCase();
    const relative = command !== upper;
    commandIndex += 1;

    if (!COMMANDS.has(upper)) {
      warnings.push(`Unsupported SVG path command "${command}" was skipped.`);
      index += 1;
      continue;
    }

    if (upper === 'Z') {
      segments.push({ kind: 'line', from: tx(current), to: tx(subpathStart), pathIndex, commandIndex });
      current = { ...subpathStart };
      addAnchor(current, 'close');
      resetPrevious();
      continue;
    }

    if (upper === 'M') {
      let first = true;
      while (hasNumber()) {
        const next = toPoint(read(), read(), relative);
        if (first) {
          current = next;
          subpathStart = next;
          addAnchor(current, 'move');
          first = false;
        } else {
          segments.push({ kind: 'line', from: tx(current), to: tx(next), pathIndex, commandIndex });
          current = next;
          addAnchor(current, 'line');
        }
      }
      resetPrevious();
      continue;
    }

    if (upper === 'L') {
      while (hasNumber()) {
        const next = toPoint(read(), read(), relative);
        segments.push({ kind: 'line', from: tx(current), to: tx(next), pathIndex, commandIndex });
        current = next;
        addAnchor(current, 'line');
      }
      resetPrevious();
      continue;
    }

    if (upper === 'H') {
      while (hasNumber()) {
        const value = read();
        const next = { x: relative ? current.x + value : value, y: current.y };
        segments.push({ kind: 'line', from: tx(current), to: tx(next), pathIndex, commandIndex });
        current = next;
        addAnchor(current, 'line');
      }
      resetPrevious();
      continue;
    }

    if (upper === 'V') {
      while (hasNumber()) {
        const value = read();
        const next = { x: current.x, y: relative ? current.y + value : value };
        segments.push({ kind: 'line', from: tx(current), to: tx(next), pathIndex, commandIndex });
        current = next;
        addAnchor(current, 'line');
      }
      resetPrevious();
      continue;
    }

    if (upper === 'C') {
      while (hasNumber()) {
        const from = current;
        const cp1 = toPoint(read(), read(), relative);
        const cp2 = toPoint(read(), read(), relative);
        const next = toPoint(read(), read(), relative);
        segments.push({ kind: 'cubic', from: tx(from), cp1: tx(cp1), cp2: tx(cp2), to: tx(next), pathIndex, commandIndex });
        addHandle(from, cp1, 'out');
        addHandle(next, cp2, 'in');
        current = next;
        previousCubicControl = cp2;
        previousQuadraticControl = undefined;
        previousWasCubic = true;
        previousWasQuadratic = false;
        addAnchor(current, 'curve');
      }
      continue;
    }

    if (upper === 'S') {
      while (hasNumber()) {
        const from = current;
        const cp1 = previousWasCubic && previousCubicControl ? reflect(previousCubicControl, current) : { ...current };
        const cp2 = toPoint(read(), read(), relative);
        const next = toPoint(read(), read(), relative);
        segments.push({ kind: 'cubic', from: tx(from), cp1: tx(cp1), cp2: tx(cp2), to: tx(next), pathIndex, commandIndex });
        addHandle(from, cp1, 'out');
        addHandle(next, cp2, 'in');
        current = next;
        previousCubicControl = cp2;
        previousQuadraticControl = undefined;
        previousWasCubic = true;
        previousWasQuadratic = false;
        addAnchor(current, 'curve');
      }
      continue;
    }

    if (upper === 'Q') {
      while (hasNumber()) {
        const from = current;
        const cp = toPoint(read(), read(), relative);
        const next = toPoint(read(), read(), relative);
        segments.push({ kind: 'quadratic', from: tx(from), cp: tx(cp), to: tx(next), pathIndex, commandIndex });
        addHandle(from, cp, 'out');
        addHandle(next, cp, 'in');
        current = next;
        previousQuadraticControl = cp;
        previousCubicControl = undefined;
        previousWasCubic = false;
        previousWasQuadratic = true;
        addAnchor(current, 'curve');
      }
      continue;
    }

    if (upper === 'T') {
      while (hasNumber()) {
        const from = current;
        const cp = previousWasQuadratic && previousQuadraticControl ? reflect(previousQuadraticControl, current) : { ...current };
        const next = toPoint(read(), read(), relative);
        segments.push({ kind: 'quadratic', from: tx(from), cp: tx(cp), to: tx(next), pathIndex, commandIndex });
        addHandle(from, cp, 'out');
        addHandle(next, cp, 'in');
        current = next;
        previousQuadraticControl = cp;
        previousCubicControl = undefined;
        previousWasCubic = false;
        previousWasQuadratic = true;
        addAnchor(current, 'curve');
      }
      continue;
    }

    if (upper === 'A') {
      while (hasNumber()) {
        read();
        read();
        read();
        read();
        read();
        const next = toPoint(read(), read(), relative);
        segments.push({ kind: 'line', from: tx(current), to: tx(next), pathIndex, commandIndex });
        current = next;
        addAnchor(current, 'line');
      }
      warnings.push('Arc commands were approximated as straight segments in this MVP.');
      resetPrevious();
    }
  }

  return {
    id: `path-${pathIndex}`,
    pathIndex,
    source,
    sourceD: d,
    anchors,
    handles,
    segments,
    keyPoints: [],
    warnings
  };
}
