import type { ComplexityLevel, SaferReferenceCandidate, SelectionValidation } from '../shared/types';
import {
  MODULE_PREFIX,
  OVERLAY_PREFIX,
  PLUGIN_NAME,
  PLUGIN_NAMESPACE
} from '../shared/branding';

export const MAX_INSPECT_NODES = 3000;
export const MAX_SAFER_SCAN_NODES = 500;

const VALID_ROOT_TYPES = new Set<string>([
  'VECTOR',
  'BOOLEAN_OPERATION',
  'GROUP',
  'FRAME',
  'COMPONENT',
  'INSTANCE',
  'RECTANGLE',
  'ELLIPSE',
  'POLYGON',
  'STAR',
  'LINE',
  'TEXT'
]);

const UNSUPPORTED_TYPES = new Set<string>(['CONNECTOR', 'WIDGET', 'SLICE', 'SECTION']);

export function getSelectedNode(): SceneNode | undefined {
  return figma.currentPage.selection[0];
}

export function validateSelection(): SelectionValidation {
  const selection = figma.currentPage.selection;
  const warnings: string[] = [];
  const errors: string[] = [];

  if (selection.length === 0) {
    return { ok: false, warnings, errors: ['Select a logo, vector, or group first.'] };
  }

  if (selection.length > 1) {
    return {
      ok: false,
      warnings,
      errors: [`Multiple selections are not supported in this MVP. Group the logo first, then run ${PLUGIN_NAME}.`]
    };
  }

  const node = selection[0];
  const bounds = getNodeBounds(node);

  if (isGridsmithGeneratedNode(node)) {
    return {
      ok: false,
      nodeId: node.id,
      nodeName: node.name,
      nodeType: node.type,
      width: bounds?.width,
      height: bounds?.height,
      warnings,
      errors: [`This is a generated ${PLUGIN_NAME} overlay. Select the original logo or vector artwork before generating again.`]
    };
  }

  if (!VALID_ROOT_TYPES.has(node.type)) {
    return {
      ok: false,
      nodeId: node.id,
      nodeName: node.name,
      nodeType: node.type,
      width: bounds?.width,
      height: bounds?.height,
      warnings,
      errors: [messageForUnsupportedNode(node)]
    };
  }

  const stats = inspectAndEstimateNodeTree(node, warnings, errors);
  const estimatedComplexity = stats.truncated
    ? 'complex'
    : estimateSelectionComplexity(stats.vectorLikeCount, stats.totalCount);

  if (stats.truncated) {
    warnings.push('Large selection. Results may be slow; select just the logo for best results.');
  } else if (estimatedComplexity === 'complex') {
    warnings.push('This logo is complex. Generated gridlines may be noisy; reducing Extend or disabling Diagonals can produce cleaner output.');
  }

  return {
    ok: errors.length === 0,
    nodeId: node.id,
    nodeName: node.name,
    nodeType: node.type,
    width: bounds?.width,
    height: bounds?.height,
    estimatedComplexity,
    saferCandidates: getSaferReferenceCandidates(node),
    warnings,
    errors
  };
}

export function getNodeBounds(node: SceneNode): { x: number; y: number; width: number; height: number } | undefined {
  const box = 'absoluteBoundingBox' in node ? node.absoluteBoundingBox : undefined;
  if (box) return { x: box.x, y: box.y, width: box.width, height: box.height };
  const sizable = node as SceneNode & { absoluteTransform?: Transform; width?: number; height?: number };
  if (sizable.absoluteTransform && typeof sizable.width === 'number' && typeof sizable.height === 'number') {
    return {
      x: sizable.absoluteTransform[0][2],
      y: sizable.absoluteTransform[1][2],
      width: sizable.width,
      height: sizable.height
    };
  }
  return undefined;
}

export function getSaferReferenceCandidates(root: SceneNode): SaferReferenceCandidate[] {
  const rootBounds = getNodeBounds(root);
  const ranked: Array<SaferReferenceCandidate & { score: number }> = [];
  let visited = 0;

  const visit = (node: SceneNode, depth: number) => {
    if (visited >= MAX_SAFER_SCAN_NODES) return;
    if (depth > 0 && isHiddenNode(node)) return;
    visited += 1;

    if (depth > 0 && isUsableSaferReference(node)) {
      const bounds = getNodeBounds(node);
      if (bounds && bounds.width > 0 && bounds.height > 0) {
        ranked.push({
          nodeId: node.id,
          name: node.name || node.type,
          nodeType: node.type,
          width: bounds.width,
          height: bounds.height,
          depth,
          isSelection: false,
          score: scoreSaferReference(node, bounds, rootBounds, depth)
        });
      }
    }

    if ('children' in node && depth < 5) {
      for (const child of node.children) {
        if (visited >= MAX_SAFER_SCAN_NODES) break;
        visit(child, depth + 1);
      }
    }
  };

  visit(root, 0);
  ranked.sort((a, b) => b.score - a.score || a.depth - b.depth || a.name.localeCompare(b.name));

  const candidates: SaferReferenceCandidate[] = ranked.slice(0, 30).map(({ score: _score, ...candidate }) => candidate);
  if (rootBounds && rootBounds.width > 0 && rootBounds.height > 0 && isUsableSaferReference(root)) {
    candidates.push({
      nodeId: root.id,
      name: `${root.name || root.type} (entire selection)`,
      nodeType: root.type,
      width: rootBounds.width,
      height: rootBounds.height,
      depth: 0,
      isSelection: true
    });
  }
  return candidates;
}

