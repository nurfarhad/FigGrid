import { afterEach, describe, expect, it, vi } from 'vitest';
import { exportForGeometry } from '../../src/main/figmaExport';
import { buildLineVectorGeometry, createOverlay, resolveOverlayParent } from '../../src/main/figmaOverlay';
import { MAX_INSPECT_NODES, MAX_SAFER_SCAN_NODES, validateSelection } from '../../src/main/figmaSelection';
import { cloneDefaultSettings, MAX_ANCHORS, MAX_HANDLES } from '../../src/shared/defaults';
import type { LogoGeometry } from '../../src/geometry/types';

type MockNode = {
  id: string;
  name: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible?: boolean;
  parent: MockNode | null;
  children: MockNode[];
  fills?: unknown;
  strokes?: unknown;
  effects?: unknown;
  strokeWeight?: number;
  strokeAlign?: string;
  strokeCap?: string;
  cornerRadius?: number;
  dashPattern?: number[];
  opacity?: number;
  clipsContent?: boolean;
  locked?: boolean;
  layoutMode?: string;
  layoutPositioning?: string;
  vectorPaths?: Array<{ windingRule: string; data: string }>;
  characters?: string;
  hasMissingFont?: boolean;
  removed?: boolean;
  absoluteTransform: [[number, number, number], [number, number, number]];
  relativeTransform: [[number, number, number], [number, number, number]];
  absoluteBoundingBox?: { x: number; y: number; width: number; height: number } | null;
  absoluteRenderBounds?: { x: number; y: number; width: number; height: number } | null;
  sharedData?: Map<string, string>;
  appendChild: (child: MockNode) => void;
  insertChild: (index: number, child: MockNode) => void;
  remove: () => void;
  resize: (w: number, h: number) => void;
  getSharedPluginData: (ns: string, key: string) => string;
  setSharedPluginData: (ns: string, key: string, val: string) => void;
  getRangeAllFontNames?: (start: number, end: number) => Array<{ family: string; style: string }>;
  clone?: () => MockNode;
  detachInstance?: () => MockNode;
  exportAsync?: (opts: unknown) => Promise<Uint8Array>;
  findAll?: (predicate: (node: MockNode) => boolean) => MockNode[];
};

let idCounter = 1;

function makeNode(type: string, opts: Partial<MockNode> = {}): MockNode {
  const x = opts.x ?? 0;
  const y = opts.y ?? 0;
  const width = opts.width ?? 100;
  const height = opts.height ?? 100;
  const shared = new Map<string, string>();
  const node: MockNode = {
    id: opts.id ?? `node-${idCounter++}`,
    name: opts.name ?? type,
    type,
    x,
    y,
    width,
    height,
    visible: opts.visible ?? true,
    parent: null,
    children: [],
    fills: opts.fills ?? [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, visible: true }],
    strokes: opts.strokes ?? [],
    effects: opts.effects ?? [],
    removed: false,
    absoluteTransform: opts.absoluteTransform ?? [[1, 0, x], [0, 1, y]],
    relativeTransform: opts.relativeTransform ?? [[1, 0, x], [0, 1, y]],
    absoluteBoundingBox: opts.absoluteBoundingBox !== undefined ? opts.absoluteBoundingBox : { x, y, width, height },
    absoluteRenderBounds: opts.absoluteRenderBounds !== undefined ? opts.absoluteRenderBounds : { x, y, width, height },
    sharedData: shared,
    appendChild(child: MockNode) {
      if (child.parent) {
        child.parent.children = child.parent.children.filter((c) => c !== child);
      }
      child.parent = this;
      this.children.push(child);
    },
    insertChild(index: number, child: MockNode) {
      if (child.parent) {
        child.parent.children = child.parent.children.filter((c) => c !== child);
      }
      child.parent = this;
      this.children.splice(index, 0, child);
    },
    remove() {
      this.removed = true;
      if (this.parent) {
        this.parent.children = this.parent.children.filter((c) => c !== this);
      }
      this.parent = null;
    },
    resize(w: number, h: number) {
      this.width = w;
      this.height = h;
    },
    getSharedPluginData(ns: string, key: string) {
      return shared.get(`${ns}:${key}`) ?? '';
    },
    setSharedPluginData(ns: string, key: string, val: string) {
      shared.set(`${ns}:${key}`, val);
    },
    ...opts
  };
  if (opts.children) {
    node.children = [];
    for (const child of opts.children) node.appendChild(child);
  }
  return node;
}

