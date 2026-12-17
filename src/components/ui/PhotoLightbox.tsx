import React from 'react';
import Lightbox from 'yet-another-react-lightbox';
import Captions from 'yet-another-react-lightbox/plugins/captions';
import Counter from 'yet-another-react-lightbox/plugins/counter';
import Thumbnails from 'yet-another-react-lightbox/plugins/thumbnails';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import 'yet-another-react-lightbox/styles.css';
import 'yet-another-react-lightbox/plugins/captions.css';
import 'yet-another-react-lightbox/plugins/counter.css';
import 'yet-another-react-lightbox/plugins/thumbnails.css';

export interface LightboxSlideItem {
  id: string;
  src: string;
  alt?: string;
  title?: string;
  description?: string;
}

interface PhotoLightboxProps {
  open: boolean;
  index: number;
  slides: LightboxSlideItem[];
  onClose: () => void;
  onIndexChange?: (nextIndex: number) => void;
  toolbarButtons?: React.ReactNode[];
  showThumbnails?: boolean;
}

export const PhotoLightbox: React.FC<PhotoLightboxProps> = ({
  open,
  index,
  slides,
  onClose,
  onIndexChange,
  toolbarButtons = [],
  showThumbnails = true,
}) => {
  if (slides.length === 0) return null;

  const plugins = showThumbnails && slides.length > 1
    ? [Zoom, Captions, Counter, Thumbnails]
    : [Zoom, Captions, Counter];

  return (
    <Lightbox
      open={open}
      index={Math.max(0, Math.min(index, slides.length - 1))}
      close={onClose}
      slides={slides.map((item) => ({
        src: item.src,
        alt: item.alt ?? item.title ?? 'Shared memory photo',
        title: item.title,
        description: item.description,
      }))}
      plugins={plugins}
      on={{
        view: ({ index: nextIdx }) => {
          onIndexChange?.(nextIdx);
        },
      }}
      controller={{ closeOnBackdropClick: true, closeOnPullDown: true }}
      carousel={{ finite: slides.length <= 1 }}
      zoom={{
        maxZoomPixelRatio: 3,
        scrollToZoom: true,
        doubleTapDelay: 280,
        doubleClickDelay: 280,
      }}
      captions={{
        showToggle: false,
        descriptionTextAlign: 'center',
      }}
      thumbnails={{
        position: 'bottom',
        width: 64,
        height: 48,
        border: 2,
        borderRadius: 8,
        padding: 2,
        gap: 8,
      }}
      toolbar={{
        buttons: [...toolbarButtons, 'close'],
      }}
      styles={{
        container: {
          backgroundColor: 'rgba(12, 13, 16, 0.92)',
          backdropFilter: 'blur(10px)',
        },
      }}
    />
  );
};
