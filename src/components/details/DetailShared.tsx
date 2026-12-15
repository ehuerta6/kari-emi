import React from 'react';
import { ArrowLeft, Check, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useStore } from '../../data/store';
import type { EventRecord, ReviewRecord, SubjectRecord } from '../../types/domain';
import { formatEventDateTime, getEventCalendarDate } from '../../utils/dates';
import { formatTitleWithYear } from '../../lib/tmdb';
import { MemberAvatar } from '../MemberAvatar';
import { PhotoStrip } from '../PhotoStrip';
import { SideBySideReviews } from '../SideBySideReviews';
import type { EditorState } from '../EntityFormModal';

export interface EntityDetailViewProps {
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

export function useSubjectDetailData(subject: SubjectRecord) {
  const { data } = useStore();
  const tagMap = new Map(data.tags.map((t) => [t.id, t]));
  const subjectMap = new Map(data.subjects.map((s) => [s.id, s]));
  const eventMap = new Map(data.events.map((e) => [e.id, e]));

  const resolveTags = (ids: string[]) =>
    ids.map((id) => tagMap.get(id)).filter((t): t is NonNullable<typeof t> => Boolean(t));

  const linkedReviews = data.reviews
    .filter((r) => r.subjectId === subject.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  const reviewedEventIds = new Set(linkedReviews.map((review) => review.eventId));
  const linkedEvents = data.events
    .filter(
      (event) =>
        event.placeId === subject.id ||
        event.subjectId === subject.id ||
        event.itemIds?.includes(subject.id) ||
        reviewedEventIds.has(event.id)
    )
    .sort((a, b) => getEventCalendarDate(b).localeCompare(getEventCalendarDate(a)));

  const linkedPreferences = data.preferences
    .filter((p) => p.subjectId === subject.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return {
    data,
    subjectMap,
    eventMap,
    resolveTags,
    linkedReviews,
    linkedEvents,
    linkedPreferences,
  };
}

interface DetailHeaderBannerProps {
  subject: SubjectRecord;
  backLabel: string;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  badges?: React.ReactNode;
  leftMedia?: React.ReactNode;
  metaPills?: React.ReactNode;
  primaryActions?: React.ReactNode;
}

export const DetailHeaderBanner: React.FC<DetailHeaderBannerProps> = ({
  subject,
  backLabel,
  onBack,
  onEdit,
  onDelete,
  badges,
  leftMedia,
  metaPills,
  primaryActions,
}) => {
  const { data, getSubjectTypeLabel } = useStore();
  const tagMap = new Map(data.tags.map((t) => [t.id, t]));
  const tags = subject.tagIds
    .map((id) => tagMap.get(id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  return (
    <>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={onBack}
        style={{ marginBottom: 12 }}
      >
        <ArrowLeft size={15} />
        {backLabel}
      </button>

      <section className="detail-banner">
        <div className="flex items-start gap-4 min-w-0 flex-[1_1_280px]">
          {leftMedia}
          <div style={{ minWidth: 0, flex: '1 1 220px' }}>
            <div className="card-meta-left" style={{ marginBottom: 6 }}>
              <span className="type-pill">{getSubjectTypeLabel(subject.kind)}</span>
              {badges}
            </div>
            <h1 className="page-title">{formatTitleWithYear(subject.name, subject.releaseYear)}</h1>
            {subject.notes && <p className="detail-notes">{subject.notes}</p>}
            {metaPills}
            {tags.length > 0 && (
              <div className="card-tags" style={{ marginTop: 10 }}>
                {tags.map((t) => (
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
          {primaryActions}
          <button type="button" className="btn btn-secondary btn-sm" onClick={onEdit}>
            <Pencil size={13} />
            Edit
          </button>
          <button
            type="button"
            className="icon-btn danger"
            aria-label={`Delete ${subject.name}`}
            title="Delete"
            onClick={onDelete}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </section>
    </>
  );
};

interface DetailReviewsSectionProps {
  subject: SubjectRecord;
  linkedReviews: ReviewRecord[];
  subjectMap: Map<string, SubjectRecord>;
  eventMap: Map<string, EventRecord>;
  resolveTags: (ids: string[]) => Array<{ id: string; name: string }>;
  onOpenSubject: (subjectId: string) => void;
  onOpenEvent: (eventId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onRequestDelete: EntityDetailViewProps['onRequestDelete'];
}

export const DetailReviewsSection: React.FC<DetailReviewsSectionProps> = ({
  subject,
  linkedReviews,
  subjectMap,
  eventMap,
  resolveTags,
  onOpenSubject,
  onOpenEvent,
  onOpenEditor,
  onRequestDelete,
}) => {
  const { profiles, deleteReview } = useStore();

  return (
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
  );
};

interface DetailPreferencesSectionProps {
  subject: SubjectRecord;
  onOpenEditor: (editor: EditorState) => void;
  onRequestDelete: EntityDetailViewProps['onRequestDelete'];
}

export const DetailPreferencesSection: React.FC<DetailPreferencesSectionProps> = ({
  subject,
  onOpenEditor,
  onRequestDelete,
}) => {
  const { data, profiles, getPreferenceCategoryLabel, deletePreference } = useStore();
  const linkedPreferences = data.preferences
    .filter((p) => p.subjectId === subject.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  if (linkedPreferences.length === 0) return null;

  return (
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
      {(
        <div className="compact-list">
          {linkedPreferences.map((pref) => (
            <article key={pref.id} className="compact-row">
              <div className="compact-row-main">
                <div className="compact-row-headline">
                  <MemberAvatar profile={profiles[pref.personId]} size="sm" />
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
  );
};

interface DetailEventsSectionProps {
  title: string;
  subject: SubjectRecord;
  linkedEvents: EventRecord[];
  onOpenEvent: (eventId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onRequestDelete: EntityDetailViewProps['onRequestDelete'];
  headerAction?: React.ReactNode;
}

export const DetailEventsSection: React.FC<DetailEventsSectionProps> = ({
  title,
  subject,
  linkedEvents,
  onOpenEvent,
  onOpenEditor,
  onRequestDelete,
  headerAction,
}) => {
  const { deleteEvent, toggleEventStatus } = useStore();

  if (linkedEvents.length === 0) return null;

  return (
    <section className="detail-section">
      <div className="detail-section-header">
        <h2 className="detail-section-title">
          {title}
          <span className="section-count">{linkedEvents.length}</span>
        </h2>
        {headerAction}
      </div>
      {(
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
                    ) : (
                      ev.title
                    )}
                  </h3>
                  <span className={`status-badge ${ev.status === 'done' ? 'done' : ''}`}>
                    {ev.status === 'done' ? 'Memory' : 'Plan'}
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
                    onClick={() =>
                      onOpenEditor({
                        kind: 'review',
                        defaultEventId: ev.id,
                        defaultSubjectId: subject.id,
                      })
                    }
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
                        typeLabel: ev.status === 'done' ? 'Memory' : 'Plan',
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
  );
};
