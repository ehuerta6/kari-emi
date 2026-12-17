import React, { useMemo, useState } from 'react';
import { Command } from 'cmdk';
import {
  ArrowLeftRight,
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
  Moon,
  Palette,
  Plus,
  Search,
  Sparkles,
  Star,
  Sun,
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
  onToggleTheme?: () => void;
  theme?: 'light' | 'dark';
  onSwitchMember?: () => void;
}

interface CommandItem {
  key: string;
  label: string;
  hint?: string;
  keywords: string;
  Icon: React.FC<{ size?: number; 'aria-hidden'?: boolean }>;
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
  onToggleTheme,
  theme,
  onSwitchMember,
}) => {
  const { data, profiles, currentUserId, getSubjectTypeLabel, getSubjectReviewBucket } = useStore();
  const [query, setQuery] = useState('');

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
    if (onToggleTheme) {
      items.push({
        key: 'cmd:theme',
        label: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
        hint: 'Toggle theme',
        keywords: 'dark light mode theme toggle night day',
        Icon: theme === 'dark' ? Sun : Moon,
        onSelect: () => {
          onToggleTheme();
          onClose();
        },
      });
    }
    if (onSwitchMember && currentUserId) {
      const partner = profiles[currentUserId === 'kari' ? 'emi' : 'kari'];
      items.push({
        key: 'cmd:switch-member',
        label: `Switch to ${partner.name}`,
        hint: 'Change active profile',
        keywords: `switch profile member user account ${partner.name.toLowerCase()}`,
        Icon: ArrowLeftRight,
        onSelect: () => {
          onSwitchMember();
          onClose();
        },
      });
    }
    return items;
  }, [onClose, onOpenEditor, onOpenDatePicker, onOpenAppearance, onToggleTheme, theme, onSwitchMember, currentUserId, profiles]);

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
      { id: 'photos', label: 'Go to Album', keywords: 'album photos calendar gallery', Icon: Images },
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

  const totalCardMatches = results
    ? results.subjects.length +
      results.events.length +
      results.reviews.length +
      results.preferences.length +
      results.wishlist.length
    : 0;

  return (
    <Modal title="Command palette" titleId="global-search-title" maxWidth={560} onClose={onClose}>
      <Command className="cmdk-root" shouldFilter={false} loop>
        <div className="search-input-wrap !flex-none !max-w-none" style={{ marginBottom: 14 }}>
          <Search size={15} aria-hidden="true" />
          <Command.Input
            className="search-input"
            value={query}
            onValueChange={setQuery}
            placeholder="Search cards, #tags, or run an action..."
            aria-label="Search across all cards or run a command"
            autoFocus
            data-autofocus
          />
        </div>

        <Command.List className="cmdk-list">
          {!q ? (
            <>
              <Command.Group heading="Quick actions" className="cmdk-group">
                {quickActions.map((cmd) => {
                  const Icon = cmd.Icon;
                  return (
                    <Command.Item
                      key={cmd.key}
                      value={cmd.key}
                      className="compact-row cmdk-item"
                      onSelect={cmd.onSelect}
                    >
                      <div className="compact-row-main">
                        <div className="compact-row-headline">
                          <Icon size={14} aria-hidden={true} />
                          <span className="compact-row-title">{cmd.label}</span>
                          {cmd.hint && <span className="compact-row-meta">· {cmd.hint}</span>}
                        </div>
                      </div>
                    </Command.Item>
                  );
                })}
              </Command.Group>

              {recentSubjects.length > 0 && (
                <Command.Group heading="Recently updated" className="cmdk-group">
                  {recentSubjects.map((sub) => (
                    <Command.Item
                      key={`recent:${sub.id}`}
                      value={`recent:${sub.id}`}
                      className="compact-row cmdk-item"
                      onSelect={() => {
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
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </>
          ) : (
            <>
              {matchedCommands.length > 0 && (
                <Command.Group heading={`Actions (${matchedCommands.length})`} className="cmdk-group">
                  {matchedCommands.map((cmd) => {
                    const Icon = cmd.Icon;
                    return (
                      <Command.Item
                        key={cmd.key}
                        value={cmd.key}
                        className="compact-row cmdk-item"
                        onSelect={cmd.onSelect}
                      >
                        <div className="compact-row-main">
                          <div className="compact-row-headline">
                            <Icon size={14} aria-hidden={true} />
                            <span className="compact-row-title">{cmd.label}</span>
                            {cmd.hint && <span className="compact-row-meta">· {cmd.hint}</span>}
                          </div>
                        </div>
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              )}

              {results!.subjects.length > 0 && (
                <Command.Group
                  heading={`Places, Movies & Items (${results!.subjects.length})`}
                  className="cmdk-group"
                >
                  {results!.subjects.map((sub) => {
                    const isMovie = isMovieSubject(sub, getSubjectReviewBucket);
                    const locations = sub.kind === 'place' ? getPlaceLocations(sub) : [];
                    const locationSummary =
                      locations.length > 1
                        ? `${locations[0].label || locations[0].address} (+${locations.length - 1} more)`
                        : locations[0]?.label
                          ? `${locations[0].label} · ${locations[0].address}`
                          : locations[0]?.address;

                    return (
                      <Command.Item
                        key={`sub:${sub.id}`}
                        value={`sub:${sub.id}`}
                        className="compact-row cmdk-item"
                        onSelect={() => {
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
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              )}

              {results!.events.length > 0 && (
                <Command.Group
                  heading={`Events & Plans (${results!.events.length})`}
                  className="cmdk-group"
                >
                  {results!.events.map((ev) => (
                    <Command.Item
                      key={`evt:${ev.id}`}
                      value={`evt:${ev.id}`}
                      className="compact-row cmdk-item"
                      onSelect={() => {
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
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {results!.reviews.length > 0 && (
                <Command.Group heading={`Reviews (${results!.reviews.length})`} className="cmdk-group">
                  {results!.reviews.map((rev) => (
                    <Command.Item
                      key={`rev:${rev.id}`}
                      value={`rev:${rev.id}`}
                      className="compact-row cmdk-item"
                      onSelect={() => {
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
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {results!.preferences.length > 0 && (
                <Command.Group
                  heading={`Preferences (${results!.preferences.length})`}
                  className="cmdk-group"
                >
                  {results!.preferences.map((pref) => (
                    <Command.Item
                      key={`pref:${pref.id}`}
                      value={`pref:${pref.id}`}
                      className="compact-row cmdk-item"
                      onSelect={() => {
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
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {results!.wishlist.length > 0 && (
                <Command.Group heading={`Wishlist (${results!.wishlist.length})`} className="cmdk-group">
                  {results!.wishlist.map((item) => (
                    <Command.Item
                      key={`wish:${item.id}`}
                      value={`wish:${item.id}`}
                      className="compact-row cmdk-item"
                      onSelect={() => {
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
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {totalCardMatches === 0 && matchedCommands.length === 0 && (
                <p className="m-0 mb-2 text-[0.86rem] text-ink-secondary">
                  No cards matched “{trimmed}”.
                </p>
              )}

              {createFallbacks.length > 0 && (
                <Command.Group heading="Create new" className="cmdk-group">
                  {createFallbacks.map((cmd) => {
                    const Icon = cmd.Icon;
                    return (
                      <Command.Item
                        key={cmd.key}
                        value={cmd.key}
                        className="compact-row cmdk-item"
                        onSelect={cmd.onSelect}
                      >
                        <div className="compact-row-main">
                          <div className="compact-row-headline">
                            <Plus size={13} aria-hidden="true" />
                            <Icon size={13} aria-hidden={true} />
                            <span className="compact-row-title">{cmd.label}</span>
                          </div>
                        </div>
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              )}
            </>
          )}
        </Command.List>
      </Command>
    </Modal>
  );
};