function setupMockFigma(selection: MockNode[] = []) {
  const page = makeNode('PAGE', { id: 'page-1', name: 'Page 1' });
  page.findAll = (predicate: (node: MockNode) => boolean) => {
    const out: MockNode[] = [];
    const walk = (n: MockNode) => {
      for (const child of n.children) {
        if (predicate(child)) out.push(child);
        walk(child);
      }
    };
    walk(page);
    return out;
  };

  const mockFigma = {
    mixed: Symbol('mixed'),
    currentPage: Object.assign(page, { selection }),
    createRectangle: () => {
      const r = makeNode('RECTANGLE');
      page.appendChild(r);
      return r;
    },
    createEllipse: () => {
      const e = makeNode('ELLIPSE');
      page.appendChild(e);
      return e;
    },
    createVector: () => {
      const v = makeNode('VECTOR');
      page.appendChild(v);
      return v;
    },
    createNodeFromSvg: () => {
      const f = makeNode('FRAME');
      page.appendChild(f);
      return f;
    },
    group: (nodes: MockNode[], parent: MockNode) => {
      const minX = Math.min(...nodes.map((n) => n.x));
      const minY = Math.min(...nodes.map((n) => n.y));
      const g = makeNode('GROUP', { x: minX, y: minY });
      for (const n of nodes) g.appendChild(n);
      parent.appendChild(g);
      return g;
    },
    loadFontAsync: vi.fn().mockResolvedValue(undefined)
  };

  (globalThis as Record<string, unknown>).figma = mockFigma;
  return { page, mockFigma };
}

function makeSimpleGeometry(anchorCount = 4, handleCount = 0): LogoGeometry {
  const anchors = Array.from({ length: anchorCount }, (_, index) => ({
    id: `a-${index}`,
    point: { x: 100 + index, y: 200 + index },
    pathIndex: 0,
    commandIndex: index,
    kind: 'line' as const
  }));
  const handles = Array.from({ length: handleCount }, (_, index) => ({
    id: `h-${index}`,
    anchor: { x: 100 + index, y: 200 },
    handleOut: { x: 110 + index, y: 210 },
    pathIndex: 0,
    commandIndex: index
  }));
  return {
    bounds: { x: 100, y: 200, width: 80, height: 60, minX: 100, minY: 200, maxX: 180, maxY: 260, centerX: 140, centerY: 230 },
    paths: [],
    anchors,
    handles,
    outlineSegments: [{ kind: 'line', from: { x: 100, y: 200 }, to: { x: 180, y: 260 }, pathIndex: 0, commandIndex: 0 }],
    keyPoints: [],
    warnings: [],
    stats: { pathCount: 1, commandCount: 1, anchorCount, handleCount, warningCount: 0, estimatedComplexity: 'simple' }
  };
}

afterEach(() => {
  delete (globalThis as Record<string, unknown>).figma;
});

describe('v3.1 line vector geometry', () => {
  it('computes relative M/L vector paths anchored at min corner', () => {
    expect(buildLineVectorGeometry({ x: 50, y: 80 }, { x: 20, y: 30 })).toEqual({
      x: 20,
      y: 30,
      data: 'M 30 50 L 0 0'
    });
    expect(buildLineVectorGeometry({ x: 10, y: 20 }, { x: 10, y: 120 })).toEqual({
      x: 10,
      y: 20,
      data: 'M 0 0 L 0 100'
    });
  });
});

