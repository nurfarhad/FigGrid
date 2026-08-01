import type { GenerationSettings, GenerationResult } from '../shared/types';
import type { Gridline, LogoGeometry, OutlineSegment, Point } from '../geometry/types';
import { generateGridlines } from '../geometry/gridlines';
import { solidPaint, applyStroke } from './figmaStyles';
import {
  LEGACY_OVERLAY_PREFIX,
  LEGACY_PLUGIN_NAMESPACE,
  MODULE_PREFIX,
  OVERLAY_PREFIX,
  PLUGIN_NAMESPACE
} from '../shared/branding';

const ORIGINAL_ARTWORK_COLOR = '#bfbfbf';

type OverlayContext = {
  selectedNode: SceneNode;
  selectedNodeName: string;
  geometry: LogoGeometry;
  settings: GenerationSettings;
};

type CircleGuide = {
  center: Point;
  radius: number;
  error: number;
  pathIndex: number;
  commandIndex: number;
};

type EditablePaintNode = SceneNode & {
  fills?: readonly Paint[] | typeof figma.mixed;
  strokes?: readonly Paint[] | typeof figma.mixed;
};

export function clearFigGridOverlays(originalNodeId?: string): number {
  const overlays = figma.currentPage.findAll((node) => {
    const isNamedOverlay = node.name.startsWith(OVERLAY_PREFIX) || node.name.startsWith(LEGACY_OVERLAY_PREFIX);
    const sharedOriginal = node.getSharedPluginData(PLUGIN_NAMESPACE, 'originalNodeId');
    const legacySharedOriginal = node.getSharedPluginData(LEGACY_PLUGIN_NAMESPACE, 'originalNodeId');
    if (originalNodeId) {
      return sharedOriginal === originalNodeId || legacySharedOriginal === originalNodeId || (isNamedOverlay && !sharedOriginal && !legacySharedOriginal);
    }
    return isNamedOverlay || Boolean(sharedOriginal) || Boolean(legacySharedOriginal);
  });

  for (const overlay of overlays) overlay.remove();
  return overlays.length;
}

