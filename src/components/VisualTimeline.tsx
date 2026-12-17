import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  BookOpen,
  CalendarRange,
  Camera,
  Dices,
  Film,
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
import { inferEventReviewContext } from '../utils/outingFlow';
import { getPlaceLocations, isMovieSubject } from '../utils/subjects';
import { formatTitleWithYear } from '../lib/tmdb';
import { MemberAvatar } from './MemberAvatar';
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
  eventMap?: Map<string, EventRecord>;
  focusedEventId?: string | null;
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
  photoCount: number;
  movieCount: number;
}

export const VisualTimeline: React.FC<VisualTimelineProps> = ({
  events,
  datedSubjects,
  allReviews,
  standaloneReviews,
  subjectMap,
  eventMap,
  focusedEventId,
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
  const { profiles, currentUserId, getSubjectTypeLabel, getSubjectReviewBucket } = useStore();
  const [storyMode, setStoryMode] = useState(false);
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [activeMonthKey, setActiveMonthKey] = useState<string | null>(null);

  useEffect(() => {
    if (!focusedEventId) return;
    const title = document.getElementById(`timeline-event-title-${focusedEventId}`);
    title?.focus({ preventScroll: true });
    title?.scrollIntoView({ block: 'center' });
  }, [focusedEventId]);

  const allEntries = useMemo(() => {
    const list: TimelineEntry[] = [];
    for (const ev of events) {
      const date = getEventCalendarDate(ev);
      if (date) list.push({ kind: 'event', id: `evt:${ev.id}`, sortDate: date, event: ev });
    }
    for (const sub of datedSubjects) {
      if (sub.date) list.push({ kind: 'subject', id: `sub:${sub.id}`, sortDate: sub.date, subject: sub });
    }
    for (const rev of standaloneReviews) {
      if (rev.date) {
        list.push({ kind: 'review', id: `rev:${rev.id}`, sortDate: rev.date, review: rev });
      }
    }
    return list;
  }, [events, datedSubjects, standaloneReviews]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const e of allEntries) {
      const y = e.sortDate.slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [allEntries]);

  const effectiveYear =
    selectedYear !== 'all' && availableYears.includes(selectedYear) ? selectedYear : 'all';

  const entries = useMemo(() => {
    const filtered =
      effectiveYear === 'all'
        ? allEntries
        : allEntries.filter((e) => e.sortDate.startsWith(effectiveYear));
    return [...filtered].sort((a, b) =>
      storyMode ? a.sortDate.localeCompare(b.sortDate) : b.sortDate.localeCompare(a.sortDate)
    );
  }, [allEntries, effectiveYear, storyMode]);

  if (entries.length === 0) {
    const cleanQuery = searchQuery.trim();
    return (
      <div className="empty-state" aria-live="polite">
        <div className="empty-state-icon" aria-hidden="true">
          <CalendarRange size={18} />
        </div>
        <h3>{hasActiveFilters ? 'No matching memories' : 'No memories yet'}</h3>
        <p>
          {cleanQuery
            ? `Nothing matched “${cleanQuery}”.`
            : hasActiveFilters
              ? 'No entries match this filter.'
              : 'Log a memory, finish a plan, or add a dated review to see it here.'}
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
                kind: 'outing',
                defaultTitle: cleanQuery || undefined,
              })
            }
          >
            <Plus size={12} />
            {cleanQuery ? `Log “${cleanQuery}”` : 'Log memory'}
          </button>
        </div>
      </div>
    );
  }

  const throwback = !hasActiveFilters ? findThrowbackMemory(events) : null;
  const throwbackThumb = throwback?.event.photos?.[0]?.url;

  const buckets: MonthBucket[] = [];
  for (const entry of entries) {
    const key = getMonthYearKey(entry.sortDate);
    let bucket = buckets[buckets.length - 1];
    if (!bucket || bucket.monthKey !== key) {
      bucket = {
        monthKey: key,
        label: formatMonthYearFlag(entry.sortDate),
        entries: [],
        photoCount: 0,
        movieCount: 0,
      };
      buckets.push(bucket);
    }
    bucket.entries.push(entry);
    if (entry.kind === 'event') {
      bucket.photoCount += entry.event.photos?.length ?? 0;
      const sub = entry.event.subjectId ? subjectMap.get(entry.event.subjectId) : undefined;
      if (sub && isMovieSubject(sub, getSubjectReviewBucket)) bucket.movieCount += 1;
    } else if (entry.kind === 'subject') {
      bucket.photoCount += entry.subject.photos?.length ?? 0;
      if (isMovieSubject(entry.subject, getSubjectReviewBucket)) bucket.movieCount += 1;
    }
  }

  const bucketKeysSignature = buckets.map((b) => b.monthKey).join(',');

  useEffect(() => {
    if (buckets.length <= 1 || typeof IntersectionObserver === 'undefined') return;
    const els = buckets
      .map((b) => document.getElementById(`timeline-month-${b.monthKey}`))
      .filter((el): el is HTMLElement => Boolean(el));
    if (els.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) {
          const key = visible[0].target.id.replace('timeline-month-', '');
          setActiveMonthKey(key);
        }
      },
      { rootMargin: '-15% 0px -65% 0px', threshold: 0 }
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bucketKeysSignature]);

  const jumpToMonth = (monthKey: string) => {
    setActiveMonthKey(monthKey);
    const el = document.getElementById(`timeline-month-${monthKey}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const jumpToEvent = (eventId: string) => {
    const el = document.getElementById(`timeline-event-${eventId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const title = document.getElementById(`timeline-event-title-${eventId}`);
    title?.focus({ preventScroll: true });
  };

  const jumpToRandomMemory = () => {
    const eventEntries = entries.filter((e): e is Extract<TimelineEntry, { kind: 'event' }> => e.kind === 'event');
    if (eventEntries.length === 0) return;
    const pick = eventEntries[Math.floor(Math.random() * eventEntries.length)];
    jumpToEvent(pick.event.id);
  };

  let runningIndex = 0;

  return (
    <div>
      {throwback && (
        <aside className="throwback-strip" aria-label="Memory throwback">
          <div className="throwback-main">
            {throwbackThumb && (
              <img
                src={throwbackThumb}
                alt=""
                className="w-10 h-10 rounded-lg object-cover shrink-0 border border-border shadow-xs"
              />
            )}
            <span className="throwback-badge">
              <History size={12} aria-hidden="true" />
              {throwback.label}
            </span>
            <strong className="throwback-title">{throwback.event.title}</strong>
            <span className="throwback-date tabular-nums">
              {formatCalendarDate(getEventCalendarDate(throwback.event))}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => jumpToEvent(throwback.event.id)}
          >
            Jump to memory
            <ArrowDownRight size={13} />
          </button>
        </aside>
      )}

      <div className="timeline-controls-bar">
        <div className="flex flex-wrap items-center gap-2">
          <div className="segmented segmented-compact" role="group" aria-label="Timeline order">
            <button
              type="button"
              className={`segmented-btn ${!storyMode ? 'active' : ''}`}
              aria-pressed={!storyMode}
              onClick={() => setStoryMode(false)}
            >
              Latest
            </button>
            <button
              type="button"
              className={`segmented-btn ${storyMode ? 'active' : ''}`}
              aria-pressed={storyMode}
              onClick={() => setStoryMode(true)}
              title="Read chronologically from Day 1 to Now"
            >
              <BookOpen size={12} aria-hidden="true" />
              Story mode
            </button>
          </div>

          {availableYears.length > 1 && (
            <div className="flex items-center gap-1" role="group" aria-label="Filter by year">
              <button
                type="button"
                className={`tag-chip ${effectiveYear === 'all' ? 'active' : ''}`}
                onClick={() => setSelectedYear('all')}
              >
                All years
              </button>
              {availableYears.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  className={`tag-chip tabular-nums ${effectiveYear === yr ? 'active' : ''}`}
                  onClick={() => setSelectedYear(yr)}
                >
                  {yr}
                </button>
              ))}
            </div>
          )}

          {events.length > 2 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={jumpToRandomMemory}
              title="Jump to a random memory on the timeline"
            >
              <Dices size={13} aria-hidden="true" />
              Random memory
            </button>
          )}
        </div>
      </div>

      <div className={buckets.length > 1 ? 'vtimeline-layout' : undefined}>
        {buckets.length > 1 && (
          <nav className="album-rail" aria-label="Timeline months">
            <div className="album-rail-year">
              <p className="album-rail-year-label">Chapters</p>
              {buckets.map((b) => {
                const isCurrent = (activeMonthKey ?? buckets[0]?.monthKey) === b.monthKey;
                return (
                  <button
                    key={b.monthKey}
                    type="button"
                    className={`album-rail-month ${isCurrent ? 'active' : ''}`}
                    aria-current={isCurrent ? 'location' : undefined}
                    onClick={() => jumpToMonth(b.monthKey)}
                  >
                    <span className="truncate">{b.label}</span>
                    <span className="album-rail-count tabular-nums">{b.entries.length}</span>
                  </button>
                );
              })}
            </div>
          </nav>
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
              <div className="vtimeline-chapter-flag">
                <span className="vtimeline-flag-title">{bucket.label}</span>
                <span className="vtimeline-flag-meta tabular-nums">
                  {bucket.entries.length}{' '}
                  {bucket.entries.length === 1 ? 'entry' : 'entries'}
                  {bucket.photoCount > 0 && (
                    <>
                      {' · '}
                      <Camera size={10} className="inline -mt-0.5 mr-0.5" aria-hidden="true" />
                      {bucket.photoCount}
                    </>
                  )}
                  {bucket.movieCount > 0 && (
                    <>
                      {' · '}
                      <Film size={10} className="inline -mt-0.5 mr-0.5" aria-hidden="true" />
                      {bucket.movieCount}
                    </>
                  )}
                </span>
              </div>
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
                const subject = ev.subjectId ? subjectMap.get(ev.subjectId) : undefined;
                const linkedReviews = allReviews.filter((r) => r.eventId === ev.id);
                const extraSubjects = [...new Set([
                  ...(ev.itemIds ?? []),
                  ...linkedReviews.flatMap(review => review.subjectId ?? []),
                ])].flatMap(id => id === place?.id || id === subject?.id ? [] : subjectMap.get(id) ?? []);
                const reviewCtx = inferEventReviewContext(ev, linkedReviews, subjectMap, currentUserId);
                const primaryMovieSubject = [
                  subject,
                  ...extraSubjects,
                ]
                  .find((sub) => sub && isMovieSubject(sub, getSubjectReviewBucket));
                const hasPhotos = Boolean(ev.photos && ev.photos.length > 0);
                const tags = resolveTags(ev.tagIds);
                const isMilestone = tags.some((t) =>
                  ['anniversary', 'milestone', 'trip', 'birthday'].includes(t.name.toLowerCase())
                );
                nodeDay = formatTimelineNodeDate(ev.date, ev.startsAt);
                nodeTime = formatInstantTimeLocal(ev.startsAt);

                cardElement = (
                  <article
                    id={`timeline-event-${ev.id}`}
                    className={`content-card vtimeline-card vtimeline-card-outing vtimeline-card-${side} ${
                      primaryMovieSubject ? 'vtimeline-card-cinema' : ''
                    } ${hasPhotos ? 'vtimeline-card-photo' : ''} ${
                      isMilestone ? 'vtimeline-card-milestone' : ''
                    }`}
                  >
                    <div className="vtimeline-card-top relative z-10">
                      <span className="vtimeline-mobile-date tabular-nums">
                        {nodeDay}
                        {nodeTime ? ` · ${nodeTime}` : ''}
                      </span>
                      <span className="status-badge done mr-auto">
                        {primaryMovieSubject ? 'Movie night' : hasPhotos ? 'Photo memory' : 'Memory'}
                      </span>
                      <div className="card-actions reveal-actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onOpenEditor({ kind: 'outing', existingEvent: ev })}
                        >
                          Add items
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            onOpenEditor({
                              kind: 'review',
                              defaultEventId: ev.id,
                              defaultSubjectId: reviewCtx.defaultSubjectId,
                              defaultSubjectName: reviewCtx.defaultSubjectName,
                              defaultAuthorId: reviewCtx.defaultAuthorId,
                            })
                          }
                        >
                          <Star size={12} />
                          {reviewCtx.missingAuthorId
                            ? `Add ${profiles[reviewCtx.missingAuthorId].name}'s review`
                            : 'Review'}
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

                    <div className={`relative z-10 ${primaryMovieSubject ? 'flex items-start gap-3' : ''}`}>
                      {primaryMovieSubject && (
                        <MoviePoster
                          posterPath={primaryMovieSubject.posterPath}
                          title={primaryMovieSubject.name}
                          size="xs"
                        />
                      )}
                      <div className={`min-w-0 flex-1 ${primaryMovieSubject ? 'vtimeline-ticket-body' : ''}`}>
                        <h3 className="card-title" id={`timeline-event-title-${ev.id}`} tabIndex={-1}>
                          {ev.title}
                        </h3>
                        {ev.notes && <p className="vtimeline-notes">{ev.notes}</p>}
                      </div>
                    </div>

                    {hasPhotos && (
                      <div className="relative z-10">
                        <PhotoStrip entityType="event" entityId={ev.id} photos={ev.photos} compact />
                      </div>
                    )}

                    {(subject || place || extraSubjects.length > 0) && (
                      <div className="link-pills-row relative z-10">
                        {subject && subject.id !== place?.id && (
                          <button
                            type="button"
                            className="entity-link-pill clickable"
                            onClick={() => onOpenSubject(subject.id)}
                          >
                            {formatTitleWithYear(subject.name, subject.releaseYear)}
                          </button>
                        )}
                        {extraSubjects.map(item => (
                          <button key={item.id} type="button" className="entity-link-pill clickable"
                            onClick={() => onOpenSubject(item.id)}>
                            {formatTitleWithYear(item.name, item.releaseYear)}
                          </button>
                        ))}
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
                      </div>
                    )}

                    {linkedReviews.length > 0 && (
                      <div className="relative z-10 flex flex-col gap-1.5 mt-1.5 pt-2 border-t border-border/70">
                        {linkedReviews.map((rev) => (
                          <div
                            key={rev.id}
                            className="flex items-start justify-between gap-2 text-[0.81rem]"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="inline-flex items-center gap-1.5 align-middle">
                                <MemberAvatar profile={profiles[rev.authorId]} size="xs" />
                                <span className="font-semibold text-ink">
                                  {profiles[rev.authorId].name}
                                </span>
                              </span>
                              {rev.rating !== undefined && (
                                <span className={`ml-1.5 movie-rating-pill tabular-nums !py-0 !px-1.5 !text-[0.72rem] member-rating-pill-${rev.authorId}`}>
                                  {rev.rating}★
                                </span>
                              )}
                              {rev.subjectName && rev.subjectName !== ev.title && (
                                <span className="ml-1.5 text-ink-muted">· {rev.subjectName}</span>
                              )}
                              {rev.text && (
                                <p className="m-0 mt-0.5 text-ink-secondary line-clamp-2 leading-snug">
                                  {rev.text}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              className="icon-btn shrink-0 !w-6 !h-6"
                              onClick={() => onOpenEditor({ kind: 'review', existing: rev })}
                              aria-label={`Edit ${profiles[rev.authorId].name}'s review`}
                              title="Edit review"
                            >
                              <Pencil size={11} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {tags.length > 0 && (
                      <div className="card-tags relative z-10">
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
                const linkedReviews = allReviews.filter((review) => {
                  if (review.subjectId !== sub.id) return false;
                  const event = review.eventId ? eventMap?.get(review.eventId) : undefined;
                  return !event || event.status !== 'done' || !getEventCalendarDate(event);
                });
                const tags = resolveTags(sub.tagIds);
                const isMovie = isMovieSubject(sub, getSubjectReviewBucket);
                const placeLocations = getPlaceLocations(sub);
                nodeDay = formatTimelineNodeDate(sub.date);

                cardElement = (
                  <article className={`content-card vtimeline-card vtimeline-card-subject vtimeline-card-${side}`}>
                    <div className="vtimeline-card-top">
                      <span className="vtimeline-mobile-date tabular-nums">{nodeDay}</span>
                      <span className="type-pill mr-auto">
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
                          <span key={rev.id} className={`movie-rating-pill tabular-nums member-rating-pill-${rev.authorId}`}>
                            <MemberAvatar profile={profiles[rev.authorId]} size="xs" />
                            <span>{profiles[rev.authorId].name}</span>
                            {rev.rating !== undefined ? <span>{rev.rating}★</span> : null}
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
                const linkedEvent = rev.eventId ? eventMap?.get(rev.eventId) : undefined;
                const isMovieReview = Boolean(
                  linkedSub && isMovieSubject(linkedSub, getSubjectReviewBucket)
                );
                const tags = resolveTags(rev.tagIds);
                nodeDay = formatTimelineNodeDate(rev.date);

                cardElement = (
                  <article
                    className={`content-card vtimeline-card vtimeline-card-review vtimeline-card-${side}`}
                    style={{ borderLeftColor: `var(--member-${rev.authorId}-ink)` }}
                  >
                    <div className="vtimeline-card-top">
                      <span className="vtimeline-mobile-date tabular-nums">{nodeDay}</span>
                      <span className="inline-flex items-center gap-1.5 mr-auto">
                        <MemberAvatar profile={profiles[rev.authorId]} size="xs" />
                        <span className="status-badge">
                          {profiles[rev.authorId].name}&apos;s review
                        </span>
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
                            <span className={`movie-rating-pill tabular-nums member-rating-pill-${rev.authorId}`}>
                              {rev.rating.toFixed(1)} ★
                            </span>
                          )}
                        </div>

                        {rev.text && <p className="vtimeline-notes">{rev.text}</p>}

                        {linkedEvent && (
                          <div className="link-pills-row mt-1.5">
                            <button
                              type="button"
                              className="entity-link-pill clickable"
                              onClick={() => jumpToEvent(linkedEvent.id)}
                            >
                              <CalendarRange size={11} />
                              {linkedEvent.title}
                            </button>
                          </div>
                        )}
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
                  <span className="vtimeline-date-day tabular-nums">{nodeDay}</span>
                  {nodeTime && <span className="vtimeline-date-time tabular-nums">{nodeTime}</span>}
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
    </div>
  );
};
