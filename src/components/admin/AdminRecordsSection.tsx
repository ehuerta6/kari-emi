import React, { useMemo } from 'react';
import {
  Bookmark,
  Check,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useStore } from '../../data/store';
import type {
  EventRecord,
  MemberId,
  PreferenceCategory,
  SubjectKind,
  WishlistRecord,
} from '../../types/domain';
import { formatCalendarDate, formatEventDateTime } from '../../utils/dates';
import { getLocationHref, normalizeExternalUrl } from '../../utils/links';
import {
  getPlaceLocations,
  getVisibleWishlistStatus,
  matchesSubjectQuery,
} from '../../utils/subjects';
import { formatTitleWithYear } from '../../lib/tmdb';
import type { EditorState } from '../EntityFormModal';

interface DeletePrompt {
  title: string;
  typeLabel: string;
  detailMessage?: string;
  onConfirm: () => Promise<boolean>;
}

interface AdminRecordsSectionProps {
  section: 'events' | 'subjects' | 'reviews' | 'preferences' | 'wishlist';
  query: string;
  eventFilter: 'all' | 'pending' | 'done' | 'someday';
  subjectKindFilter: 'all' | SubjectKind;
  memberFilter: 'all' | MemberId;
  prefCategoryFilter: 'all' | PreferenceCategory;
  wishStatusFilter: 'all' | 'pending' | 'acquired';
  onOpenSubject: (subjectId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onRequestDelete: (prompt: DeletePrompt) => void;
  onToast: (
    message: string,
    onUndo?: () => Promise<boolean>,
    action?: { label: string; onClick: () => void }
  ) => void;
  onJumpToTag: (tagName: string) => void;
}

export const AdminRecordsSection: React.FC<AdminRecordsSectionProps> = ({
  section,
  query,
  eventFilter,
  subjectKindFilter,
  memberFilter,
  prefCategoryFilter,
  wishStatusFilter,
  onOpenSubject,
  onOpenEditor,
  onRequestDelete,
  onToast,
  onJumpToTag,
}) => {
  const {
    data,
    profiles,
    currentUserId,
    getSubjectTypeLabel,
    getPreferenceCategoryLabel,
    toggleEventStatus,
    deleteEvent,
    deleteSubject,
    deleteReview,
    deletePreference,
    updateWishlist,
    deleteWishlist,
  } = useStore();

  const tagMap = useMemo(() => new Map(data.tags.map((t) => [t.id, t])), [data.tags]);
  const tagNameMap = useMemo(() => new Map(data.tags.map((t) => [t.id, t.name])), [data.tags]);
  const subjectMap = useMemo(() => new Map(data.subjects.map((s) => [s.id, s])), [data.subjects]);
  const eventMap = useMemo(() => new Map(data.events.map((e) => [e.id, e])), [data.events]);

  const q = query.trim().toLowerCase();

  const filteredEvents = useMemo(
    () =>
      data.events.filter((e) => {
        if (eventFilter === 'pending' && e.status !== 'pending') return false;
        if (eventFilter === 'done' && e.status !== 'done') return false;
        if (eventFilter === 'someday' && !(e.status === 'pending' && !e.date)) return false;
        if (!q) return true;
        const placeName = e.placeId ? subjectMap.get(e.placeId)?.name : '';
        return (
          e.title.toLowerCase().includes(q) ||
          (e.notes?.toLowerCase().includes(q) ?? false) ||
          (placeName?.toLowerCase().includes(q) ?? false)
        );
      }),
    [data.events, eventFilter, q, subjectMap]
  );

  const filteredSubjects = useMemo(
    () =>
      data.subjects.filter((s) => {
        if (subjectKindFilter !== 'all' && s.kind !== subjectKindFilter) return false;
        if (!q) return true;
        return (
          matchesSubjectQuery(s, q, tagNameMap) ||
          getSubjectTypeLabel(s.kind).toLowerCase().includes(q)
        );
      }),
    [data.subjects, subjectKindFilter, q, tagNameMap, getSubjectTypeLabel]
  );

  const filteredReviews = useMemo(
    () =>
      data.reviews.filter((r) => {
        if (memberFilter !== 'all' && r.authorId !== memberFilter) return false;
        if (!q) return true;
        return (
          r.subjectName.toLowerCase().includes(q) ||
          (r.text?.toLowerCase().includes(q) ?? false) ||
          profiles[r.authorId].name.toLowerCase().includes(q)
        );
      }),
    [data.reviews, memberFilter, q, profiles]
  );

  const filteredPreferences = useMemo(
    () =>
      data.preferences.filter((p) => {
        if (memberFilter !== 'all' && p.personId !== memberFilter) return false;
        if (prefCategoryFilter !== 'all' && (p.category ?? 'other') !== prefCategoryFilter) {
          return false;
        }
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          p.note.toLowerCase().includes(q) ||
          (p.subjectName?.toLowerCase().includes(q) ?? false)
        );
      }),
    [data.preferences, memberFilter, prefCategoryFilter, q]
  );

