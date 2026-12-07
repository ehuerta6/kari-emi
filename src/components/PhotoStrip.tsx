import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, ImageOff, Loader2, Trash2, X } from 'lucide-react';
import { useStore } from '../data/store';
import { MAX_ENTITY_PHOTOS } from '../lib/storage';
import type { PhotoEntityType, PhotoRecord } from '../types/domain';

interface PhotoStripProps {
  entityType: PhotoEntityType;
  entityId: string;
  photos?: PhotoRecord[];
  editable?: boolean;
  compact?: boolean;
}

export const PhotoStrip: React.FC<PhotoStripProps> = ({
  entityType,
  entityId,
  photos = [],
  editable = false,
  compact = false,
}) => {
  const { addEntityPhoto, deleteEntityPhoto } = useStore();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pendingDeletion, setPendingDeletion] = useState<PhotoRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const closePreview = () => {
    setPreviewUrl(null);
    const trigger = triggerRef.current;
    window.requestAnimationFrame(() => {
      if (trigger && document.contains(trigger)) {
        trigger.focus();
      }
    });
  };

  useEffect(() => {
    if (!previewUrl) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closePreview();
        return;
      }
      if (e.key === 'Tab') {
        const container = dialogRef.current;
        if (!container) return;
        const focusable = Array.from(
          container.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        } else if (!container.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [previewUrl]);

  if (!editable && photos.length === 0) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploading) return;
    setError(null);
    setUploading(true);
    try {
      const res = await addEntityPhoto(entityType, entityId, file);
      if (!res.ok && res.error) {
        setError(res.error);
      }
    } finally {
      setUploading(false);
    }
  };

  const canUploadMore = editable && photos.length < MAX_ENTITY_PHOTOS;

  const confirmPhotoDeletion = async () => {
    if (!pendingDeletion || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      if (await deleteEntityPhoto(entityType, entityId, pendingDeletion.id)) {
        setPendingDeletion(null);
      } else {
        setError('Could not delete this photo. Try again.');
      }
    } catch {
      setError('Could not delete this photo. Try again.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className={compact ? 'photo-strip-wrap compact' : 'photo-strip-wrap'}>
      <div className="photo-strip">
        {photos.map((photo) => (
          <div key={photo.id} className="photo-thumb">
            <button
              type="button"
              className="photo-thumb-btn"
              disabled={!photo.url}
              onClick={(e) => {
                triggerRef.current = e.currentTarget;
                setPreviewUrl(photo.url ?? null);
              }}
              aria-label={photo.url ? photo.caption || 'View photo' : 'Photo temporarily unavailable'}
            >
              {photo.url ? (
                <img src={photo.url} alt={photo.caption || 'Shared memory photo'} loading="lazy" />
              ) : <ImageOff size={20} aria-hidden="true" />}
            </button>
            {editable && (
              <button
                type="button"
                className="photo-thumb-remove"
                aria-label="Remove photo"
                title="Remove photo"
                disabled={deleting}
                onClick={() => {
                  setError(null);
                  setPendingDeletion(photo);
                }}
              >
                <Trash2 size={11} />
              </button>
            )}
          </div>
        ))}

        {canUploadMore && (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              onChange={(e) => void handleFileChange(e)}
            />
            <button
              type="button"
              className="photo-upload-btn"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
              <span>
                {uploading
                  ? 'Uploading...'
                  : photos.length === 0
                    ? 'Add photo'
                    : `${photos.length}/${MAX_ENTITY_PHOTOS}`}
              </span>
            </button>
          </>
        )}
      </div>

      {pendingDeletion && (
        <div className="flex items-center gap-2 mt-2" role="group" aria-label="Confirm photo deletion">
          <span>Delete this photo?</span>
          <button type="button" className="btn btn-secondary btn-sm" disabled={deleting}
            onClick={() => setPendingDeletion(null)}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger btn-sm" disabled={deleting}
            onClick={() => void confirmPhotoDeletion()}>
            Yes, delete photo
          </button>
        </div>
      )}

      {error && (
        <p className="m-0 mt-1 text-[0.76rem] text-danger" role="alert">
          {error}
        </p>
      )}

      {previewUrl &&
        createPortal(
          <div
            className="modal-backdrop"
            style={{ zIndex: 130 }}
            role="dialog"
            aria-modal="true"
            aria-label="Photo preview"
            onClick={closePreview}
          >
            <div
              ref={dialogRef}
              className="relative max-w-[90vw] max-h-[85vh] rounded-2xl overflow-hidden bg-surface shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                ref={closeBtnRef}
                type="button"
                className="icon-btn absolute top-2.5 right-2.5 bg-surface/90"
                onClick={closePreview}
                aria-label="Close photo preview"
              >
                <X size={16} />
              </button>
              <img
                src={previewUrl}
                alt="Expanded memory"
                className="block max-w-[90vw] max-h-[85vh] object-contain"
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

interface PendingPhotoPickerProps {
  files: File[];
  onChange: (nextFiles: File[]) => void;
  disabled?: boolean;
  maxFiles?: number;
}

export const PendingPhotoPicker: React.FC<PendingPhotoPickerProps> = ({
  files,
  onChange,
  disabled = false,
  maxFiles = MAX_ENTITY_PHOTOS,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [previews, setPreviews] = useState<Array<{ file: File; url: string }>>([]);

  useEffect(() => {
    const next = files.map((file) => ({ file, url: URL.createObjectURL(file) }));
    setPreviews(next);
    return () => {
      for (const item of next) URL.revokeObjectURL(item.url);
    };
  }, [files]);

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0) return;
    const remaining = Math.max(0, maxFiles - files.length);
    if (remaining === 0) return;
    onChange([...files, ...picked.slice(0, remaining)]);
  };

  return (
    <div className="photo-strip-wrap compact">
      <div className="photo-strip">
        {previews.map((item, idx) => (
          <div key={`${item.file.name}-${idx}`} className="photo-thumb">
            <img
              src={item.url}
              alt={item.file.name}
              className="w-full h-full object-cover block"
            />
            <button
              type="button"
              className="photo-thumb-remove"
              aria-label={`Remove ${item.file.name}`}
              disabled={disabled}
              onClick={() => onChange(files.filter((_, i) => i !== idx))}
            >
              <X size={11} />
            </button>
          </div>
        ))}

        {files.length < maxFiles && (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              className="sr-only"
              onChange={handleSelect}
            />
            <button
              type="button"
              className="photo-upload-btn"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
            >
              <Camera size={14} />
              <span>
                {files.length === 0
                  ? 'Add photo'
                  : `${files.length}/${maxFiles}`}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
