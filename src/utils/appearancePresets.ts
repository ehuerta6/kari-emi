export type AppTheme = 'light' | 'dark';

export type AppearancePaletteId =
  | 'warm-paper'
  | 'matcha-linen'
  | 'rosewood-journal'
  | 'golden-hour'
  | 'nordic-slate';

export type AppearanceFontId = 'cozy' | 'editorial' | 'minimal';
export type AppearanceSurfaceId = 'soft' | 'crisp' | 'elevated';
export type AppearanceDensityId = 'cozy' | 'compact';

export interface UserAppearance {
  theme: AppTheme;
  palette: AppearancePaletteId;
  font: AppearanceFontId;
  surface: AppearanceSurfaceId;
  density: AppearanceDensityId;
  useMemberAccent: boolean;
  sidebarCollapsed: boolean;
}

export interface PalettePreset {
  id: AppearancePaletteId;
  label: string;
  tagline: string;
  themeColorLight: string;
  themeColorDark: string;
  swatchesLight: [string, string, string];
  swatchesDark: [string, string, string];
}

export const DEFAULT_APPEARANCE: UserAppearance = {
  theme: 'light',
  palette: 'warm-paper',
  font: 'cozy',
  surface: 'soft',
  density: 'cozy',
  useMemberAccent: false,
  sidebarCollapsed: false,
};

export const PALETTE_PRESETS: PalettePreset[] = [
  {
    id: 'warm-paper',
    label: 'Warm Paper',
    tagline: 'Cream journal, espresso ink & cocoa',
    themeColorLight: '#f5efe6',
    themeColorDark: '#161311',
    swatchesLight: ['#f5efe6', '#fffdf9', '#9a5b3e'],
    swatchesDark: ['#161311', '#211c19', '#d79b79'],
  },
  {
    id: 'matcha-linen',
    label: 'Matcha Linen',
    tagline: 'Soft oat, sage green & warm sand',
    themeColorLight: '#f1f4ed',
    themeColorDark: '#131815',
    swatchesLight: ['#f1f4ed', '#fcfdf9', '#456b56'],
    swatchesDark: ['#131815', '#1b221e', '#84b899'],
  },
  {
    id: 'rosewood-journal',
    label: 'Rosewood',
    tagline: 'Blush paper, berry ink & soft plum',
    themeColorLight: '#f7f0f2',
    themeColorDark: '#191316',
    swatchesLight: ['#f7f0f2', '#fffcfd', '#8e4c5c'],
    swatchesDark: ['#191316', '#241b20', '#d88ea0'],
  },
  {
    id: 'golden-hour',
    label: 'Golden Hour',
    tagline: 'Sunlit cream, honey amber & slate',
    themeColorLight: '#f7f2e7',
    themeColorDark: '#171410',
    swatchesLight: ['#f7f2e7', '#fffdf7', '#9b6b28'],
    swatchesDark: ['#171410', '#221d17', '#dfb068'],
  },
  {
    id: 'nordic-slate',
    label: 'Nordic Slate',
    tagline: 'Classic cool mist & dusty blue',
    themeColorLight: '#ebedf0',
    themeColorDark: '#14181e',
    swatchesLight: ['#ebedf0', '#ffffff', '#46698a'],
    swatchesDark: ['#14181e', '#1b2129', '#7aa7d1'],
  },
];

export const FONT_PRESETS: Array<{
  id: AppearanceFontId;
  label: string;
  sample: string;
  description: string;
}> = [
  {
    id: 'cozy',
    label: 'Cozy',
    sample: 'Bricolage',
    description: 'Warm expressive display + clean body',
  },
  {
    id: 'editorial',
    label: 'Editorial',
    sample: 'Journal Serif',
    description: 'Classic bookish headings + crisp sans',
  },
  {
    id: 'minimal',
    label: 'Minimal',
    sample: 'DM Sans',
    description: 'Geometric modern sans everywhere',
  },
];

export const SURFACE_PRESETS: Array<{
  id: AppearanceSurfaceId;
  label: string;
  description: string;
}> = [
  { id: 'soft', label: 'Soft Paper', description: 'Warm shadows & gentle borders' },
  { id: 'crisp', label: 'Crisp Flat', description: 'Clean editorial hairlines' },
  { id: 'elevated', label: 'Elevated', description: 'Deeper cards & airy contrast' },
];

export const DENSITY_PRESETS: Array<{
  id: AppearanceDensityId;
  label: string;
  description: string;
}> = [
  { id: 'cozy', label: 'Cozy', description: 'Generous breathing room' },
  { id: 'compact', label: 'Compact', description: 'Fit more items per screen' },
];

const VALID_PALETTES = new Set<AppearancePaletteId>(PALETTE_PRESETS.map((p) => p.id));
const VALID_FONTS = new Set<AppearanceFontId>(FONT_PRESETS.map((f) => f.id));
const VALID_SURFACES = new Set<AppearanceSurfaceId>(SURFACE_PRESETS.map((s) => s.id));
const VALID_DENSITIES = new Set<AppearanceDensityId>(DENSITY_PRESETS.map((d) => d.id));

export function sanitizeAppearance(raw: unknown, fallbackTheme: AppTheme = 'light'): UserAppearance {
  const base: UserAppearance = { ...DEFAULT_APPEARANCE, theme: fallbackTheme };
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  return {
    theme: obj.theme === 'dark' || obj.theme === 'light' ? obj.theme : base.theme,
    palette:
      typeof obj.palette === 'string' && VALID_PALETTES.has(obj.palette as AppearancePaletteId)
        ? (obj.palette as AppearancePaletteId)
        : base.palette,
    font:
      typeof obj.font === 'string' && VALID_FONTS.has(obj.font as AppearanceFontId)
        ? (obj.font as AppearanceFontId)
        : base.font,
    surface:
      typeof obj.surface === 'string' && VALID_SURFACES.has(obj.surface as AppearanceSurfaceId)
        ? (obj.surface as AppearanceSurfaceId)
        : base.surface,
    density:
      typeof obj.density === 'string' && VALID_DENSITIES.has(obj.density as AppearanceDensityId)
        ? (obj.density as AppearanceDensityId)
        : base.density,
    useMemberAccent: typeof obj.useMemberAccent === 'boolean' ? obj.useMemberAccent : base.useMemberAccent,
    sidebarCollapsed:
      typeof obj.sidebarCollapsed === 'boolean' ? obj.sidebarCollapsed : base.sidebarCollapsed,
  };
}

export function getPaletteThemeColor(palette: AppearancePaletteId, theme: AppTheme): string {
  const preset = PALETTE_PRESETS.find((p) => p.id === palette) ?? PALETTE_PRESETS[0];
  return theme === 'dark' ? preset.themeColorDark : preset.themeColorLight;
}
