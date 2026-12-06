import React, { useState } from 'react';
import { Check, ExternalLink, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useStore } from '../data/store';
import type { MemberId } from '../types/domain';
import { formatCalendarDate } from '../utils/dates';
import { formatUrlLabel, normalizeExternalUrl } from '../utils/links';
import { EditProfileModal } from './EditProfileModal';
import type { EditorState } from './EntityFormModal';

interface ProfileViewProps {
  onOpenSubject: (subjectId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onRequestDelete: (payload: {
    title: string;
    typeLabel: string;
    detailMessage?: string;
    onConfirm: () => void;
  }) => void;
  onToast?: (message: string, onUndo?: () => void) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  onOpenSubject,
  onOpenEditor,
  onRequestDelete,
  onToast,
}) => {
  const {
    data,
    profiles,
    currentUserId,
    deletePreference,
    deleteWishlist,
    toggleWishlistStatus,
  } = useStore();

  const [editingProfileId, setEditingProfileId] = useState<MemberId | null>(null);

  const subjectMap = new Map(data.subjects.map((s) => [s.id, s]));

  const handleToggleWishlist = (
    id: string,
    title: string,
    currentStatus: 'pending' | 'acquired'
  ) => {
    toggleWishlistStatus(id);
    const nextLabel = currentStatus === 'pending' ? 'acquired' : 'pending';
    onToast?.(`Marked “${title}” as ${nextLabel}`, () => toggleWishlistStatus(id));
  };

  const renderPersonColumn = (personId: MemberId) => {
    const member = profiles[personId];
    const isMe = currentUserId === personId;

    const personWishlist = data.wishlist
      .filter((w) => w.recipientId === personId)
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
        return b.date.localeCompare(a.date);
      });

    const personPreferences = data.preferences
      .filter((p) => p.personId === personId)
      .sort((a, b) => b.date.localeCompare(a.date));

    return (
      <section key={personId} className="profile-col">
        <div className="profile-col-header">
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

        {/* Wishlist (Always visible) */}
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
              {personWishlist.map((item) => (
                <article key={item.id} className="compact-row">
                  <div className="compact-row-main">
                    <div className="compact-row-headline">
                      <h4 className="compact-row-title">{item.title}</h4>
                      <span className={`status-badge ${item.status === 'acquired' ? 'done' : ''}`}>
                        {item.status === 'acquired' ? 'Acquired' : 'Pending'}
                      </span>
                      {item.occasion && (
                        <span className="compact-row-meta">· {item.occasion}</span>
                      )}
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
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleToggleWishlist(item.id, item.title, item.status)}
                    >
                      <Check size={12} />
                      {item.status === 'pending' ? 'Acquired' : 'Pending'}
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
              ))}
            </div>
          )}
        </div>

        {/* Preferences (Always visible right below Wishlist) */}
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
                return (
                  <article key={pref.id} className="compact-row">
                    <div className="compact-row-main">
                      <div className="compact-row-headline">
                        <h4 className="compact-row-title">{pref.title}</h4>
                        <span className="compact-row-meta">{formatCalendarDate(pref.date)}</span>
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
