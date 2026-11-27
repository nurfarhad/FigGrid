export type ComplexityLevel = 'simple' | 'medium' | 'complex';
export type Density = 'simple' | 'balanced' | 'technical';
export type PlaceMode = 'overlay-original' | 'beside-original';

export type SelectionValidation = {
  ok: boolean;
  nodeId?: string;
  nodeName?: string;
  nodeType?: string;
  width?: number;
  height?: number;
  pathCount?: number;
  anchorCount?: number;
  estimatedComplexity?: ComplexityLevel;
  saferCandidates?: SaferReferenceCandidate[];
  warnings: string[];
  errors: string[];
};

export type ModuleSettings = {
  anchors: boolean;
  handles: boolean;
  outlines: boolean;
  gridlines: boolean;
};

export type ActiveTab = 'grider' | 'boxer' | 'safer';
export type BoxerSizeMode = 'percentage' | 'count';
export type BoxerAxis = 'width' | 'height';
export type SaferSpacingMode = 'element' | 'percentage';
export type SaferReferenceAxis = 'width' | 'height';

export type SaferReferenceCandidate = {
  nodeId: string;
  name: string;
  nodeType: string;
  width: number;
  height: number;
  depth: number;
  isSelection: boolean;
};

export type BoxerSettings = {
  sizeMode: BoxerSizeMode;
  boxSizePercent: number; // e.g. 0.05 for 5%, 0.10 for 10%
  boxCount: number;       // number of square boxes across axis
  axis: BoxerAxis;        // shared Width/Height choice for both sizing modes
  extendPercent: number;  // extend outer grid
  opacity: number;
  strokeWidth: number;
  gridColor: string;
};

export type SaferSettings = {
  spacingMode: SaferSpacingMode;
  referenceNodeId?: string;
  referenceAxis: SaferReferenceAxis;
  referenceMultiplier: number;
  marginPercent: number; // percentage fallback, e.g. 0.25 for 25%
  showReferenceMarks: boolean;
  showGuideGrid: boolean;
  showMarginAreas: boolean;
  opacity: number;
  referenceOpacity: number;
  strokeWidth: number;
  guideColor: string;
};

export type GenerationSettings = {
  activeTab: ActiveTab;
  modules: ModuleSettings;
  boxer: BoxerSettings;
  safer: SaferSettings;
  style: {
    guideColor: string;
    anchorColor: string;
    anchorStrokeColor: string;
    handleColor: string;
    handlePointColor: string;
    outlineColor: string;
    gridlineColor: string;
    opacity: number;
    strokeWidth: number;
    pointSize: number;
  };
  gridlines: {
    sensitivity: number;
    density: Density;
    extendPercent: number;
    includeBounds: boolean;
    includeCenters: boolean;
    includeDiagonals: boolean;
    maxLines: number;
  };
  outlines: {
    completeCircles: boolean;
  };
  output: {
    lockOverlay: boolean;
    clearPrevious: boolean;
    placeMode: PlaceMode;
    offsetX: number;
  };
};

export type GenerationResult = {
  overlayGroupId: string;
  anchorsCreated: number;
  handlesCreated: number;
  outlinesCreated: number;
  circleGuidesCreated: number;
  gridlinesCreated: number;
  warnings: string[];
};

export type GridsmithErrorCode =
  | 'NO_SELECTION'
  | 'MULTIPLE_SELECTION_UNSUPPORTED'
  | 'UNSUPPORTED_NODE_TYPE'
  | 'TEXT_NOT_OUTLINED'
  | 'RASTER_NOT_SUPPORTED'
  | 'SVG_EXPORT_FAILED'
  | 'SVG_PARSE_FAILED'
  | 'NO_PATHS_FOUND'
  | 'TOO_COMPLEX'
  | 'GENERATION_FAILED';

export type PluginToUIMessage =
  | { type: 'selection-status'; payload: SelectionValidation }
  | { type: 'settings-loaded'; payload: GenerationSettings }
  | { type: 'generation-complete'; payload: GenerationResult }
  | { type: 'generation-error'; payload: { message: string; details?: string; code?: GridsmithErrorCode } }
  | { type: 'busy'; payload: { busy: boolean; label?: string } };

export type UIToPluginMessage =
  | { type: 'refresh-selection' }
  | { type: 'generate'; payload: GenerationSettings }
  | { type: 'generate-all'; payload: GenerationSettings }
  | { type: 'clear-overlay' }
  | { type: 'save-settings'; payload: GenerationSettings };