export function createOverlay(context: OverlayContext): GenerationResult {
  const { selectedNode, selectedNodeName, geometry, settings } = context;
  if (settings.output.clearPrevious) clearFigGridOverlays(selectedNode.id);

  const offset = placementOffset(geometry, settings);
  const moduleGroups: SceneNode[] = [];
  const warnings = [...geometry.warnings];
  let anchorsCreated = 0;
  let handlesCreated = 0;
  let outlinesCreated = 0;
  let circleGuidesCreated = 0;
  let gridlinesCreated = 0;

  const tab = settings.activeTab || 'grider';

  if (tab === 'boxer') {
    const nodes = createBoxerOverlayNodes(geometry, settings, offset);
    gridlinesCreated = nodes.length;
    const group = groupIfAny(nodes, `${MODULE_PREFIX} Boxer Grid`);
    if (group) moduleGroups.push(group);
  } else if (tab === 'outer') {
    const nodes = createOuterOverlayNodes(geometry, settings, offset);
    gridlinesCreated = nodes.length;
    const group = groupIfAny(nodes, `${MODULE_PREFIX} Outer SafeZone`);
    if (group) moduleGroups.push(group);
  } else {
    // Grider Mode (default)
    if (settings.modules.gridlines) {
      const gridlines = generateGridlines(offsetGeometry(geometry, offset), settings);
      const nodes = createGridlineNodes(gridlines, settings);
      gridlinesCreated = nodes.length;
      const group = groupIfAny(nodes, `${MODULE_PREFIX} Gridlines`);
      if (group) moduleGroups.push(group);
    }

    if (settings.modules.outlines) {
      const outlineNode = createOutlineNode(geometry, settings, offset);
      if (outlineNode) {
        outlinesCreated = geometry.outlineSegments.length;
        const outlineNodes = [outlineNode];
        const circleNodes = createCircleGuideNodes(geometry, settings, offset);
        circleGuidesCreated = circleNodes.length;
        const circleGroup = groupIfAny(circleNodes, `${MODULE_PREFIX} Circles`);
        if (circleGroup) outlineNodes.push(circleGroup);
        const group = groupIfAny(outlineNodes, `${MODULE_PREFIX} Outlines`);
        if (group) moduleGroups.push(group);
      }
    }

    if (settings.modules.handles) {
      const nodes = createHandleNodes(geometry, settings, offset);
      handlesCreated = nodes.length;
      const group = groupIfAny(nodes, `${MODULE_PREFIX} Handles`);
      if (group) moduleGroups.push(group);
    }

    if (settings.modules.anchors) {
      const nodes = createAnchorNodes(geometry, settings, offset);
      anchorsCreated = nodes.length;
      const group = groupIfAny(nodes, `${MODULE_PREFIX} Anchors`);
      if (group) moduleGroups.push(group);
    }
  }

  if (moduleGroups.length === 0) {
    throw new Error('No overlay nodes were created. Try enabling at least one module or using a simpler vector logo.');
  }

  const parent = selectedNode.parent || figma.currentPage;
  const overlayGroup = figma.group(moduleGroups, parent);
  overlayGroup.name = `${OVERLAY_PREFIX} ${selectedNodeName}`;
  overlayGroup.setSharedPluginData(PLUGIN_NAMESPACE, 'originalNodeId', selectedNode.id);
  overlayGroup.setSharedPluginData(PLUGIN_NAMESPACE, 'generatedAt', new Date().toISOString());
  overlayGroup.setSharedPluginData(PLUGIN_NAMESPACE, 'settings', JSON.stringify(settings));
  overlayGroup.locked = settings.output.lockOverlay;

  const nodeIndex = parent.children.indexOf(selectedNode);
  if (nodeIndex !== -1 && parent.children.length > 1) {
    parent.insertChild(nodeIndex + 1, overlayGroup);
  }

  recolorOriginalArtwork(selectedNode);
  figma.currentPage.selection = [selectedNode];

  return {
    overlayGroupId: overlayGroup.id,
    anchorsCreated,
    handlesCreated,
    outlinesCreated,
    circleGuidesCreated,
    gridlinesCreated,
    warnings
  };
}

function placementOffset(geometry: LogoGeometry, settings: GenerationSettings): Point {
  if (settings.output.placeMode !== 'beside-original') return { x: 0, y: 0 };
  return { x: geometry.bounds.width + settings.output.offsetX, y: 0 };
}

function addOffset(point: Point, offset: Point): Point {
  return { x: point.x + offset.x, y: point.y + offset.y };
}

function createAnchorNodes(geometry: LogoGeometry, settings: GenerationSettings, offset: Point): SceneNode[] {
  const size = settings.style.pointSize;
  return geometry.anchors.slice(0, 500).map((anchor) => {
    const point = addOffset(anchor.point, offset);
    const node = figma.createRectangle();
    node.name = `Anchor ${anchor.pathIndex}:${anchor.commandIndex}`;
    node.resize(size, size);
    node.x = point.x - size / 2;
    node.y = point.y - size / 2;
    node.cornerRadius = 0;
    node.fills = [solidPaint(settings.style.anchorColor, settings.style.opacity)];
    applyStroke(node, settings.style.anchorStrokeColor, Math.max(0.5, settings.style.strokeWidth), settings.style.opacity);
    node.strokeAlign = 'OUTSIDE';
    return node;
  });
}

function createHandleNodes(geometry: LogoGeometry, settings: GenerationSettings, offset: Point): SceneNode[] {
  const nodes: SceneNode[] = [];
  const pointSize = Math.max(3, settings.style.pointSize * 0.72);
  const handleLimit = geometry.handles.slice(0, 500);

  for (const handle of handleLimit) {
    for (const control of [handle.handleIn, handle.handleOut]) {
      if (!control) continue;
      const anchor = addOffset(handle.anchor, offset);
      const point = addOffset(control, offset);
      const line = createSvgLineNode(anchor, point, settings.style.handleColor, settings.style.strokeWidth, settings.style.opacity, `Handle line ${handle.pathIndex}:${handle.commandIndex}`);
      nodes.push(line);

      const marker = figma.createEllipse();
      marker.name = `Handle point ${handle.pathIndex}:${handle.commandIndex}`;
      marker.resize(pointSize, pointSize);
      marker.x = point.x - pointSize / 2;
      marker.y = point.y - pointSize / 2;
      marker.fills = [solidPaint('#ffffff', settings.style.opacity)];
      applyStroke(marker, settings.style.handleColor, Math.max(0.5, settings.style.strokeWidth), settings.style.opacity);
      marker.strokeAlign = 'OUTSIDE';
      nodes.push(marker);
    }
  }

  return nodes;
}