  const filteredWishlist = useMemo(
    () =>
      data.wishlist.filter((w) => {
        if (memberFilter !== 'all' && w.recipientId !== memberFilter) return false;
        const effectiveStatus = w.status === 'acquired' ? 'acquired' : 'pending';
        if (wishStatusFilter !== 'all' && effectiveStatus !== wishStatusFilter) return false;
        if (!q) return true;
        return (
          w.title.toLowerCase().includes(q) ||
          (w.occasion?.toLowerCase().includes(q) ?? false) ||
          (w.notes?.toLowerCase().includes(q) ?? false)
        );
      }),
    [data.wishlist, memberFilter, wishStatusFilter, q]
  );

  const handleToggleEvent = async (ev: EventRecord) => {
    const ok = await toggleEventStatus(ev.id);
    if (ok) {
      onToast(
        ev.status === 'pending'
          ? `Marked “${ev.title}” as done`
          : `Moved “${ev.title}” back to pending`,
        () => toggleEventStatus(ev.id)
      );
    }
  };

  const handleToggleWishAcquired = async (wish: WishlistRecord) => {
    const nextStatus = wish.status === 'acquired' ? 'pending' : 'acquired';
    const ok = await updateWishlist(wish.id, {
      status: nextStatus,
      reservedBy: undefined,
    });
    if (ok) {
      onToast(
        nextStatus === 'acquired'
          ? `Marked “${wish.title}” as acquired`
          : `Reopened “${wish.title}”`,
        () => updateWishlist(wish.id, { status: wish.status, reservedBy: wish.reservedBy })
      );
    }
  };

  const renderTagPills = (tagIds: string[]) => {
    if (tagIds.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-1 mt-1">
        {tagIds.map((tid) => {
          const t = tagMap.get(tid);
          if (!t) return null;
          return (
            <button
              key={tid}
              type="button"
              className="tag-chip"
              onClick={() => onJumpToTag(t.name)}
              title={`Manage #${t.name}`}
            >
              #{t.name}
            </button>
          );
        })}
      </div>
    );
  };

