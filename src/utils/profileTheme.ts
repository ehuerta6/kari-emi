import type React from 'react';
import type { MemberId, MemberProfile } from '../types/domain';

const HEX_6_RE = /^#?[0-9a-fA-F]{6}$/;
const HEX_3_RE = /^#?[0-9a-fA-F]{3}$/;

export const DEFAULT_ACCENT_HEX: Record<MemberId, string> = {
  kari: '#80614c',
  emi: '#46698a',
};

export const DEFAULT_BANNER_HEX: Record<MemberId, string> = {
  kari: '#e4d3c3',
  emi: '#cadbea',
};

export const QUICK_ACCENT_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#80614c', label: 'Warm Cocoa' },
  { hex: '#46698a', label: 'Dusty Blue' },
  { hex: '#476b56', label: 'Matcha Sage' },
  { hex: '#a65740', label: 'Terracotta' },
  { hex: '#724f6e', label: 'Soft Plum' },
  { hex: '#946d26', label: 'Warm Honey' },
];

export const QUICK_BANNER_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#e4d3c3', label: 'Warm Linen' },
  { hex: '#cadbea', label: 'Mist Sky' },
  { hex: '#c8dfd0', label: 'Matcha Mist' },
  { hex: '#e9c9bc', label: 'Sunset Clay' },
  { hex: '#dbcadd', label: 'Twilight' },
  { hex: '#ebd9b0', label: 'Golden Hour' },
];

/**
 * Parses a 3-digit or 6-digit hex color (with or without leading `#`) into
 * canonical `#rrggbb` format, or returns null if invalid.
 */
export function parseHexColor(value: string | undefined | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (HEX_6_RE.test(trimmed)) {
    const clean = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
    return `#${clean.toLowerCase()}`;
  }
  if (HEX_3_RE.test(trimmed)) {
    const clean = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
    const expanded = clean
      .split('')
      .map((c) => c + c)
      .join('');
    return `#${expanded.toLowerCase()}`;
  }
  return null;
}

export function normalizeHexColor(value: string | undefined | null, fallback: string): string {
  return parseHexColor(value) ?? fallback;
}

export function resolveProfileAccentHex(profile: MemberProfile): string {
  return normalizeHexColor(profile.accentColor, DEFAULT_ACCENT_HEX[profile.id]);
}

export function resolveProfileBannerHex(profile: MemberProfile): string {
  return normalizeHexColor(profile.bannerColor, DEFAULT_BANNER_HEX[profile.id]);
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

/**
 * Derives an accessible (>= 4.5:1 WCAG AA) text ink color from an arbitrary user
 * hex accent by gently shifting lightness toward near-black (light mode) or crisp
 * off-white (dark mode) while keeping the chosen hue recognizable.
 */
export function resolveAccentInk(
  accentHex: string,
  surfaceHex: string,
  mode: 'light' | 'dark'
): string {
  const safeHex = parseHexColor(accentHex) ?? '#46698a';
  const base = hexToRgb(safeHex);
  const bg = hexToRgb(surfaceHex);
  if (contrastRatio(base, bg) >= 4.5) return safeHex;

  const target: [number, number, number] = mode === 'light' ? [22, 24, 28] : [244, 246, 249];
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 12; i += 1) {
    const mid = (lo + hi) / 2;
    const mixed: [number, number, number] = [
      Math.round(base[0] + (target[0] - base[0]) * mid),
      Math.round(base[1] + (target[1] - base[1]) * mid),
      Math.round(base[2] + (target[2] - base[2]) * mid),
    ];
    if (contrastRatio(mixed, bg) >= 4.5) hi = mid;
    else lo = mid;
  }
  const rgb: [number, number, number] = [
    Math.round(base[0] + (target[0] - base[0]) * hi),
    Math.round(base[1] + (target[1] - base[1]) * hi),
    Math.round(base[2] + (target[2] - base[2]) * hi),
  ];
  return `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function getProfileStyleVars(
  accentHex: string,
  bannerHex?: string
): React.CSSProperties {
  const inkLight = resolveAccentInk(accentHex, '#fbfaf7', 'light');
  const inkDark = resolveAccentInk(accentHex, '#1c2128', 'dark');
  return {
    '--profile-accent': accentHex,
    '--profile-accent-ink-light': inkLight,
    '--profile-accent-ink-dark': inkDark,
    ...(bannerHex ? { '--profile-banner': bannerHex } : {}),
  } as React.CSSProperties;
}

export function getGlobalMemberVars(
  profiles: Record<MemberId, MemberProfile>,
  activeAccentOverride?: { profile: MemberProfile; mode: 'light' | 'dark' }
): React.CSSProperties {
  const kariAccent = resolveProfileAccentHex(profiles.kari);
  const emiAccent = resolveProfileAccentHex(profiles.emi);
  const vars: Record<string, string> = {
    '--member-kari-accent': kariAccent,
    '--member-kari-ink-light': resolveAccentInk(kariAccent, '#fbfaf7', 'light'),
    '--member-kari-ink-dark': resolveAccentInk(kariAccent, '#1c2128', 'dark'),
    '--member-emi-accent': emiAccent,
    '--member-emi-ink-light': resolveAccentInk(emiAccent, '#fbfaf7', 'light'),
    '--member-emi-ink-dark': resolveAccentInk(emiAccent, '#1c2128', 'dark'),
  };

  if (activeAccentOverride) {
    const rawHex = resolveProfileAccentHex(activeAccentOverride.profile);
    const surfaceBg = activeAccentOverride.mode === 'dark' ? '#1c2128' : '#fbfaf7';
    const accessible = resolveAccentInk(rawHex, surfaceBg, activeAccentOverride.mode);
    const hoverMix = activeAccentOverride.mode === 'dark' ? 'white 14%' : 'black 14%';
    vars['--color-blue'] = accessible;
    vars['--color-blue-hover'] = `color-mix(in srgb, ${accessible}, ${hoverMix})`;
    vars['--color-blue-soft'] =
      activeAccentOverride.mode === 'dark'
        ? `color-mix(in srgb, ${accessible} 18%, transparent)`
        : `color-mix(in srgb, ${accessible} 12%, var(--color-surface))`;
    vars['--color-blue-border'] =
      activeAccentOverride.mode === 'dark'
        ? `color-mix(in srgb, ${accessible} 38%, transparent)`
        : `color-mix(in srgb, ${accessible} 30%, var(--color-border))`;
  }

  return vars as React.CSSProperties;
}