describe('v3.1 overlay parent resolution, auto-layout, rollback, text recolor & caps', () => {
  it('skips instances and nodes inside instances when resolving overlay parent', () => {
    const { page } = setupMockFigma();
    const outerFrame = makeNode('FRAME', { name: 'Outer' });
    const instance = makeNode('INSTANCE', { name: 'Button Instance' });
    const innerFrame = makeNode('FRAME', { name: 'Inner Frame' });
    const vector = makeNode('VECTOR', { name: 'Icon' });

    page.appendChild(outerFrame);
    outerFrame.appendChild(instance);
    instance.appendChild(innerFrame);
    innerFrame.appendChild(vector);

    expect(resolveOverlayParent(vector as unknown as SceneNode)).toBe(outerFrame);
  });

  it('uses layoutPositioning ABSOLUTE in auto-layout frames and keeps local coordinates aligned', async () => {
    const logo = makeNode('VECTOR', { id: 'vec-1', name: 'Logo', x: 30, y: 40, width: 80, height: 60 });
    const sibling = makeNode('RECTANGLE', { id: 'sib-1', name: 'Sibling' });
    const { page } = setupMockFigma([logo]);
    const autoFrame = makeNode('FRAME', {
      id: 'auto-1',
      name: 'AutoFrame',
      x: 50,
      y: 120,
      layoutMode: 'HORIZONTAL',
      absoluteTransform: [[1, 0, 50], [0, 1, 120]]
    });
    page.appendChild(autoFrame);
    autoFrame.appendChild(sibling);
    autoFrame.appendChild(logo);

    const settings = cloneDefaultSettings();
    settings.modules = { anchors: true, handles: false, outlines: false, gridlines: false };

    const result = await createOverlay({
      selectedNode: logo as unknown as SceneNode,
      selectedNodeName: 'Logo',
      geometry: makeSimpleGeometry(2, 0),
      settings
    });

    const overlay = autoFrame.children.find((child) => child.id === result.overlayGroupId)!;
    expect(overlay.layoutPositioning).toBe('ABSOLUTE');
    // Anchors at (100,200) with pointSize=6 start at (97,197); relative to AutoFrame(50,120) -> (47,77)
    expect(overlay.x).toBe(47);
    expect(overlay.y).toBe(77);
    expect(autoFrame.children.indexOf(overlay)).toBe(autoFrame.children.indexOf(logo) + 1);
  });

  it('rolls back created nodes and preserves previous overlays if generation throws', async () => {
    const logo = makeNode('VECTOR', { id: 'vec-2', name: 'Logo' });
    const { page, mockFigma } = setupMockFigma([logo]);
    page.appendChild(logo);

    const previousOverlay = makeNode('GROUP', { id: 'old-overlay', name: 'Gridsmith / Logo' });
    previousOverlay.setSharedPluginData('gridsmith', 'originalNodeId', 'vec-2');
    page.appendChild(previousOverlay);

    let count = 0;
    const origCreateRect = mockFigma.createRectangle;
    mockFigma.createRectangle = () => {
      count += 1;
      if (count === 2) throw new Error('Simulated failure');
      return origCreateRect();
    };

    const settings = cloneDefaultSettings();
    settings.modules = { anchors: true, handles: false, outlines: false, gridlines: false };

    await expect(
      createOverlay({
        selectedNode: logo as unknown as SceneNode,
        selectedNodeName: 'Logo',
        geometry: makeSimpleGeometry(3, 0),
        settings
      })
    ).rejects.toThrow('Simulated failure');

    expect(previousOverlay.removed).toBe(false);
    expect(page.children).toHaveLength(2);
  });

  it('emits anchor and handle cap warnings when counts exceed 500', async () => {
    const logo = makeNode('VECTOR', { id: 'vec-3', name: 'BigLogo' });
    const { page } = setupMockFigma([logo]);
    page.appendChild(logo);

    const settings = cloneDefaultSettings();
    settings.modules = { anchors: true, handles: true, outlines: false, gridlines: false };

    const result = await createOverlay({
      selectedNode: logo as unknown as SceneNode,
      selectedNodeName: 'BigLogo',
      geometry: makeSimpleGeometry(MAX_ANCHORS + 10, MAX_HANDLES + 5),
      settings
    });

    expect(result.anchorsCreated).toBe(MAX_ANCHORS);
    expect(result.handlesCreated).toBe(MAX_HANDLES * 2);
    expect(result.warnings).toContain(
      'Showing 500 of 510 anchors. Simplify the artwork or select a smaller part to see all of them.'
    );
    expect(result.warnings).toContain(
      'Showing 500 of 505 handles. Simplify the artwork or select a smaller part to see all of them.'
    );
  });

  it('loads fonts and recolors live TEXT, while skipping missing-font TEXT with a warning', async () => {
    const goodText = makeNode('TEXT', {
      id: 'txt-ok',
      name: 'Word',
      characters: 'Hi',
      hasMissingFont: false,
      getRangeAllFontNames: () => [{ family: 'Inter', style: 'Regular' }]
    });
    const missingText = makeNode('TEXT', {
      id: 'txt-missing',
      name: 'Missing',
      characters: 'Yo',
      hasMissingFont: true,
      fills: [{ type: 'SOLID', color: { r: 1, g: 0, b: 0 }, visible: true }],
      getRangeAllFontNames: () => [{ family: 'Missing', style: 'Regular' }]
    });
    const group = makeNode('GROUP', { id: 'grp-txt', name: 'Lockup', children: [goodText, missingText] });
    const { page, mockFigma } = setupMockFigma([group]);
    page.appendChild(group);

    const settings = cloneDefaultSettings();
    settings.modules = { anchors: true, handles: false, outlines: false, gridlines: false };

    const result = await createOverlay({
      selectedNode: group as unknown as SceneNode,
      selectedNodeName: 'Lockup',
      geometry: makeSimpleGeometry(2, 0),
      settings
    });

    expect(mockFigma.loadFontAsync).toHaveBeenCalledWith({ family: 'Inter', style: 'Regular' });
    expect((goodText.fills as Array<{ color: { r: number } }>)[0].color.r).toBeCloseTo(0xbf / 255, 3);
    expect((missingText.fills as Array<{ color: { r: number } }>)[0].color.r).toBe(1);
    expect(result.warnings).toContain('Some text uses a missing font, so it kept its original colour.');
  });
});

