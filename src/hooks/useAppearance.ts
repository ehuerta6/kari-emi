import { useCallback, useEffect, useState } from 'react';
import type { MemberId } from '../types/domain';
import {
  DEFAULT_APPEARANCE,
  getPaletteThemeColor,
  sanitizeAppearance,
  type AppTheme,
  type UserAppearance,
} from '../utils/appearancePresets';

const LEGACY_THEME_KEY = 'kari-emi-theme';

function storageKeyForUser(userId: MemberId | null): string {
  return `kari-emi-appearance:${userId ?? 'guest'}`;
}

function detectFallbackTheme(): AppTheme {
  try {
    const legacy = window.localStorage.getItem(LEGACY_THEME_KEY);
    if (legacy === 'dark' || legacy === 'light') return legacy;
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function loadUserAppearance(userId: MemberId | null): UserAppearance {
  const fallbackTheme = detectFallbackTheme();
  try {
    const raw = window.localStorage.getItem(storageKeyForUser(userId));
    if (raw) {
      return sanitizeAppearance(JSON.parse(raw), fallbackTheme);
    }
    // If the user has never customized their own appearance, check guest settings once
    if (userId) {
      const guestRaw = window.localStorage.getItem(storageKeyForUser(null));
      if (guestRaw) {
        return sanitizeAppearance(JSON.parse(guestRaw), fallbackTheme);
      }
    }
  } catch {
    // ignore storage/parse errors
  }
  return { ...DEFAULT_APPEARANCE, theme: fallbackTheme };
}

export function useAppearance(userId: MemberId | null) {
  const [appearance, setAppearance] = useState<UserAppearance>(() => loadUserAppearance(userId));

  // Reload per-user preferences when switching or logging into a member profile
  useEffect(() => {
    setAppearance(loadUserAppearance(userId));
  }, [userId]);

  // Apply data attributes to <html> and persist per-user in localStorage
  useEffect(() => {
    const root = document.documentElement;
    const isThemeOrPaletteChange =
      (root.dataset.theme && root.dataset.theme !== appearance.theme) ||
      (root.dataset.palette && root.dataset.palette !== appearance.palette);

    if (isThemeOrPaletteChange) {
      root.classList.add('theme-switching');
    }

    root.dataset.theme = appearance.theme;
    root.dataset.palette = appearance.palette;
    root.dataset.font = appearance.font;
    root.dataset.surface = appearance.surface;
    root.dataset.density = appearance.density;

    if (isThemeOrPaletteChange) {
      // Force style flush and remove transition lock on next animation frame
      void root.offsetWidth;
      requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    }

    const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.content = getPaletteThemeColor(appearance.palette, appearance.theme);
    }

    try {
      window.localStorage.setItem(storageKeyForUser(userId), JSON.stringify(appearance));
      window.localStorage.setItem(LEGACY_THEME_KEY, appearance.theme);
    } catch {
      // ignore storage errors
    }
  }, [appearance, userId]);

  const updateAppearance = useCallback((patch: Partial<UserAppearance>) => {
    setAppearance((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleTheme = useCallback(() => {
    setAppearance((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setAppearance((prev) => ({ ...prev, sidebarCollapsed: !prev.sidebarCollapsed }));
  }, []);

  const resetAppearance = useCallback(() => {
    setAppearance((prev) => ({
      ...DEFAULT_APPEARANCE,
      sidebarCollapsed: prev.sidebarCollapsed,
    }));
  }, []);

  return {
    appearance,
    updateAppearance,
    toggleTheme,
    toggleSidebarCollapsed,
    resetAppearance,
  };
}
