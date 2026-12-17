import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Images,
  LayoutGrid,
  Plus,
  Upload,
} from 'lucide-react';
import type { EventRecord, SubjectRecord } from '../types/domain';
import { extractEarliestPhotoDate } from '../lib/exif';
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
import { FilmRollCarousel } from '../components/ui/FilmRollCarousel';
import { PhotoLightbox, type LightboxSlideItem } from '../components/ui/PhotoLightbox';
import { SlidingPillBg } from '../components/ui/SlidingPillBg';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const POLAROID_TILTS = ['-1.1deg', '0.8deg', '-0.55deg', '1.05deg', '-0.85deg', '0.6deg'];

type AlbumViewMode = 'calendar' | 'wall' | 'filmroll';

interface RollPhotoItem extends DayPhoto {
  date: string;
  monthKey: string;
}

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

/** Formats YYYY-MM-DD as a warm Huji/35mm quartz date stamp: '26 10 16 */
const formatQuartzDate = (isoDate: string) => {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  return `'${m[1].slice(2)} ${m[2]} ${m[3]}`;
};

interface PhotosViewProps {
  events: EventRecord[];
  subjects?: SubjectRecord[];
  onOpenEvent: (eventId: string) => void;
  onOpenSubject?: (subjectId: string) => void;
  onLogMemory: (defaultDate?: string, defaultFiles?: File[]) => void;
  onAddPhotosToEvent?: (ev: EventRecord) => void;
}

