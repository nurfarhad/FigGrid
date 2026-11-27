import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  BOXER_COUNT_MAX,
  BOXER_COUNT_MIN,
  BOXER_SIZE_PERCENT_MAX,
  BOXER_SIZE_PERCENT_MIN,
  cloneDefaultSettings
} from '../shared/defaults';
import type { GenerationSettings, ModuleSettings, PluginToUIMessage, SelectionValidation, UIToPluginMessage } from '../shared/types';
import { BrandMark } from './BrandMark';

type SettingsPatch = {
  activeTab?: GenerationSettings['activeTab'];
  modules?: Partial<GenerationSettings['modules']>;
  boxer?: Partial<GenerationSettings['boxer']>;
  safer?: Partial<GenerationSettings['safer']>;
  style?: Partial<GenerationSettings['style']>;
  gridlines?: Partial<GenerationSettings['gridlines']>;
  outlines?: Partial<GenerationSettings['outlines']>;
  output?: Partial<GenerationSettings['output']>;
};

type IconName = 'anchor' | 'grid' | 'handles' | 'layers' | 'linkedin' | 'outline' | 'refresh' | 'target' | 'trash';

const modules: Array<{ key: keyof ModuleSettings; label: string; icon: IconName }> = [
  { key: 'anchors',   label: 'Anchors',   icon: 'anchor' },
  { key: 'handles',   label: 'Handles',   icon: 'handles' },
  { key: 'outlines',  label: 'Outlines',  icon: 'outline' },
  { key: 'gridlines', label: 'Gridlines', icon: 'grid' },
];

