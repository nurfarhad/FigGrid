import type { ComplexityLevel, SelectionValidation } from '../shared/types';
import {
  LEGACY_MODULE_PREFIX,
  LEGACY_OVERLAY_PREFIX,
  LEGACY_PLUGIN_NAMESPACE,
  MODULE_PREFIX,
  OVERLAY_PREFIX,
  PLUGIN_NAME,
  PLUGIN_NAMESPACE
} from '../shared/branding';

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
  'LINE'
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

  if (isFigGridGeneratedNode(node)) {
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

  inspectNodeTree(node, warnings, errors);

  const stats = estimateNodeStats(node);
  const estimatedComplexity = estimateSelectionComplexity(stats.vectorLikeCount, stats.totalCount);
  if (estimatedComplexity === 'complex') {
    warnings.push('This logo is complex. Generated gridlines may be noisy; Simple density can produce cleaner output.');
  }

  return {
    ok: errors.length === 0,
    nodeId: node.id,
    nodeName: node.name,
    nodeType: node.type,
    width: bounds?.width,
    height: bounds?.height,
    estimatedComplexity,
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

function isFigGridGeneratedNode(node: SceneNode): boolean {
  let current: BaseNode | null = node;
  while (current) {
    if (
      current.name.startsWith(OVERLAY_PREFIX) ||
      current.name.startsWith(MODULE_PREFIX) ||
      current.name.startsWith(LEGACY_OVERLAY_PREFIX) ||
      current.name.startsWith(LEGACY_MODULE_PREFIX)
    ) return true;
    if (
      typeof current.getSharedPluginData === 'function' &&
      (current.getSharedPluginData(PLUGIN_NAMESPACE, 'originalNodeId') || current.getSharedPluginData(LEGACY_PLUGIN_NAMESPACE, 'originalNodeId'))
    ) return true;
    current = current.parent;
  }
  return false;
}

function inspectNodeTree(node: SceneNode, warnings: string[], errors: string[]): void {
  if (node.type === 'TEXT') {
    errors.push('This selection contains live text. Convert text to outlines before generating a construction grid.');
    return;
  }

  if (UNSUPPORTED_TYPES.has(node.type)) {
    errors.push(messageForUnsupportedNode(node));
    return;
  }

  if (isImageOnlyNode(node)) {
    errors.push('Raster images are not supported in v1. Use a vector logo or trace it first.');
    return;
  }

  if ('children' in node) {
    for (const child of node.children) inspectNodeTree(child, warnings, errors);
  }
}

function isImageOnlyNode(node: SceneNode): boolean {
  if (!('fills' in node)) return false;
  const fills = node.fills;
  if (fills === figma.mixed || !Array.isArray(fills) || fills.length === 0) return false;
  const visibleFills = fills.filter((fill) => (fill as Paint & { visible?: boolean }).visible !== false);
  return visibleFills.length > 0 && visibleFills.every((fill) => fill.type === 'IMAGE');
}

function messageForUnsupportedNode(node: SceneNode): string {
  if (node.type === 'TEXT') return 'This selection contains live text. Convert text to outlines before generating a construction grid.';
  if (node.type === 'RECTANGLE' && isImageOnlyNode(node)) return 'Raster images are not supported in v1. Use a vector logo or trace it first.';
  return `Unsupported selection type: ${node.type}. Select a vector logo, vector group, frame, or component.`;
}

function estimateNodeStats(node: SceneNode): { totalCount: number; vectorLikeCount: number } {
  let totalCount = 1;
  let vectorLikeCount = isVectorLike(node) ? 1 : 0;
  if ('children' in node) {
    for (const child of node.children) {
      const childStats = estimateNodeStats(child);
      totalCount += childStats.totalCount;
      vectorLikeCount += childStats.vectorLikeCount;
    }
  }
  return { totalCount, vectorLikeCount };
}

function isVectorLike(node: SceneNode): boolean {
  return VALID_ROOT_TYPES.has(node.type) && !['GROUP', 'FRAME', 'COMPONENT', 'INSTANCE'].includes(node.type);
}

function estimateSelectionComplexity(vectorLikeCount: number, totalCount: number): ComplexityLevel {
  if (vectorLikeCount <= 10 && totalCount <= 20) return 'simple';
  if (vectorLikeCount <= 40 && totalCount <= 80) return 'medium';
  return 'complex';
}