export const PhotosView: React.FC<PhotosViewProps> = ({
  events,
  subjects = [],
  onOpenEvent,
  onOpenSubject,
  onLogMemory,
  onAddPhotosToEvent,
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

  const [viewMode, setViewMode] = useState<AlbumViewMode>('calendar');
  const [showDateStamps, setShowDateStamps] = useState(true);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const quickPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const handleQuickPhotoFiles = async (fileList: FileList | File[] | null) => {
    if (!fileList) return;
    const imageFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;
    const extracted = await extractEarliestPhotoDate(imageFiles);
    onLogMemory(extracted?.date, imageFiles);
  };

  const todayMonthKey = today.slice(0, 7);
  const months = useMemo(() => {
    const now = new Date();
    const current = parseMonthKey(todayMonthKey) ?? { year: now.getFullYear(), month: now.getMonth() };
    return getAlbumMonths(photosByDate, memoriesByDate, current);
  }, [photosByDate, memoriesByDate, todayMonthKey]);

  const monthSections = useMemo(
    () =>
      months.map((cursor) => {
        const key = monthKey(cursor);
        const grid = buildMonthGrid(cursor, photosByDate);
        let photoCount = 0;
        let memoryCount = 0;
        const monthPhotos: RollPhotoItem[] = [];
        for (const cell of grid) {
          if (!cell) continue;
          photoCount += cell.photos.length;
          memoryCount += memoriesByDate.get(cell.date)?.length ?? 0;
          for (const item of cell.photos) {
            monthPhotos.push({ ...item, date: cell.date, monthKey: key });
          }
        }
        monthPhotos.sort((a, b) => b.date.localeCompare(a.date));
        return { cursor, key, grid, photoCount, memoryCount, photos: monthPhotos };
      }),
    [months, photosByDate, memoriesByDate]
  );

  const allAlbumPhotos = useMemo(
    () => monthSections.flatMap((s) => s.photos).filter((item) => Boolean(item.photo.url)),
    [monthSections]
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
  const [lightboxScope, setLightboxScope] = useState<'day' | 'album'>('day');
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
  }, [monthSections, viewMode]);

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
  const openPhotos: RollPhotoItem[] = useMemo(
    () =>
      openDate
        ? (photosByDate.get(openDate) ?? []).map((item) => ({
            ...item,
            date: openDate,
            monthKey: openDate.slice(0, 7),
          }))
        : [],
    [openDate, photosByDate]
  );
  const dayViewablePhotos = useMemo(
    () => openPhotos.filter((item) => Boolean(item.photo.url)),
    [openPhotos]
  );

  const lightboxPhotos = lightboxScope === 'album' ? allAlbumPhotos : dayViewablePhotos;

  const lightboxSlides = useMemo<LightboxSlideItem[]>(
    () =>
      lightboxPhotos.map((item) => ({
        id: item.photo.id,
        src: item.photo.url!,
        alt: item.photo.caption ?? item.sourceTitle,
        title: `${item.sourceTitle} · ${dayLabel(item.date)}`,
        description: item.photo.caption,
      })),
    [lightboxPhotos]
  );

  const goToDay = (date: string | undefined) => {
    if (!date) return;
    setOpenDate(date);
    setLightboxIdx(null);
  };

  const openPhotoInAlbumLightbox = (photoId: string) => {
    const idx = allAlbumPhotos.findIndex((p) => p.photo.id === photoId);
    if (idx < 0) return;
    setLightboxScope('album');
    setLightboxIdx(idx);
  };

  // Group the open day's photos by memory/subject so each title shows once.
  const openGroups = useMemo(() => {
    const groups: Array<{
      sourceId: string;
      sourceType: 'event' | 'subject';
      title: string;
      eventId?: string;
      subjectId?: string;
      photos: RollPhotoItem[];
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
    lightboxIdx !== null ? lightboxPhotos[lightboxIdx] ?? null : null;

  const visibleSections =
    viewMode === 'calendar'
      ? monthSections
      : monthSections.filter((s) => s.photos.length > 0);

  const lightboxToolbarButtons = useMemo<React.ReactNode[]>(() => {
    if (!activeLightboxItem) return [];
    const buttons: React.ReactNode[] = [];
    if (activeLightboxItem.event) {
      const eventId = activeLightboxItem.event.id;
      buttons.push(
        <button
          key="open-memory"
          type="button"
          className="photo-lightbox-pill"
          onClick={() => {
            setLightboxIdx(null);
            setOpenDate(null);
            onOpenEvent(eventId);
          }}
        >
          Open memory
        </button>
      );
    }
    if (activeLightboxItem.subject && onOpenSubject) {
      const subjectId = activeLightboxItem.subject.id;
      buttons.push(
        <button
          key="open-place"
          type="button"
          className="photo-lightbox-pill"
          onClick={() => {
            setLightboxIdx(null);
            setOpenDate(null);
            onOpenSubject(subjectId);
          }}
        >
          Open place
        </button>
      );
    }
    if (activeLightboxItem.photo.url) {
      buttons.push(
        <a
          key="open-original"
          href={activeLightboxItem.photo.url}
          target="_blank"
          rel="noreferrer"
          className="photo-lightbox-btn"
          title="Open original in new tab"
          aria-label="Open original in new tab"
        >
          <ExternalLink size={16} />
        </a>
      );
    }
    return buttons;
  }, [activeLightboxItem, onOpenEvent, onOpenSubject]);

  return (
    <div
      key="album"
      className="tab-panel-enter relative"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsDraggingFiles(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setIsDraggingFiles(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFiles(false);
        void handleQuickPhotoFiles(e.dataTransfer.files);
      }}
    >
      <input
        ref={quickPhotoInputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        aria-label="Add photos to album"
        onChange={(e) => {
          void handleQuickPhotoFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {isDraggingFiles && (
        <div className="album-drop-overlay" aria-live="polite">
          <div className="album-drop-card">
            <Upload size={22} className="text-blue" />
            <strong>Drop photos to log a memory</strong>
            <span>We&apos;ll auto-detect the capture date from EXIF</span>
          </div>
        </div>
      )}

      <div className="compact-page-bar">
        <div className="compact-page-title-wrap">
          <h1 className="page-title">Album</h1>
          <span className="section-count tabular-nums">{plural(totalPhotos, 'photo', 'photos')}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="segmented segmented-compact" role="group" aria-label="Album layout">
            {(
              [
                ['calendar', 'Calendar', CalendarDays],
                ['wall', 'Wall', LayoutGrid],
                ['filmroll', 'Film Roll', Film],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                className={`segmented-btn has-motion-pill ${viewMode === key ? 'active' : ''}`}
                aria-pressed={viewMode === key}
                onClick={() => setViewMode(key)}
              >
                {viewMode === key && <SlidingPillBg layoutId="album-view-pill" />}
                <span className="segmented-btn-label">
                  <Icon size={13} aria-hidden="true" />
                  {label}
                </span>
              </button>
            ))}
          </div>

          {viewMode !== 'calendar' && totalPhotos > 0 && (
            <button
              type="button"
              className={`tag-chip ${showDateStamps ? 'active' : ''}`}
              aria-pressed={showDateStamps}
              onClick={() => setShowDateStamps((prev) => !prev)}
              title="Toggle 35mm quartz date stamp"
            >
              &apos;26 Stamp
            </button>
          )}

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => quickPhotoInputRef.current?.click()}
          >
            <Camera size={14} />
            Add photos
          </button>
        </div>
      </div>

      {totalPhotos === 0 && memoriesByDate.size === 0 ? (
        <div className="empty-state" aria-live="polite">
          <div className="empty-state-icon" aria-hidden="true">
            <Images size={18} />
          </div>
          <h3>No photos yet</h3>
          <p>Add photos to a memory or place and they&apos;ll show up here on the day it happened.</p>
          <div className="empty-state-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onLogMemory()}>
              <Plus size={12} />
              Log a memory
            </button>
          </div>
        </div>
      ) : viewMode !== 'calendar' && totalPhotos === 0 ? (
        <div className="empty-state" aria-live="polite">
          <div className="empty-state-icon" aria-hidden="true">
            <Film size={18} />
          </div>
          <h3>Your film roll is empty</h3>
          <p>Attach photos to any memory to see them printed on the Wall and 35mm Film Roll.</p>
          <div className="empty-state-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setViewMode('calendar')}>
              Back to Calendar
            </button>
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
                <h2 className="album-rail-year-label tabular-nums">{year}</h2>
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
                        <span className="album-rail-count tabular-nums" aria-hidden="true">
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
            {viewMode === 'calendar' &&
              monthSections.map((section) => (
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
                    <span className="album-month-meta tabular-nums">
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
                        cell.photos.length > 1 ? 'has-stack' : '',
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
                            <span className="photo-cal-num tabular-nums">{cell.day}</span>
                            {cell.photos.length > 1 && (
                              <span className="photo-cal-count tabular-nums" aria-hidden="true">
                                +{cell.photos.length - 1}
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
                            <span className="photo-cal-num tabular-nums">{cell.day}</span>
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
                          <span className="photo-cal-num tabular-nums">{cell.day}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}

            {viewMode === 'wall' &&
              visibleSections.map((section) => (
                <section
                  key={section.key}
                  id={`album-${section.key}`}
                  data-month={section.key}
                  ref={(el) => {
                    if (el) sectionRefs.current.set(section.key, el);
                    else sectionRefs.current.delete(section.key);
                  }}
                  className="album-wall-section album-month"
                  aria-labelledby={`album-${section.key}-title`}
                >
                  <header className="photo-cal-header">
                    <h2 id={`album-${section.key}-title`} className="photo-cal-title">
                      {monthLabel(section.cursor)}
                    </h2>
                    <span className="album-month-meta tabular-nums">
                      {plural(section.photoCount, 'print', 'prints')}
                    </span>
                  </header>

                  <div className="polaroid-wall-grid">
                    {section.photos.map((item, idx) => {
                      const tilt = POLAROID_TILTS[idx % POLAROID_TILTS.length];
                      return (
                        <button
                          key={item.photo.id}
                          type="button"
                          className="polaroid-card"
                          style={{ '--polaroid-tilt': tilt } as React.CSSProperties}
                          onClick={() => openPhotoInAlbumLightbox(item.photo.id)}
                          aria-label={`View photo from ${item.sourceTitle} on ${dayLabel(item.date)}`}
                        >
                          <div className="polaroid-frame">
                            {item.photo.url ? (
                              <img
                                src={item.photo.url}
                                alt={item.photo.caption ?? item.sourceTitle}
                                loading="lazy"
                                decoding="async"
                              />
                            ) : (
                              <span className="photo-cal-missing" aria-hidden="true">
                                <Images size={20} />
                              </span>
                            )}
                            {showDateStamps && (
                              <span className="quartz-date-stamp" aria-hidden="true">
                                {formatQuartzDate(item.date)}
                              </span>
                            )}
                          </div>
                          <div className="polaroid-caption-row">
                            <span className="polaroid-caption-title">
                              {item.photo.caption || item.sourceTitle}
                            </span>
                            <span className="polaroid-caption-sub">
                              {item.sourceTitle}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}

            {viewMode === 'filmroll' &&
              visibleSections.map((section) => (
                <section
                  key={section.key}
                  id={`album-${section.key}`}
                  data-month={section.key}
                  ref={(el) => {
                    if (el) sectionRefs.current.set(section.key, el);
                    else sectionRefs.current.delete(section.key);
                  }}
                  className="film-roll-section album-month"
                  aria-labelledby={`album-${section.key}-title`}
                >
                  <header className="film-roll-header">
                    <div>
                      <span className="film-roll-stock">KARI + EMI · 400</span>
                      <h2 id={`album-${section.key}-title`} className="film-roll-title">
                        {monthLabel(section.cursor)}
                      </h2>
                    </div>
                    <span className="film-roll-count tabular-nums">
                      {plural(section.photos.length, 'EXP', 'EXP')}
                    </span>
                  </header>

                  <div className="film-sprockets" aria-hidden="true" />
                  <FilmRollCarousel
                    slides={section.photos.map((item, idx) => ({
                      id: item.photo.id,
                      frameCode: `${String(idx + 1).padStart(2, '0')}A`,
                      date: item.date,
                      quartzDate: formatQuartzDate(item.date),
                      url: item.photo.url,
                      caption: item.photo.caption,
                      sourceTitle: item.sourceTitle,
                    }))}
                    showDateStamps={showDateStamps}
                    onSelectPhoto={openPhotoInAlbumLightbox}
                  />
                  <div className="film-sprockets" aria-hidden="true" />
                </section>
              ))}

            {viewMode === 'calendar' && (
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
            )}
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
                    const vIdx = dayViewablePhotos.findIndex((p) => p.photo.id === photo.id);
                    return photo.url ? (
                      <button
                        key={photo.id}
                        type="button"
                        className="photo-day-img border-0 p-0 cursor-pointer"
                        aria-label={photo.caption ? `View photo: ${photo.caption}` : 'View full-size photo'}
                        onClick={() => {
                          setLightboxScope('day');
                          setLightboxIdx(vIdx >= 0 ? vIdx : 0);
                        }}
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
                      <div className="flex items-center gap-1">
                        {onAddPhotosToEvent && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setOpenDate(null);
                              onAddPhotosToEvent(memory);
                            }}
                          >
                            <Camera size={12} />
                            Add photos
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setOpenDate(null);
                            onOpenEvent(memory.id);
                          }}
                        >
                          Open
                        </button>
                      </div>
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

      <PhotoLightbox
        open={lightboxIdx !== null}
        index={lightboxIdx ?? 0}
        slides={lightboxSlides}
        onClose={() => setLightboxIdx(null)}
        onIndexChange={setLightboxIdx}
        toolbarButtons={lightboxToolbarButtons}
        showThumbnails={lightboxSlides.length > 1}
      />
    </div>
  );
};
