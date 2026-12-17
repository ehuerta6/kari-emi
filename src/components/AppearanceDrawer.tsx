import React from 'react';
import { Drawer } from 'vaul';
import { Check, Moon, Palette, RotateCcw, Sparkles, Sun, X } from 'lucide-react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import type { MemberProfile } from '../types/domain';
import {
  DENSITY_PRESETS,
  FONT_PRESETS,
  PALETTE_PRESETS,
  SURFACE_PRESETS,
  type UserAppearance,
} from '../utils/appearancePresets';
import { resolveProfileAccentHex } from '../utils/profileTheme';

interface AppearanceDrawerProps {
  appearance: UserAppearance;
  currentMember: MemberProfile;
  onUpdate: (patch: Partial<UserAppearance>) => void;
  onReset: () => void;
  onClose: () => void;
}

export const AppearanceDrawer: React.FC<AppearanceDrawerProps> = ({
  appearance,
  currentMember,
  onUpdate,
  onReset,
  onClose,
}) => {
  const isMobile = useMediaQuery('(max-width: 760px)');
  const memberAccent = resolveProfileAccentHex(currentMember);

  return (
    <Drawer.Root
      open
      direction={isMobile ? 'bottom' : 'right'}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="vaul-overlay" />
        <Drawer.Content
          className={isMobile ? 'vaul-sheet-content appearance-vaul-mobile' : 'appearance-drawer vaul-right-drawer'}
          aria-labelledby="appearance-drawer-title"
        >
          {isMobile && (
            <div className="vaul-handle-wrap" aria-hidden="true">
              <span className="vaul-handle" />
            </div>
          )}

          <div className="appearance-drawer-header">
            <div className="flex items-center gap-2.5">
              <span className="appearance-header-icon" aria-hidden="true">
                <Palette size={16} />
              </span>
              <div>
                <Drawer.Title id="appearance-drawer-title" className="appearance-drawer-title">
                  Appearance
                </Drawer.Title>
                <Drawer.Description className="appearance-drawer-sub">
                  Personal to {currentMember.name} on this device
                </Drawer.Description>
              </div>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Close appearance settings"
              onClick={onClose}
            >
              <X size={16} />
            </button>
          </div>

          <div className="appearance-drawer-body">
            {/* Color Mode */}
            <section className="appearance-section">
              <h3 className="appearance-section-title">Mode</h3>
              <div className="appearance-mode-grid">
                <button
                  type="button"
                  className={`appearance-option-card ${appearance.theme === 'light' ? 'active' : ''}`}
                  aria-pressed={appearance.theme === 'light'}
                  onClick={() => onUpdate({ theme: 'light' })}
                >
                  <Sun size={15} aria-hidden="true" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  className={`appearance-option-card ${appearance.theme === 'dark' ? 'active' : ''}`}
                  aria-pressed={appearance.theme === 'dark'}
                  onClick={() => onUpdate({ theme: 'dark' })}
                >
                  <Moon size={15} aria-hidden="true" />
                  <span>Dark</span>
                </button>
              </div>
            </section>

            {/* Mood / Palette */}
            <section className="appearance-section">
              <h3 className="appearance-section-title">Color mood</h3>
              <div className="appearance-palette-list">
                {PALETTE_PRESETS.map((preset) => {
                  const swatches =
                    appearance.theme === 'dark' ? preset.swatchesDark : preset.swatchesLight;
                  const isActive = appearance.palette === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`appearance-palette-btn ${isActive ? 'active' : ''}`}
                      aria-pressed={isActive}
                      onClick={() => onUpdate({ palette: preset.id })}
                    >
                      <span className="appearance-swatch-stack" aria-hidden="true">
                        <span style={{ background: swatches[0] }} />
                        <span style={{ background: swatches[1] }} />
                        <span style={{ background: swatches[2] }} />
                      </span>
                      <span className="flex-1 min-w-0 text-left">
                        <strong className="block text-[0.86rem] font-semibold text-ink leading-tight">
                          {preset.label}
                        </strong>
                        <span className="block text-[0.74rem] text-ink-muted truncate mt-0.5">
                          {preset.tagline}
                        </span>
                      </span>
                      {isActive && <Check size={15} className="text-blue shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Profile Accent Toggle */}
            <section className="appearance-section">
              <button
                type="button"
                className={`appearance-accent-toggle ${appearance.useMemberAccent ? 'active' : ''}`}
                aria-pressed={appearance.useMemberAccent}
                onClick={() => onUpdate({ useMemberAccent: !appearance.useMemberAccent })}
              >
                <span
                  className="appearance-accent-dot"
                  style={{ background: memberAccent }}
                  aria-hidden="true"
                />
                <span className="flex-1 min-w-0 text-left">
                  <strong className="block text-[0.84rem] font-semibold text-ink">
                    Follow {currentMember.name}&apos;s profile accent
                  </strong>
                  <span className="block text-[0.73rem] text-ink-muted">
                    Use your personal color for buttons &amp; active states
                  </span>
                </span>
                <span
                  className={`appearance-switch ${appearance.useMemberAccent ? 'on' : ''}`}
                  aria-hidden="true"
                >
                  <span />
                </span>
              </button>
            </section>

            {/* Typography */}
            <section className="appearance-section">
              <h3 className="appearance-section-title">Typography</h3>
              <div className="appearance-font-grid">
                {FONT_PRESETS.map((preset) => {
                  const isActive = appearance.font === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`appearance-font-card ${isActive ? 'active' : ''}`}
                      aria-pressed={isActive}
                      onClick={() => onUpdate({ font: preset.id })}
                    >
                      <span className={`appearance-font-sample font-sample-${preset.id}`}>Aa</span>
                      <strong className="text-[0.82rem] font-semibold text-ink">{preset.label}</strong>
                      <span className="text-[0.7rem] text-ink-muted leading-tight">
                        {preset.sample}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Card Surface Style */}
            <section className="appearance-section">
              <h3 className="appearance-section-title">Card style</h3>
              <div className="appearance-triple-grid">
                {SURFACE_PRESETS.map((preset) => {
                  const isActive = appearance.surface === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`appearance-option-card flex-col items-start gap-0.5 ${isActive ? 'active' : ''}`}
                      aria-pressed={isActive}
                      onClick={() => onUpdate({ surface: preset.id })}
                    >
                      <strong className="text-[0.8rem] font-semibold">{preset.label}</strong>
                      <span className="text-[0.69rem] text-ink-muted font-normal leading-tight">
                        {preset.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Density */}
            <section className="appearance-section">
              <h3 className="appearance-section-title">Density</h3>
              <div className="appearance-mode-grid">
                {DENSITY_PRESETS.map((preset) => {
                  const isActive = appearance.density === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`appearance-option-card flex-col items-start gap-0.5 ${isActive ? 'active' : ''}`}
                      aria-pressed={isActive}
                      onClick={() => onUpdate({ density: preset.id })}
                    >
                      <strong className="text-[0.82rem] font-semibold">{preset.label}</strong>
                      <span className="text-[0.71rem] text-ink-muted font-normal">
                        {preset.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="appearance-drawer-footer">
            <span className="inline-flex items-center gap-1.5 text-[0.75rem] text-ink-muted">
              <Sparkles size={13} aria-hidden="true" />
              Saved automatically
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onReset}>
              <RotateCcw size={13} aria-hidden="true" />
              Reset defaults
            </button>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
