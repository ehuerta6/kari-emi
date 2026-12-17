import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ImageOff, Loader2, Trash2, X } from 'lucide-react';
import { useStore } from '../data/store';
import { MAX_ENTITY_PHOTOS } from '../lib/storage';
import type { PhotoEntityType, PhotoRecord } from '../types/domain';
import { PhotoLightbox, type LightboxSlideItem } from './ui/PhotoLightbox';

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
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  const [pendingDeletion, setPendingDeletion] = useState<PhotoRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const viewablePhotos = useMemo(
    () => photos.filter((p) => Boolean(p.url)),
    [photos]
  );

  const lightboxSlides = useMemo<LightboxSlideItem[]>(
    () =>
      viewablePhotos.map((p) => ({
        id: p.id,
        src: p.url!,
        alt: p.caption || 'Expanded memory',
        description: p.caption,
      })),
    [viewablePhotos]
  );

  const closePreview = () => {
    setPreviewIdx(null);
    const trigger = triggerRef.current;
    window.requestAnimationFrame(() => {
      if (trigger && document.contains(trigger)) {
        trigger.focus();
      }
    });
  };

  if (!editable && photos.length === 0) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0 || uploading) return;
    const remaining = Math.max(0, MAX_ENTITY_PHOTOS - photos.length);
    const batch = picked.slice(0, remaining);
    if (batch.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      for (const file of batch) {
        const res = await addEntityPhoto(entityType, entityId, file);
        if (!res.ok && res.error) {
          setError(res.error);
          break;
        }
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
        {photos.map((photo) => {
          const viewIdx = viewablePhotos.findIndex((p) => p.id === photo.id);
          return (
            <div key={photo.id} className="photo-thumb">
              <button
                type="button"
                className="photo-thumb-btn"
                disabled={!photo.url}
                onClick={(e) => {
                  triggerRef.current = e.currentTarget;
                  if (viewIdx >= 0) setPreviewIdx(viewIdx);
                }}
                aria-label={photo.url ? photo.caption || 'View photo' : 'Photo temporarily unavailable'}
              >
                {photo.url ? (
                  <img src={photo.url} alt={photo.caption || 'Shared memory photo'} loading="lazy" />
                ) : (
                  <ImageOff size={20} aria-hidden="true" />
                )}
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
          );
        })}

        {canUploadMore && (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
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
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={deleting}
            onClick={() => setPendingDeletion(null)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={deleting}
            onClick={() => void confirmPhotoDeletion()}
          >
            Yes, delete photo
          </button>
        </div>
      )}

      {error && (
        <p className="m-0 mt-1 text-[0.76rem] text-danger" role="alert">
          {error}
        </p>
      )}

      <PhotoLightbox
        open={previewIdx !== null}
        index={previewIdx ?? 0}
        slides={lightboxSlides}
        onClose={closePreview}
        onIndexChange={setPreviewIdx}
        showThumbnails={viewablePhotos.length > 1}
      />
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