export function getSaferReferenceNode(root: SceneNode, nodeId?: string): SceneNode | undefined {
  if (!nodeId || root.id === nodeId) return root;
  if (!('children' in root)) return undefined;

  for (const child of root.children) {
    if (child.id === nodeId) return child;
    const nested = getSaferReferenceNode(child, nodeId);
    if (nested) return nested;
  }
  return undefined;
}

function isHiddenNode(node: SceneNode): boolean {
  return 'visible' in node && node.visible === false;
}

function isUsableSaferReference(node: SceneNode): boolean {
  return !isHiddenNode(node) && VALID_ROOT_TYPES.has(node.type) && 'exportAsync' in node && !isGridsmithGeneratedNode(node);
}

function scoreSaferReference(
  node: SceneNode,
  bounds: { width: number; height: number },
  rootBounds: { width: number; height: number } | undefined,
  depth: number
): number {
  const name = node.name.toLowerCase();
  const semantic = /(icon|mark|symbol|monogram|emblem|badge|spacing|clearance|safe|\bx\b)/.test(name) ? 100 : 0;
  const generic = /^(vector|group|frame|boolean|rectangle|ellipse|polygon|star)(\s+\d+)?$/i.test(node.name) ? -12 : 0;
  const aspectRatio = Math.min(bounds.width, bounds.height) / Math.max(bounds.width, bounds.height);
  const compactShape = aspectRatio * 24;
  const directChild = depth === 1 ? 28 : Math.max(0, 12 - depth * 2);
  const areaRatio = rootBounds
    ? (bounds.width * bounds.height) / Math.max(1, rootBounds.width * rootBounds.height)
    : 0;
  const usefulScale = areaRatio >= 0.01 && areaRatio <= 0.6 ? 18 : 0;
  return semantic + generic + compactShape + directChild + usefulScale;
}

function isGridsmithGeneratedNode(node: SceneNode): boolean {
  let current: BaseNode | null = node;
  while (current) {
    if (
      current.name.startsWith(OVERLAY_PREFIX) ||
      current.name.startsWith(MODULE_PREFIX)
    ) return true;
    if (
      typeof current.getSharedPluginData === 'function' &&
      current.getSharedPluginData(PLUGIN_NAMESPACE, 'originalNodeId')
    ) return true;
    current = current.parent;
  }
  return false;
}

function inspectAndEstimateNodeTree(
  root: SceneNode,
  _warnings: string[],
  errors: string[]
): { totalCount: number; vectorLikeCount: number; truncated: boolean } {
  let totalCount = 0;
  let vectorLikeCount = 0;
  let truncated = false;

  const visit = (node: SceneNode, depth: number) => {
    if (totalCount >= MAX_INSPECT_NODES) {
      truncated = true;
      return;
    }
    if (depth > 0 && isHiddenNode(node)) return;

    totalCount += 1;
    if (isVectorLike(node)) vectorLikeCount += 1;

    if (UNSUPPORTED_TYPES.has(node.type)) {
      errors.push(messageForUnsupportedNode(node));
      return;
    }

    if (isImageOnlyNode(node)) {
      errors.push('Raster images are not supported in v1. Use a vector logo or trace it first.');
      return;
    }

    if ('children' in node) {
      for (const child of node.children) {
        if (totalCount >= MAX_INSPECT_NODES) {
          truncated = true;
          break;
        }
        visit(child, depth + 1);
      }
    }
  };

  visit(root, 0);
  return { totalCount, vectorLikeCount, truncated };
}

function isImageOnlyNode(node: SceneNode): boolean {
  if (!('fills' in node)) return false;
  const fills = node.fills;
  if (fills === figma.mixed || !Array.isArray(fills) || fills.length === 0) return false;
  const visibleFills = fills.filter((fill) => (fill as Paint & { visible?: boolean }).visible !== false);
  return visibleFills.length > 0 && visibleFills.every((fill) => fill.type === 'IMAGE');
}

function messageForUnsupportedNode(node: SceneNode): string {
  if (node.type === 'RECTANGLE' && isImageOnlyNode(node)) return 'Raster images are not supported in v1. Use a vector logo or trace it first.';
  return `Unsupported selection type: ${node.type}. Select a vector logo, text layer, vector group, frame, or component.`;
}

function isVectorLike(node: SceneNode): boolean {
  return VALID_ROOT_TYPES.has(node.type) && !['GROUP', 'FRAME', 'COMPONENT', 'INSTANCE'].includes(node.type);
}

function estimateSelectionComplexity(vectorLikeCount: number, totalCount: number): ComplexityLevel {
  if (vectorLikeCount <= 10 && totalCount <= 20) return 'simple';
  if (vectorLikeCount <= 40 && totalCount <= 80) return 'medium';
  return 'complex';
}
