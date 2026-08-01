import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { cloneDefaultSettings } from '../shared/defaults';
import type { GenerationSettings, ModuleSettings, PluginToUIMessage, SelectionValidation, UIToPluginMessage } from '../shared/types';

type SettingsPatch = {
  modules?: Partial<GenerationSettings['modules']>;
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
  const [settingsHydrated, setSettingsHydrated] = useState(false);

  useEffect(() => {
    window.onmessage = (event: MessageEvent<{ pluginMessage: PluginToUIMessage }>) => {
      const message = event.data.pluginMessage;
      if (!message) return;

      if (message.type === 'settings-loaded') {
        setSettings(message.payload);
        setSettingsHydrated(true);
      }
      if (message.type === 'selection-status') setSelection(message.payload);
      if (message.type === 'generation-complete') {
        setError(undefined);
        setBusy(false);
      }
      if (message.type === 'generation-error') {
        setError(message.payload.message);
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
    post({ type: 'save-settings', payload: settings });
  }, [settings, settingsHydrated]);

  const canGenerate       = selection.ok && !busy;
  const activeModuleCount = useMemo(() => Object.values(settings.modules).filter(Boolean).length, [settings.modules]);
  const statusText        = busy ? busyLabel || 'WORKING' : selection.ok ? 'READY' : 'SELECT';
  const statusState       = busy ? 'busy' : selection.ok ? 'ready' : 'idle';

  const updateSettings = (next: SettingsPatch) => {
    setSettings((current) => ({
      ...current,
      ...next,
      modules:   { ...current.modules,   ...next.modules },
      boxer:     { ...current.boxer,     ...next.boxer },
      outer:     { ...current.outer,     ...next.outer },
      style:     { ...current.style,     ...next.style },
      gridlines: { ...current.gridlines, ...next.gridlines },
      outlines:  { ...current.outlines,  ...next.outlines },
      output:    { ...current.output,    ...next.output },
    }));
  };

  const generate = (all = false) => {
    setError(undefined);
    const nextSettings = all
      ? { ...settings, modules: { anchors: true, handles: true, outlines: true, gridlines: true } }
      : settings;
    if (all) setSettings(nextSettings);
    post(all
      ? { type: 'generate-all', payload: nextSettings }
      : { type: 'generate', payload: nextSettings }
    );
  };

  const activeTab = settings.activeTab || 'grider';

  return (
    <main className="appShell">
      {/* ── Top Bar ──────────────────────────────── */}
      <header className="topBar">
        <div className="selectionGroup">
          <Icon name={selection.ok ? 'target' : 'layers'} />
          <span className={`selectionTitle ${selection.ok ? 'ready' : ''}`}>
            {selection.ok ? (selection.nodeName || 'SELECTED VECTOR').toUpperCase() : 'NO VECTOR SELECTED'}
          </span>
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
            title="LinkedIn Profile"
            aria-label="LinkedIn Profile"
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
            className={`tabButton ${activeTab === 'outer' ? 'active' : ''}`}
            onClick={() => updateSettings({ activeTab: 'outer' } as SettingsPatch)}
          >
            Outer
          </button>
        </div>
      </div>

      {/* ── Scroll Area ─────────────────────────── */}
      <div className="scrollArea">
        {/* Notice / Errors */}
        {(selection.warnings.length > 0 || error) && (
          <section className="notice">
            {error && <p>{error}</p>}
            {selection.warnings.slice(0, 2).map((warning) => <p key={warning}>{warning}</p>)}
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
                <CustomSlider
                  label="Box Size"
                  min={0.02} max={0.5} step={0.01}
                  value={settings.boxer.boxSizePercent}
                  unit="%"
                  onChange={(boxSizePercent) => updateSettings({ boxer: { boxSizePercent } })}
                />
                <div className="presetRow">
                  {[0.02, 0.05, 0.10, 0.20, 0.50].map((preset) => (
                    <button
                      key={preset}
                      className={`presetPill ${Math.abs(settings.boxer.boxSizePercent - preset) < 0.005 ? 'active' : ''}`}
                      onClick={() => updateSettings({ boxer: { boxSizePercent: preset } })}
                    >
                      {Math.round(preset * 100)}%
                    </button>
                  ))}
                </div>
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
        {activeTab === 'outer' && (
          <>
            <section>
              <div className="sectionHeader">
                <h2>SAFE ZONE MARGIN</h2>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <CustomSlider
                  label="Clearance Margin"
                  min={0.05} max={1.0} step={0.05}
                  value={settings.outer.marginPercent}
                  unit="%"
                  onChange={(marginPercent) => updateSettings({ outer: { marginPercent } })}
                />
                <div className="presetRow">
                  {[0.10, 0.25, 0.50, 1.0].map((preset) => (
                    <button
                      key={preset}
                      className={`presetPill ${Math.abs(settings.outer.marginPercent - preset) < 0.01 ? 'active' : ''}`}
                      onClick={() => updateSettings({ outer: { marginPercent: preset } })}
                    >
                      {preset === 1 ? '100% (1X)' : `${Math.round(preset * 100)}%`}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section>
              <div className="sectionHeader">
                <h2>CLEARANCE GUIDES</h2>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="togglesRow">
                  <ToggleItem
                    label="Corner Clearance Boxes"
                    checked={settings.outer.showCornerBoxes}
                    onChange={(showCornerBoxes) => updateSettings({ outer: { showCornerBoxes } })}
                  />
                  <ToggleItem
                    label="Outer Border"
                    checked={settings.outer.showOuterBorder}
                    onChange={(showOuterBorder) => updateSettings({ outer: { showOuterBorder } })}
                  />
                </div>
                <CustomSlider
                  label="Stroke Size"
                  min={0.5} max={4} step={0.5}
                  value={settings.outer.strokeWidth}
                  unit="px"
                  onChange={(strokeWidth) => updateSettings({ outer: { strokeWidth } })}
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
          disabled={!canGenerate || activeModuleCount === 0}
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
      <>
        <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
        <rect x="2" y="9" width="4" height="12" />
        <circle cx="4" cy="4" r="2" />
      </>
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