  if (section === 'events') {
    if (filteredEvents.length === 0) {
      return (
        <div className="empty-state">
          <h3>No events or plans match</h3>
          <p>Try clearing the filter or create a new plan.</p>
        </div>
      );
    }
    return (
      <div className="compact-list">
        {filteredEvents.map((ev) => {
          const place = ev.placeId ? subjectMap.get(ev.placeId) : undefined;
          return (
            <div key={ev.id} className="compact-row">
              <div className="compact-row-main">
                <div className="compact-row-headline">
                  <span className={`status-badge ${ev.status === 'done' ? 'done' : ''}`}>
                    {ev.status === 'done' ? 'Done' : 'Pending'}
                  </span>
                  <h3 className="compact-row-title">{ev.title}</h3>
                </div>
                <div className="compact-row-meta-line">
                  <span>{formatEventDateTime(ev.date, ev.startsAt)}</span>
                  {place && (
                    <>
                      <span>·</span>
                      <button
                        type="button"
                        className="inline-place-link"
                        onClick={() => onOpenSubject(place.id)}
                      >
                        <MapPin size={11} />
                        {place.name}
                      </button>
                    </>
                  )}
                  <span>·</span>
                  <span>Updated by {profiles[ev.updatedBy].name}</span>
                </div>
                {ev.notes && <p className="compact-row-sub">{ev.notes}</p>}
                {renderTagPills(ev.tagIds)}
              </div>
              <div className="compact-row-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void handleToggleEvent(ev)}
                >
                  <CheckCircle2 size={13} />
                  {ev.status === 'pending' ? 'Mark done' : 'Reopen'}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Edit ${ev.title}`}
                  onClick={() => onOpenEditor({ kind: 'event', existing: ev })}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  aria-label={`Delete ${ev.title}`}
                  onClick={() =>
                    onRequestDelete({
                      title: ev.title,
                      typeLabel: ev.status === 'done' ? 'Past event' : 'Pending plan',
                      detailMessage:
                        'Linked reviews will stay saved, with only their event link cleared.',
                      onConfirm: () => deleteEvent(ev.id),
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (section === 'subjects') {
    if (filteredSubjects.length === 0) {
      return (
        <div className="empty-state">
          <h3>No places or items match</h3>
          <p>Adjust your search or add a new place, dish, or movie.</p>
        </div>
      );
    }
    return (
      <div className="compact-list">
        {filteredSubjects.map((sub) => {
          const parent = sub.parentPlaceId ? subjectMap.get(sub.parentPlaceId) : undefined;
          const revCount = data.reviews.filter((r) => r.subjectId === sub.id).length;
          const placeLocations = getPlaceLocations(sub);
          const firstLoc = placeLocations[0];
          const firstHref = firstLoc ? getLocationHref(firstLoc.address) : undefined;
          return (
            <div key={sub.id} className="compact-row">
              <div className="compact-row-main">
                <div className="compact-row-headline">
                  <span className="type-pill">{getSubjectTypeLabel(sub.kind)}</span>
                  <button
                    type="button"
                    className="card-title-btn font-display text-[0.98rem] font-semibold"
                    onClick={() => onOpenSubject(sub.id)}
                  >
                    {formatTitleWithYear(sub.name, sub.releaseYear)}
                  </button>
                  {sub.tryStatus === 'want_to_try' && (
                    <span className="want-to-try-badge">
                      <Bookmark size={11} />
                      Want to try
                    </span>
                  )}
                </div>
                <div className="compact-row-meta-line">
                  {parent && <span>At {parent.name}</span>}
                  {parent && revCount > 0 && <span>·</span>}
                  <span>
                    {revCount} {revCount === 1 ? 'review' : 'reviews'}
                  </span>
                  {firstHref && (
                    <>
                      <span>·</span>
                      <a
                        href={firstHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-place-link"
                      >
                        <MapPin size={11} />
                        {firstLoc.label || 'Map'}
                        {placeLocations.length > 1 ? ` (+${placeLocations.length - 1})` : ''}
                      </a>
                    </>
                  )}
                </div>
                {sub.notes && <p className="compact-row-sub">{sub.notes}</p>}
                {renderTagPills(sub.tagIds)}
              </div>
              <div className="compact-row-actions">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Edit ${sub.name}`}
                  onClick={() => onOpenEditor({ kind: 'subject', existing: sub })}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  aria-label={`Delete ${sub.name}`}
                  onClick={() =>
                    onRequestDelete({
                      title: sub.name,
                      typeLabel: getSubjectTypeLabel(sub.kind),
                      detailMessage:
                        'Existing reviews will keep this subject name as visible text, and only the reusable link will be removed.',
                      onConfirm: () => deleteSubject(sub.id),
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (section === 'reviews') {
    if (filteredReviews.length === 0) {
      return (
        <div className="empty-state">
          <h3>No reviews match</h3>
          <p>Try another filter or write a new review.</p>
        </div>
      );
    }
    return (
      <div className="compact-list">
        {filteredReviews.map((rev) => {
          const linkedEvent = rev.eventId ? eventMap.get(rev.eventId) : undefined;
          return (
            <div key={rev.id} className="compact-row">
              <div className="compact-row-main">
                <div className="compact-row-headline">
                  <span
                    className={`sbs-avatar-dot ${rev.authorId}`}
                    title={profiles[rev.authorId].name}
                  >
                    {profiles[rev.authorId].name.charAt(0)}
                  </span>
                  <h3 className="compact-row-title">{rev.subjectName}</h3>
                  {rev.rating !== undefined && (
                    <span className="status-badge done">{rev.rating.toFixed(1)} ★</span>
                  )}
                </div>
                <div className="compact-row-meta-line">
                  <span>{profiles[rev.authorId].name}</span>
                  <span>·</span>
                  <span>{formatCalendarDate(rev.date)}</span>
                  {linkedEvent && (
                    <>
                      <span>·</span>
                      <span>From {linkedEvent.title}</span>
                    </>
                  )}
                </div>
                {rev.text && <p className="compact-row-sub">{rev.text}</p>}
                {renderTagPills(rev.tagIds)}
              </div>
              <div className="compact-row-actions">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Edit review of ${rev.subjectName}`}
                  onClick={() => onOpenEditor({ kind: 'review', existing: rev })}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  aria-label={`Delete review of ${rev.subjectName}`}
                  onClick={() =>
                    onRequestDelete({
                      title: `${profiles[rev.authorId].name}'s review of ${rev.subjectName}`,
                      typeLabel: 'Review',
                      onConfirm: () => deleteReview(rev.id),
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (section === 'preferences') {
    if (filteredPreferences.length === 0) {
      return (
        <div className="empty-state">
          <h3>No preferences match</h3>
          <p>Save favorite orders, sizes, or dislikes so you both remember them.</p>
        </div>
      );
    }
    return (
      <div className="compact-list">
        {filteredPreferences.map((pref) => (
          <div key={pref.id} className="compact-row">
            <div className="compact-row-main">
              <div className="compact-row-headline">
                <span className={`sbs-avatar-dot ${pref.personId}`}>
                  {profiles[pref.personId].name.charAt(0)}
                </span>
                <h3 className="compact-row-title">{pref.title}</h3>
                <span className="type-pill">
                  {getPreferenceCategoryLabel(pref.category ?? 'other')}
                </span>
              </div>
              {pref.note && <p className="compact-row-sub">{pref.note}</p>}
              {renderTagPills(pref.tagIds)}
            </div>
            <div className="compact-row-actions">
              <button
                type="button"
                className="icon-btn"
                aria-label={`Edit ${pref.title}`}
                onClick={() => onOpenEditor({ kind: 'preference', existing: pref })}
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                className="icon-btn danger"
                aria-label={`Delete ${pref.title}`}
                onClick={() =>
                  onRequestDelete({
                    title: pref.title,
                    typeLabel: 'Preference',
                    onConfirm: () => deletePreference(pref.id),
                  })
                }
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Wishlist section
  if (filteredWishlist.length === 0) {
    return (
      <div className="empty-state">
        <h3>No wishlist items match</h3>
        <p>Add gift ideas or links for either of you.</p>
      </div>
    );
  }

  return (
    <div className="compact-list">
      {filteredWishlist.map((wish) => {
        const visibleStatus = getVisibleWishlistStatus(wish, currentUserId);
        const safeUrl = wish.url ? normalizeExternalUrl(wish.url) : null;

        return (
          <div key={wish.id} className="compact-row">
            <div className="compact-row-main">
              <div className="compact-row-headline">
                <span className={`sbs-avatar-dot ${wish.recipientId}`}>
                  {profiles[wish.recipientId].name.charAt(0)}
                </span>
                <h3 className="compact-row-title">{wish.title}</h3>
                <span className={`status-badge ${visibleStatus === 'acquired' ? 'done' : ''}`}>
                  {visibleStatus === 'acquired'
                    ? 'Acquired'
                    : visibleStatus === 'reserved'
                      ? 'Reserved'
                      : 'Pending'}
                </span>
              </div>
              <div className="compact-row-meta-line">
                <span>For {profiles[wish.recipientId].name}</span>
                {wish.occasion && (
                  <>
                    <span>·</span>
                    <span>{wish.occasion}</span>
                  </>
                )}
                {safeUrl && (
                  <>
                    <span>·</span>
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-place-link"
                    >
                      <ExternalLink size={11} />
                      Link
                    </a>
                  </>
                )}
              </div>
              {wish.notes && <p className="compact-row-sub">{wish.notes}</p>}
              {renderTagPills(wish.tagIds)}
            </div>
            <div className="compact-row-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void handleToggleWishAcquired(wish)}
              >
                {wish.status === 'acquired' ? (
                  <>
                    <RotateCcw size={12} />
                    Reopen
                  </>
                ) : (
                  <>
                    <Check size={12} />
                    Acquired
                  </>
                )}
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Edit ${wish.title}`}
                onClick={() => onOpenEditor({ kind: 'wishlist', existing: wish })}
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                className="icon-btn danger"
                aria-label={`Delete ${wish.title}`}
                onClick={() =>
                  onRequestDelete({
                    title: wish.title,
                    typeLabel: 'Wishlist item',
                    onConfirm: () => deleteWishlist(wish.id),
                  })
                }
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
