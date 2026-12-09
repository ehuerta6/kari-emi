import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CalendarRange,
  Gift,
  MapPin,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { useStore } from '../data/store';
import { formatCalendarDate, formatEventDateTime } from '../utils/dates';
import {
  getPlaceLocations,
  isMovieSubject,
  matchesSubjectQuery,
} from '../utils/subjects';
import { formatTitleWithYear } from '../lib/tmdb';
import { MoviePoster } from './MoviePoster';
import { Modal } from './modals/Modal';
import type { EditorState } from './EntityFormModal';

interface GlobalSearchModalProps {
  onClose: () => void;
  onOpenSubject: (subjectId: string) => void;
  onOpenEvent: (eventId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
}

interface FlatSearchItem {
  key: string;
  section: 'subjects' | 'events' | 'reviews' | 'preferences' | 'wishlist';
  onSelect: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  onClose,
  onOpenSubject,
  onOpenEvent,
  onOpenEditor,
}) => {
  const { data, profiles, getSubjectTypeLabel, getSubjectReviewBucket } = useStore();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const navSourceRef = useRef<'keyboard' | 'mouse'>('keyboard');

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (!q) return null;
    const tagMap = new Map(data.tags.map((t) => [t.id, t.name.toLowerCase()]));
    const tagOnly = q.startsWith('#');
    const tagQuery = tagOnly ? q.slice(1).trim() : q;
    const matchesTags = (tagIds: string[]) =>
      Boolean(tagQuery) && tagIds.some((id) => tagMap.get(id)?.includes(tagQuery));

    if (tagOnly) {
      return {
        subjects: data.subjects.filter((s) => matchesTags(s.tagIds)),
        events: data.events.filter((e) => matchesTags(e.tagIds)),
        reviews: data.reviews.filter((r) => matchesTags(r.tagIds)),
        preferences: data.preferences.filter((p) => matchesTags(p.tagIds)),
        wishlist: data.wishlist.filter((w) => matchesTags(w.tagIds)),
      };
    }

    return {
      subjects: data.subjects.filter((s) => matchesSubjectQuery(s, q, tagMap)),
      events: data.events.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.notes?.toLowerCase().includes(q) ||
          matchesTags(e.tagIds)
      ),
      reviews: data.reviews.filter(
        (r) =>
          r.subjectName.toLowerCase().includes(q) ||
          r.text?.toLowerCase().includes(q) ||
          profiles[r.authorId].name.toLowerCase().includes(q) ||
          matchesTags(r.tagIds)
      ),
      preferences: data.preferences.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.note.toLowerCase().includes(q) ||
          p.subjectName?.toLowerCase().includes(q) ||
          profiles[p.personId].name.toLowerCase().includes(q) ||
          matchesTags(p.tagIds)
      ),
      wishlist: data.wishlist.filter(
        (w) =>
          w.title.toLowerCase().includes(q) ||
          w.notes?.toLowerCase().includes(q) ||
          w.occasion?.toLowerCase().includes(q) ||
          profiles[w.recipientId].name.toLowerCase().includes(q) ||
          matchesTags(w.tagIds)
      ),
    };
  }, [data, profiles, q]);

  const flatItems = useMemo<FlatSearchItem[]>(() => {
    if (!results) return [];
    const list: FlatSearchItem[] = [];
    for (const sub of results.subjects) {
      list.push({
        key: `sub:${sub.id}`,
        section: 'subjects',
        onSelect: () => {
          onOpenSubject(sub.id);
          onClose();
        },
      });
    }
    for (const ev of results.events) {
      list.push({
        key: `evt:${ev.id}`,
        section: 'events',
        onSelect: () => {
          if (ev.status === 'done' && ev.date) {
            onOpenEvent(ev.id);
          } else {
            onOpenEditor({ kind: 'event', existing: ev });
          }
          onClose();
        },
      });
    }
    for (const rev of results.reviews) {
      list.push({
        key: `rev:${rev.id}`,
        section: 'reviews',
        onSelect: () => {
          if (rev.subjectId) {
            onOpenSubject(rev.subjectId);
          } else {
            onOpenEditor({ kind: 'review', existing: rev });
          }
          onClose();
        },
      });
    }
    for (const pref of results.preferences) {
      list.push({
        key: `pref:${pref.id}`,
        section: 'preferences',
        onSelect: () => {
          onOpenEditor({ kind: 'preference', existing: pref });
          onClose();
        },
      });
    }
    for (const item of results.wishlist) {
      list.push({
        key: `wish:${item.id}`,
        section: 'wishlist',
        onSelect: () => {
          onOpenEditor({ kind: 'wishlist', existing: item });
          onClose();
        },
      });
    }
    return list;
  }, [results, onOpenSubject, onOpenEvent, onOpenEditor, onClose]);

  const clampedActiveIndex =
    flatItems.length > 0 ? Math.min(activeIndex, flatItems.length - 1) : -1;
  const activeKey = clampedActiveIndex >= 0 ? flatItems[clampedActiveIndex]?.key : undefined;

  useEffect(() => {
    if (!activeKey || navSourceRef.current !== 'keyboard') return;
    const el = document.getElementById(`global-search-opt-${activeKey}`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeKey]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (flatItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      navSourceRef.current = 'keyboard';
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      navSourceRef.current = 'keyboard';
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === 'Enter' && clampedActiveIndex >= 0) {
      e.preventDefault();
      flatItems[clampedActiveIndex]?.onSelect();
    }
  };

  const getItemIndex = (key: string) => flatItems.findIndex((item) => item.key === key);

  const handleMouseEnterItem = (key: string) => {
    navSourceRef.current = 'mouse';
    setActiveIndex(getItemIndex(key));
  };

  return (
    <Modal title="Search everything" titleId="global-search-title" maxWidth={560} onClose={onClose}>
      <div className="search-input-wrap" style={{ marginBottom: 14 }}>
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          className="search-input"
          value={query}
          onChange={(e) => {
            navSourceRef.current = 'keyboard';
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search places, branches, movies, years, events, reviews, or #tags..."
          aria-label="Search across all cards"
          role="combobox"
          aria-expanded={Boolean(q && flatItems.length > 0)}
          aria-controls="global-search-results"
          aria-autocomplete="list"
          aria-activedescendant={activeKey ? `global-search-opt-${activeKey}` : undefined}
          data-autofocus
        />
      </div>

      {!q ? (
        <p className="m-0 text-[0.86rem] text-ink-muted">
          Type a place, branch, movie, release year, gift, or tag — use ↑/↓ and Enter to jump right
          in.
        </p>
      ) : flatItems.length === 0 ? (
        <p className="m-0 text-[0.88rem] text-ink-secondary">
          No cards matched “{query.trim()}”.
        </p>
      ) : (
        <div
          id="global-search-results"
          className="card-stack"
          style={{ gap: 14 }}
          role="listbox"
          aria-label="Search results"
        >
          {results!.subjects.length > 0 && (
            <div>
              <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
                Places, Movies &amp; Items ({results!.subjects.length})
              </p>
              <div className="compact-list">
                {results!.subjects.map((sub) => {
                  const key = `sub:${sub.id}`;
                  const isMovie = isMovieSubject(sub, getSubjectReviewBucket);
                  const locations = sub.kind === 'place' ? getPlaceLocations(sub) : [];
                  const locationSummary =
                    locations.length > 1
                      ? `${locations[0].label || locations[0].address} (+${locations.length - 1} more)`
                      : locations[0]?.label
                        ? `${locations[0].label} · ${locations[0].address}`
                        : locations[0]?.address;

                  return (
                    <button
                      key={sub.id}
                      id={`global-search-opt-${key}`}
                      type="button"
                      role="option"
                      aria-selected={activeKey === key}
                      className={`compact-row ${activeKey === key ? 'is-active' : ''}`}
                      style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                      onMouseEnter={() => handleMouseEnterItem(key)}
                      onClick={() => {
                        onOpenSubject(sub.id);
                        onClose();
                      }}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        {isMovie && (
                          <MoviePoster posterPath={sub.posterPath} title={sub.name} size="xs" />
                        )}
                        <div className="compact-row-main">
                          <div className="compact-row-headline">
                            {!isMovie && <Bookmark size={13} aria-hidden="true" />}
                            <span className="compact-row-title">
                              {formatTitleWithYear(sub.name, sub.releaseYear)}
                            </span>
                            <span className="compact-row-meta">
                              · {getSubjectTypeLabel(sub.kind)}
                            </span>
                            {sub.tryStatus === 'want_to_try' && (
                              <span className="want-to-try-badge">
                                {isMovie ? 'Want to watch' : 'Want to try'}
                              </span>
                            )}
                          </div>
                          {locationSummary && (
                            <p className="compact-row-sub flex items-center gap-1">
                              <MapPin size={11} aria-hidden="true" />
                              {locationSummary}
                            </p>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {results!.events.length > 0 && (
            <div>
              <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
                Events &amp; Plans ({results!.events.length})
              </p>
              <div className="compact-list">
                {results!.events.map((ev) => {
                  const key = `evt:${ev.id}`;
                  return (
                    <button
                      key={ev.id}
                      id={`global-search-opt-${key}`}
                      type="button"
                      role="option"
                      aria-selected={activeKey === key}
                      className={`compact-row ${activeKey === key ? 'is-active' : ''}`}
                      style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                      onMouseEnter={() => handleMouseEnterItem(key)}
                      onClick={() => {
                        if (ev.status === 'done' && ev.date) {
                          onOpenEvent(ev.id);
                        } else {
                          onOpenEditor({ kind: 'event', existing: ev });
                        }
                        onClose();
                      }}
                    >
                      <div className="compact-row-main">
                        <div className="compact-row-headline">
                          <CalendarRange size={13} aria-hidden="true" />
                          <span className="compact-row-title">{ev.title}</span>
                          <span className={`status-badge ${ev.status === 'done' ? 'done' : ''}`}>
                            {ev.status === 'done' ? 'Memory' : 'Plan'}
                          </span>
                        </div>
                        <p className="compact-row-sub">
                          {formatEventDateTime(ev.date, ev.startsAt)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {results!.reviews.length > 0 && (
            <div>
              <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
                Reviews ({results!.reviews.length})
              </p>
              <div className="compact-list">
                {results!.reviews.map((rev) => {
                  const key = `rev:${rev.id}`;
                  return (
                    <button
                      key={rev.id}
                      id={`global-search-opt-${key}`}
                      type="button"
                      role="option"
                      aria-selected={activeKey === key}
                      className={`compact-row ${activeKey === key ? 'is-active' : ''}`}
                      style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                      onMouseEnter={() => handleMouseEnterItem(key)}
                      onClick={() => {
                        if (rev.subjectId) {
                          onOpenSubject(rev.subjectId);
                        } else {
                          onOpenEditor({ kind: 'review', existing: rev });
                        }
                        onClose();
                      }}
                    >
                      <div className="compact-row-main">
                        <div className="compact-row-headline">
                          <Star size={13} aria-hidden="true" />
                          <span className="compact-row-title">{rev.subjectName}</span>
                          <span className="compact-row-meta">
                            · {profiles[rev.authorId].name}
                            {rev.rating ? ` · ${rev.rating}★` : ''} · {formatCalendarDate(rev.date)}
                          </span>
                        </div>
                        {rev.text && <p className="compact-row-sub">{rev.text}</p>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {results!.preferences.length > 0 && (
            <div>
              <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
                Preferences ({results!.preferences.length})
              </p>
              <div className="compact-list">
                {results!.preferences.map((pref) => {
                  const key = `pref:${pref.id}`;
                  return (
                    <button
                      key={pref.id}
                      id={`global-search-opt-${key}`}
                      type="button"
                      role="option"
                      aria-selected={activeKey === key}
                      className={`compact-row ${activeKey === key ? 'is-active' : ''}`}
                      style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                      onMouseEnter={() => handleMouseEnterItem(key)}
                      onClick={() => {
                        onOpenEditor({ kind: 'preference', existing: pref });
                        onClose();
                      }}
                    >
                      <div className="compact-row-main">
                        <div className="compact-row-headline">
                          <Sparkles size={13} aria-hidden="true" />
                          <span className="compact-row-title">{pref.title}</span>
                          <span className="compact-row-meta">
                            · {profiles[pref.personId].name}
                          </span>
                        </div>
                        {pref.note && <p className="compact-row-sub">{pref.note}</p>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {results!.wishlist.length > 0 && (
            <div>
              <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
                Wishlist ({results!.wishlist.length})
              </p>
              <div className="compact-list">
                {results!.wishlist.map((item) => {
                  const key = `wish:${item.id}`;
                  return (
                    <button
                      key={item.id}
                      id={`global-search-opt-${key}`}
                      type="button"
                      role="option"
                      aria-selected={activeKey === key}
                      className={`compact-row ${activeKey === key ? 'is-active' : ''}`}
                      style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                      onMouseEnter={() => handleMouseEnterItem(key)}
                      onClick={() => {
                        onOpenEditor({ kind: 'wishlist', existing: item });
                        onClose();
                      }}
                    >
                      <div className="compact-row-main">
                        <div className="compact-row-headline">
                          <Gift size={13} aria-hidden="true" />
                          <span className="compact-row-title">{item.title}</span>
                          <span className="compact-row-meta">
                            · For {profiles[item.recipientId].name}
                          </span>
                        </div>
                        {item.notes && <p className="compact-row-sub">{item.notes}</p>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};