export default function App() {
  const [settings, setSettings]                 = useState<GenerationSettings>(() => cloneDefaultSettings());
  const [selection, setSelection]               = useState<SelectionValidation>({ ok: false, warnings: [], errors: ['Select a logo or vector group to begin.'] });
  const [busy, setBusy]                         = useState(false);
  const [busyLabel, setBusyLabel]               = useState('');
  const [error, setError]                       = useState<string | undefined>();
  const [generationWarnings, setGenerationWarnings] = useState<string[]>([]);
  const [settingsHydrated, setSettingsHydrated] = useState(false);
  const previousNodeIdRef                       = useRef<string | undefined>(undefined);

  useEffect(() => {
    window.onmessage = (event: MessageEvent<{ pluginMessage: PluginToUIMessage }>) => {
      const message = event.data.pluginMessage;
      if (!message) return;

      if (message.type === 'settings-loaded') {
        setSettings(message.payload);
        setSettingsHydrated(true);
      }
      if (message.type === 'selection-status') {
        if (previousNodeIdRef.current !== message.payload.nodeId || !message.payload.ok) {
          setGenerationWarnings([]);
        }
        previousNodeIdRef.current = message.payload.nodeId;
        setSelection(message.payload);
      }
      if (message.type === 'generation-complete') {
        setError(undefined);
        setGenerationWarnings(message.payload.warnings || []);
        setBusy(false);
      }
      if (message.type === 'generation-error') {
        setError(message.payload.message);
        setGenerationWarnings([]);
        setBusy(false);
      }
      if (message.type === 'busy') {
        setBusy(message.payload.busy);
        setBusyLabel(message.payload.label || '');
      }
    };

    post({ type: 'refresh-selection' });
  }, []);

  useEffect(() => {
    if (!settingsHydrated) return;
    const timer = window.setTimeout(() => {
      post({ type: 'save-settings', payload: settings });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [settings, settingsHydrated]);

  const activeTab         = settings.activeTab || 'grider';

  const saferCandidates   = selection.saferCandidates || [];
  const saferReference    = saferCandidates.find((candidate) => candidate.nodeId === settings.safer.referenceNodeId) || saferCandidates[0];
  const saferReferenceDimension = saferReference
    ? settings.safer.referenceAxis === 'width' ? saferReference.width : saferReference.height
    : undefined;
  const saferCalculatedMargin = settings.safer.spacingMode === 'element'
    ? saferReferenceDimension ? saferReferenceDimension * settings.safer.referenceMultiplier : undefined
    : selection.width && selection.height
      ? Math.min(selection.width, selection.height) * settings.safer.marginPercent
      : undefined;
  const activeModuleCount = useMemo(() => Object.values(settings.modules).filter(Boolean).length, [settings.modules]);
  const hasActiveOutput   = activeTab === 'grider'
    ? activeModuleCount > 0
    : true;
  const hasRequiredSaferReference = activeTab !== 'safer' || settings.safer.spacingMode === 'percentage' || Boolean(saferReference);
  const canGenerate       = selection.ok && !busy && hasActiveOutput && hasRequiredSaferReference;
  const statusText        = busy ? busyLabel || 'WORKING' : selection.ok ? 'READY' : 'SELECT';
  const statusState       = busy ? 'busy' : selection.ok ? 'ready' : 'idle';
  const boxerAxisLabel          = settings.boxer.axis === 'height' ? 'height' : 'width';
  const boxerAxisLength         = settings.boxer.axis === 'height' ? selection.height : selection.width;
  const boxerSizePercent        = Math.round(settings.boxer.boxSizePercent * 100);
  const boxerCountCellSize      = boxerAxisLength && boxerAxisLength > 0 ? boxerAxisLength / settings.boxer.boxCount : undefined;
  const boxerPercentageCellSize = boxerAxisLength && boxerAxisLength > 0 ? boxerAxisLength * settings.boxer.boxSizePercent : undefined;
  const boxerApproximateCount   = Math.max(1, Math.round(100 / Math.max(1, boxerSizePercent)));

  const updateSettings = (next: SettingsPatch) => {
    setSettings((current) => ({
      ...current,
      ...next,
      modules:   { ...current.modules,   ...next.modules },
      boxer:     { ...current.boxer,     ...next.boxer },
      safer:     { ...current.safer,     ...next.safer },
      style:     { ...current.style,     ...next.style },
      gridlines: { ...current.gridlines, ...next.gridlines },
      outlines:  { ...current.outlines,  ...next.outlines },
      output:    { ...current.output,    ...next.output },
    }));
  };

  const visibleWarnings   = useMemo(() => {
    const seen = new Set<string>();
    const combined: string[] = [];
    for (const warning of [...generationWarnings, ...selection.warnings]) {
      if (!seen.has(warning)) {
        seen.add(warning);
        combined.push(warning);
      }
    }
    return combined;
  }, [generationWarnings, selection.warnings]);
  const generate = (all = false) => {
    setError(undefined);
    setGenerationWarnings([]);
    const resolvedSettings = activeTab === 'safer' && settings.safer.spacingMode === 'element' && saferReference
      ? { ...settings, safer: { ...settings.safer, referenceNodeId: saferReference.nodeId } }
      : settings;
    const nextSettings = all
      ? { ...resolvedSettings, modules: { anchors: true, handles: true, outlines: true, gridlines: true } }
      : resolvedSettings;
    if (all) setSettings(nextSettings);
    post(all
      ? { type: 'generate-all', payload: nextSettings }
      : { type: 'generate', payload: nextSettings }
    );
  };

  return (
    <main className="appShell">
      {/* ── Top Bar ──────────────────────────────── */}
      <header className="topBar">
        <div className="brandArea">
          <span title="Gridsmith" aria-label="Gridsmith" style={{ display: 'inline-flex', flexShrink: 0 }}>
            <BrandMark size={18} className="brandMark" />
          </span>
          <span className="brandDivider" aria-hidden="true" />
          <div className="selectionGroup">
            <Icon name={selection.ok ? 'target' : 'layers'} />
            <span className={`selectionTitle ${selection.ok ? 'ready' : ''}`}>
              {selection.ok ? (selection.nodeName || 'SELECTED VECTOR').toUpperCase() : 'NO VECTOR SELECTED'}
            </span>
          </div>
        </div>
        <div className="topTools">
          <span className={`statusPill ${statusState}`}>
            <span className={`statusDot ${statusState}`} />
            <span>{statusText}</span>
          </span>
          <button
            className="iconButton"
            title="Refresh selection"
            aria-label="Refresh selection"
            onClick={() => post({ type: 'refresh-selection' })}
          >
            <Icon name="refresh" />
          </button>
          <a
            className="iconButton"
            href="https://www.linkedin.com/in/nurfarhad/"
            target="_blank"
            rel="noopener noreferrer"
            title="Nur Farhad on LinkedIn"
            aria-label="Open Nur Farhad's LinkedIn profile"
          >
            <Icon name="linkedin" />
          </a>
        </div>
      </header>

      {/* ── Tab Navigation Bar ──────────────────── */}
      <div className="tabBarContainer">
        <div className="tabBar">
          <button
            className={`tabButton ${activeTab === 'grider' ? 'active' : ''}`}
            onClick={() => updateSettings({ activeTab: 'grider' } as SettingsPatch)}
          >
            Grider
          </button>
          <button
            className={`tabButton ${activeTab === 'boxer' ? 'active' : ''}`}
            onClick={() => updateSettings({ activeTab: 'boxer' } as SettingsPatch)}
          >
            Boxer
          </button>
          <button
            className={`tabButton ${activeTab === 'safer' ? 'active' : ''}`}
            onClick={() => updateSettings({ activeTab: 'safer' } as SettingsPatch)}
          >
            Safer
          </button>
        </div>
      </div>

      {/* ── Scroll Area ─────────────────────────── */}
      <div className="scrollArea">
        {/* Notice / Errors */}
        {(visibleWarnings.length > 0 || error) && (
          <section className="notice">
            {error && <p>{error}</p>}
            {visibleWarnings.slice(0, 3).map((warning) => <p key={warning}>{warning}</p>)}
          </section>
        )}

        {/* ── GRIDER TAB ───────────────────────── */}
        {activeTab === 'grider' && (
          <>
            {/* MODULES */}
            <section>
              <div className="sectionHeader">
                <h2>MODULES</h2>
                <span>{activeModuleCount}/4 active</span>
              </div>
              <div className="moduleGrid">
                {modules.map((module) => {
                  const active = settings.modules[module.key];
                  return (
                    <button
                      key={module.key}
                      className={`moduleCard ${active ? 'active' : ''}`}
                      onClick={() => updateSettings({ modules: { [module.key]: !active } as Partial<ModuleSettings> })}
                    >
                      <Icon name={module.icon} />
                      <span>{module.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* STYLE */}
            <section>
              <div className="sectionHeader">
                <h2>STYLE</h2>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <CustomSlider
                  label="Stroke Size"
                  min={0.5} max={4} step={0.5}
                  value={settings.style.strokeWidth}
                  unit="px"
                  onChange={(strokeWidth) => updateSettings({ style: { strokeWidth } })}
                />
                <CustomSlider
                  label="Anchor Points"
                  min={3} max={16} step={1}
                  value={settings.style.pointSize}
                  unit="px"
                  onChange={(pointSize) => updateSettings({ style: { pointSize } })}
                />
              </div>
            </section>

            {/* GRIDLINES */}
            <section>
              <div className="sectionHeader">
                <h2>GRIDLINES</h2>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <CustomSlider
                  label="Extend"
                  min={0} max={0.5} step={0.05}
                  value={settings.gridlines.extendPercent}
                  unit="%"
                  onChange={(extendPercent) => updateSettings({ gridlines: { extendPercent } })}
                />
                <div className="togglesRow">
                  <ToggleItem label="Bounds" checked={settings.gridlines.includeBounds} onChange={(includeBounds) => updateSettings({ gridlines: { includeBounds } })} />
                  <ToggleItem label="Centers" checked={settings.gridlines.includeCenters} onChange={(includeCenters) => updateSettings({ gridlines: { includeCenters } })} />
                  <ToggleItem label="Diagonals" checked={settings.gridlines.includeDiagonals} onChange={(includeDiagonals) => updateSettings({ gridlines: { includeDiagonals } })} />
                </div>
              </div>
            </section>
          </>
        )}

        {/* ── BOXER TAB ────────────────────────── */}
        {activeTab === 'boxer' && (
          <>
            <section>
              <div className="sectionHeader">
                <h2>PIXEL BOX SIZE</h2>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="optionSegmented" role="group" aria-label="Pixel box sizing method">
                  <button
                    className={`optionSegmentButton ${settings.boxer.sizeMode === 'count' ? 'active' : ''}`}
                    aria-pressed={settings.boxer.sizeMode === 'count'}
                    onClick={() => updateSettings({ boxer: { sizeMode: 'count' } })}
                  >
                    Box Count
                  </button>
                  <button
                    className={`optionSegmentButton ${settings.boxer.sizeMode === 'percentage' ? 'active' : ''}`}
                    aria-pressed={settings.boxer.sizeMode === 'percentage'}
                    onClick={() => updateSettings({ boxer: { sizeMode: 'percentage' } })}
                  >
                    Size %
                  </button>
                </div>

                <div className="axisChoice">
                  <span className="settingLabel">MEASURE ACROSS</span>
                  <div className="axisPicker" role="radiogroup" aria-label="Measure pixel boxes across">
                    <button
                      className={`axisOption ${settings.boxer.axis === 'width' ? 'active' : ''}`}
                      role="radio"
                      aria-checked={settings.boxer.axis === 'width'}
                      onClick={() => updateSettings({ boxer: { axis: 'width' } })}
                    >
                      <AxisDirectionIcon axis="width" />
                      <span className="axisOptionText">Width</span>
                      <span className="axisRadio" aria-hidden="true" />
                    </button>
                    <button
                      className={`axisOption ${settings.boxer.axis === 'height' ? 'active' : ''}`}
                      role="radio"
                      aria-checked={settings.boxer.axis === 'height'}
                      onClick={() => updateSettings({ boxer: { axis: 'height' } })}
                    >
                      <AxisDirectionIcon axis="height" />
                      <span className="axisOptionText">Height</span>
                      <span className="axisRadio" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {settings.boxer.sizeMode === 'percentage' ? (
                  <>
                    <BoxValueControl
                      label="Box Size"
                      min={BOXER_SIZE_PERCENT_MIN}
                      max={BOXER_SIZE_PERCENT_MAX}
                      value={boxerSizePercent}
                      suffix="%"
                      ariaLabel={`Box size as a percentage of ${boxerAxisLabel}`}
                      ariaValueText={`${boxerSizePercent}% of ${boxerAxisLabel}`}
                      onChange={(percentage) => updateSettings({ boxer: { boxSizePercent: percentage / 100 } })}
                    />
                    <p className="settingHelper">
                      Range {BOXER_SIZE_PERCENT_MIN}&ndash;{BOXER_SIZE_PERCENT_MAX}% <span aria-hidden="true">&middot;</span>{' '}
                      {boxerSizePercent}% of {boxerAxisLabel}
                      {boxerPercentageCellSize && (
                        <> <span aria-hidden="true">&middot;</span> {formatDimension(boxerPercentageCellSize)} px each</>
                      )}
                      {' '}<span aria-hidden="true">&middot;</span> <span aria-hidden="true">&asymp;</span>{boxerApproximateCount} boxes across
                    </p>
                  </>
                ) : (
                  <>
                    <BoxValueControl
                      label="Boxes Across"
                      value={settings.boxer.boxCount}
                      min={BOXER_COUNT_MIN}
                      max={BOXER_COUNT_MAX}
                      ariaLabel={`Number of boxes across ${boxerAxisLabel}`}
                      ariaValueText={`${settings.boxer.boxCount} boxes across ${boxerAxisLabel}`}
                      onChange={(boxCount) => updateSettings({ boxer: { boxCount } })}
                    />
                    <p className="settingHelper">
                      Range {BOXER_COUNT_MIN}&ndash;{BOXER_COUNT_MAX} <span aria-hidden="true">&middot;</span>{' '}
                      {settings.boxer.boxCount} across {boxerAxisLabel}
                      {boxerCountCellSize && (
                        <> <span aria-hidden="true">&middot;</span> {formatDimension(boxerCountCellSize)} px each</>
                      )}
                    </p>
                  </>
                )}
              </div>
            </section>

            <section>
              <div className="sectionHeader">
                <h2>GRID MARGIN</h2>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <CustomSlider
                  label="Extend Grid"
                  min={0} max={0.5} step={0.05}
                  value={settings.boxer.extendPercent}
                  unit="%"
                  onChange={(extendPercent) => updateSettings({ boxer: { extendPercent } })}
                />
                <CustomSlider
                  label="Stroke Size"
                  min={0.5} max={4} step={0.5}
                  value={settings.boxer.strokeWidth}
                  unit="px"
                  onChange={(strokeWidth) => updateSettings({ boxer: { strokeWidth } })}
                />
              </div>
            </section>
          </>
        )}

        {/* ── OUTER TAB ────────────────────────── */}
        {activeTab === 'safer' && (
          <>
            <section>
              <div className="sectionHeader">
                <h2>CLEAR SPACE SOURCE</h2>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="optionSegmented" role="group" aria-label="Clear space sizing method">
                  <button
                    className={`optionSegmentButton ${settings.safer.spacingMode === 'element' ? 'active' : ''}`}
                    aria-pressed={settings.safer.spacingMode === 'element'}
                    onClick={() => updateSettings({ safer: { spacingMode: 'element' } })}
                  >
                    Logo Element
                  </button>
                  <button
                    className={`optionSegmentButton ${settings.safer.spacingMode === 'percentage' ? 'active' : ''}`}
                    aria-pressed={settings.safer.spacingMode === 'percentage'}
                    onClick={() => updateSettings({ safer: { spacingMode: 'percentage' } })}
                  >
                    Percentage
                  </button>
                </div>

                {settings.safer.spacingMode === 'element' ? (
                  <>
                    <label className={`referencePicker ${saferReference ? '' : 'disabled'}`}>
                      <span className="referencePickerIcon"><Icon name="target" /></span>
                      <span className="referencePickerBody">
                        <span className="referencePickerLabel">SPACING ELEMENT</span>
                        <select
                          value={saferReference?.nodeId || ''}
                          disabled={!saferReference}
                          aria-label="Logo element used as the clear space reference"
                          onChange={(event) => updateSettings({ safer: { referenceNodeId: event.currentTarget.value } })}
                        >
                          {saferCandidates.map((candidate) => (
                            <option key={candidate.nodeId} value={candidate.nodeId}>{candidate.name}</option>
                          ))}
                        </select>
                        <span className="referencePickerMeta">
                          {saferReference ? (
                            <>
                              {formatDimension(saferReference.width)} <span aria-hidden="true">&times;</span>{' '}
                              {formatDimension(saferReference.height)} px <span aria-hidden="true">&middot;</span>{' '}
                              {saferReference.nodeType.toLowerCase()}
                            </>
                          ) : 'Select a grouped or layered vector logo'}
                        </span>
                      </span>
                    </label>

                    <div className="axisChoice">
                      <span className="settingLabel">MEASURE X FROM</span>
                      <div className="axisPicker" role="radiogroup" aria-label="Reference element measurement">
                        <button
                          className={`axisOption ${settings.safer.referenceAxis === 'width' ? 'active' : ''}`}
                          role="radio"
                          aria-checked={settings.safer.referenceAxis === 'width'}
                          onClick={() => updateSettings({ safer: { referenceAxis: 'width' } })}
                        >
                          <AxisDirectionIcon axis="width" />
                          <span className="axisOptionText">Width</span>
                          <span className="axisRadio" aria-hidden="true" />
                        </button>
                        <button
                          className={`axisOption ${settings.safer.referenceAxis === 'height' ? 'active' : ''}`}
                          role="radio"
                          aria-checked={settings.safer.referenceAxis === 'height'}
                          onClick={() => updateSettings({ safer: { referenceAxis: 'height' } })}
                        >
                          <AxisDirectionIcon axis="height" />
                          <span className="axisOptionText">Height</span>
                          <span className="axisRadio" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <BoxValueControl
                      label="Clearance"
                      value={settings.safer.referenceMultiplier}
                      min={0.5}
                      max={4}
                      step={0.5}
                      suffix={<>&times;</>}
                      ariaLabel="Clear space multiplier"
                      ariaValueText={`${settings.safer.referenceMultiplier} times the reference ${settings.safer.referenceAxis}`}
                      onChange={(referenceMultiplier) => updateSettings({ safer: { referenceMultiplier } })}
                    />
                    <p className="settingHelper">
                      {saferReference ? (
                        <>{settings.safer.referenceMultiplier}<span aria-hidden="true">&times;</span> the {settings.safer.referenceAxis} of {saferReference.name}</>
                      ) : 'Choose a logo element to define X'}
                      {saferCalculatedMargin && (
                        <> <span aria-hidden="true">&middot;</span> {formatDimension(saferCalculatedMargin)} px clear space</>
                      )}
                    </p>
                  </>
                ) : (
                  <>
                    <BoxValueControl
                      label="Clearance"
                      value={Math.round(settings.safer.marginPercent * 100)}
                      min={5}
                      max={100}
                      suffix="%"
                      ariaLabel="Clear space as a percentage of the shorter logo side"
                      ariaValueText={`${Math.round(settings.safer.marginPercent * 100)}% of the shorter logo side`}
                      onChange={(percentage) => updateSettings({ safer: { marginPercent: percentage / 100 } })}
                    />
                    <p className="settingHelper">
                      Percentage of the logo's shorter side
                      {saferCalculatedMargin && (
                        <> <span aria-hidden="true">&middot;</span> {formatDimension(saferCalculatedMargin)} px clear space</>
                      )}
                    </p>
                  </>
                )}
              </div>
            </section>

            <section>
              <div className="sectionHeader">
                <h2>GUIDE STYLE</h2>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <CustomSlider
                  label="Stroke Size"
                  min={0.5} max={4} step={0.5}
                  value={settings.safer.strokeWidth}
                  unit="px"
                  onChange={(strokeWidth) => updateSettings({ safer: { strokeWidth } })}
                />
              </div>
            </section>
          </>
        )}
      </div>

      {/* Action Bar Footer */}
      <footer className="actionBar">
        <button
          className="actionBtn btnClear"
          onClick={() => post({ type: 'clear-overlay' })}
          disabled={busy}
          title="Remove all overlays"
          aria-label="Clear overlay"
        >
          <Icon name="trash" />
          <span>Clear</span>
        </button>
        <button
          className="actionBtn btnGenerate"
          onClick={() => generate(false)}
          disabled={!canGenerate}
        >
          {busy ? 'Working…' : 'Generate'}
        </button>
        <button
          className="actionBtn btnGenerateAll"
          onClick={() => generate(true)}
          disabled={!canGenerate}
        >
          <span>{busy ? 'Working…' : 'Generate All'}</span>
        </button>
      </footer>
    </main>
  );
}

/* ── Helpers ──────────────────────────────────────────────── */

function post(message: UIToPluginMessage): void {
  parent.postMessage({ pluginMessage: message }, '*');
}

/* ── Custom UI Components ─────────────────────────────────── */

function CustomSlider({
  label, value, min, max, step, unit, onChange,
}: {
  label: string; value: number; min: number; max: number; step: number;
  unit: string; onChange: (v: number) => void;
}) {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  const textLabel = unit === '%' ? `${Math.round(value * 100)}%` : `${value} ${unit}`;

  return (
    <div className="sliderRowContainer">
      <div className="customSliderTrack">
        <div className="sliderFill" style={{ width: `${pct}%`, borderRadius: pct >= 99 ? 'var(--r-card)' : 'var(--r-card) 0 0 var(--r-card)' }} />
        <span className="sliderLabelOver">{label}</span>
        {unit === '%' && <span className="sliderValueRightOver">{textLabel}</span>}
        <input
          className="nativeRangeInput"
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.currentTarget.value))}
        />
      </div>
      {unit !== '%' && <div key={value} className="valuePill pop">{textLabel}</div>}
    </div>
  );
}

function BoxValueControl({
  label, value, min, max, step = 1, suffix, ariaLabel, ariaValueText, onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: ReactNode;
  ariaLabel: string;
  ariaValueText: string;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [editing, setEditing] = useState(false);
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  useEffect(() => {
    if (!editing) setDraft(String(value));
  }, [editing, value]);

  const commit = () => {
    const parsed = Number.parseFloat(draft);
    const next = Number.isFinite(parsed)
      ? roundToStep(Math.min(max, Math.max(min, parsed)), step)
      : value;
    setDraft(String(next));
    setEditing(false);
    onChange(next);
  };

  const stepBy = (amount: number) => {
    const parsedDraft = Number.parseFloat(draft);
    const startingValue = editing && Number.isFinite(parsedDraft)
      ? Math.min(max, Math.max(min, parsedDraft))
      : value;
    const next = roundToStep(Math.min(max, Math.max(min, startingValue + amount * step)), step);
    setDraft(String(next));
    setEditing(false);
    onChange(next);
  };

  return (
    <div className="sliderRowContainer">
      <div className="customSliderTrack">
        <div className="sliderFill" style={{ width: `${pct}%`, borderRadius: pct >= 99 ? 'var(--r-card)' : 'var(--r-card) 0 0 var(--r-card)' }} />
        <span className="sliderLabelOver">{label}</span>
        <input
          className="nativeRangeInput"
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={ariaLabel}
          aria-valuetext={ariaValueText}
          onChange={(event) => onChange(Number(event.currentTarget.value))}
        />
      </div>
      <div className="valueStepper">
        <button
          type="button"
          aria-label={`Decrease ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => stepBy(-1)}
        >
          <StepperIcon kind="minus" />
        </button>
        <div className="valueStepperValue">
          <input
            type="text"
            inputMode={step < 1 ? 'decimal' : 'numeric'}
            pattern={step < 1 ? '[0-9]*[.]?[0-9]*' : '[0-9]*'}
            value={draft}
            style={{ width: `${Math.max(1, draft.length)}ch` }}
            aria-label={`Exact ${ariaLabel.toLowerCase()}`}
            onFocus={(event) => {
              setEditing(true);
              event.currentTarget.select();
            }}
            onChange={(event) => setDraft(sanitizeNumberDraft(event.currentTarget.value, step < 1))}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
              if (event.key === 'ArrowUp') {
                event.preventDefault();
                stepBy(1);
              }
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                stepBy(-1);
              }
            }}
          />
          {suffix && <span aria-hidden="true">{suffix}</span>}
        </div>
        <button
          type="button"
          aria-label={`Increase ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => stepBy(1)}
        >
          <StepperIcon kind="plus" />
        </button>
      </div>
    </div>
  );
}

function StepperIcon({ kind }: { kind: 'minus' | 'plus' }) {
  return (
    <svg className="stepperIcon" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 8h10" />
      {kind === 'plus' && <path d="M8 3v10" />}
    </svg>
  );
}

function formatDimension(value: number): string {
  return `${Math.round(value * 10) / 10}`;
}

function sanitizeNumberDraft(value: string, allowDecimal: boolean): string {
  const cleaned = value.replace(allowDecimal ? /[^\d.]/g : /\D/g, '');
  if (!allowDecimal) return cleaned.slice(0, 3);
  const [whole, ...fractionParts] = cleaned.split('.');
  const fraction = fractionParts.join('').slice(0, 1);
  return `${whole.slice(0, 2)}${fractionParts.length > 0 ? `.${fraction}` : ''}`;
}

function roundToStep(value: number, step: number): number {
  const decimals = `${step}`.split('.')[1]?.length || 0;
  const precision = 10 ** decimals;
  return Math.round((Math.round(value / step) * step) * precision) / precision;
}

function AxisDirectionIcon({ axis }: { axis: 'width' | 'height' }) {
  return (
    <svg className="axisDirectionIcon" viewBox="0 0 24 24" aria-hidden="true">
      {axis === 'width' ? (
        <path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3" />
      ) : (
        <path d="M12 4v16M9 7l3-3 3 3M9 17l3 3 3-3" />
      )}
    </svg>
  );
}

function ToggleItem({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggleItem">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span className="toggleSwitch">
        <span className="toggleSwitchThumb" />
      </span>
    </label>
  );
}

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    anchor: (
      <path d="M12 4v16M8 8h8M6 14c.8 4 3 6 6 6s5.2-2 6-6M9 4a3 3 0 0 1 6 0" />
    ),
    linkedin: (
      <path
        fill="currentColor"
        stroke="none"
        d="M5.37 3.5A1.87 1.87 0 1 1 5.36 7.24 1.87 1.87 0 0 1 5.37 3.5ZM3.75 8.65h3.23V20H3.75V8.65Zm5.25 0h3.1v1.55h.04c.43-.82 1.49-1.68 3.06-1.68 3.27 0 3.88 2.15 3.88 4.95V20h-3.23v-5.79c0-1.38-.03-3.16-1.93-3.16-1.93 0-2.23 1.51-2.23 3.06V20H9V8.65Z"
      />
    ),
    grid: (
      <>
        <circle cx="6" cy="6" r="2.5" />
        <circle cx="18" cy="6" r="2.5" />
        <circle cx="18" cy="18" r="2.5" />
        <path d="M6 8.5v9.5h9.5M8.5 6h7M18 8.5v7" />
      </>
    ),
    handles: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M15 9l-6 6M9 9l6 6" />
      </>
    ),
    layers: (
      <path d="M12 2L2 7l10 5 10-5-10-5zM2 12l10 5 10-5M2 17l10 5 10-5" />
    ),
    outline: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="3" strokeDasharray="3 3" />
        <path d="M14 14l4 4m-2 0h2v-2" />
      </>
    ),
    refresh: (
      <>
        <path d="M21 3v5h-5M3 21v-5h5" />
        <path d="M3.5 9a9 9 0 0 1 14.85-3.36L21 8M3 16l2.65 2.36A9 9 0 0 0 20.5 15" />
      </>
    ),
    target: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M2 12h2M20 12h2" />
      </>
    ),
    trash: (
      <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    ),
  };

  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}
