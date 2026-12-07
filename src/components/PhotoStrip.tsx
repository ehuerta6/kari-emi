import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Loader2, Trash2, X } from 'lucide-react';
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

  return (
    <div className={compact ? 'photo-strip-wrap compact' : 'photo-strip-wrap'}>
      <div className="photo-strip">
        {photos.map((photo) => (
          <div key={photo.id} className="photo-thumb">
            <button
              type="button"
              className="photo-thumb-btn"
              onClick={(e) => {
                triggerRef.current = e.currentTarget;
                setPreviewUrl(photo.url);
              }}
              aria-label={photo.caption || 'View photo'}
            >
              <img src={photo.url} alt={photo.caption || 'Shared memory photo'} loading="lazy" />
            </button>
            {editable && (
              <button
                type="button"
                className="photo-thumb-remove"
                aria-label="Remove photo"
                title="Remove photo"
                onClick={() => void deleteEntityPhoto(entityType, entityId, photo.id)}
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
