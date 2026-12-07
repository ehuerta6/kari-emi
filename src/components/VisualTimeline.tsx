import React from 'react';
import {
  ArrowDownRight,
  History,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { useStore } from '../data/store';
import type {
  EventRecord,
  ReviewRecord,
  SubjectRecord,
  TagRecord,
} from '../types/domain';
import {
  findThrowbackMemory,
  formatCalendarDate,
  formatInstantTimeLocal,
  formatMonthYearFlag,
  formatTimelineNodeDate,
  getEventCalendarDate,
  getMonthYearKey,
} from '../utils/dates';
import { getLocationHref } from '../utils/links';
import { getPlaceLocations, isMovieSubject } from '../utils/subjects';
import { formatTitleWithYear } from '../lib/tmdb';
import { MoviePoster } from './MoviePoster';
import { PhotoStrip } from './PhotoStrip';
import type { EditorState } from './EntityFormModal';

export type TimelineItemFilter = 'all' | 'events' | 'movies' | 'places' | 'reviews';

type TimelineEntry =
  | { kind: 'event'; id: string; sortDate: string; event: EventRecord }
  | { kind: 'subject'; id: string; sortDate: string; subject: SubjectRecord }
  | { kind: 'review'; id: string; sortDate: string; review: ReviewRecord };

interface VisualTimelineProps {
  events: EventRecord[];
  datedSubjects: SubjectRecord[];
  allReviews: ReviewRecord[];
  standaloneReviews: ReviewRecord[];
  subjectMap: Map<string, SubjectRecord>;
  resolveTags: (ids: string[]) => TagRecord[];
  activeTagId: string | null;
  onTagClick: (tagId: string) => void;
  onOpenSubject: (subjectId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onDeleteEvent: (ev: EventRecord) => void;
  onDeleteSubject: (sub: SubjectRecord) => void;
  onDeleteReview: (rev: ReviewRecord) => void;
  hasActiveFilters?: boolean;
  searchQuery?: string;
  onClearFilters?: () => void;
}

interface MonthBucket {
  monthKey: string;
  label: string;
  entries: TimelineEntry[];
}

export const VisualTimeline: React.FC<VisualTimelineProps> = ({
  events,
  datedSubjects,
  allReviews,
  standaloneReviews,
  subjectMap,
  resolveTags,
  activeTagId,
  onTagClick,
  onOpenSubject,
  onOpenEditor,
  onDeleteEvent,
  onDeleteSubject,
  onDeleteReview,
  hasActiveFilters = false,
  searchQuery = '',
  onClearFilters,
}) => {
  const { profiles, getSubjectTypeLabel, getSubjectReviewBucket } = useStore();

  const entries: TimelineEntry[] = [];
  for (const ev of events) {
    const date = getEventCalendarDate(ev);
    if (date) entries.push({ kind: 'event', id: `evt:${ev.id}`, sortDate: date, event: ev });
  }
  for (const sub of datedSubjects) {
    if (sub.date) entries.push({ kind: 'subject', id: `sub:${sub.id}`, sortDate: sub.date, subject: sub });
  }
  for (const rev of standaloneReviews) {
    if (rev.date) {
      entries.push({ kind: 'review', id: `rev:${rev.id}`, sortDate: rev.date, review: rev });
    }
  }

  entries.sort((a, b) => b.sortDate.localeCompare(a.sortDate));

  if (entries.length === 0) {
    const cleanQuery = searchQuery.trim();
    return (
      <div className="empty-state" aria-live="polite">
        <h3>{hasActiveFilters ? 'No matching timeline entries' : 'Your timeline starts here'}</h3>
        <p>
          {cleanQuery
            ? `Nothing matched “${cleanQuery}”.`
            : hasActiveFilters
              ? 'No entries match the active filter.'
              : 'Complete a plan, log a past event, or add a dated movie, place, or review to build your shared timeline.'}
        </p>
        <div className="empty-state-actions">
          {hasActiveFilters && onClearFilters && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClearFilters}>
              <RotateCcw size={12} />
              Clear filters
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              onOpenEditor({
                kind: 'event',
                defaultStatus: 'done',
                defaultTitle: cleanQuery || undefined,
              })
            }
          >
            <Plus size={12} />
            {cleanQuery ? `Log “${cleanQuery}”` : 'Log event'}
          </button>
        </div>
      </div>
    );
  }

  const throwback = !hasActiveFilters ? findThrowbackMemory(events) : null;

  const buckets: MonthBucket[] = [];
  for (const entry of entries) {
    const key = getMonthYearKey(entry.sortDate);
    const last = buckets[buckets.length - 1];
    if (last && last.monthKey === key) {
      last.entries.push(entry);
    } else {
      buckets.push({
        monthKey: key,
        label: formatMonthYearFlag(entry.sortDate),
        entries: [entry],
      });
    }
  }

  const jumpToMonth = (monthKey: string) => {
    const el = document.getElementById(`timeline-month-${monthKey}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const jumpToEvent = (eventId: string) => {
    const el = document.getElementById(`timeline-event-${eventId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  let runningIndex = 0;

  return (
    <div>
      {throwback && (
        <aside className="throwback-strip" aria-label="Memory throwback">
          <div className="throwback-main">
            <span className="throwback-badge">
              <History size={12} aria-hidden="true" />
              {throwback.label}
            </span>
            <strong className="throwback-title">{throwback.event.title}</strong>
            <span className="throwback-date">
              {formatCalendarDate(getEventCalendarDate(throwback.event))}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => jumpToEvent(throwback.event.id)}
          >
            Jump to event
            <ArrowDownRight size={13} />
          </button>
        </aside>
      )}

      {buckets.length > 1 && (
        <div className="timeline-jump-bar" aria-label="Jump to month">
          <span className="timeline-jump-label">Jump to:</span>
          {buckets.map((b) => (
            <button
              key={b.monthKey}
              type="button"
              className="tag-chip"
              onClick={() => jumpToMonth(b.monthKey)}
            >
              {b.label}
            </button>
          ))}
        </div>
      )}

      <div className="vtimeline" role="list" aria-label="Shared memories timeline">
        <div className="vtimeline-spine" aria-hidden="true" />

        {buckets.map((bucket) => (
          <div
            key={bucket.monthKey}
            id={`timeline-month-${bucket.monthKey}`}
            className="vtimeline-group"
          >
            <div className="vtimeline-flag-row">
              <span className="vtimeline-flag">{bucket.label}</span>
            </div>

            {bucket.entries.map((entry) => {
              const side = runningIndex % 2 === 0 ? 'left' : 'right';
              runningIndex += 1;

              let nodeDay = '';
              let nodeTime = '';
              let cardElement: React.ReactNode = null;

              if (entry.kind === 'event') {
                const ev = entry.event;
                const place = ev.placeId ? subjectMap.get(ev.placeId) : undefined;
                const linkedReviews = allReviews.filter((r) => r.eventId === ev.id);
                const tags = resolveTags(ev.tagIds);
                nodeDay = formatTimelineNodeDate(ev.date, ev.startsAt);
                nodeTime = formatInstantTimeLocal(ev.startsAt);

                cardElement = (
                  <article
                    id={`timeline-event-${ev.id}`}
                    className={`content-card vtimeline-card vtimeline-card-${side}`}
                  >
                    <div className="vtimeline-card-top">
                      <span className="vtimeline-mobile-date">
                        {nodeDay}
                        {nodeTime ? ` · ${nodeTime}` : ''}
                      </span>
                      <span className="status-badge done mr-auto max-[700px]:hidden">Event</span>
                      <div className="card-actions reveal-actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            onOpenEditor({
                              kind: 'review',
                              defaultEventId: ev.id,
                              defaultSubjectId: ev.placeId,
                            })
                          }
                        >
                          <Star size={12} />
                          Review
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => onOpenEditor({ kind: 'event', existing: ev })}
                          aria-label={`Edit ${ev.title}`}
                          title="Edit"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() => onDeleteEvent(ev)}
                          aria-label={`Delete ${ev.title}`}
                          title="Delete"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <h3 className="card-title">{ev.title}</h3>
                    {ev.notes && <p className="vtimeline-notes">{ev.notes}</p>}

                    {ev.photos && ev.photos.length > 0 && (
                      <PhotoStrip entityType="event" entityId={ev.id} photos={ev.photos} compact />
                    )}

                    {(place || linkedReviews.length > 0) && (
                      <div className="link-pills-row">
                        {place && (
                          <button
                            type="button"
                            className="entity-link-pill clickable"
                            onClick={() => onOpenSubject(place.id)}
                          >
                            <MapPin size={11} />
                            {place.name}
                          </button>
                        )}
                        {linkedReviews.map((rev) => (
                          <span key={rev.id} className="entity-link-pill">
                            <Star size={11} />
                            {profiles[rev.authorId].name}: {rev.subjectName}
                            {rev.rating ? ` (${rev.rating}★)` : ''}
                          </span>
                        ))}
                      </div>
                    )}

                    {tags.length > 0 && (
                      <div className="card-tags">
                        {tags.map((tag) => (
                          <button
                            key={tag.id}
                            type="button"
                            className={`tag-chip ${activeTagId === tag.id ? 'active' : ''}`}
                            onClick={() => onTagClick(tag.id)}
                          >
                            #{tag.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              } else if (entry.kind === 'subject') {
                const sub = entry.subject;
                const linkedReviews = allReviews.filter((r) => r.subjectId === sub.id);
                const tags = resolveTags(sub.tagIds);
                const isMovie = isMovieSubject(sub, getSubjectReviewBucket);
                const placeLocations = getPlaceLocations(sub);
                nodeDay = formatTimelineNodeDate(sub.date);

                cardElement = (
                  <article className={`content-card vtimeline-card vtimeline-card-${side}`}>
                    <div className="vtimeline-card-top">
                      <span className="vtimeline-mobile-date">{nodeDay}</span>
                      <span className="type-pill mr-auto max-[700px]:hidden">
                        {getSubjectTypeLabel(sub.kind)}
                      </span>
                      <div className="card-actions reveal-actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            onOpenEditor({
                              kind: 'review',
                              defaultSubjectId: sub.id,
                              defaultSubjectName: sub.name,
                            })
                          }
                        >
                          <Star size={12} />
                          Review
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => onOpenEditor({ kind: 'subject', existing: sub })}
                          aria-label={`Edit ${sub.name}`}
                          title="Edit"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() => onDeleteSubject(sub)}
                          aria-label={`Delete ${sub.name}`}
                          title="Delete"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className={isMovie ? 'flex items-start gap-3' : undefined}>
                      {isMovie && (
                        <MoviePoster posterPath={sub.posterPath} title={sub.name} size="sm" />
                      )}
                      <div className="min-w-0 flex-1">
                        <h3 className="card-title">
                          <button
                            type="button"
                            className="card-title-btn"
                            onClick={() => onOpenSubject(sub.id)}
                          >
                            {formatTitleWithYear(sub.name, sub.releaseYear)}
                          </button>
                        </h3>
                        {sub.notes && <p className="vtimeline-notes">{sub.notes}</p>}
                      </div>
                    </div>

                    {sub.photos && sub.photos.length > 0 && (
                      <PhotoStrip entityType="subject" entityId={sub.id} photos={sub.photos} compact />
                    )}

                    {(placeLocations.length > 0 || linkedReviews.length > 0) && (
                      <div className="link-pills-row">
                        {placeLocations.slice(0, 2).map((loc) => {
                          const href = getLocationHref(loc.address);
                          if (!href) return null;
                          const labelText =
                            loc.label ||
                            (/^https?:\/\//i.test(loc.address) ? 'Open map' : loc.address);
                          return (
                            <a
                              key={loc.id}
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="entity-link-pill clickable"
                              style={{ textDecoration: 'none' }}
                            >
                              <MapPin size={11} />
                              {labelText}
                            </a>
                          );
                        })}
                        {placeLocations.length > 2 && (
                          <button
                            type="button"
                            className="entity-link-pill clickable"
                            onClick={() => onOpenSubject(sub.id)}
                          >
                            +{placeLocations.length - 2} more
                          </button>
                        )}
                        {linkedReviews.map((rev) => (
                          <span key={rev.id} className="entity-link-pill">
                            <Star size={11} />
                            {profiles[rev.authorId].name}
                            {rev.rating ? ` (${rev.rating}★)` : ''}
                          </span>
                        ))}
                      </div>
                    )}

                    {tags.length > 0 && (
                      <div className="card-tags">
                        {tags.map((tag) => (
                          <button
                            key={tag.id}
                            type="button"
                            className={`tag-chip ${activeTagId === tag.id ? 'active' : ''}`}
                            onClick={() => onTagClick(tag.id)}
                          >
                            #{tag.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              } else {
                const rev = entry.review;
                const linkedSub = rev.subjectId ? subjectMap.get(rev.subjectId) : undefined;
                const isMovieReview = Boolean(
                  linkedSub && isMovieSubject(linkedSub, getSubjectReviewBucket)
                );
                const tags = resolveTags(rev.tagIds);
                nodeDay = formatTimelineNodeDate(rev.date);

                cardElement = (
                  <article className={`content-card vtimeline-card vtimeline-card-${side}`}>
                    <div className="vtimeline-card-top">
                      <span className="vtimeline-mobile-date">{nodeDay}</span>
                      <span className="status-badge mr-auto max-[700px]:hidden">
                        {profiles[rev.authorId].name}&apos;s review
                      </span>
                      <div className="card-actions reveal-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => onOpenEditor({ kind: 'review', existing: rev })}
                          aria-label={`Edit review of ${rev.subjectName}`}
                          title="Edit"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() => onDeleteReview(rev)}
                          aria-label={`Delete review of ${rev.subjectName}`}
                          title="Delete"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className={isMovieReview ? 'flex items-start gap-2.5' : undefined}>
                      {isMovieReview && linkedSub && (
                        <MoviePoster
                          posterPath={linkedSub.posterPath}
                          title={linkedSub.name}
                          size="xs"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="card-title">
                            {linkedSub ? (
                              <button
                                type="button"
                                className="card-title-btn"
                                onClick={() => onOpenSubject(linkedSub.id)}
                              >
                                {formatTitleWithYear(rev.subjectName, linkedSub.releaseYear)}
                              </button>
                            ) : (
                              rev.subjectName
                            )}
                          </h3>
                          {rev.rating !== undefined && (
                            <span className="status-badge done">{rev.rating.toFixed(1)} ★</span>
                          )}
                        </div>

                        {rev.text && <p className="vtimeline-notes">{rev.text}</p>}
                      </div>
                    </div>

                    {tags.length > 0 && (
                      <div className="card-tags">
                        {tags.map((tag) => (
                          <button
                            key={tag.id}
                            type="button"
                            className={`tag-chip ${activeTagId === tag.id ? 'active' : ''}`}
                            onClick={() => onTagClick(tag.id)}
                          >
                            #{tag.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              }

              const dateElement = (
                <div
                  className={`vtimeline-date-side vtimeline-date-${side === 'left' ? 'right' : 'left'}`}
                >
                  <span className="vtimeline-date-day">{nodeDay}</span>
                  {nodeTime && <span className="vtimeline-date-time">{nodeTime}</span>}
                </div>
              );

              return (
                <div key={entry.id} className={`vtimeline-item vtimeline-item-${side}`} role="listitem">
                  <div className="vtimeline-slot-left">
                    {side === 'left' ? cardElement : dateElement}
                  </div>

                  <div className="vtimeline-node-col" aria-hidden="true">
                    <span className="vtimeline-dot" />
                  </div>

                  <div className="vtimeline-slot-right">
                    {side === 'right' ? cardElement : dateElement}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};
