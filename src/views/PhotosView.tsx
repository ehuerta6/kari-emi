import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Images, Plus, X } from 'lucide-react';
import type { EventRecord, SubjectRecord } from '../types/domain';
import { getTodayLocalDate } from '../utils/dates';
import {
  buildMonthGrid,
  getAlbumMonths,
  groupPhotolessMemoriesByDate,
  groupPhotosByDate,
  monthKey,
  parseMonthKey,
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

const shortMonthLabel = (cursor: MonthCursor) =>
  new Date(cursor.year, cursor.month, 1).toLocaleDateString(undefined, { month: 'short' });

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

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
  const memoriesByDate = useMemo(() => groupPhotolessMemoriesByDate(events), [events]);
  const totalPhotos = useMemo(
    () => [...photosByDate.values()].reduce((sum, list) => sum + list.length, 0),
    [photosByDate]
  );
  const albumDates = useMemo(
    () => [...new Set([...photosByDate.keys(), ...memoriesByDate.keys()])].sort(),
    [photosByDate, memoriesByDate]
  );

  const todayMonthKey = today.slice(0, 7);
  const months = useMemo(() => {
    const now = new Date();
    const current = parseMonthKey(todayMonthKey) ?? { year: now.getFullYear(), month: now.getMonth() };
    return getAlbumMonths(photosByDate, memoriesByDate, current);
  }, [photosByDate, memoriesByDate, todayMonthKey]);
  const monthSections = useMemo(
    () =>
      months.map((cursor) => {
        const grid = buildMonthGrid(cursor, photosByDate);
        let photoCount = 0;
        let memoryCount = 0;
        for (const cell of grid) {
          if (!cell) continue;
          photoCount += cell.photos.length;
          memoryCount += memoriesByDate.get(cell.date)?.length ?? 0;
        }
        return { cursor, key: monthKey(cursor), grid, photoCount, memoryCount };
      }),
    [months, photosByDate, memoriesByDate]
  );
  const railYears = useMemo(() => {
    const years: Array<{ year: number; months: typeof monthSections }> = [];
    for (const section of monthSections) {
      const last = years[years.length - 1];
      if (last && last.year === section.cursor.year) last.months.push(section);
      else years.push({ year: section.cursor.year, months: [section] });
    }
    return years;
  }, [monthSections]);

  const [openDate, setOpenDate] = useState<string | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [activeMonthKey, setActiveMonthKey] = useState<string | null>(null);
  const sectionRefs = useRef(new Map<string, HTMLElement>());
  const railRef = useRef<HTMLElement | null>(null);

  // Highlight the month nearest the top of the viewport while scrolling.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const visible = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const key = (entry.target as HTMLElement).dataset.month;
          if (!key) continue;
          if (entry.isIntersecting) visible.set(key, entry.boundingClientRect.top);
          else visible.delete(key);
        }
        if (visible.size === 0) return;
        const [topKey] = [...visible.entries()].sort((a, b) => a[1] - b[1])[0];
        setActiveMonthKey(topKey);
      },
      { rootMargin: '-15% 0px -55% 0px' }
    );
    sectionRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [monthSections]);

  // Keep the active month chip in view on the horizontal phone rail.
  useEffect(() => {
    if (!activeMonthKey || !railRef.current) return;
    const chip = railRef.current.querySelector<HTMLElement>(`[data-rail-month="${activeMonthKey}"]`);
    chip?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [activeMonthKey]);

  const scrollToMonth = (key: string) => {
    setActiveMonthKey(key);
    sectionRefs.current.get(key)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const currentActiveKey = activeMonthKey ?? monthSections[0]?.key ?? null;

  const openIdx = openDate ? albumDates.indexOf(openDate) : -1;
  const openMemories = useMemo(
    () => (openDate ? memoriesByDate.get(openDate) ?? [] : []),
    [openDate, memoriesByDate]
  );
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
    <div key="album" className="tab-panel-enter">
      <div className="compact-page-bar">
        <div className="compact-page-title-wrap">
          <h1 className="page-title">Album</h1>
          <span className="section-count">{plural(totalPhotos, 'photo', 'photos')}</span>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => onLogMemory()}>
          <Plus size={14} />
          Log memory
        </button>
      </div>

      {totalPhotos === 0 && memoriesByDate.size === 0 ? (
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
        <div className="album-layout">
          <nav className="album-rail" aria-label="Jump to month" ref={railRef}>
            {railYears.map(({ year, months: yearMonths }) => (
              <div key={year} className="album-rail-year">
                <h2 className="album-rail-year-label">{year}</h2>
                {yearMonths.map((section) => {
                  const isActive = section.key === currentActiveKey;
                  return (
                    <button
                      key={section.key}
                      type="button"
                      data-rail-month={section.key}
                      className={`album-rail-month ${isActive ? 'active' : ''}`}
                      aria-current={isActive ? 'true' : undefined}
                      aria-label={`${monthLabel(section.cursor)}, ${plural(section.photoCount, 'photo', 'photos')}`}
                      onClick={() => scrollToMonth(section.key)}
                    >
                      <span>{shortMonthLabel(section.cursor)}</span>
                      {section.photoCount > 0 && (
                        <span className="album-rail-count" aria-hidden="true">
                          {section.photoCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="album-months">
            {monthSections.map((section) => (
              <section
                key={section.key}
                id={`album-${section.key}`}
                data-month={section.key}
                ref={(el) => {
                  if (el) sectionRefs.current.set(section.key, el);
                  else sectionRefs.current.delete(section.key);
                }}
                className="photo-cal album-month"
                aria-labelledby={`album-${section.key}-title`}
              >
                <header className="photo-cal-header">
                  <h2 id={`album-${section.key}-title`} className="photo-cal-title">
                    {monthLabel(section.cursor)}
                  </h2>
                  <span className="album-month-meta">
                    {section.photoCount === 0 && section.memoryCount === 0
                      ? 'Nothing yet this month'
                      : [
                          section.photoCount > 0 ? plural(section.photoCount, 'photo', 'photos') : '',
                          section.memoryCount > 0
                            ? plural(section.memoryCount, 'memory without photos', 'memories without photos')
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                  </span>
                </header>

                <div className="photo-cal-weekdays" aria-hidden="true">
                  {WEEKDAYS.map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>

                <div className="photo-cal-grid">
                  {section.grid.map((cell, i) => {
                    if (!cell) {
                      return <span key={`blank-${i}`} className="photo-cal-blank" aria-hidden="true" />;
                    }
                    const cover = cell.photos[0];
                    const memories = memoriesByDate.get(cell.date) ?? [];
                    const isToday = cell.date === today;
                    const isFuture = cell.date > today;
                    const classes = [
                      'photo-cal-day',
                      cover ? 'has-photo' : memories.length ? 'has-memory' : 'is-empty',
                      isToday ? 'is-today' : '',
                      isFuture ? 'is-future' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');

                    if (cover) {
                      return (
                        <button
                          key={cell.date}
                          type="button"
                          className={classes}
                          aria-current={isToday ? 'date' : undefined}
                          onClick={() => goToDay(cell.date)}
                          aria-label={`${dayLabel(cell.date)}: ${plural(cell.photos.length, 'photo', 'photos')} from ${cover.sourceTitle}`}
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
                    }

                    if (memories.length) {
                      return (
                        <button
                          key={cell.date}
                          type="button"
                          className={classes}
                          aria-current={isToday ? 'date' : undefined}
                          onClick={() => goToDay(cell.date)}
                          aria-label={`${dayLabel(cell.date)}: ${memories.map((m) => m.title).join(', ')} (no photos)`}
                          title={memories.map((m) => m.title).join(', ')}
                        >
                          <span className="photo-cal-num">{cell.day}</span>
                          <span className="photo-cal-memory-dot" aria-hidden="true" />
                        </button>
                      );
                    }

                    return (
                      <button
                        key={cell.date}
                        type="button"
                        className={classes}
                        aria-current={isToday ? 'date' : undefined}
                        aria-label={`Log memory on ${dayLabel(cell.date)}`}
                        title="Log a memory on this day"
                        onClick={() => onLogMemory(cell.date)}
                      >
                        <span className="photo-cal-num">{cell.day}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
            <p className="photo-cal-foot">
              Tap a day to see its photos, or an empty day to log a memory.
              {memoriesByDate.size > 0 && (
                <>
                  {' '}
                  <span className="photo-cal-memory-dot inline-dot" aria-hidden="true" /> marks a memory without
                  photos.
                </>
              )}
            </p>
          </div>
        </div>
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
            {openMemories.length > 0 && (
              <div className="photo-day-group">
                {openGroups.length > 0 && <h3 className="photo-day-subhead">Also this day</h3>}
                <ul className="photo-day-memories">
                  {openMemories.map((memory) => (
                    <li key={memory.id}>
                      <span>{memory.title}</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setOpenDate(null);
                          onOpenEvent(memory.id);
                        }}
                      >
                        Open memory
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div className="photo-day-nav">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={openIdx <= 0}
              onClick={() => goToDay(albumDates[openIdx - 1])}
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
              disabled={openIdx === -1 || openIdx >= albumDates.length - 1}
              onClick={() => goToDay(albumDates[openIdx + 1])}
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
