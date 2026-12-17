import React, { useMemo, useRef, useState } from 'react';
import { Bookmark, CalendarPlus, Check, ChevronRight, MapPin, Star, X } from 'lucide-react';
import { useStore } from '../../data/store';
import type { MemberId, ReviewRecord, SubjectRecord, TagRecord } from '../../types/domain';
import { computeSubjectRatingSummary } from '../../utils/catalogSort';
import { formatCalendarDate } from '../../utils/dates';
import type { PlaceMapPin } from '../../utils/placesMap';
import { MemberAvatar } from '../MemberAvatar';
import type { EditorState } from '../EntityFormModal';

interface PlaceMapPanelProps {
  place: SubjectRecord;
  pin: PlaceMapPin;
  allReviews: ReviewRecord[];
  allSubjects: SubjectRecord[];
  resolveTags: (ids: string[]) => TagRecord[];
  selectedTagId: string | null;
  onTagClick: (tagId: string) => void;
  onOpenSubject: (subjectId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onClose: () => void;
}

const MEMBERS: MemberId[] = ['kari', 'emi'];

function formatRating(value: number): string {
  return Number.isInteger(value) ? `${value}` : value.toFixed(1);
}

/**
 * Our-own-info panel for a place on the map: photo, name, chips, Kari's and Emi's
 * ratings side by side (never combined), menu items, and reviews.
 * Desktop: docked on the map. Phone: bottom sheet (peek / expanded, swipe down to close).
 */
export const PlaceMapPanel: React.FC<PlaceMapPanelProps> = ({
  place,
  pin,
  allReviews,
  allSubjects,
  resolveTags,
  selectedTagId,
  onTagClick,
  onOpenSubject,
  onOpenEditor,
  onClose,
}) => {
  const { profiles } = useStore();
  const [expanded, setExpanded] = useState(false);
  const touchStartY = useRef<number | null>(null);

  const ratings = useMemo(() => computeSubjectRatingSummary(place.id, allReviews), [place.id, allReviews]);
  const menuItems = useMemo(
    () =>
      allSubjects
        .filter((s) => s.parentPlaceId === place.id)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allSubjects, place.id]
  );
  const reviews = useMemo(
    () =>
      allReviews
        .filter((r) => r.subjectId === place.id)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.updatedAt.localeCompare(a.updatedAt)),
    [allReviews, place.id]
  );
  const tags = resolveTags(place.tagIds);
  const isWantToTry = place.tryStatus === 'want_to_try';
  const photo = place.photos?.[0];
  const showAddress = pin.address && !/^https?:\/\//i.test(pin.address);

  const onHandleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0]?.clientY ?? null;
  };
  const onHandleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartY.current;
    touchStartY.current = null;
    const end = e.changedTouches[0]?.clientY;
    if (start === null || end === undefined) return;
    const dy = end - start;
    if (dy > 60) {
      if (expanded) setExpanded(false);
      else onClose();
    } else if (dy < -40) {
      setExpanded(true);
    }
  };

  return (
    <aside
      className={`place-map-panel ${expanded ? 'is-expanded' : ''}`}
      aria-label={`${place.name} details`}
    >
      <button
        type="button"
        className="place-map-panel-handle"
        aria-label={expanded ? 'Collapse details' : 'Expand details'}
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        onTouchStart={onHandleTouchStart}
        onTouchEnd={onHandleTouchEnd}
      >
        <span aria-hidden="true" />
      </button>

      <button type="button" className="icon-btn place-map-panel-close" onClick={onClose} aria-label="Close">
        <X size={15} />
      </button>

      <div className="place-map-panel-scroll">
        {photo?.url ? (
          <img className="place-map-panel-photo" src={photo.url} alt={photo.caption || place.name} />
        ) : (
          <div className="place-map-panel-photo is-empty" aria-hidden="true">
            <MapPin size={22} />
          </div>
        )}

        <div className="place-map-panel-body">
          <h2 className="place-map-panel-title">{place.name}</h2>
          {showAddress && <p className="place-map-panel-address">{pin.address}</p>}

          <div className="flex flex-wrap items-center gap-1.5">
            {isWantToTry ? (
              <span className="want-to-try-badge">
                <Bookmark size={11} />
                Want to try
              </span>
            ) : (
              <span className="type-pill gap-1">
                <Check size={11} />
                Visited
              </span>
            )}
            {pin.areaLabel && (
              <span className="entity-link-pill">
                <MapPin size={11} />
                {pin.areaLabel}
              </span>
            )}
            {tags.map((tag) => (
              <button
                key={tag.id}
                type="button"
                className={`tag-chip ${selectedTagId === tag.id ? 'active' : ''}`}
                aria-pressed={selectedTagId === tag.id}
                onClick={() => onTagClick(tag.id)}
              >
                #{tag.name}
              </button>
            ))}
          </div>

          <section className="place-map-panel-section" aria-label="Our ratings">
            <div className="place-map-ratings">
              {MEMBERS.map((memberId) => {
                const score = memberId === 'kari' ? ratings.kariRating : ratings.emiRating;
                return (
                  <div key={memberId} className={`place-map-rating member-rating-pill-${memberId}`}>
                    <MemberAvatar profile={profiles[memberId]} size="xs" />
                    <span className="place-map-rating-name">{profiles[memberId].name}</span>
                    {score !== undefined ? (
                      <span className="place-map-rating-score">
                        <span className="sr-only">rated </span>
                        {formatRating(score)}★
                      </span>
                    ) : (
                      <span className="place-map-rating-empty">Not rated yet</span>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  onOpenEditor({ kind: 'review', defaultSubjectId: place.id, defaultSubjectName: place.name })
                }
              >
                {isWantToTry ? <Check size={12} /> : <Star size={12} />}
                {isWantToTry ? 'Mark visited' : reviews.length > 0 ? 'Add review' : 'Rate'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  onOpenEditor({
                    kind: 'event',
                    defaultStatus: 'pending',
                    defaultPlaceId: place.id,
                    defaultTitle: place.name,
                  })
                }
              >
                <CalendarPlus size={12} />
                Plan date here
              </button>
            </div>
          </section>

          {menuItems.length > 0 && (
            <section className="place-map-panel-section">
              <h3 className="place-map-panel-heading">
                Menu items <span className="section-count">{menuItems.length}</span>
              </h3>
              <ul className="place-map-list">
                {menuItems.map((item) => {
                  const itemRatings = computeSubjectRatingSummary(item.id, allReviews);
                  return (
                    <li key={item.id}>
                      <button type="button" className="place-map-list-row" onClick={() => onOpenSubject(item.id)}>
                        <span className="place-map-list-name">{item.name}</span>
                        <span className="flex items-center gap-1 shrink-0">
                          {MEMBERS.map((memberId) => {
                            const score = memberId === 'kari' ? itemRatings.kariRating : itemRatings.emiRating;
                            if (score === undefined) return null;
                            return (
                              <span key={memberId} className={`movie-rating-pill member-rating-pill-${memberId}`}>
                                <MemberAvatar profile={profiles[memberId]} size="xs" />
                                <span className="sr-only">{profiles[memberId].name} rated </span>
                                {formatRating(score)}★
                              </span>
                            );
                          })}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="place-map-panel-section">
            <h3 className="place-map-panel-heading">
              Our reviews <span className="section-count">{reviews.length}</span>
            </h3>
            {reviews.length === 0 ? (
              <p className="place-map-panel-muted">No reviews yet.</p>
            ) : (
              <ul className="place-map-reviews">
                {reviews.map((review) => (
                  <li key={review.id} className={`place-map-review member-review-${review.authorId}`}>
                    <div className="flex items-center gap-1.5">
                      <MemberAvatar profile={profiles[review.authorId]} size="xs" />
                      <span className="font-semibold text-[0.8rem]">{profiles[review.authorId].name}</span>
                      {typeof review.rating === 'number' && (
                        <span className="text-[0.8rem]">{formatRating(review.rating)}★</span>
                      )}
                      {review.date && <span className="card-date ml-auto">{formatCalendarDate(review.date)}</span>}
                    </div>
                    {review.text && <p className="place-map-review-text">{review.text}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <button type="button" className="btn btn-ghost btn-sm place-map-open-link" onClick={() => onOpenSubject(place.id)}>
            Open place
            <ChevronRight size={13} />
          </button>
        </div>
      </div>
    </aside>
  );
};
