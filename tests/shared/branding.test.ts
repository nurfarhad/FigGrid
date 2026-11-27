import { describe, expect, it } from 'vitest';
import { MODULE_PREFIX, OVERLAY_PREFIX, PLUGIN_NAME, PLUGIN_NAMESPACE } from '../../src/shared/branding';
import { SETTINGS_STORAGE_KEY } from '../../src/shared/defaults';

describe('plugin branding constants', () => {
  it('uses Gridsmith branding and layer prefixes without version numbers', () => {
    expect(PLUGIN_NAME).toBe('Gridsmith');
    expect(PLUGIN_NAMESPACE).toBe('gridsmith');
    expect(OVERLAY_PREFIX).toBe('Gridsmith /');
    expect(MODULE_PREFIX).toBe('Gridsmith -');
    expect(SETTINGS_STORAGE_KEY).toBe('gridsmithSettings');
  });
});

