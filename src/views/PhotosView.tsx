import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Images, Plus, X } from 'lucide-react';
import type { EventRecord, SubjectRecord } from '../types/domain';
import { getTodayLocalDate } from '../utils/dates';
import {
  buildMonthGrid,
  compareMonths,
  getPhotoMonths,
  groupPhotosByDate,
  parseMonthKey,
  shiftMonth,
  type DayPhoto,
  type MonthCursor,
} from '../utils/photoCalendar';
import { Modal } from '../components/modals/Modal';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const monthLabel = (cursor: MonthCursor) =>
  new Date(cursor.year, cursor.month, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

const dayLabel = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

interface PhotosViewProps {
  events: EventRecord[];
  subjects?: SubjectRecord[];
  onOpenEvent: (eventId: string) => void;
  onOpenSubject?: (subjectId: string) => void;
  onLogMemory: (defaultDate?: string) => void;
}

export const PhotosView: React.FC<PhotosViewProps> = ({
  events,
  subjects = [],
  onOpenEvent,
  onOpenSubject,
  onLogMemory,
}) => {
  const today = getTodayLocalDate();
  const photosByDate = useMemo(() => groupPhotosByDate(events, subjects), [events, subjects]);
  const photoMonths = useMemo(() => getPhotoMonths(photosByDate), [photosByDate]);
  const totalPhotos = useMemo(
    () => [...photosByDate.values()].reduce((sum, list) => sum + list.length, 0),
    [photosByDate]
  );
  const photoDates = useMemo(() => [...photosByDate.keys()].sort(), [photosByDate]);

  const todayMonth = parseMonthKey(today) ?? { year: new Date().getFullYear(), month: new Date().getMonth() };
  const [cursor, setCursor] = useState<MonthCursor>(
    () => photoMonths[photoMonths.length - 1] ?? todayMonth
  );
  const [openDate, setOpenDate] = useState<string | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  // If photos load after first render, jump to the newest month that has some.
  const [hasAutoJumped, setHasAutoJumped] = useState(photoMonths.length > 0);
  useEffect(() => {
    if (!hasAutoJumped && photoMonths.length > 0) {
      setCursor(photoMonths[photoMonths.length - 1]);
      setHasAutoJumped(true);
    }
  }, [hasAutoJumped, photoMonths]);

  const grid = useMemo(() => buildMonthGrid(cursor, photosByDate), [cursor, photosByDate]);
  const monthPhotoCount = grid.reduce((sum, cell) => sum + (cell?.photos.length ?? 0), 0);
  const cursorKey = `${cursor.year}-${cursor.month}`;
  const isCurrentMonth = compareMonths(cursor, todayMonth) === 0;

  const openIdx = openDate ? photoDates.indexOf(openDate) : -1;
  const openPhotos: DayPhoto[] = useMemo(
    () => (openDate ? photosByDate.get(openDate) ?? [] : []),
    [openDate, photosByDate]
  );
  const viewablePhotos = useMemo(
    () => openPhotos.filter((item) => Boolean(item.photo.url)),
    [openPhotos]
  );

  const goToDay = (date: string | undefined) => {
    if (!date) return;
    setOpenDate(date);
    setLightboxIdx(null);
    const month = parseMonthKey(date);
    if (month) setCursor(month);
  };

  // Keyboard navigation for in-app lightbox
  useEffect(() => {
    if (lightboxIdx === null || viewablePhotos.length === 0) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setLightboxIdx(null);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setLightboxIdx((prev) =>
          prev === null ? null : (prev + 1) % viewablePhotos.length
        );
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setLightboxIdx((prev) =>
          prev === null ? null : (prev - 1 + viewablePhotos.length) % viewablePhotos.length
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [lightboxIdx, viewablePhotos.length]);

  // Group the open day's photos by memory/subject so each title shows once.
  const openGroups = useMemo(() => {
    const groups: Array<{
      sourceId: string;
      sourceType: 'event' | 'subject';
      title: string;
      eventId?: string;
      subjectId?: string;
      photos: DayPhoto[];
    }> = [];
    for (const item of openPhotos) {
      const last = groups[groups.length - 1];
      if (last && last.sourceId === item.sourceId) {
        last.photos.push(item);
      } else {
        groups.push({
          sourceId: item.sourceId,
          sourceType: item.sourceType,
          title: item.sourceTitle,
          eventId: item.event?.id,
          subjectId: item.subject?.id,
          photos: [item],
        });
      }
    }
    return groups;
  }, [openPhotos]);

  const activeLightboxItem =
    lightboxIdx !== null ? viewablePhotos[lightboxIdx] ?? null : null;

  return (
    <div key="photos" className="tab-panel-enter">
      <div className="compact-page-bar">
        <div className="compact-page-title-wrap">
          <h1 className="page-title">Photos</h1>
          <span className="section-count">
            {totalPhotos} {totalPhotos === 1 ? 'photo' : 'photos'}
          </span>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => onLogMemory()}>
          <Plus size={14} />
          Log memory
        </button>
      </div>

      {totalPhotos === 0 ? (
        <div className="empty-state" aria-live="polite">
          <div className="empty-state-icon" aria-hidden="true">
            <Images size={18} />
          </div>
          <h3>No photos yet</h3>
          <p>Add photos to a memory or place and they'll show up here on the day it happened.</p>
          <div className="empty-state-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onLogMemory()}>
              <Plus size={12} />
              Log a memory
            </button>
          </div>
        </div>
      ) : (
        <section className="photo-cal" aria-label={`Photo calendar, ${monthLabel(cursor)}`}>
          <header className="photo-cal-header">
            <h2 className="photo-cal-title">{monthLabel(cursor)}</h2>
            <div className="photo-cal-controls">
              {photoMonths.length > 1 && (
                <select
                  className="photo-cal-jump"
                  aria-label="Jump to a month with photos"
                  value={photoMonths.some((m) => `${m.year}-${m.month}` === cursorKey) ? cursorKey : ''}
                  onChange={(e) => {
                    const [y, m] = e.target.value.split('-').map(Number);
                    if (!Number.isNaN(y)) setCursor({ year: y, month: m });
                  }}
                >
                  <option value="" disabled>
                    Jump to…
                  </option>
                  {[...photoMonths].reverse().map((m) => (
                    <option key={`${m.year}-${m.month}`} value={`${m.year}-${m.month}`}>
                      {monthLabel(m)}
                    </option>
                  ))}
                </select>
              )}
              {!isCurrentMonth && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setCursor(todayMonth)}
                >
                  Today
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                aria-label="Previous month"
                onClick={() => setCursor((c) => shiftMonth(c, -1))}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Next month"
                onClick={() => setCursor((c) => shiftMonth(c, 1))}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </header>

          <div className="photo-cal-weekdays" aria-hidden="true">
            {WEEKDAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>

          <div className="photo-cal-grid">
            {grid.map((cell, i) => {
              if (!cell) return <span key={`blank-${i}`} className="photo-cal-blank" aria-hidden="true" />;
              const cover = cell.photos[0];
              const isToday = cell.date === today;
              const isFuture = cell.date > today;
              const classes = [
                'photo-cal-day',
                cover ? 'has-photo' : 'is-empty',
                isToday ? 'is-today' : '',
                isFuture ? 'is-future' : '',
              ]
                .filter(Boolean)
                .join(' ');

              if (!cover) {
                return (
                  <button
                    key={cell.date}
                    type="button"
                    className={classes}
                    aria-current={isToday ? 'date' : undefined}
                    aria-label={`Log memory on ${dayLabel(cell.date)}`}
                    title={`Log memory on ${cell.date}`}
                    onClick={() => onLogMemory(cell.date)}
                  >
                    <span className="photo-cal-num">{cell.day}</span>
                    <span className="photo-cal-add-hint" aria-hidden="true">
                      <Plus size={12} />
                    </span>
                  </button>
                );
              }

              return (
                <button
                  key={cell.date}
                  type="button"
                  className={classes}
                  aria-current={isToday ? 'date' : undefined}
                  onClick={() => {
                    setOpenDate(cell.date);
                    setLightboxIdx(null);
                  }}
                  aria-label={`${dayLabel(cell.date)}: ${cell.photos.length} ${
                    cell.photos.length === 1 ? 'photo' : 'photos'
                  } from ${cover.sourceTitle}`}
                >
                  {cover.photo.url ? (
                    <img src={cover.photo.url} alt="" loading="lazy" decoding="async" />
                  ) : (
                    <span className="photo-cal-missing" aria-hidden="true">
                      <Images size={16} />
                    </span>
                  )}
                  <span className="photo-cal-num">{cell.day}</span>
                  {cell.photos.length > 1 && (
                    <span className="photo-cal-count" aria-hidden="true">
                      {cell.photos.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <p className="photo-cal-foot" aria-live="polite">
            {monthPhotoCount === 0
              ? 'No photos this month · Click any day to log a memory'
              : `${monthPhotoCount} ${monthPhotoCount === 1 ? 'photo' : 'photos'} this month · Click any empty day to log a memory`}
          </p>
        </section>
      )}

      {openDate && (
        <Modal
          title={dayLabel(openDate)}
          titleId="photo-day-title"
          maxWidth={720}
          onClose={() => {
            setOpenDate(null);
            setLightboxIdx(null);
          }}
        >
          <div className="photo-day-body">
            {openGroups.map((group) => (
              <div key={group.sourceId} className="photo-day-group">
                <div className="photo-day-group-head">
                  <h3>{group.title}</h3>
                  <div className="flex items-center gap-1.5">
                    {group.sourceType === 'event' && group.eventId && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setOpenDate(null);
                          onOpenEvent(group.eventId!);
                        }}
                      >
                        Open memory
                      </button>
                    )}
                    {group.sourceType === 'subject' && group.subjectId && onOpenSubject && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setOpenDate(null);
                          onOpenSubject(group.subjectId!);
                        }}
                      >
                        Open place
                      </button>
                    )}
                  </div>
                </div>
                <div className="photo-day-grid">
                  {group.photos.map((item) => {
                    const { photo } = item;
                    const vIdx = viewablePhotos.findIndex((p) => p.photo.id === photo.id);
                    return photo.url ? (
                      <button
                        key={photo.id}
                        type="button"
                        className="photo-day-img border-0 p-0 cursor-pointer"
                        aria-label={photo.caption ? `View photo: ${photo.caption}` : 'View full-size photo'}
                        onClick={() => setLightboxIdx(vIdx >= 0 ? vIdx : 0)}
                      >
                        <img src={photo.url} alt={photo.caption ?? ''} loading="lazy" />
                      </button>
                    ) : (
                      <span key={photo.id} className="photo-day-img photo-cal-missing">
                        <Images size={18} />
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="photo-day-nav">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={openIdx <= 0}
              onClick={() => goToDay(photoDates[openIdx - 1])}
            >
              <ChevronLeft size={14} />
              Earlier
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const target = openDate;
                setOpenDate(null);
                onLogMemory(target);
              }}
            >
              <Plus size={13} />
              Add memory on this day
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={openIdx === -1 || openIdx >= photoDates.length - 1}
              onClick={() => goToDay(photoDates[openIdx + 1])}
            >
              Later
              <ChevronRight size={14} />
            </button>
          </div>
        </Modal>
      )}

      {/* In-app Lightbox Overlay */}
      {activeLightboxItem && activeLightboxItem.photo.url && (
        <div
          className="photo-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          onClick={() => setLightboxIdx(null)}
        >
          <div className="photo-lightbox-top" onClick={(e) => e.stopPropagation()}>
            <div className="text-[0.84rem] font-semibold text-white/90 truncate">
              {activeLightboxItem.sourceTitle}
              {viewablePhotos.length > 1 && (
                <span className="ml-2 text-white/65 font-normal">
                  {(lightboxIdx ?? 0) + 1} / {viewablePhotos.length}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={activeLightboxItem.photo.url}
                target="_blank"
                rel="noreferrer"
                className="photo-lightbox-btn"
                title="Open original in new tab"
                aria-label="Open original in new tab"
              >
                <ExternalLink size={16} />
              </a>
              <button
                type="button"
                className="photo-lightbox-btn"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close photo viewer"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="photo-lightbox-stage" onClick={(e) => e.stopPropagation()}>
            {viewablePhotos.length > 1 && (
              <button
                type="button"
                className="photo-lightbox-nav prev"
                aria-label="Previous photo"
                onClick={() =>
                  setLightboxIdx((prev) =>
                    prev === null ? null : (prev - 1 + viewablePhotos.length) % viewablePhotos.length
                  )
                }
              >
                <ChevronLeft size={22} />
              </button>
            )}

            <img
              src={activeLightboxItem.photo.url}
              alt={activeLightboxItem.photo.caption ?? activeLightboxItem.sourceTitle}
              className="photo-lightbox-img"
            />

            {viewablePhotos.length > 1 && (
              <button
                type="button"
                className="photo-lightbox-nav next"
                aria-label="Next photo"
                onClick={() =>
                  setLightboxIdx((prev) =>
                    prev === null ? null : (prev + 1) % viewablePhotos.length
                  )
                }
              >
                <ChevronRight size={22} />
              </button>
            )}
          </div>

          {activeLightboxItem.photo.caption && (
            <p className="photo-lightbox-caption" onClick={(e) => e.stopPropagation()}>
              {activeLightboxItem.photo.caption}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
