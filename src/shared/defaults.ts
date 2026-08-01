import type { GenerationSettings } from './types';

export const SETTINGS_STORAGE_KEY = 'figGridSettings';
export const LEGACY_SETTINGS_STORAGE_KEY = 'logoGridSettings';

export const FIXED_STYLE: GenerationSettings['style'] = {
  guideColor: '#000000',
  anchorColor: '#ffffff',
  anchorStrokeColor: '#111827',
  handleColor: '#00bfff',
  handlePointColor: '#00bfff',
  outlineColor: '#00bfff',
  gridlineColor: '#000000',
  opacity: 1,
  strokeWidth: 1,
  pointSize: 6
};

export const DEFAULT_SETTINGS: GenerationSettings = {
  activeTab: 'grider',
  modules: {
    anchors: true,
    handles: true,
    outlines: true,
    gridlines: true
  },
  boxer: {
    boxSizePercent: 0.1, // 10% default box size
    extendPercent: 0.1,  // 10% extension
    opacity: 0.8,
    strokeWidth: 1,
    gridColor: '#FDAD78'
  },
  outer: {
    marginPercent: 0.25, // 25% padding safe zone
    showCornerBoxes: true,
    showOuterBorder: true,
    opacity: 0.9,
    strokeWidth: 1,
    borderColor: '#FDAD78',
    cornerColor: '#3d3d3d'
  },
  style: FIXED_STYLE,
  gridlines: {
    sensitivity: 4,
    density: 'balanced',
    extendPercent: 0.2,
    includeBounds: true,
    includeCenters: true,
    includeDiagonals: false,
    maxLines: 80
  },
  outlines: {
    completeCircles: true
  },
  output: {
    lockOverlay: false,
    clearPrevious: true,
    placeMode: 'overlay-original',
    offsetX: 80
  }
};

export function cloneDefaultSettings(): GenerationSettings {
  return JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) as GenerationSettings;
}

export function mergeSettings(input: unknown): GenerationSettings {
  const defaults = cloneDefaultSettings();
  if (!input || typeof input !== 'object') return defaults;

  const candidate = input as Partial<GenerationSettings>;
  return {
    activeTab: candidate.activeTab || defaults.activeTab,
    modules: { ...defaults.modules, ...candidate.modules },
    boxer: { ...defaults.boxer, ...candidate.boxer },
    outer: { ...defaults.outer, ...candidate.outer },
    style: {
      ...FIXED_STYLE,
      strokeWidth: candidate.style?.strokeWidth ?? FIXED_STYLE.strokeWidth,
      pointSize:   candidate.style?.pointSize   ?? FIXED_STYLE.pointSize,
    },
    gridlines: { ...defaults.gridlines, ...candidate.gridlines },
    outlines: { ...defaults.outlines, ...candidate.outlines, completeCircles: true },
    output: { ...defaults.output, ...candidate.output, lockOverlay: false, clearPrevious: true, placeMode: 'overlay-original' }
  };
}
