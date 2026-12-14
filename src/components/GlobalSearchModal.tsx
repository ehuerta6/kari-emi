import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CalendarPlus,
  CalendarRange,
  Camera,
  Clock,
  Dices,
  Film,
  Gift,
  Home,
  Images,
  LayoutDashboard,
  MapPin,
  Palette,
  Plus,
  Search,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { useStore } from '../data/store';
import { formatCalendarDate, formatEventDateTime } from '../utils/dates';
import type { CozyTab } from '../utils/hashRoute';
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
  onNavigate?: (tab: CozyTab) => void;
  onOpenDatePicker?: () => void;
  onOpenAppearance?: () => void;
}

interface CommandItem {
  key: string;
  label: string;
  hint?: string;
  keywords: string;
  Icon: React.FC<{ size?: number; 'aria-hidden'?: boolean }>;
  onSelect: () => void;
}

interface FlatSearchItem {
  key: string;
  onSelect: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  onClose,
  onOpenSubject,
  onOpenEvent,
  onOpenEditor,
  onNavigate,
  onOpenDatePicker,
  onOpenAppearance,
}) => {
  const { data, profiles, getSubjectTypeLabel, getSubjectReviewBucket } = useStore();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const navSourceRef = useRef<'keyboard' | 'mouse'>('keyboard');

  const trimmed = query.trim();
  const q = trimmed.toLowerCase();

  const quickActions = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      {
        key: 'cmd:outing',
        label: 'Log memory',
        hint: 'Photos + reviews',
        keywords: 'log memory outing photos',
        Icon: Camera,
        onSelect: () => {
          onOpenEditor({ kind: 'outing' });
          onClose();
        },
      },
      {
        key: 'cmd:review',
        label: 'Write review',
        hint: 'Rate a place, movie, or dish',
        keywords: 'write new review rate',
        Icon: Star,
        onSelect: () => {
          onOpenEditor({ kind: 'review' });
          onClose();
        },
      },
      {
        key: 'cmd:plan',
        label: 'New plan / idea',
        hint: 'Schedule or save for someday',
        keywords: 'new plan idea schedule date',
        Icon: CalendarPlus,
        onSelect: () => {
          onOpenEditor({ kind: 'event', defaultStatus: 'pending' });
          onClose();
        },
      },
      {
        key: 'cmd:place',
        label: 'New place',
        hint: 'Cafe, restaurant, or spot',
        keywords: 'new place restaurant cafe spot',
        Icon: MapPin,
        onSelect: () => {
          onOpenEditor({ kind: 'subject', defaultKind: 'place', lockKind: true });
          onClose();
        },
      },
      {
        key: 'cmd:movie',
        label: 'Add movie / show',
        hint: 'Search TMDB or add manually',
        keywords: 'add new movie show film tv watchlist',
        Icon: Film,
        onSelect: () => {
          onOpenEditor({ kind: 'subject', defaultKind: 'movie', lockKind: true });
          onClose();
        },
      },
    ];
    if (onOpenDatePicker) {
      items.push({
        key: 'cmd:picker',
        label: 'What should we do?',
        hint: 'Random date-night picker',
        keywords: 'pick random date night idea dice surprise',
        Icon: Dices,
        onSelect: () => {
          onClose();
          onOpenDatePicker();
        },
      });
    }
    if (onOpenAppearance) {
      items.push({
        key: 'cmd:appearance',
        label: 'Customize appearance',
        hint: 'Theme, palette, font & density',
        keywords: 'appearance theme dark light color font preset',
        Icon: Palette,
        onSelect: () => {
          onClose();
          onOpenAppearance();
        },
      });
    }
    return items;
  }, [onClose, onOpenEditor, onOpenDatePicker, onOpenAppearance]);

  const navCommands = useMemo<CommandItem[]>(() => {
    if (!onNavigate) return [];
    const tabs: Array<{
      id: CozyTab;
      label: string;
      keywords: string;
      Icon: React.FC<{ size?: number; 'aria-hidden'?: boolean }>;
    }> = [
      { id: 'home', label: 'Go to Home', keywords: 'home plans ideas', Icon: Home },
      { id: 'timeline', label: 'Go to Timeline', keywords: 'timeline history memories', Icon: CalendarRange },
      { id: 'photos', label: 'Go to Photos', keywords: 'photos album calendar gallery', Icon: Images },
      { id: 'places', label: 'Go to Places', keywords: 'places map restaurants cafes', Icon: MapPin },
      { id: 'movies', label: 'Go to Movies', keywords: 'movies shows watchlist', Icon: Film },
      { id: 'reviews', label: 'Go to Reviews', keywords: 'reviews ratings compare', Icon: Star },
      {
        id: 'profiles',
        label: `Go to ${profiles.kari.name} & ${profiles.emi.name}`,
        keywords: `profiles wishlist preferences ${profiles.kari.name} ${profiles.emi.name}`,
        Icon: Users,
      },
      { id: 'manage', label: 'Go to Manage', keywords: 'manage admin tags categories', Icon: LayoutDashboard },
    ];
    return tabs.map(({ id, label, keywords, Icon }) => ({
      key: `nav:${id}`,
      label,
      keywords,
      Icon,
      onSelect: () => {
        onNavigate(id);
        onClose();
      },
    }));
  }, [onNavigate, onClose, profiles.kari.name, profiles.emi.name]);

  const recentSubjects = useMemo(
    () =>
      [...data.subjects]
        .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt))
        .slice(0, 4),
    [data.subjects]
  );

  const matchedCommands = useMemo(() => {
    if (!q || q.startsWith('#')) return [];
    return [...quickActions, ...navCommands].filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.keywords.toLowerCase().includes(q)
    );
  }, [q, quickActions, navCommands]);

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

  const createFallbacks = useMemo<CommandItem[]>(() => {
    if (!trimmed || trimmed.startsWith('#')) return [];
    return [
      {
        key: 'create:place',
        label: `Save “${trimmed}” as a place`,
        keywords: '',
        Icon: MapPin,
        onSelect: () => {
          onOpenEditor({ kind: 'subject', defaultKind: 'place', lockKind: true, defaultName: trimmed });
          onClose();
        },
      },
      {
        key: 'create:movie',
        label: `Add “${trimmed}” as a movie / show`,
        keywords: '',
        Icon: Film,
        onSelect: () => {
          onOpenEditor({ kind: 'subject', defaultKind: 'movie', lockKind: true, defaultName: trimmed });
          onClose();
        },
      },
      {
        key: 'create:plan',
        label: `Add “${trimmed}” as a plan / idea`,
        keywords: '',
        Icon: CalendarPlus,
        onSelect: () => {
          onOpenEditor({ kind: 'event', defaultStatus: 'pending', defaultTitle: trimmed });
          onClose();
        },
      },
    ];
  }, [trimmed, onOpenEditor, onClose]);

  const flatItems = useMemo<FlatSearchItem[]>(() => {
    if (!q) {
      const list: FlatSearchItem[] = quickActions.map((cmd) => ({
        key: cmd.key,
        onSelect: cmd.onSelect,
      }));
      for (const sub of recentSubjects) {
        list.push({
          key: `recent:${sub.id}`,
          onSelect: () => {
            onOpenSubject(sub.id);
            onClose();
          },
        });
      }
      return list;
    }

    const list: FlatSearchItem[] = matchedCommands.map((cmd) => ({
      key: cmd.key,
      onSelect: cmd.onSelect,
    }));

    if (results) {
      for (const sub of results.subjects) {
        list.push({
          key: `sub:${sub.id}`,
          onSelect: () => {
            onOpenSubject(sub.id);
            onClose();
          },
        });
      }
      for (const ev of results.events) {
        list.push({
          key: `evt:${ev.id}`,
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
          onSelect: () => {
            onOpenEditor({ kind: 'preference', existing: pref });
            onClose();
          },
        });
      }
      for (const item of results.wishlist) {
        list.push({
          key: `wish:${item.id}`,
          onSelect: () => {
            onOpenEditor({ kind: 'wishlist', existing: item });
            onClose();
          },
        });
      }
    }

    for (const cmd of createFallbacks) {
      list.push({ key: cmd.key, onSelect: cmd.onSelect });
    }

    return list;
  }, [
    q,
    quickActions,
    recentSubjects,
    matchedCommands,
    results,
    createFallbacks,
    onOpenSubject,
    onOpenEvent,
    onOpenEditor,
    onClose,
  ]);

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

  const totalCardMatches = results
    ? results.subjects.length +
      results.events.length +
      results.reviews.length +
      results.preferences.length +
      results.wishlist.length
    : 0;

  return (
    <Modal title="Command palette" titleId="global-search-title" maxWidth={560} onClose={onClose}>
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
          placeholder="Search cards, #tags, or run an action..."
          aria-label="Search across all cards or run a command"
          role="combobox"
          aria-expanded={flatItems.length > 0}
          aria-controls="global-search-results"
          aria-autocomplete="list"
          aria-activedescendant={activeKey ? `global-search-opt-${activeKey}` : undefined}
          data-autofocus
        />
      </div>

      {!q ? (
        <div
          id="global-search-results"
          className="card-stack"
          style={{ gap: 14 }}
          role="listbox"
          aria-label="Quick actions and recent cards"
        >
          <div>
            <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
              Quick actions
            </p>
            <div className="compact-list">
              {quickActions.map((cmd) => {
                const Icon = cmd.Icon;
                return (
                  <button
                    key={cmd.key}
                    id={`global-search-opt-${cmd.key}`}
                    type="button"
                    role="option"
                    aria-selected={activeKey === cmd.key}
                    className={`compact-row ${activeKey === cmd.key ? 'is-active' : ''}`}
                    style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                    onMouseEnter={() => handleMouseEnterItem(cmd.key)}
                    onClick={cmd.onSelect}
                  >
                    <div className="compact-row-main">
                      <div className="compact-row-headline">
                        <Icon size={14} aria-hidden={true} />
                        <span className="compact-row-title">{cmd.label}</span>
                        {cmd.hint && <span className="compact-row-meta">· {cmd.hint}</span>}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {recentSubjects.length > 0 && (
            <div>
              <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
                Recently updated
              </p>
              <div className="compact-list">
                {recentSubjects.map((sub) => {
                  const key = `recent:${sub.id}`;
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
                      <div className="compact-row-main">
                        <div className="compact-row-headline">
                          <Clock size={13} aria-hidden="true" />
                          <span className="compact-row-title">
                            {formatTitleWithYear(sub.name, sub.releaseYear)}
                          </span>
                          <span className="compact-row-meta">
                            · {getSubjectTypeLabel(sub.kind)}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div
          id="global-search-results"
          className="card-stack"
          style={{ gap: 14 }}
          role="listbox"
          aria-label="Search results"
        >
          {matchedCommands.length > 0 && (
            <div>
              <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
                Actions ({matchedCommands.length})
              </p>
              <div className="compact-list">
                {matchedCommands.map((cmd) => {
                  const Icon = cmd.Icon;
                  return (
                    <button
                      key={cmd.key}
                      id={`global-search-opt-${cmd.key}`}
                      type="button"
                      role="option"
                      aria-selected={activeKey === cmd.key}
                      className={`compact-row ${activeKey === cmd.key ? 'is-active' : ''}`}
                      style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                      onMouseEnter={() => handleMouseEnterItem(cmd.key)}
                      onClick={cmd.onSelect}
                    >
                      <div className="compact-row-main">
                        <div className="compact-row-headline">
                          <Icon size={14} aria-hidden={true} />
                          <span className="compact-row-title">{cmd.label}</span>
                          {cmd.hint && <span className="compact-row-meta">· {cmd.hint}</span>}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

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

          {totalCardMatches === 0 && matchedCommands.length === 0 && (
            <p className="m-0 text-[0.86rem] text-ink-secondary">
              No cards matched “{trimmed}”.
            </p>
          )}

          {createFallbacks.length > 0 && (
            <div>
              <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
                Create new
              </p>
              <div className="compact-list">
                {createFallbacks.map((cmd) => {
                  const Icon = cmd.Icon;
                  return (
                    <button
                      key={cmd.key}
                      id={`global-search-opt-${cmd.key}`}
                      type="button"
                      role="option"
                      aria-selected={activeKey === cmd.key}
                      className={`compact-row ${activeKey === cmd.key ? 'is-active' : ''}`}
                      style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                      onMouseEnter={() => handleMouseEnterItem(cmd.key)}
                      onClick={cmd.onSelect}
                    >
                      <div className="compact-row-main">
                        <div className="compact-row-headline">
                          <Plus size={13} aria-hidden="true" />
                          <Icon size={13} aria-hidden={true} />
                          <span className="compact-row-title">{cmd.label}</span>
                        </div>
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
