import React, { useEffect, useRef, useState } from 'react';
import { Camera, RotateCcw, Trash2 } from 'lucide-react';
import { useStore } from '../data/store';
import { validatePhotoFile } from '../lib/storage';
import type { MemberId } from '../types/domain';
import {
  DEFAULT_ACCENT_HEX,
  DEFAULT_BANNER_HEX,
  QUICK_ACCENT_SWATCHES,
  QUICK_BANNER_SWATCHES,
  getProfileStyleVars,
  normalizeHexColor,
  parseHexColor,
  resolveProfileAccentHex,
  resolveProfileBannerHex,
} from '../utils/profileTheme';
import { Modal } from './modals/Modal';

interface EditProfileModalProps {
  memberId: MemberId;
  onClose: () => void;
  onSaved?: (name: string) => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  memberId,
  onClose,
  onSaved,
}) => {
  const { profiles, isLocalDemo, updateProfile, resetDemoData } = useStore();
  const profile = profiles[memberId];

  const [name, setName] = useState(profile.name);
  const [shortBio, setShortBio] = useState(profile.shortBio);
  const [birthday, setBirthday] = useState(profile.birthday ?? '');
  const [phoneNumber, setPhoneNumber] = useState(profile.phoneNumber ?? '');
  const [accentColor, setAccentColor] = useState<string>(() =>
    resolveProfileAccentHex(profile)
  );
  const [accentHexInput, setAccentHexInput] = useState<string>(() =>
    resolveProfileAccentHex(profile)
  );
  const [accentHexError, setAccentHexError] = useState<string | null>(null);
  const [bannerColor, setBannerColor] = useState<string>(() =>
    resolveProfileBannerHex(profile)
  );
  const [bannerHexInput, setBannerHexInput] = useState<string>(() =>
    resolveProfileBannerHex(profile)
  );
  const [bannerHexError, setBannerHexError] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>();
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreviewUrl(undefined);
      return;
    }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  const avatarUrl = avatarFile === undefined ? profile.avatarUrl : avatarFile && avatarPreviewUrl;
  const hasAvatar = avatarFile === undefined
    ? Boolean(profile.avatarPath || profile.avatarUrl)
    : Boolean(avatarFile);
  const partner = profiles[memberId === 'kari' ? 'emi' : 'kari'];

  const applyAccent = (hex: string) => {
    const clean = normalizeHexColor(hex, DEFAULT_ACCENT_HEX[memberId]);
    setAccentColor(clean);
    setAccentHexInput(clean);
    setAccentHexError(null);
  };

  const applyBanner = (hex: string) => {
    const clean = normalizeHexColor(hex, DEFAULT_BANNER_HEX[memberId]);
    setBannerColor(clean);
    setBannerHexInput(clean);
    setBannerHexError(null);
  };

  const isDefaultColors =
    bannerColor === DEFAULT_BANNER_HEX[memberId] &&
    accentColor === DEFAULT_ACCENT_HEX[memberId];

  const resetColorsToDefault = () => {
    applyBanner(DEFAULT_BANNER_HEX[memberId]);
    applyAccent(DEFAULT_ACCENT_HEX[memberId]);
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || saving) return;
    const validationError = validatePhotoFile(file);
    setError(validationError);
    if (!validationError) setAvatarFile(file);
  };

  const submit = async () => {
    if (saving) return;
    setError(null);
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Display name cannot be empty.');
      return;
    }
    const parsedBanner = parseHexColor(bannerHexInput);
    const parsedAccent = parseHexColor(accentHexInput);
    if (!parsedBanner) {
      setBannerHexError('Use a valid hex like #E4D3C3 or #F50.');
      return;
    }
    if (!parsedAccent) {
      setAccentHexError('Use a valid hex like #80614C or #46A.');
      return;
    }

    setSaving(true);
    try {
      const saved = await updateProfile(memberId, {
        name: cleanName,
        shortBio: shortBio.trim(),
        birthday,
        phoneNumber: phoneNumber.trim(),
        accentColor: parsedAccent,
        bannerColor: parsedBanner,
        avatarFile,
      });
      if (!saved.ok) {
        setError(saved.error ?? 'Could not save your profile. Try again.');
        return;
      }
      onSaved?.(cleanName);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const previewInitial = (name.trim() || profile.name)[0]?.toUpperCase() ?? '?';

  return (
    <Modal
      title="Customize your profile"
      titleId="edit-profile-title"
      maxWidth={480}
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            if (e.currentTarget.reportValidity()) void submit();
          }
        }}
      >
        {/* Live Preview Card */}
        <div
          className="profile-preview-card"
          style={getProfileStyleVars(accentColor, bannerColor)}
          aria-label="Live profile preview"
        >
          <div className="profile-card-banner compact" />
          <div className="profile-preview-body">
            <div className="profile-card-avatar compact" aria-hidden="true">
              {avatarUrl ? (
                <img src={avatarUrl} alt="" />
              ) : (
                <span>{previewInitial}</span>
              )}
            </div>
            <div className="profile-name-row mt-2">
              <strong className="profile-name text-[1.1rem]">
                {name.trim() || profile.name}
              </strong>
              <span className="profile-you-pill">You</span>
            </div>
          </div>
        </div>

        {/* Display name */}
        <div className="field">
          <label htmlFor="prof-name">Display name</label>
          <input
            id="prof-name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            required
            data-autofocus
          />
        </div>

        <div className="field">
          <label htmlFor="prof-bio">Short bio</label>
          <textarea
            id="prof-bio"
            className="textarea min-h-[74px]"
            value={shortBio}
            onChange={(e) => setShortBio(e.target.value)}
            placeholder="A few things you love..."
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="field min-w-0">
            <label htmlFor="prof-birthday">Birthday</label>
            <input
              id="prof-birthday"
              className="input"
              type="date"
              autoComplete="bday"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
            />
          </div>
          <div className="field min-w-0">
            <label htmlFor="prof-phone">Phone number</label>
            <input
              id="prof-phone"
              className="input"
              type="tel"
              autoComplete="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
            />
          </div>
          <p className="m-0 text-sm text-ink-secondary sm:col-span-2">
            You can leave either field blank. Only you and {partner.name} can see them.
          </p>
        </div>

        {/* Avatar photo */}
        <div className="field">
          <span id="prof-avatar-label" className="font-semibold">Avatar photo</span>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-labelledby="prof-avatar-label">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              tabIndex={-1}
              aria-label="Choose avatar image"
              disabled={saving}
              onChange={handleAvatarFileChange}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={saving}
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera size={13} aria-hidden="true" />
              {hasAvatar ? 'Change photo' : 'Upload photo'}
            </button>
            {hasAvatar && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={saving}
                onClick={() => setAvatarFile(null)}
              >
                <Trash2 size={13} aria-hidden="true" />
                Use initial
              </button>
            )}
          </div>
        </div>

        {/* Freeform Banner & Accent Color Pickers */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[0.78rem] font-semibold text-ink-secondary">
              Profile colors
            </span>
            {!isDefaultColors && (
              <button
                type="button"
                className="btn btn-ghost btn-sm text-[0.75rem]"
                onClick={resetColorsToDefault}
              >
                <RotateCcw size={12} aria-hidden="true" />
                Reset colors
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="field">
              <label htmlFor="prof-banner-color">Banner color</label>
              <div className="color-picker-control">
                <input
                  id="prof-banner-color"
                  type="color"
                  className="color-wheel-input"
                  value={bannerColor}
                  onChange={(e) => applyBanner(e.target.value)}
                  aria-label="Pick any banner color"
                />
                <input
                  type="text"
                  className="input color-hex-input"
                  value={bannerHexInput}
                  maxLength={7}
                  spellCheck={false}
                  aria-label="Banner hex color"
                  aria-invalid={Boolean(bannerHexError)}
                  aria-describedby={bannerHexError ? 'prof-banner-hex-error' : undefined}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBannerHexInput(val);
                    const parsed = parseHexColor(val);
                    if (parsed) {
                      setBannerColor(parsed);
                      setBannerHexError(null);
                    }
                  }}
                  onBlur={() => {
                    const parsed = parseHexColor(bannerHexInput);
                    if (parsed) {
                      setBannerColor(parsed);
                      setBannerHexInput(parsed);
                      setBannerHexError(null);
                    } else {
                      setBannerHexError('Enter a valid hex (e.g. #E4D3C3 or #F50)');
                    }
                  }}
                />
              </div>
              {bannerHexError && (
                <p
                  id="prof-banner-hex-error"
                  role="alert"
                  className="m-0 mt-1 text-[0.74rem] text-danger font-medium"
                >
                  {bannerHexError}
                </p>
              )}
              <div
                className="accent-swatch-row mt-1.5"
                role="group"
                aria-label="Quick banner colors"
              >
                {QUICK_BANNER_SWATCHES.map((opt) => (
                  <button
                    key={opt.hex}
                    type="button"
                    className={`accent-swatch-btn ${bannerColor === opt.hex ? 'active' : ''}`}
                    style={{ '--swatch-color': opt.hex } as React.CSSProperties}
                    aria-pressed={bannerColor === opt.hex}
                    aria-label={`Set banner color to ${opt.label} (${opt.hex})`}
                    title={opt.label}
                    onClick={() => applyBanner(opt.hex)}
                  />
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="prof-accent-color">Accent color</label>
              <div className="color-picker-control">
                <input
                  id="prof-accent-color"
                  type="color"
                  className="color-wheel-input"
                  value={accentColor}
                  onChange={(e) => applyAccent(e.target.value)}
                  aria-label="Pick any accent color"
                />
                <input
                  type="text"
                  className="input color-hex-input"
                  value={accentHexInput}
                  maxLength={7}
                  spellCheck={false}
                  aria-label="Accent hex color"
                  aria-invalid={Boolean(accentHexError)}
                  aria-describedby={accentHexError ? 'prof-accent-hex-error' : undefined}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAccentHexInput(val);
                    const parsed = parseHexColor(val);
                    if (parsed) {
                      setAccentColor(parsed);
                      setAccentHexError(null);
                    }
                  }}
                  onBlur={() => {
                    const parsed = parseHexColor(accentHexInput);
                    if (parsed) {
                      setAccentColor(parsed);
                      setAccentHexInput(parsed);
                      setAccentHexError(null);
                    } else {
                      setAccentHexError('Enter a valid hex (e.g. #80614C or #46A)');
                    }
                  }}
                />
              </div>
              {accentHexError && (
                <p
                  id="prof-accent-hex-error"
                  role="alert"
                  className="m-0 mt-1 text-[0.74rem] text-danger font-medium"
                >
                  {accentHexError}
                </p>
              )}
              <div
                className="accent-swatch-row mt-1.5"
                role="group"
                aria-label="Quick accent colors"
              >
                {QUICK_ACCENT_SWATCHES.map((opt) => (
                  <button
                    key={opt.hex}
                    type="button"
                    className={`accent-swatch-btn ${accentColor === opt.hex ? 'active' : ''}`}
                    style={{ '--swatch-color': opt.hex } as React.CSSProperties}
                    aria-pressed={accentColor === opt.hex}
                    aria-label={`Set accent color to ${opt.label} (${opt.hex})`}
                    title={opt.label}
                    onClick={() => applyAccent(opt.hex)}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="field">
          <span className="font-semibold">Account email</span>
          <span className="field-hint">{profile.email}</span>
        </div>

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}

        <div
          className="modal-footer"
          style={{ justifyContent: isLocalDemo ? 'space-between' : 'flex-end' }}
        >
          {isLocalDemo && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={saving}
              onClick={() => {
                resetDemoData();
                onClose();
              }}
            >
              <RotateCcw size={13} />
              Reset demo data
            </button>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save profile'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
