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
  warnings: string[];
  errors: string[];
};

export type ModuleSettings = {
  anchors: boolean;
  handles: boolean;
  outlines: boolean;
  gridlines: boolean;
};

export type ActiveTab = 'grider' | 'boxer' | 'outer';

export type BoxerSettings = {
  boxSizePercent: number; // e.g. 0.05 for 5%, 0.10 for 10%
  extendPercent: number;  // extend outer grid
  opacity: number;
  strokeWidth: number;
  gridColor: string;
};

export type OuterSettings = {
  marginPercent: number; // e.g. 0.25 for 25% padding safe zone
  showCornerBoxes: boolean;
  showOuterBorder: boolean;
  opacity: number;
  strokeWidth: number;
  borderColor: string;
  cornerColor: string;
};

export type GenerationSettings = {
  activeTab: ActiveTab;
  modules: ModuleSettings;
  boxer: BoxerSettings;
  outer: OuterSettings;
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

export type FigGridErrorCode =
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
  | { type: 'generation-error'; payload: { message: string; details?: string; code?: FigGridErrorCode } }
  | { type: 'busy'; payload: { busy: boolean; label?: string } };

export type UIToPluginMessage =
  | { type: 'refresh-selection' }
  | { type: 'generate'; payload: GenerationSettings }
  | { type: 'generate-all'; payload: GenerationSettings }
  | { type: 'clear-overlay' }
  | { type: 'close-plugin' }
  | { type: 'save-settings'; payload: GenerationSettings }
  | { type: 'resize-ui'; payload: { width: number; height: number } };
