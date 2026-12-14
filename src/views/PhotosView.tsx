import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Images, Plus } from 'lucide-react';
import type { EventRecord } from '../types/domain';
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
  onOpenEvent: (eventId: string) => void;
  onLogMemory: () => void;
}

export const PhotosView: React.FC<PhotosViewProps> = ({ events, onOpenEvent, onLogMemory }) => {
  const today = getTodayLocalDate();
  const photosByDate = useMemo(() => groupPhotosByDate(events), [events]);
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
  const openPhotos: DayPhoto[] = openDate ? photosByDate.get(openDate) ?? [] : [];
  const goToDay = (date: string | undefined) => {
    if (!date) return;
    setOpenDate(date);
    const month = parseMonthKey(date);
    if (month) setCursor(month);
  };

  // Group the open day's photos by memory so each title shows once.
  const openGroups = useMemo(() => {
    const groups: Array<{ event: EventRecord; photos: DayPhoto[] }> = [];
    for (const item of openPhotos) {
      const last = groups[groups.length - 1];
      if (last && last.event.id === item.event.id) last.photos.push(item);
      else groups.push({ event: item.event, photos: [item] });
    }
    return groups;
  }, [openPhotos]);

  return (
    <div key="photos" className="tab-panel-enter">
      <div className="compact-page-bar">
        <div className="compact-page-title-wrap">
          <h1 className="page-title">Photos</h1>
          <span className="section-count">
            {totalPhotos} {totalPhotos === 1 ? 'photo' : 'photos'}
          </span>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={onLogMemory}>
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
          <p>Add photos to a memory and they'll show up here on the day it happened.</p>
          <div className="empty-state-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={onLogMemory}>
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
              const classes = [
                'photo-cal-day',
                cover ? 'has-photo' : '',
                isToday ? 'is-today' : '',
                cell.date > today ? 'is-future' : '',
              ]
                .filter(Boolean)
                .join(' ');

              if (!cover) {
                return (
                  <span key={cell.date} className={classes} aria-current={isToday ? 'date' : undefined}>
                    <span className="photo-cal-num">{cell.day}</span>
                  </span>
                );
              }

              return (
                <button
                  key={cell.date}
                  type="button"
                  className={classes}
                  aria-current={isToday ? 'date' : undefined}
                  onClick={() => setOpenDate(cell.date)}
                  aria-label={`${dayLabel(cell.date)}: ${cell.photos.length} ${
                    cell.photos.length === 1 ? 'photo' : 'photos'
                  } from ${cover.event.title}`}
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
              ? 'No photos this month.'
              : `${monthPhotoCount} ${monthPhotoCount === 1 ? 'photo' : 'photos'} this month`}
          </p>
        </section>
      )}

      {openDate && (
        <Modal
          title={dayLabel(openDate)}
          titleId="photo-day-title"
          maxWidth={720}
          onClose={() => setOpenDate(null)}
        >
          <div className="photo-day-body">
            {openGroups.map(({ event, photos }) => (
              <div key={event.id} className="photo-day-group">
                <div className="photo-day-group-head">
                  <h3>{event.title}</h3>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setOpenDate(null);
                      onOpenEvent(event.id);
                    }}
                  >
                    Open memory
                  </button>
                </div>
                <div className="photo-day-grid">
                  {photos.map(({ photo }) =>
                    photo.url ? (
                      <a
                        key={photo.id}
                        href={photo.url}
                        target="_blank"
                        rel="noreferrer"
                        className="photo-day-img"
                        aria-label={photo.caption ? `Open photo: ${photo.caption}` : 'Open full-size photo'}
                      >
                        <img src={photo.url} alt={photo.caption ?? ''} loading="lazy" />
                        <span className="photo-day-open" aria-hidden="true">
                          <ExternalLink size={12} />
                        </span>
                      </a>
                    ) : (
                      <span key={photo.id} className="photo-day-img photo-cal-missing">
                        <Images size={18} />
                      </span>
                    )
                  )}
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
    </div>
  );
};
