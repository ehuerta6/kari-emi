import React from 'react';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Film,
  MapPin,
  Pencil,
  Plus,
  Star,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { useStore } from '../data/store';
import type { SubjectRecord } from '../types/domain';
import { formatEventDateTime, getEventCalendarDate } from '../utils/dates';
import { getLocationHref } from '../utils/links';
import { getPlaceLocations, isMovieSubject } from '../utils/subjects';
import { formatTitleWithYear } from '../lib/tmdb';
import { MoviePoster } from './MoviePoster';
import { PhotoStrip } from './PhotoStrip';
import { SideBySideReviews } from './SideBySideReviews';
import type { EditorState } from './EntityFormModal';

interface SubjectDetailViewProps {
  subject: SubjectRecord;
  onBack: () => void;
  onOpenSubject: (subjectId: string) => void;
  onOpenEvent: (eventId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onRequestDelete: (payload: {
    title: string;
    typeLabel: string;
    detailMessage?: string;
    onConfirm: () => Promise<boolean>;
  }) => void;
}

export const SubjectDetailView: React.FC<SubjectDetailViewProps> = ({
  subject,
  onBack,
  onOpenSubject,
  onOpenEvent,
  onOpenEditor,
  onRequestDelete,
}) => {
  const {
    data,
    profiles,
    getSubjectTypeLabel,
    getSubjectReviewBucket,
    getPreferenceCategoryLabel,
    deleteEvent,
    deletePreference,
    deleteReview,
    deleteSubject,
    updateSubject,
    toggleEventStatus,
  } = useStore();

  const tagMap = new Map(data.tags.map((t) => [t.id, t]));
  const subjectMap = new Map(data.subjects.map((s) => [s.id, s]));
  const eventMap = new Map(data.events.map((e) => [e.id, e]));
  const resolveTags = (ids: string[]) =>
    ids.map((id) => tagMap.get(id)).filter((t): t is NonNullable<typeof t> => Boolean(t));

  const isMovie = isMovieSubject(subject, getSubjectReviewBucket);
  const placeLocations = getPlaceLocations(subject);
  const isWantToTry = subject.tryStatus === 'want_to_try';

  const parentPlace = subject.parentPlaceId
    ? subjectMap.get(subject.parentPlaceId)
    : undefined;
  const menuItems = data.subjects
    .filter((s) => s.parentPlaceId === subject.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const linkedReviews = data.reviews
    .filter((r) => r.subjectId === subject.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const reviewedEventIds = new Set(linkedReviews.map((review) => review.eventId));
  const linkedEvents = data.events
    .filter((event) =>
      event.placeId === subject.id || event.subjectId === subject.id || reviewedEventIds.has(event.id)
    )
    .sort((a, b) => getEventCalendarDate(b).localeCompare(getEventCalendarDate(a)));
  const linkedPreferences = data.preferences
    .filter((p) => p.subjectId === subject.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <div>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={onBack}
        style={{ marginBottom: 12 }}
      >
        <ArrowLeft size={15} />
        {subject.kind === 'place'
          ? 'Back to Places'
          : isMovie
            ? 'Back to Movies'
            : 'Back to Reviews'}
      </button>

      <section className="detail-banner">
        <div className="flex items-start gap-4 min-w-0 flex-[1_1_280px]">
          {isMovie && (
            <MoviePoster posterPath={subject.posterPath} title={subject.name} size="lg" />
          )}
          <div style={{ minWidth: 0, flex: '1 1 220px' }}>
            <div className="card-meta-left" style={{ marginBottom: 6 }}>
              <span className="type-pill">{getSubjectTypeLabel(subject.kind)}</span>
              {subject.tmdbMediaType && (
                <span className="type-pill">
                  {subject.tmdbMediaType === 'tv' ? 'TV Show' : 'Movie'}
                </span>
              )}
              {isWantToTry && (
                <span className="want-to-try-badge">
                  {isMovie ? 'Want to watch' : 'Want to try'}
                </span>
              )}
            </div>
            <h1 className="page-title">{formatTitleWithYear(subject.name, subject.releaseYear)}</h1>
            {subject.notes && <p className="detail-notes">{subject.notes}</p>}

            {(placeLocations.length > 0 || parentPlace) && (
              <div className="link-pills-row" style={{ marginTop: 10 }}>
                {placeLocations.map((loc) => {
                  const href = getLocationHref(loc.address);
                  const displayAddr = /^https?:\/\//i.test(loc.address)
                    ? 'Open in Maps'
                    : loc.address;
                  const pillText = loc.label ? `${loc.label} · ${displayAddr}` : displayAddr;
                  return href ? (
                    <a
                      key={loc.id}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="entity-link-pill clickable"
                      style={{ textDecoration: 'none' }}
                    >
                      <MapPin size={12} />
                      {pillText}
                      <ExternalLink size={11} />
                    </a>
                  ) : null;
                })}
                {parentPlace && (
                  <button
                    type="button"
                    className="entity-link-pill clickable"
                    onClick={() => onOpenSubject(parentPlace.id)}
                  >
                    <MapPin size={12} />
                    At {parentPlace.name}
                  </button>
                )}
              </div>
            )}

            {subject.tagIds.length > 0 && (
              <div className="card-tags" style={{ marginTop: 10 }}>
                {resolveTags(subject.tagIds).map((t) => (
                  <span key={t.id} className="tag-chip">
                    #{t.name}
                  </span>
                ))}
              </div>
            )}

            <div style={{ marginTop: 12 }}>
              <PhotoStrip
                entityType="subject"
                entityId={subject.id}
                photos={subject.photos}
                editable
              />
            </div>
          </div>
        </div>

        <div className="quick-create-bar">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              onOpenEditor({
                kind: 'outing',
                defaultSubjectId: subject.id,
              })
            }
          >
            <Check size={13} />
            {isMovie
              ? isWantToTry ? 'Log as watched' : 'Log rewatch'
              : subject.kind === 'place' ? 'Log visit' : 'Log memory'}
          </button>
          {!isWantToTry && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                void updateSubject(subject.id, {
                  tryStatus: 'want_to_try',
                })
              }
            >
              {isMovie ? 'Move to watchlist' : 'Want to try'}
            </button>
          )}
          {isMovie && !subject.tmdbId && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onOpenEditor({ kind: 'subject', existing: subject })}
            >
              <Film size={13} />
              Link TMDB
            </button>
          )}
          <button
            type="button"
            className="btn btn-warm btn-sm"
            onClick={() => onOpenEditor({ kind: 'review', defaultSubjectId: subject.id })}
          >
            <Plus size={14} />
            New review
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onOpenEditor({ kind: 'subject', existing: subject })}
          >
            <Pencil size={13} />
            Edit
          </button>
          <button
            type="button"
            className="icon-btn danger"
            aria-label={`Delete ${subject.name}`}
            title="Delete"
            onClick={() =>
              onRequestDelete({
                title: subject.name,
                typeLabel: getSubjectTypeLabel(subject.kind),
                detailMessage:
                  'Existing reviews will keep this subject name as visible text, and only the reusable link will be removed.',
                onConfirm: async () => {
                  const deleted = await deleteSubject(subject.id);
                  if (deleted) onBack();
                  return deleted;
                },
              })
            }
          >
            <Trash2 size={15} />
          </button>
        </div>
      </section>

      <section className="detail-section">
        <div className="detail-section-header">
          <h2 className="detail-section-title">
            Reviews · Side by side
            <span className="section-count">{linkedReviews.length}</span>
          </h2>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onOpenEditor({ kind: 'review', defaultSubjectId: subject.id })}
          >
            <Plus size={13} />
            Write review
          </button>
        </div>

        {linkedReviews.length === 0 ? (
          <div className="empty-state" aria-live="polite">
            <p>No reviews linked to {subject.name} yet.</p>
            <div className="empty-state-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenEditor({ kind: 'review', defaultSubjectId: subject.id })}
              >
                <Plus size={12} />
                Write first review
              </button>
            </div>
          </div>
        ) : (
          <SideBySideReviews
            reviews={linkedReviews}
            compareFilter="all"
            subjectMap={subjectMap}
            eventMap={eventMap}
            resolveTags={resolveTags}
            activeTagId={null}
            onTagClick={() => {}}
            onOpenSubject={onOpenSubject}
            onOpenEvent={onOpenEvent}
            onOpenEditor={onOpenEditor}
            onDeleteReview={(rev) =>
              onRequestDelete({
                title: `${profiles[rev.authorId].name}'s review of ${rev.subjectName}`,
                typeLabel: 'Review',
                onConfirm: () => deleteReview(rev.id),
              })
            }
            hideDetailsLink
          />
        )}
      </section>

      {(subject.kind === 'place' || linkedEvents.length > 0) && (
        <section className="detail-section">
          <div className="detail-section-header">
            <h2 className="detail-section-title">
              Menu items
              <span className="section-count">{menuItems.length}</span>
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                onOpenEditor({
                  kind: 'subject',
                  defaultKind: 'menu_item',
                  lockKind: true,
                  defaultParentPlaceId: subject.id,
                })
              }
            >
              <UtensilsCrossed size={13} />
              Add menu item
            </button>
          </div>
          {menuItems.length === 0 ? (
            <div className="empty-state" aria-live="polite">
              <p>No menu items saved for {subject.name} yet.</p>
            </div>
          ) : (
            <div className="compact-list">
              {menuItems.map((item) => (
                <article key={item.id} className="compact-row">
                  <div className="compact-row-main">
                    <div className="compact-row-headline">
                      <h3 className="compact-row-title">
                        <button
                          type="button"
                          className="card-title-btn"
                          onClick={() => onOpenSubject(item.id)}
                        >
                          {item.name}
                        </button>
                      </h3>
                    </div>
                    {item.notes && <p className="compact-row-sub">{item.notes}</p>}
                  </div>
                  <div className="compact-row-actions reveal-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => onOpenEditor({ kind: 'subject', existing: item })}
                      aria-label={`Edit ${item.name}`}
                      title="Edit"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={() =>
                        onRequestDelete({
                          title: item.name,
                          typeLabel: 'Menu item',
                          onConfirm: () => deleteSubject(item.id),
                        })
                      }
                      aria-label={`Delete ${item.name}`}
                      title="Delete"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="detail-section">
        <div className="detail-section-header">
          <h2 className="detail-section-title">
            Preferences
            <span className="section-count">{linkedPreferences.length}</span>
          </h2>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onOpenEditor({ kind: 'preference', defaultSubjectId: subject.id })}
          >
            <Plus size={13} />
            Add preference
          </button>
        </div>
        {linkedPreferences.length === 0 ? (
          <div className="empty-state" aria-live="polite">
            <p>No preferences saved for {subject.name} yet.</p>
          </div>
        ) : (
          <div className="compact-list">
            {linkedPreferences.map((pref) => (
              <article key={pref.id} className="compact-row">
                <div className="compact-row-main">
                  <div className="compact-row-headline">
                    <span className={`sbs-avatar-dot ${pref.personId}`} aria-hidden="true">
                      {profiles[pref.personId].name[0]?.toUpperCase()}
                    </span>
                    <h3 className="compact-row-title">{pref.title}</h3>
                    <span className="compact-row-meta">
                      {profiles[pref.personId].name}
                      {pref.category && pref.category !== 'other'
                        ? ` · ${getPreferenceCategoryLabel(pref.category)}`
                        : ''}
                    </span>
                  </div>
                  {pref.note && <p className="compact-row-sub">{pref.note}</p>}
                </div>
                <div className="compact-row-actions reveal-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => onOpenEditor({ kind: 'preference', existing: pref })}
                    aria-label={`Edit ${pref.title}`}
                    title="Edit"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() =>
                      onRequestDelete({
                        title: pref.title,
                        typeLabel: 'Preference',
                        onConfirm: () => deletePreference(pref.id),
                      })
                    }
                    aria-label={`Delete ${pref.title}`}
                    title="Delete"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {subject.kind === 'place' && (
        <section className="detail-section">
          <div className="detail-section-header">
            <h2 className="detail-section-title">
              {subject.kind === 'place' ? 'Events here' : isMovie ? 'Watch history' : 'Memories'}
              <span className="section-count">{linkedEvents.length}</span>
            </h2>
            {subject.kind === 'place' && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  onOpenEditor({
                    kind: 'event',
                    defaultStatus: 'pending',
                    defaultPlaceId: subject.id,
                  })
                }
              >
                <Plus size={13} />
                New plan here
              </button>
            )}
          </div>
          {linkedEvents.length === 0 ? (
            <div className="empty-state" aria-live="polite">
              <p>No plans or events linked to {subject.name} yet.</p>
            </div>
          ) : (
            <div className="compact-list">
              {linkedEvents.map((ev) => (
                <article key={ev.id} className="compact-row">
                  <div className="compact-row-main">
                    <div className="compact-row-headline">
                      <h3 className="compact-row-title">
                        {ev.status === 'done' && getEventCalendarDate(ev) ? (
                          <button type="button" className="card-title-btn" onClick={() => onOpenEvent(ev.id)}>
                            {ev.title}
                          </button>
                        ) : ev.title}
                      </h3>
                      <span className={`status-badge ${ev.status === 'done' ? 'done' : ''}`}>
                        {ev.status === 'done' ? 'Event' : 'Plan'}
                      </span>
                    </div>
                    <div className="compact-row-meta-line">
                      <span>{formatEventDateTime(ev.date, ev.startsAt)}</span>
                    </div>
                    {ev.notes && <p className="compact-row-sub">{ev.notes}</p>}
                  </div>
                  <div className="compact-row-actions">
                    {ev.status === 'done' && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`Add review for ${ev.title}`}
                        onClick={() => onOpenEditor({
                          kind: 'review',
                          defaultEventId: ev.id,
                          defaultSubjectId: subject.id,
                        })}
                      >
                        <Star size={12} />
                        Add review
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void toggleEventStatus(ev.id)}
                    >
                      <Check size={12} />
                      {ev.status === 'pending' ? 'Done' : 'To plans'}
                    </button>
                    <div className="card-actions reveal-actions">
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
                        onClick={() =>
                          onRequestDelete({
                            title: ev.title,
                            typeLabel: ev.status === 'done' ? 'Past event' : 'Pending plan',
                            onConfirm: () => deleteEvent(ev.id),
                          })
                        }
                        aria-label={`Delete ${ev.title}`}
                        title="Delete"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