function createGridlineNodes(gridlines: Gridline[], settings: GenerationSettings): SceneNode[] {
  return gridlines.map((gridline) =>
    createSvgLineNode(
      gridline.from,
      gridline.to,
      settings.style.gridlineColor || settings.style.guideColor,
      settings.style.strokeWidth,
      settings.style.opacity,
      `Gridline ${gridline.kind}`
    )
  );
}

function recolorOriginalArtwork(node: SceneNode): void {
  if (shouldRecolorNode(node)) recolorPaints(node);

  if ('children' in node) {
    for (const child of node.children) recolorOriginalArtwork(child);
  }
}

function shouldRecolorNode(node: SceneNode): boolean {
  return !['GROUP', 'FRAME', 'COMPONENT', 'INSTANCE', 'TEXT', 'SLICE', 'SECTION'].includes(node.type);
}

function recolorPaints(node: SceneNode): void {
  const paint = solidPaint(ORIGINAL_ARTWORK_COLOR, 1);
  const paintNode = node as EditablePaintNode;

  try {
    if (paintNode.fills && hasVisibleNonImagePaints(paintNode.fills)) {
      paintNode.fills = [paint];
    }
  } catch {
    // Some nodes inside instances or locked components may reject paint edits.
  }

  try {
    if (paintNode.strokes && hasVisiblePaints(paintNode.strokes)) {
      paintNode.strokes = [paint];
    }
  } catch {
    // Recoloring the original is a best-effort presentation step.
  }
}

function hasVisibleNonImagePaints(paints: readonly Paint[] | typeof figma.mixed): paints is readonly Paint[] {
  return Array.isArray(paints) && paints.some((paint) => paint.visible !== false && paint.type !== 'IMAGE');
}

function hasVisiblePaints(paints: readonly Paint[] | typeof figma.mixed): paints is readonly Paint[] {
  return Array.isArray(paints) && paints.some((paint) => paint.visible !== false);
}

function createCircleGuideNodes(geometry: LogoGeometry, settings: GenerationSettings, offset: Point): SceneNode[] {
  return detectCircleGuides(geometry).map((circle, index) => {
    const center = addOffset(circle.center, offset);
    const diameter = circle.radius * 2;
    const node = figma.createEllipse();
    node.name = `Circle guide ${index + 1}`;
    node.resize(diameter, diameter);
    node.x = center.x - circle.radius;
    node.y = center.y - circle.radius;
    node.fills = [];
    applyStroke(node, settings.style.outlineColor, Math.max(0.5, settings.style.strokeWidth), settings.style.opacity);
    node.strokeAlign = 'CENTER';
    return node;
  });
}

function detectCircleGuides(geometry: LogoGeometry): CircleGuide[] {
  const maxRadius = Math.max(geometry.bounds.width, geometry.bounds.height) * 1.5;
  const circles: CircleGuide[] = [];

  for (const segment of geometry.outlineSegments) {
    if (segment.kind === 'line') continue;

    const circle = circleGuideFromSegment(segment, maxRadius);
    if (!circle) continue;

    const duplicate = circles.some((existing) =>
      distance(existing.center, circle.center) <= Math.max(2, Math.min(existing.radius, circle.radius) * 0.08) &&
      Math.abs(existing.radius - circle.radius) <= Math.max(2, Math.min(existing.radius, circle.radius) * 0.08)
    );
    if (!duplicate) circles.push(circle);
  }

  return circles.slice(0, 80);
}

