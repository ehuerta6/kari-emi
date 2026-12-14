import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APPEARANCE,
  getPaletteThemeColor,
  PALETTE_PRESETS,
  sanitizeAppearance,
} from '../utils/appearancePresets';

describe('appearancePresets', () => {
  it('falls back safely when stored appearance data is invalid or partial', () => {
    expect(sanitizeAppearance(null, 'dark')).toEqual({
      ...DEFAULT_APPEARANCE,
      theme: 'dark',
    });

    expect(
      sanitizeAppearance(
        {
          theme: 'dark',
          palette: 'matcha-linen',
          font: 'editorial',
          surface: 'invalid-surface',
          density: 'compact',
          useMemberAccent: true,
          sidebarCollapsed: true,
        },
        'light'
      )
    ).toEqual({
      theme: 'dark',
      palette: 'matcha-linen',
      font: 'editorial',
      surface: DEFAULT_APPEARANCE.surface,
      density: 'compact',
      useMemberAccent: true,
      sidebarCollapsed: true,
    });
  });

  it('returns matching theme-color values for light and dark modes across palettes', () => {
    for (const preset of PALETTE_PRESETS) {
      expect(getPaletteThemeColor(preset.id, 'light')).toBe(preset.themeColorLight);
      expect(getPaletteThemeColor(preset.id, 'dark')).toBe(preset.themeColorDark);
    }
  });
});
