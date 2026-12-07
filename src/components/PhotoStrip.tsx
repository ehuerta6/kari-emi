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
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!previewUrl) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setPreviewUrl(null);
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
              onClick={() => setPreviewUrl(photo.url)}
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
            onClick={() => setPreviewUrl(null)}
          >
            <div
              className="relative max-w-[90vw] max-h-[85vh] rounded-2xl overflow-hidden bg-surface shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                ref={closeBtnRef}
                type="button"
                className="icon-btn absolute top-2.5 right-2.5 bg-surface/90"
                onClick={() => setPreviewUrl(null)}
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
