import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, formatCapWarning, MAX_ANCHORS, MAX_HANDLES, mergeSettings } from '../../src/shared/defaults';

describe('mergeSettings', () => {
  it('uses Box Count as the default for new users', () => {
    expect(DEFAULT_SETTINGS.boxer.sizeMode).toBe('count');
    expect(mergeSettings(undefined).boxer.sizeMode).toBe('count');
  });

  it('preserves Boxer settings and the active tab', () => {
    const settings = mergeSettings({
      activeTab: 'boxer',
      boxer: {
        sizeMode: 'count',
        boxSizePercent: 0.2,
        boxCount: 36,
        axis: 'height',
        extendPercent: 0.15,
        strokeWidth: 2
      }
    });

    expect(settings.activeTab).toBe('boxer');
    expect(settings.boxer).toMatchObject({
      sizeMode: 'count',
      boxSizePercent: 0.2,
      boxCount: 36,
      axis: 'height',
      extendPercent: 0.15,
      strokeWidth: 2
    });
  });

  it('migrates older Boxer settings to percentage mode', () => {
    const settings = mergeSettings({ boxer: { boxSizePercent: 0.05 } });

    expect(settings.boxer).toMatchObject({
      sizeMode: 'percentage',
      boxSizePercent: 0.05,
      boxCount: 24,
      axis: 'width'
    });
  });

  it('migrates the legacy countAxis preference to the shared Boxer axis', () => {
    const settings = mergeSettings({
      boxer: {
        sizeMode: 'count',
        boxCount: 18,
        countAxis: 'height'
      }
    });

    expect(settings.boxer.axis).toBe('height');
    expect('countAxis' in settings.boxer).toBe(false);
  });

  it('migrates legacy Outer settings and the active tab to Safer', () => {
    const settings = mergeSettings({
      activeTab: 'outer',
      outer: {
        marginPercent: 0.5,
        showCornerBoxes: false,
        showOuterBorder: true,
        strokeWidth: 1.5
      }
    });

    expect(settings.activeTab).toBe('safer');
    expect(settings.safer).toMatchObject({
      spacingMode: 'percentage',
      marginPercent: 0.5,
      showReferenceMarks: true,
      showGuideGrid: true,
      showMarginAreas: true,
      strokeWidth: 1.5
    });
  });

  it('preserves Safer element settings', () => {
    const settings = mergeSettings({
      activeTab: 'safer',
      safer: {
        spacingMode: 'element',
        referenceNodeId: '1:23',
        referenceAxis: 'width',
        referenceMultiplier: 2,
        showReferenceMarks: true
      }
    });

    expect(settings.activeTab).toBe('safer');
    expect(settings.safer).toMatchObject({
      spacingMode: 'element',
      referenceNodeId: '1:23',
      referenceAxis: 'width',
      referenceMultiplier: 2,
      showReferenceMarks: true
    });
  });

  it('keeps every Safer diagram layer enabled', () => {
    const settings = mergeSettings({
      safer: {
        showReferenceMarks: false,
        showGuideGrid: false,
        showMarginAreas: false
      }
    });

    expect(settings.safer).toMatchObject({
      showReferenceMarks: true,
      showGuideGrid: true,
      showMarginAreas: true
    });
  });

  it('formats anchor and handle cap warnings with US locale separators', () => {
    expect(MAX_ANCHORS).toBe(500);
    expect(MAX_HANDLES).toBe(500);
    expect(formatCapWarning('anchors', MAX_ANCHORS, 1240)).toBe(
      'Showing 500 of 1,240 anchors. Simplify the artwork or select a smaller part to see all of them.'
    );
    expect(formatCapWarning('handles', MAX_HANDLES, 1005)).toBe(
      'Showing 500 of 1,005 handles. Simplify the artwork or select a smaller part to see all of them.'
    );
  });
});