function circleGuideFromSegment(segment: Extract<OutlineSegment, { kind: 'cubic' | 'quadratic' }>, maxRadius: number): CircleGuide | undefined {
  const from = pointOnSegment(segment, 0);
  const mid = pointOnSegment(segment, 0.5);
  const to = pointOnSegment(segment, 1);
  const circle = circleFromThreePoints(from, mid, to);
  if (!circle) return undefined;

  const { center, radius } = circle;
  if (radius < 2 || radius > maxRadius) return undefined;

  const chord = distance(from, to);
  const angle = 2 * Math.asin(clamp(chord / (2 * radius), 0, 1));
  if (angle < Math.PI / 6 || angle > Math.PI * 1.05) return undefined;

  const samples = [0, 0.125, 0.25, 0.5, 0.75, 0.875, 1].map((t) => pointOnSegment(segment, t));
  const maxError = Math.max(...samples.map((point) => Math.abs(distance(point, center) - radius)));
  const normalizedError = maxError / radius;
  if (normalizedError > 0.06) return undefined;

  return {
    center,
    radius,
    error: normalizedError,
    pathIndex: segment.pathIndex,
    commandIndex: segment.commandIndex
  };
}

function pointOnSegment(segment: Extract<OutlineSegment, { kind: 'cubic' | 'quadratic' }>, t: number): Point {
  if (segment.kind === 'quadratic') {
    return {
      x: quadraticAt(segment.from.x, segment.cp.x, segment.to.x, t),
      y: quadraticAt(segment.from.y, segment.cp.y, segment.to.y, t)
    };
  }

  return {
    x: cubicAt(segment.from.x, segment.cp1.x, segment.cp2.x, segment.to.x, t),
    y: cubicAt(segment.from.y, segment.cp1.y, segment.cp2.y, segment.to.y, t)
  };
}

