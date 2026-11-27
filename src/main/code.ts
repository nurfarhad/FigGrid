import { parseSvg } from '../geometry/parseSvg';
import { OVERLAY_PREFIX, PLUGIN_NAME } from '../shared/branding';
import { mergeSettings, SETTINGS_STORAGE_KEY } from '../shared/defaults';
import type { GenerationSettings, PluginToUIMessage, UIToPluginMessage } from '../shared/types';
import { exportForGeometry, type GeometryExportResult } from './figmaExport';
import { createOverlay, clearGridsmithOverlays, type SaferReferenceArtwork } from './figmaOverlay';
import { getNodeBounds, getSaferReferenceCandidates, getSaferReferenceNode, getSelectedNode, validateSelection } from './figmaSelection';

figma.showUI(__html__, { width: 380, height: 560, themeColors: true });

void boot();

let selectionChangeTimer: ReturnType<typeof setTimeout> | undefined;

figma.on('selectionchange', () => {
  if (selectionChangeTimer !== undefined) clearTimeout(selectionChangeTimer);
  selectionChangeTimer = setTimeout(() => {
    selectionChangeTimer = undefined;
    postSelectionStatus();
  }, 120);
});

figma.ui.onmessage = async (message: UIToPluginMessage) => {
  try {
    if (message.type === 'refresh-selection') {
      postSelectionStatus();
      return;
    }

    if (message.type === 'save-settings') {
      await figma.clientStorage.setAsync(SETTINGS_STORAGE_KEY, mergeSettings(message.payload));
      return;
    }

    if (message.type === 'clear-overlay') {
      const selectedNode = getSelectedNode();
      const selectedOverlay = selectedNode?.name.startsWith(OVERLAY_PREFIX);
      const removed = clearGridsmithOverlays(selectedOverlay ? undefined : selectedNode?.id);
      figma.notify(removed > 0 ? `Cleared ${removed} ${PLUGIN_NAME} overlay${removed === 1 ? '' : 's'}.` : `No ${PLUGIN_NAME} overlays found.`);
      postSelectionStatus();
      return;
    }

    if (message.type === 'generate' || message.type === 'generate-all') {
      const payload = mergeSettings(message.payload);
      const settings = message.type === 'generate-all'
        ? { ...payload, modules: { anchors: true, handles: true, outlines: true, gridlines: true } }
        : payload;
      await figma.clientStorage.setAsync(SETTINGS_STORAGE_KEY, settings);
      await generate(settings);
    }
  } catch (error) {
    post({ type: 'busy', payload: { busy: false } });
    post({
      type: 'generation-error',
      payload: {
        message: error instanceof Error ? error.message : `${PLUGIN_NAME} failed unexpectedly.`,
        code: 'GENERATION_FAILED'
      }
    });
  }
};

async function boot(): Promise<void> {
  const storedSettings = await figma.clientStorage.getAsync(SETTINGS_STORAGE_KEY);
  const settings = mergeSettings(storedSettings);
  post({ type: 'settings-loaded', payload: settings });
  postSelectionStatus();
}

async function generate(settings: GenerationSettings): Promise<void> {
  const validation = validateSelection();
  post({ type: 'selection-status', payload: validation });

  if (!validation.ok) {
    throw new Error(validation.errors[0] || 'Select a supported vector logo first.');
  }

  const selectedNode = getSelectedNode();
  const bounds = selectedNode ? getNodeBounds(selectedNode) : undefined;
  if (!selectedNode || !bounds || bounds.width <= 0 || bounds.height <= 0) {
    throw new Error('Selected node has no usable bounds. Try selecting the logo frame or a visible vector group.');
  }

  post({ type: 'busy', payload: { busy: true, label: 'Exporting SVG' } });
  let exported: GeometryExportResult;
  try {
    exported = await exportForGeometry(selectedNode);
  } catch (error) {
    throw new Error(`SVG export failed. ${error instanceof Error ? error.message : ''}`.trim());
  }

  post({ type: 'busy', payload: { busy: true, label: 'Parsing geometry' } });
  const geometry = parseSvg(exported.svgText, exported.bounds);
  const status = {
    ...validation,
    width: exported.bounds.width,
    height: exported.bounds.height,
    pathCount: geometry.stats.pathCount,
    anchorCount: geometry.stats.anchorCount,
    estimatedComplexity: geometry.stats.estimatedComplexity,
    warnings: [...validation.warnings, ...geometry.warnings]
  };
  post({ type: 'selection-status', payload: status });

  if (geometry.stats.pathCount === 0) {
    throw new Error(`${PLUGIN_NAME} could not find supported vector paths in this SVG. Try flattening or simplifying the selection.`);
  }

  let effectiveSettings = settings;
  let saferReference: SaferReferenceArtwork | undefined;
  if (settings.activeTab === 'safer' && settings.safer.spacingMode === 'element') {
    const candidates = validation.saferCandidates || getSaferReferenceCandidates(selectedNode);
    const selectedCandidate = candidates.find((candidate) => candidate.nodeId === settings.safer.referenceNodeId) || candidates[0];
    const referenceNode = selectedCandidate ? getSaferReferenceNode(selectedNode, selectedCandidate.nodeId) : undefined;
    const referenceBounds = referenceNode ? getNodeBounds(referenceNode) : undefined;
    if (!referenceNode || !referenceBounds || referenceBounds.width <= 0 || referenceBounds.height <= 0) {
      throw new Error('Safer could not find a usable spacing element inside this logo. Choose another element or use Percentage mode.');
    }

    post({ type: 'busy', payload: { busy: true, label: 'Preparing spacing element' } });
    const referenceExport = await exportForGeometry(referenceNode);
    saferReference = {
      svgText: referenceExport.svgText,
      width: referenceExport.bounds.width,
      height: referenceExport.bounds.height,
      name: selectedCandidate.name
    };
    effectiveSettings = {
      ...settings,
      safer: { ...settings.safer, referenceNodeId: selectedCandidate.nodeId }
    };
  }

  post({ type: 'busy', payload: { busy: true, label: 'Creating overlays' } });
  const result = await createOverlay({
    selectedNode,
    selectedNodeName: validation.nodeName || selectedNode.name,
    geometry,
    settings: effectiveSettings,
    saferReference
  });

  post({ type: 'generation-complete', payload: result });
  post({ type: 'busy', payload: { busy: false } });
}

function postSelectionStatus(): void {
  post({ type: 'selection-status', payload: validateSelection() });
}

function post(message: PluginToUIMessage): void {
  figma.ui.postMessage(message);
}