describe('v3.1 selection validation & exportForGeometry', () => {
  it('supports TEXT layers and ignores hidden unsupported children', () => {
    const text = makeNode('TEXT', { id: 't-1', name: 'Title', exportAsync: vi.fn() });
    const hiddenSlice = makeNode('SLICE', { id: 's-1', name: 'Hidden', visible: false });
    const frame = makeNode('FRAME', { id: 'f-1', name: 'Logo', children: [text, hiddenSlice], exportAsync: vi.fn() });
    setupMockFigma([frame]);

    const validation = validateSelection();
    expect(validation.ok).toBe(true);
    expect(validation.saferCandidates?.some((c) => c.nodeId === 't-1')).toBe(true);
  });

  it('caps selection tree inspection at MAX_INSPECT_NODES and Safer candidates at MAX_SAFER_SCAN_NODES', () => {
    const children = Array.from({ length: MAX_INSPECT_NODES + 50 }, (_, index) =>
      makeNode('VECTOR', { id: `v-${index}`, name: `V${index}`, exportAsync: vi.fn() })
    );
    const bigGroup = makeNode('GROUP', { id: 'g-big', name: 'Huge', children, exportAsync: vi.fn() });
    setupMockFigma([bigGroup]);

    const validation = validateSelection();
    expect(validation.ok).toBe(true);
    expect(validation.estimatedComplexity).toBe('complex');
    expect(validation.warnings).toContain('Large selection. Results may be slow; select just the logo for best results.');
    expect(MAX_SAFER_SCAN_NODES).toBe(500);
  });

  it('exportForGeometry detaches instance clones, strips effects/container fills, uses render bounds, and removes clone', async () => {
    const exportedNodeLog: { svgOutlineText?: boolean } = {};
    const detachedFrame = makeNode('FRAME', {
      id: 'detached-1',
      fills: [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 }, visible: true }],
      strokes: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, visible: true }],
      effects: [{ type: 'DROP_SHADOW' }],
      absoluteBoundingBox: { x: 100, y: 200, width: 50, height: 50 },
      absoluteRenderBounds: { x: 95, y: 195, width: 60, height: 60 },
      children: [makeNode('VECTOR', { effects: [{ type: 'LAYER_BLUR' }] })],
      exportAsync: vi.fn(async (opts: unknown) => {
        exportedNodeLog.svgOutlineText = (opts as { svgOutlineText?: boolean }).svgOutlineText;
        return new TextEncoder().encode('<svg viewBox="-5 -5 60 60"></svg>');
      })
    });
    const cloneInstance = makeNode('INSTANCE', {
      id: 'inst-clone',
      detachInstance: () => {
        page.appendChild(detachedFrame);
        cloneInstance.remove();
        return detachedFrame;
      }
    });
    const originalInstance = makeNode('INSTANCE', {
      id: 'inst-orig',
      absoluteTransform: [[1, 0, 100], [0, 1, 200]],
      exportAsync: vi.fn(),
      clone: () => cloneInstance
    });
    const { page } = setupMockFigma([originalInstance]);

    const result = await exportForGeometry(originalInstance as unknown as SceneNode);

    expect(exportedNodeLog.svgOutlineText).toBe(true);
    expect(detachedFrame.fills).toEqual([]);
    expect(detachedFrame.strokes).toEqual([]);
    expect(detachedFrame.effects).toEqual([]);
    expect(detachedFrame.children[0].effects).toEqual([]);
    expect(detachedFrame.removed).toBe(true);
    expect(result.bounds).toEqual({ x: 95, y: 195, width: 60, height: 60 });
    expect(result.svgText).toContain('viewBox="-5 -5 60 60"');
  });
});