function circleFromThreePoints(a: Point, b: Point, c: Point): { center: Point; radius: number } | undefined {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 0.001) return undefined;

  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  const center = {
    x: (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d,
    y: (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d
  };
  const radius = distance(center, a);
  return Number.isFinite(radius) ? { center, radius } : undefined;
}

function quadraticAt(p0: number, p1: number, p2: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2;
}

function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function createOutlineNode(geometry: LogoGeometry, settings: GenerationSettings, offset: Point): SceneNode | undefined {
  if (geometry.outlineSegments.length === 0) return undefined;

  const padding = Math.max(4, settings.style.strokeWidth * 2);
  const localBounds = {
    minX: geometry.bounds.minX + offset.x - padding,
    minY: geometry.bounds.minY + offset.y - padding,
    width: Math.max(1, geometry.bounds.width + padding * 2),
    height: Math.max(1, geometry.bounds.height + padding * 2)
  };
  const d = geometry.outlineSegments
    .map((segment) => {
      if (segment.kind === 'line') {
        const from = toLocal(addOffset(segment.from, offset), localBounds);
        const to = toLocal(addOffset(segment.to, offset), localBounds);
        return `M ${round(from.x)} ${round(from.y)} L ${round(to.x)} ${round(to.y)}`;
      }

      if (segment.kind === 'quadratic') {
        const from = toLocal(addOffset(segment.from, offset), localBounds);
        const cp = toLocal(addOffset(segment.cp, offset), localBounds);
        const to = toLocal(addOffset(segment.to, offset), localBounds);
        return `M ${round(from.x)} ${round(from.y)} Q ${round(cp.x)} ${round(cp.y)} ${round(to.x)} ${round(to.y)}`;
      }

      const from = toLocal(addOffset(segment.from, offset), localBounds);
      const cp1 = toLocal(addOffset(segment.cp1, offset), localBounds);
      const cp2 = toLocal(addOffset(segment.cp2, offset), localBounds);
      const to = toLocal(addOffset(segment.to, offset), localBounds);
      return `M ${round(from.x)} ${round(from.y)} C ${round(cp1.x)} ${round(cp1.y)} ${round(cp2.x)} ${round(cp2.y)} ${round(to.x)} ${round(to.y)}`;
    })
    .join(' ');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${round(localBounds.width)}" height="${round(localBounds.height)}" viewBox="0 0 ${round(localBounds.width)} ${round(localBounds.height)}"><path d="${d}" fill="none" stroke="${settings.style.outlineColor}" stroke-width="${round(settings.style.strokeWidth)}" stroke-linecap="round" stroke-linejoin="round" opacity="${round(settings.style.opacity)}"/></svg>`;
  return createUnframedSvgNode(svg, localBounds.minX, localBounds.minY, 'FigGrid outline');
}

function toLocal(point: Point, bounds: { minX: number; minY: number }): Point {
  return { x: point.x - bounds.minX, y: point.y - bounds.minY };
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function createSvgLineNode(from: Point, to: Point, color: string, width: number, opacity: number, name: string): SceneNode {
  const padding = Math.max(4, width * 2);
  const minX = Math.min(from.x, to.x) - padding;
  const minY = Math.min(from.y, to.y) - padding;
  const svgWidth = Math.max(Math.abs(to.x - from.x) + padding * 2, padding * 2 + width);
  const svgHeight = Math.max(Math.abs(to.y - from.y) + padding * 2, padding * 2 + width);
  const start = { x: from.x - minX, y: from.y - minY };
  const end = { x: to.x - minX, y: to.y - minY };
  const d = `M ${round(start.x)} ${round(start.y)} L ${round(end.x)} ${round(end.y)}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${round(svgWidth)}" height="${round(svgHeight)}" viewBox="0 0 ${round(svgWidth)} ${round(svgHeight)}"><path d="${d}" fill="none" stroke="${color}" stroke-width="${round(width)}" stroke-linecap="butt" opacity="${round(opacity)}"/></svg>`;
  return createUnframedSvgNode(svg, minX, minY, name);
}

function createUnframedSvgNode(svg: string, x: number, y: number, name: string): SceneNode {
  let node: SceneNode = figma.createNodeFromSvg(svg);
  node.x = x;
  node.y = y;

  while ('children' in node && node.children.length === 1) {
    const child = node.children[0] as SceneNode;
    const childX = node.x + child.x;
    const childY = node.y + child.y;
    figma.currentPage.appendChild(child);
    child.x = childX;
    child.y = childY;
    node.remove();
    node = child;
  }

  node.name = name;
  if ('clipsContent' in node) node.clipsContent = false;
  return node;
}

function groupIfAny(nodes: SceneNode[], name: string): GroupNode | undefined {
  if (nodes.length === 0) return undefined;
  const group = figma.group(nodes, figma.currentPage);
  group.name = name;
  return group;
}

function offsetGeometry(geometry: LogoGeometry, offset: Point): LogoGeometry {
  if (offset.x === 0 && offset.y === 0) return geometry;
  const mapPoint = (point: Point) => addOffset(point, offset);
  return {
    ...geometry,
    bounds: {
      ...geometry.bounds,
      x: geometry.bounds.x + offset.x,
      y: geometry.bounds.y + offset.y,
      minX: geometry.bounds.minX + offset.x,
      minY: geometry.bounds.minY + offset.y,
      maxX: geometry.bounds.maxX + offset.x,
      maxY: geometry.bounds.maxY + offset.y,
      centerX: geometry.bounds.centerX + offset.x,
      centerY: geometry.bounds.centerY + offset.y
    },
    anchors: geometry.anchors.map((anchor) => ({ ...anchor, point: mapPoint(anchor.point) })),
    handles: geometry.handles.map((handle) => ({
      ...handle,
      anchor: mapPoint(handle.anchor),
      handleIn: handle.handleIn ? mapPoint(handle.handleIn) : undefined,
      handleOut: handle.handleOut ? mapPoint(handle.handleOut) : undefined
    })),
    outlineSegments: geometry.outlineSegments.map((segment) => {
      if (segment.kind === 'line') return { ...segment, from: mapPoint(segment.from), to: mapPoint(segment.to) };
      if (segment.kind === 'quadratic') return { ...segment, from: mapPoint(segment.from), cp: mapPoint(segment.cp), to: mapPoint(segment.to) };
      return { ...segment, from: mapPoint(segment.from), cp1: mapPoint(segment.cp1), cp2: mapPoint(segment.cp2), to: mapPoint(segment.to) };
    }),
    keyPoints: geometry.keyPoints.map(mapPoint)
  };
}

function createBoxerOverlayNodes(geometry: LogoGeometry, settings: GenerationSettings, offset: Point): SceneNode[] {
  const nodes: SceneNode[] = [];
  const boxer = settings.boxer;
  const bounds = geometry.bounds;

  const baseDimension = Math.min(bounds.width, bounds.height);
  const boxSize = Math.max(4, baseDimension * (boxer.boxSizePercent || 0.1));
  const extend = Math.max(0, baseDimension * (boxer.extendPercent || 0));

  const startX = bounds.minX + offset.x - extend;
  const endX   = bounds.maxX + offset.x + extend;
  const startY = bounds.minY + offset.y - extend;
  const endY   = bounds.maxY + offset.y + extend;

  const width  = endX - startX;
  const height = endY - startY;

  // Vertical lines
  for (let x = startX; x <= endX + 0.5; x += boxSize) {
    nodes.push(createSvgLineNode(
      { x, y: startY },
      { x, y: endY },
      boxer.gridColor || '#FDAD78',
      boxer.strokeWidth || 1,
      boxer.opacity || 0.8,
      'Boxer Gridline V'
    ));
  }

  // Horizontal lines
  for (let y = startY; y <= endY + 0.5; y += boxSize) {
    nodes.push(createSvgLineNode(
      { x: startX, y },
      { x: endX, y },
      boxer.gridColor || '#FDAD78',
      boxer.strokeWidth || 1,
      boxer.opacity || 0.8,
      'Boxer Gridline H'
    ));
  }

  return nodes;
}

function createOuterOverlayNodes(geometry: LogoGeometry, settings: GenerationSettings, offset: Point): SceneNode[] {
  const nodes: SceneNode[] = [];
  const outer = settings.outer;
  const bounds = geometry.bounds;

  const baseDimension = Math.min(bounds.width, bounds.height);
  const margin = Math.max(2, baseDimension * (outer.marginPercent || 0.25));

  const x = bounds.minX + offset.x - margin;
  const y = bounds.minY + offset.y - margin;
  const w = bounds.width + margin * 2;
  const h = bounds.height + margin * 2;

  // Outer Safe Zone Boundary Rectangle
  if (outer.showOuterBorder !== false) {
    const borderNode = figma.createRectangle();
    borderNode.name = 'Outer Safe Zone Boundary';
    borderNode.resize(w, h);
    borderNode.x = x;
    borderNode.y = y;
    borderNode.fills = [];
    applyStroke(borderNode, outer.borderColor || '#FDAD78', Math.max(0.5, outer.strokeWidth || 1), outer.opacity || 0.9);
    borderNode.strokeAlign = 'OUTSIDE';
    borderNode.dashPattern = [4, 4];
    nodes.push(borderNode);
  }

  // Shaded Corner Clearance Boxes
  if (outer.showCornerBoxes !== false && margin > 1) {
    const cornerPositions = [
      { cx: x, cy: y, name: 'Safe Zone Top-Left' },
      { cx: x + w - margin, cy: y, name: 'Safe Zone Top-Right' },
      { cx: x, cy: y + h - margin, name: 'Safe Zone Bottom-Left' },
      { cx: x + w - margin, cy: y + h - margin, name: 'Safe Zone Bottom-Right' },
    ];

    for (const corner of cornerPositions) {
      const cornerNode = figma.createRectangle();
      cornerNode.name = corner.name;
      cornerNode.resize(margin, margin);
      cornerNode.x = corner.cx;
      cornerNode.y = corner.cy;
      cornerNode.fills = [solidPaint(outer.cornerColor || '#3d3d3d', 0.45)];
      applyStroke(cornerNode, outer.borderColor || '#FDAD78', 0.8, 0.6);
      cornerNode.strokeAlign = 'INSIDE';
      nodes.push(cornerNode);
    }
  }

  return nodes;
}
