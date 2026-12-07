import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CalendarRange,
  Gift,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { useStore } from '../data/store';
import { SUBJECT_KIND_LABELS } from '../types/domain';
import { formatCalendarDate, formatEventDateTime } from '../utils/dates';
import { Modal } from './modals/Modal';
import type { EditorState } from './EntityFormModal';

interface GlobalSearchModalProps {
  onClose: () => void;
  onOpenSubject: (subjectId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  onClose,
  onOpenSubject,
  onOpenEditor,
}) => {
  const { data, profiles } = useStore();
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (!q) return null;
    const tagMap = new Map(data.tags.map((t) => [t.id, t.name.toLowerCase()]));
    const matchesTags = (tagIds: string[]) =>
      tagIds.some((id) => tagMap.get(id)?.includes(q));

    return {
      subjects: data.subjects.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.notes?.toLowerCase().includes(q) ||
          s.location?.toLowerCase().includes(q) ||
          matchesTags(s.tagIds)
      ),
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

  const totalCount = results
    ? results.subjects.length +
      results.events.length +
      results.reviews.length +
      results.preferences.length +
      results.wishlist.length
    : 0;

  return (
    <Modal title="Search everything" titleId="global-search-title" maxWidth={560} onClose={onClose}>
      <div className="search-input-wrap" style={{ marginBottom: 14 }}>
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          className="search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search places, plans, memories, reviews, preferences, wishlist, or #tags..."
          aria-label="Search across all cards"
          data-autofocus
        />
      </div>

      {!q ? (
        <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
          Type a place, person, dish, gift, or tag name to jump directly to any card.
        </p>
      ) : totalCount === 0 ? (
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
          No cards matched “{query.trim()}”.
        </p>
      ) : (
        <div className="card-stack" style={{ gap: 14 }}>
          {results!.subjects.length > 0 && (
            <div>
              <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
                Places &amp; Things ({results!.subjects.length})
              </p>
              <div className="compact-list">
                {results!.subjects.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    className="compact-row"
                    style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                    onClick={() => {
                      onOpenSubject(sub.id);
                      onClose();
                    }}
                  >
                    <div className="compact-row-main">
                      <div className="compact-row-headline">
                        <Bookmark size={13} aria-hidden="true" />
                        <span className="compact-row-title">{sub.name}</span>
                        <span className="compact-row-meta">
                          · {SUBJECT_KIND_LABELS[sub.kind]}
                        </span>
                      </div>
                      {sub.location && <p className="compact-row-sub">{sub.location}</p>}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results!.events.length > 0 && (
            <div>
              <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
                Plans &amp; Memories ({results!.events.length})
              </p>
              <div className="compact-list">
                {results!.events.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    className="compact-row"
                    style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                    onClick={() => {
                      onOpenEditor({ kind: 'event', existing: ev });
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
                ))}
              </div>
            </div>
          )}

          {results!.reviews.length > 0 && (
            <div>
              <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
                Reviews ({results!.reviews.length})
              </p>
              <div className="compact-list">
                {results!.reviews.map((rev) => (
                  <button
                    key={rev.id}
                    type="button"
                    className="compact-row"
                    style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                    onClick={() => {
                      onOpenEditor({ kind: 'review', existing: rev });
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
                ))}
              </div>
            </div>
          )}

          {results!.preferences.length > 0 && (
            <div>
              <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
                Preferences ({results!.preferences.length})
              </p>
              <div className="compact-list">
                {results!.preferences.map((pref) => (
                  <button
                    key={pref.id}
                    type="button"
                    className="compact-row"
                    style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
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
                ))}
              </div>
            </div>
          )}

          {results!.wishlist.length > 0 && (
            <div>
              <p className="field-hint" style={{ fontWeight: 600, marginBottom: 6 }}>
                Wishlist ({results!.wishlist.length})
              </p>
              <div className="compact-list">
                {results!.wishlist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="compact-row"
                    style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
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
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};
