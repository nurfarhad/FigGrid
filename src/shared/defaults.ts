import type { BoxerAxis, GenerationSettings } from './types';

export const SETTINGS_STORAGE_KEY = 'gridsmithSettings';
export const MAX_ANCHORS = 500;
export const MAX_HANDLES = 500;
export const BOXER_COUNT_MIN = 2;
export const BOXER_COUNT_MAX = 100;
export const BOXER_SIZE_PERCENT_MIN = 2;
export const BOXER_SIZE_PERCENT_MAX = 50;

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
    sizeMode: 'count',
    boxSizePercent: 0.1, // 10% default box size
    boxCount: 24,
    axis: 'width',
    extendPercent: 0.1,  // 10% extension
    opacity: 0.8,
    strokeWidth: 1,
    gridColor: '#FDAD78'
  },
  safer: {
    spacingMode: 'element',
    referenceAxis: 'height',
    referenceMultiplier: 1,
    marginPercent: 0.25, // 25% padding safe zone
    showReferenceMarks: true,
    showGuideGrid: true,
    showMarginAreas: true,
    opacity: 0.72,
    referenceOpacity: 0.38,
    strokeWidth: 1,
    guideColor: '#FDAD78'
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

/** Formats a user-facing cap warning when geometry exceeds the render limit. */
export function formatCapWarning(label: 'anchors' | 'handles', limit: number, total: number): string {
  return `Showing ${limit.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} ${label}. Simplify the artwork or select a smaller part to see all of them.`;
}

export function mergeSettings(input: unknown): GenerationSettings {
  const defaults = cloneDefaultSettings();
  if (!input || typeof input !== 'object') return defaults;

  type StoredBoxerSettings = Partial<GenerationSettings['boxer']> & { countAxis?: BoxerAxis };
  type LegacyOuterSettings = {
    marginPercent?: number;
    showCornerBoxes?: boolean;
    showOuterBorder?: boolean;
    opacity?: number;
    strokeWidth?: number;
    borderColor?: string;
    cornerColor?: string;
  };
  type StoredSettings = Omit<Partial<GenerationSettings>, 'activeTab' | 'boxer' | 'safer'> & {
    activeTab?: GenerationSettings['activeTab'] | 'outer';
    boxer?: StoredBoxerSettings;
    safer?: Partial<GenerationSettings['safer']>;
    outer?: LegacyOuterSettings;
  };

  const candidate = input as StoredSettings;
  const candidateBoxer = candidate.boxer;
  const { countAxis: legacyCountAxis, ...storedBoxer } = candidateBoxer ?? {};
  const boxCount = Math.round(candidateBoxer?.boxCount ?? defaults.boxer.boxCount);
  const boxSizePercent = Number(candidateBoxer?.boxSizePercent ?? defaults.boxer.boxSizePercent);
  const axis = candidateBoxer?.axis ?? legacyCountAxis;
  const storedSafer = candidate.safer;
  const legacyOuter = candidate.outer;
  const referenceMultiplier = Number(storedSafer?.referenceMultiplier ?? defaults.safer.referenceMultiplier);
  const marginPercent = Number(storedSafer?.marginPercent ?? legacyOuter?.marginPercent ?? defaults.safer.marginPercent);
  const activeTab = candidate.activeTab === 'outer'
    ? 'safer'
    : candidate.activeTab || defaults.activeTab;
  return {
    activeTab,
    modules: { ...defaults.modules, ...candidate.modules },
    boxer: {
      ...defaults.boxer,
      ...storedBoxer,
      sizeMode: candidateBoxer?.sizeMode === 'count' ? 'count' : 'percentage',
      boxSizePercent: Math.min(
        BOXER_SIZE_PERCENT_MAX / 100,
        Math.max(
          BOXER_SIZE_PERCENT_MIN / 100,
          Number.isFinite(boxSizePercent) ? boxSizePercent : defaults.boxer.boxSizePercent
        )
      ),
      boxCount: Math.min(BOXER_COUNT_MAX, Math.max(BOXER_COUNT_MIN, Number.isFinite(boxCount) ? boxCount : defaults.boxer.boxCount)),
      axis: axis === 'height' ? 'height' : 'width'
    },
    safer: {
      ...defaults.safer,
      ...storedSafer,
      spacingMode: candidate.safer?.spacingMode === 'percentage' || (!candidate.safer && Boolean(legacyOuter))
        ? 'percentage'
        : 'element',
      referenceAxis: candidate.safer?.referenceAxis === 'width' ? 'width' : 'height',
      referenceMultiplier: Math.min(4, Math.max(0.5, Number.isFinite(referenceMultiplier) ? referenceMultiplier : defaults.safer.referenceMultiplier)),
      marginPercent: Math.min(1, Math.max(0.05, Number.isFinite(marginPercent) ? marginPercent : defaults.safer.marginPercent)),
      showReferenceMarks: true,
      showGuideGrid: true,
      showMarginAreas: true,
      opacity: candidate.safer?.opacity ?? legacyOuter?.opacity ?? defaults.safer.opacity,
      strokeWidth: candidate.safer?.strokeWidth ?? legacyOuter?.strokeWidth ?? defaults.safer.strokeWidth,
      guideColor: candidate.safer?.guideColor ?? legacyOuter?.borderColor ?? defaults.safer.guideColor
    },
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
