import React, { useState } from 'react';
import {
  ArrowRight,
  CalendarRange,
  Check,
  ExternalLink,
  Gift,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { useStore } from '../data/store';
import type {
  MemberId,
  WishlistRecord,
  WishlistStatus,
} from '../types/domain';
import { formatCalendarDate } from '../utils/dates';
import { formatUrlLabel, normalizeExternalUrl } from '../utils/links';
import { computeCoupleRecap, getVisibleWishlistStatus } from '../utils/subjects';
import { HalfStarDisplay } from './HalfStarRating';
import { EditProfileModal } from './EditProfileModal';
import type { EditorState } from './EntityFormModal';

interface ProfileViewProps {
  onOpenSubject: (subjectId: string) => void;
  onOpenTimeline: () => void;
  onOpenEditor: (editor: EditorState) => void;
  onRequestDelete: (payload: {
    title: string;
    typeLabel: string;
    detailMessage?: string;
    onConfirm: () => Promise<boolean>;
  }) => void;
  onToast?: (message: string, onUndo?: () => Promise<boolean>) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  onOpenSubject,
  onOpenTimeline,
  onOpenEditor,
  onRequestDelete,
  onToast,
}) => {
  const {
    data,
    profiles,
    currentUserId,
    getPreferenceCategoryLabel,
    getSubjectReviewBucket,
    deletePreference,
    deleteReview,
    deleteWishlist,
    updateWishlist,
  } = useStore();

  const [editingProfileId, setEditingProfileId] = useState<MemberId | null>(null);

  const subjectMap = new Map(data.subjects.map((s) => [s.id, s]));
  const doneEventsCount = data.events.filter((e) => e.status === 'done').length;
  const pendingEventsCount = data.events.filter((e) => e.status === 'pending').length;
  const recap = computeCoupleRecap(data, getSubjectReviewBucket);

  const handleSetWishlistStatus = async (
    item: WishlistRecord,
    nextStatus: WishlistStatus
  ) => {
    const prevStatus = item.status;
    const prevReservedBy = item.reservedBy;
    const nextReservedBy =
      nextStatus === 'reserved' ? (currentUserId ?? undefined) : undefined;

    if (
      await updateWishlist(item.id, {
        status: nextStatus,
        reservedBy: nextReservedBy,
      })
    ) {
      const label =
        nextStatus === 'reserved'
          ? 'reserved (hidden from recipient)'
          : nextStatus === 'acquired'
            ? 'acquired'
            : 'pending';
      onToast?.(`Marked “${item.title}” as ${label}`, () =>
        updateWishlist(item.id, { status: prevStatus, reservedBy: prevReservedBy })
      );
    }
  };

  const renderPersonColumn = (personId: MemberId) => {
    const member = profiles[personId];
    const isMe = currentUserId === personId;

    const personWishlist = data.wishlist
      .filter((w) => w.recipientId === personId)
      .sort((a, b) => {
        const rank = (s: WishlistStatus) => (s === 'acquired' ? 1 : 0);
        if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
        return b.updatedAt.localeCompare(a.updatedAt);
      });

    const personPreferences = data.preferences
      .filter((p) => p.personId === personId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const personReviews = data.reviews
      .filter((r) => r.authorId === personId)
      .sort((a, b) => b.date.localeCompare(a.date));

    return (
      <section key={personId} className="profile-col">
        <div className={`profile-col-header ${personId}`}>
          <div className="profile-identity">
            <div className={`avatar-monogram ${personId}`} aria-hidden="true">
              {member.name[0]?.toUpperCase() ?? '?'}
            </div>
            <div>
              <div className="profile-name-row">
                <h2 className="profile-name">{member.name}</h2>
                {isMe && <span className="you-pill">You</span>}
              </div>
              <p className="profile-bio">{member.shortBio}</p>
            </div>
          </div>

          {isMe && (
            <div className="profile-header-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setEditingProfileId(personId)}
              >
                <Pencil size={12} />
                Edit profile
              </button>
            </div>
          )}
        </div>

        {/* Wishlist (Derived, no artificial dates, discreet Reserve for partner) */}
        <div className="cozy-section">
          <div className="section-header">
            <h3 className="section-title">
              Wishlist
              <span className="section-count">{personWishlist.length}</span>
            </h3>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onOpenEditor({ kind: 'wishlist', defaultRecipientId: personId })}
            >
              <Plus size={13} />
              Add item
            </button>
          </div>

          {personWishlist.length === 0 ? (
            <div className="empty-state" aria-live="polite">
              <p>Wishlist for {member.name} is empty.</p>
              <div className="empty-state-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onOpenEditor({ kind: 'wishlist', defaultRecipientId: personId })}
                >
                  <Plus size={12} />
                  Add wishlist item
                </button>
              </div>
            </div>
          ) : (
            <div className="compact-list">
              {personWishlist.map((item) => {
                const visibleStatus = getVisibleWishlistStatus(item, currentUserId);

                return (
                  <article key={item.id} className="compact-row">
                    <div className="compact-row-main">
                      <div className="compact-row-headline">
                        <h4 className="compact-row-title">{item.title}</h4>
                      </div>
                      <div className="compact-row-meta-line">
                        <span
                          className={`status-badge ${visibleStatus === 'acquired' ? 'done' : ''}`}
                        >
                          {visibleStatus === 'acquired'
                            ? 'Acquired'
                            : visibleStatus === 'reserved'
                              ? 'Reserved'
                              : 'Pending'}
                        </span>
                        {item.occasion && <span>{item.occasion}</span>}
                      </div>
                      {item.notes && <p className="compact-row-sub">{item.notes}</p>}
                      {normalizeExternalUrl(item.url) && (
                        <div className="compact-row-links">
                          <a
                            href={normalizeExternalUrl(item.url)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="entity-link-pill clickable"
                            style={{ textDecoration: 'none' }}
                          >
                            <ExternalLink size={11} />
                            {formatUrlLabel(item.url)}
                          </a>
                        </div>
                      )}
                    </div>

                    <div className="compact-row-actions">
                      {!isMe && visibleStatus === 'pending' && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title={`Discreetly reserve (hidden from ${member.name})`}
                          onClick={() => void handleSetWishlistStatus(item, 'reserved')}
                        >
                          <Gift size={12} />
                          Reserve
                        </button>
                      )}
                      {!isMe && visibleStatus === 'reserved' && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void handleSetWishlistStatus(item, 'pending')}
                        >
                          Unreserve
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          void handleSetWishlistStatus(
                            item,
                            visibleStatus === 'acquired' ? 'pending' : 'acquired'
                          )
                        }
                      >
                        {visibleStatus === 'acquired' ? (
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
                      <div className="card-actions reveal-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => onOpenEditor({ kind: 'wishlist', existing: item })}
                          aria-label={`Edit ${item.title}`}
                          title="Edit"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() =>
                            onRequestDelete({
                              title: item.title,
                              typeLabel: 'Wishlist item',
                              onConfirm: () => deleteWishlist(item.id),
                            })
                          }
                          aria-label={`Delete ${item.title}`}
                          title="Delete"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Preferences (Derived, evergreen — category badge instead of artificial date) */}
        <div className="cozy-section">
          <div className="section-header">
            <h3 className="section-title">
              Preferences
              <span className="section-count">{personPreferences.length}</span>
            </h3>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onOpenEditor({ kind: 'preference', defaultPersonId: personId })}
            >
              <Plus size={13} />
              Add preference
            </button>
          </div>

          {personPreferences.length === 0 ? (
            <div className="empty-state" aria-live="polite">
              <p>No preferences saved for {member.name} yet.</p>
              <div className="empty-state-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onOpenEditor({ kind: 'preference', defaultPersonId: personId })}
                >
                  <Plus size={12} />
                  Add preference
                </button>
              </div>
            </div>
          ) : (
            <div className="compact-list">
              {personPreferences.map((pref) => {
                const linkedSub = pref.subjectId ? subjectMap.get(pref.subjectId) : undefined;
                const catLabel =
                  pref.category && pref.category !== 'other'
                    ? getPreferenceCategoryLabel(pref.category)
                    : null;
                return (
                  <article key={pref.id} className="compact-row">
                    <div className="compact-row-main">
                      <div className="compact-row-headline">
                        <h4 className="compact-row-title">{pref.title}</h4>
                        {catLabel && <span className="type-pill">{catLabel}</span>}
                      </div>
                      {pref.note && <p className="compact-row-sub">{pref.note}</p>}
                      {(linkedSub || pref.subjectName) && (
                        <div className="compact-row-links">
                          {linkedSub ? (
                            <button
                              type="button"
                              className="entity-link-pill clickable"
                              onClick={() => onOpenSubject(linkedSub.id)}
                            >
                              <Sparkles size={11} />
                              {linkedSub.name}
                            </button>
                          ) : (
                            <span className="entity-link-pill">{pref.subjectName}</span>
                          )}
                        </div>
                      )}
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
                );
              })}
            </div>
          )}
        </div>

        {/* Reviews Authored (Derived, keeps chronological date) */}
        <div className="cozy-section">
          <div className="section-header">
            <h3 className="section-title">
              Reviews
              <span className="section-count">{personReviews.length}</span>
            </h3>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onOpenEditor({ kind: 'review', defaultAuthorId: personId })}
            >
              <Star size={13} />
              Write review
            </button>
          </div>

          {personReviews.length === 0 ? (
            <div className="empty-state" aria-live="polite">
              <p>{member.name} hasn&apos;t posted a review yet.</p>
            </div>
          ) : (
            <div className="compact-list">
              {personReviews.map((rev) => {
                const linkedSub = rev.subjectId ? subjectMap.get(rev.subjectId) : undefined;
                return (
                  <article key={rev.id} className="compact-row">
                    <div className="compact-row-main">
                      <div className="compact-row-headline">
                        <h4 className="compact-row-title">
                          {linkedSub ? (
                            <button
                              type="button"
                              className="card-title-btn"
                              onClick={() => onOpenSubject(linkedSub.id)}
                            >
                              {rev.subjectName}
                            </button>
                          ) : (
                            rev.subjectName
                          )}
                        </h4>
                        <span className="compact-row-meta">{formatCalendarDate(rev.date)}</span>
                      </div>
                      {rev.rating !== undefined && (
                        <div style={{ marginTop: 2 }}>
                          <HalfStarDisplay rating={rev.rating} />
                        </div>
                      )}
                      {rev.text && <p className="compact-row-sub">{rev.text}</p>}
                    </div>

                    <div className="compact-row-actions reveal-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onOpenEditor({ kind: 'review', existing: rev })}
                        aria-label={`Edit review of ${rev.subjectName}`}
                        title="Edit"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() =>
                          onRequestDelete({
                            title: `${member.name}'s review of ${rev.subjectName}`,
                            typeLabel: 'Review',
                            onConfirm: () => deleteReview(rev.id),
                          })
                        }
                        aria-label={`Delete review of ${rev.subjectName}`}
                        title="Delete"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    );
  };

  return (
    <div>
      <div className="compact-page-bar">
        <div className="compact-page-title-wrap">
          <h1 className="page-title">
            {profiles.kari.name} &amp; {profiles.emi.name}
          </h1>
        </div>

        <div className="quick-create-bar">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              onOpenEditor({ kind: 'wishlist', defaultRecipientId: currentUserId ?? 'kari' })
            }
          >
            <Plus size={14} />
            Wishlist item
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() =>
              onOpenEditor({ kind: 'preference', defaultPersonId: currentUserId ?? 'kari' })
            }
          >
            <Plus size={13} />
            Preference
          </button>
        </div>
      </div>

      {/* Compact link to shared timeline instead of duplicating the full event list */}
      <aside className="throwback-strip" style={{ marginBottom: 14 }}>
        <div className="throwback-main">
          <span className="throwback-badge">
            <CalendarRange size={12} aria-hidden="true" />
            Shared history
          </span>
          <span className="throwback-date">
            {doneEventsCount} {doneEventsCount === 1 ? 'past event' : 'past events'} · {pendingEventsCount}{' '}
            {pendingEventsCount === 1 ? 'plan' : 'plans'} together
          </span>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenTimeline}>
          Open Timeline
          <ArrowRight size={13} />
        </button>
      </aside>

      {/* Couple Recap stats */}
      <section className="recap-card" aria-label={`${recap.year} couple recap`}>
        <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
          <h2 className="m-0 text-[0.9rem] font-bold text-ink flex items-center gap-1.5">
            <Sparkles size={14} aria-hidden="true" />
            {recap.year} together
          </h2>
          <span className="text-[0.76rem] text-ink-muted">
            {recap.wantToTryCount} saved to try next
          </span>
        </div>
        <div className="recap-grid">
          <div className="recap-stat">
            <span className="recap-stat-value">{recap.completedEventsCount}</span>
            <span className="recap-stat-label">Events logged</span>
          </div>
          <div className="recap-stat">
            <span className="recap-stat-value">{recap.newPlacesCount}</span>
            <span className="recap-stat-label">Places explored</span>
          </div>
          <div className="recap-stat">
            <span className="recap-stat-value">{recap.moviesWatchedCount}</span>
            <span className="recap-stat-label">Movies watched</span>
          </div>
          {recap.topRatedTogether && (
            <div className="recap-stat">
              <span className="recap-stat-value text-[0.92rem]">
                {recap.topRatedTogether.subjectId ? (
                  <button
                    type="button"
                    className="card-title-btn"
                    onClick={() => onOpenSubject(recap.topRatedTogether!.subjectId!)}
                  >
                    {recap.topRatedTogether.subjectName}
                  </button>
                ) : (
                  recap.topRatedTogether.subjectName
                )}
              </span>
              <span className="recap-stat-label">
                Top rated together ({recap.topRatedTogether.avgRating}★ avg)
              </span>
            </div>
          )}
          {recap.biggestDisagreement && (
            <div className="recap-stat">
              <span className="recap-stat-value text-[0.92rem]">
                {recap.biggestDisagreement.subjectId ? (
                  <button
                    type="button"
                    className="card-title-btn"
                    onClick={() => onOpenSubject(recap.biggestDisagreement!.subjectId!)}
                  >
                    {recap.biggestDisagreement.subjectName}
                  </button>
                ) : (
                  recap.biggestDisagreement.subjectName
                )}
              </span>
              <span className="recap-stat-label">
                Biggest split ({profiles.kari.name} {recap.biggestDisagreement.kariRating}★ vs{' '}
                {profiles.emi.name} {recap.biggestDisagreement.emiRating}★)
              </span>
            </div>
          )}
        </div>
      </section>

      <div className="profiles-sbs-grid">
        {renderPersonColumn('kari')}
        {renderPersonColumn('emi')}
      </div>

      {editingProfileId && (
        <EditProfileModal
          memberId={editingProfileId}
          onClose={() => setEditingProfileId(null)}
          onSaved={(savedName) => onToast?.(`Updated ${savedName}'s profile`)}
        />
      )}
    </div>
  );
};
