import React from 'react';
import { ArrowDownRight, History, MapPin, Pencil, Plus, RotateCcw, Star, Trash2 } from 'lucide-react';
import { useStore } from '../data/store';
import type { EventRecord, ReviewRecord, SubjectRecord, TagRecord } from '../types/domain';
import {
  findThrowbackMemory,
  formatCalendarDate,
  formatInstantTimeLocal,
  formatMonthYearFlag,
  formatTimelineNodeDate,
  getMonthYearKey,
  getEventCalendarDate,
} from '../utils/dates';
import type { EditorState } from './EntityFormModal';

interface VisualTimelineProps {
  events: EventRecord[];
  reviews: ReviewRecord[];
  subjectMap: Map<string, SubjectRecord>;
  resolveTags: (ids: string[]) => TagRecord[];
  activeTagId: string | null;
  onTagClick: (tagId: string) => void;
  onOpenSubject: (subjectId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onDeleteEvent: (ev: EventRecord) => void;
  hasActiveFilters?: boolean;
  searchQuery?: string;
  onClearFilters?: () => void;
}

interface MonthBucket {
  monthKey: string;
  label: string;
  events: EventRecord[];
}

export const VisualTimeline: React.FC<VisualTimelineProps> = ({
  events,
  reviews,
  subjectMap,
  resolveTags,
  activeTagId,
  onTagClick,
  onOpenSubject,
  onOpenEditor,
  onDeleteEvent,
  hasActiveFilters = false,
  searchQuery = '',
  onClearFilters,
}) => {
  const { profiles } = useStore();

  if (events.length === 0) {
    const cleanQuery = searchQuery.trim();
    return (
      <div className="empty-state" aria-live="polite">
        <h3>{hasActiveFilters ? 'No matching memories' : 'Your timeline starts here'}</h3>
        <p>
          {cleanQuery
            ? `No memories matched “${cleanQuery}”.`
            : hasActiveFilters
              ? 'No memories match the active tag filter.'
              : 'Complete a plan or log a favorite moment to start building your shared timeline.'}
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
            {cleanQuery ? `Log “${cleanQuery}” as memory` : 'Log a memory'}
          </button>
        </div>
      </div>
    );
  }

  const throwback = !hasActiveFilters ? findThrowbackMemory(events) : null;

  const buckets: MonthBucket[] = [];
  for (const ev of events) {
    const key = getMonthYearKey(getEventCalendarDate(ev));
    const last = buckets[buckets.length - 1];
    if (last && last.monthKey === key) {
      last.events.push(ev);
    } else {
      buckets.push({
        monthKey: key,
        label: formatMonthYearFlag(getEventCalendarDate(ev)),
        events: [ev],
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
            <span className="throwback-date">{formatCalendarDate(getEventCalendarDate(throwback.event))}</span>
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

            {bucket.events.map((ev) => {
              const side = runningIndex % 2 === 0 ? 'left' : 'right';
              runningIndex += 1;

              const place = ev.placeId ? subjectMap.get(ev.placeId) : undefined;
              const linkedReviews = reviews.filter((r) => r.eventId === ev.id);
              const tags = resolveTags(ev.tagIds);
              const nodeDay = formatTimelineNodeDate(ev.date, ev.startsAt);
              const nodeTime = formatInstantTimeLocal(ev.startsAt);

              const cardElement = (
                <article
                  id={`timeline-event-${ev.id}`}
                  className={`content-card vtimeline-card vtimeline-card-${side}`}
                >
                  <div className="vtimeline-card-top">
                    <span className="vtimeline-mobile-date">
                      {nodeDay}
                      {nodeTime ? ` · ${nodeTime}` : ''}
                    </span>
                    <div className="card-actions reveal-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => onOpenEditor({ kind: 'review', defaultEventId: ev.id })}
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

              const dateElement = (
                <div
                  className={`vtimeline-date-side vtimeline-date-${side === 'left' ? 'right' : 'left'}`}
                >
                  <span className="vtimeline-date-day">{nodeDay}</span>
                  {nodeTime && <span className="vtimeline-date-time">{nodeTime}</span>}
                </div>
              );

              return (
                <div key={ev.id} className={`vtimeline-item vtimeline-item-${side}`} role="listitem">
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
