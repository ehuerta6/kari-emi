import React, { useCallback, useEffect, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { ChevronLeft, ChevronRight, Images } from 'lucide-react';

export interface FilmRollSlide {
  id: string;
  frameCode: string;
  date: string;
  quartzDate: string;
  url?: string;
  caption?: string;
  sourceTitle: string;
}

interface FilmRollCarouselProps {
  slides: FilmRollSlide[];
  showDateStamps: boolean;
  onSelectPhoto: (photoId: string) => void;
}

export const FilmRollCarousel: React.FC<FilmRollCarouselProps> = ({
  slides,
  showDateStamps,
  onSelectPhoto,
}) => {
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: 'start',
    dragFree: true,
    containScroll: 'trimSnaps',
  });
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const syncButtons = useCallback(() => {
    if (!emblaApi) return;
    setCanPrev(emblaApi.canScrollPrev());
    setCanNext(emblaApi.canScrollNext());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    syncButtons();
    emblaApi.on('select', syncButtons);
    emblaApi.on('reInit', syncButtons);
    emblaApi.on('scroll', syncButtons);
    return () => {
      emblaApi.off('select', syncButtons);
      emblaApi.off('reInit', syncButtons);
      emblaApi.off('scroll', syncButtons);
    };
  }, [emblaApi, syncButtons]);

  return (
    <div className="film-embla-wrap">
      {canPrev && (
        <button
          type="button"
          className="film-embla-nav prev"
          aria-label="Scroll film roll left"
          onClick={() => emblaApi?.scrollPrev()}
        >
          <ChevronLeft size={16} />
        </button>
      )}
      <div className="film-embla-viewport" ref={emblaRef}>
        <div className="film-strip-track film-embla-container">
          {slides.map((item) => (
            <button
              key={item.id}
              type="button"
              className="film-frame-card"
              onClick={() => onSelectPhoto(item.id)}
              aria-label={`Frame ${item.frameCode}: ${item.sourceTitle}`}
            >
              <div className="film-frame-meta-top">
                <span className="film-frame-num tabular-nums">{item.frameCode}</span>
                <span className="film-frame-date tabular-nums">{item.date}</span>
              </div>
              <div className="film-frame-photo">
                {item.url ? (
                  <img
                    src={item.url}
                    alt={item.caption ?? item.sourceTitle}
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <span className="photo-cal-missing" aria-hidden="true">
                    <Images size={18} />
                  </span>
                )}
                {showDateStamps && (
                  <span className="quartz-date-stamp" aria-hidden="true">
                    {item.quartzDate}
                  </span>
                )}
              </div>
              <div className="film-frame-caption">
                {item.caption || item.sourceTitle}
              </div>
            </button>
          ))}
        </div>
      </div>
      {canNext && (
        <button
          type="button"
          className="film-embla-nav next"
          aria-label="Scroll film roll right"
          onClick={() => emblaApi?.scrollNext()}
        >
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
};
