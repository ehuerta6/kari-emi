import React, { useMemo, useState } from 'react';
import NumberFlow from '@number-flow/react';
import { SlidingPillBg } from './ui/SlidingPillBg';
import {
  ArrowRight,
  Cake,
  CalendarRange,
  Check,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  Film,
  Gift,
  Heart,
  LayoutDashboard,
  Palette,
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
  PreferenceRecord,
  WishlistRecord,
  WishlistStatus,
} from '../types/domain';
import { formatCalendarDate } from '../utils/dates';
import { formatUrlLabel, normalizeExternalUrl } from '../utils/links';
import {
  getProfileStyleVars,
  resolveProfileAccentHex,
  resolveProfileBannerHex,
} from '../utils/profileTheme';
import {
  computeCoupleRecap,
  computeMemberTasteProfile,
  computeTasteMatch,
  getBirthdayCountdown,
  getVisibleWishlistStatus,
} from '../utils/subjects';
import { getTmdbPosterUrl } from '../lib/tmdb';
import { HalfStarDisplay } from './HalfStarRating';
import { MemberAvatar } from './MemberAvatar';
import { MoviePoster } from './MoviePoster';
import { EditProfileModal } from './EditProfileModal';
import { Modal } from './modals/Modal';
import type { EditorState } from './EntityFormModal';

interface ProfileViewProps {
  onOpenSubject: (subjectId: string) => void;
  onOpenTimeline: () => void;
  onOpenReviews?: () => void;
  onOpenManage?: () => void;
  onOpenEditor: (editor: EditorState) => void;
  onRequestDelete: (payload: {
    title: string;
    typeLabel: string;
    detailMessage?: string;
    onConfirm: () => Promise<boolean>;
  }) => void;
  onToast?: (message: string, onUndo?: () => Promise<boolean>) => void;
}

type ProfileSectionTab = 'likes' | 'wishlist' | 'reviews';
type PersonFocus = 'both' | MemberId;

const SECTION_TABS: readonly ProfileSectionTab[] = ['likes', 'wishlist', 'reviews'];
const MAX_RECENT_REVIEWS_PER_PERSON = 6;

export const ProfileView: React.FC<ProfileViewProps> = ({
  onOpenSubject,
  onOpenTimeline,
  onOpenReviews,
  onOpenManage,
  onOpenEditor,
  onRequestDelete,
  onToast,
}) => {
  const {
    data,
    profiles,
    currentUserId,
    preferenceCategories,
    getPreferenceCategoryLabel,
    getSubjectReviewBucket,
    createPreference,
    createWishlist,
    deletePreference,
    deleteReview,
    deleteWishlist,
    updateWishlist,
  } = useStore();

  const [editingProfileId, setEditingProfileId] = useState<MemberId | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileSectionTab>('likes');
  const [personFocus, setPersonFocus] = useState<PersonFocus>('both');
  const [showTasteModal, setShowTasteModal] = useState(false);
  const [discreetWishlist, setDiscreetWishlist] = useState(true);
  const [quickPrefDrafts, setQuickPrefDrafts] = useState<Record<MemberId, string>>({
    kari: '',
    emi: '',
  });
  const [quickPrefCats, setQuickPrefCats] = useState<Record<MemberId, string>>({
    kari: 'other',
    emi: 'other',
  });
  const [quickWishDrafts, setQuickWishDrafts] = useState<Record<MemberId, string>>({
    kari: '',
    emi: '',
  });
  const [savingQuickKey, setSavingQuickKey] = useState<string | null>(null);

  const subjectMap = useMemo(
    () => new Map(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );
  const pendingEventsCount = data.events.filter((e) => e.status === 'pending').length;
  const recap = computeCoupleRecap(data, getSubjectReviewBucket);
  const tasteMatch = useMemo(() => computeTasteMatch(data.reviews), [data.reviews]);

  const visibleMembers: MemberId[] = useMemo(() => {
    if (personFocus !== 'both') return [personFocus];
    if (activeTab === 'likes' && currentUserId) {
      return currentUserId === 'emi' ? ['kari', 'emi'] : ['emi', 'kari'];
    }
    return ['kari', 'emi'];
  }, [personFocus, activeTab, currentUserId]);

  const tasteBreakdown = useMemo(() => {
    const bySubject = new Map<string, { subjectId?: string; subjectName: string; kari?: number; emi?: number }>();
    for (const r of data.reviews) {
      if (typeof r.rating !== 'number') continue;
      const key = r.subjectId || r.subjectName.trim().toLowerCase();
      const entry = bySubject.get(key) ?? { subjectId: r.subjectId, subjectName: r.subjectName };
      if (r.authorId === 'kari') entry.kari = r.rating;
      if (r.authorId === 'emi') entry.emi = r.rating;
      bySubject.set(key, entry);
    }
    const shared = Array.from(bySubject.values()).filter(
      (e): e is { subjectId?: string; subjectName: string; kari: number; emi: number } =>
        typeof e.kari === 'number' && typeof e.emi === 'number'
    );
    const soulmates = shared
      .filter((e) => Math.abs(e.kari - e.emi) <= 0.5 && e.kari >= 4.5 && e.emi >= 4.5)
      .sort((a, b) => (b.kari + b.emi) - (a.kari + a.emi));
    const splits = shared
      .filter((e) => Math.abs(e.kari - e.emi) >= 1.5)
      .sort((a, b) => Math.abs(b.kari - b.emi) - Math.abs(a.kari - a.emi));
    const kariRated = data.reviews.filter((r) => r.authorId === 'kari' && typeof r.rating === 'number');
    const emiRated = data.reviews.filter((r) => r.authorId === 'emi' && typeof r.rating === 'number');
    const avg = (arr: typeof kariRated) =>
      arr.length ? Number((arr.reduce((s, r) => s + (r.rating ?? 0), 0) / arr.length).toFixed(2)) : null;
    return {
      sharedCount: shared.length,
      soulmates,
      splits,
      kariAvg: avg(kariRated),
      emiAvg: avg(emiRated),
    };
  }, [data.reviews]);

  const tabCounts = useMemo(() => {
    const memberSet = new Set<MemberId>(visibleMembers);
    return {
      likes: data.preferences.filter((p) => memberSet.has(p.personId)).length,
      wishlist: data.wishlist.filter(
        (w) => memberSet.has(w.recipientId) && w.status !== 'acquired'
      ).length,
      reviews: data.reviews.filter((r) => memberSet.has(r.authorId)).length,
    };
  }, [data.preferences, data.wishlist, data.reviews, visibleMembers]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % SECTION_TABS.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (idx - 1 + SECTION_TABS.length) % SECTION_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = SECTION_TABS.length - 1;
    else return;

    e.preventDefault();
    const nextTab = SECTION_TABS[nextIdx];
    setActiveTab(nextTab);
    document.getElementById(`profile-tab-${nextTab}`)?.focus();
  };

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
          ? 'reserved as a surprise'
          : nextStatus === 'acquired'
            ? 'got it'
            : 'back on the wishlist';
      onToast?.(`Marked “${item.title}” as ${label}`, () =>
        updateWishlist(item.id, { status: prevStatus, reservedBy: prevReservedBy })
      );
    }
  };

  const handleQuickAddPreference = async (
    e: React.FormEvent,
    personId: MemberId
  ) => {
    e.preventDefault();
    const title = quickPrefDrafts[personId].trim();
    const key = `pref:${personId}`;
    if (!title || savingQuickKey === key) return;
    setSavingQuickKey(key);
    try {
      const created = await createPreference({
        personId,
        title,
        category: quickPrefCats[personId] || 'other',
        note: '',
        tagIds: [],
      });
      if (created) {
        setQuickPrefDrafts((prev) => ({ ...prev, [personId]: '' }));
        onToast?.(`Added “${created.title}” to ${profiles[personId].name}'s cheat sheet`);
      }
    } finally {
      setSavingQuickKey(null);
    }
  };

  const handleQuickAddWishlist = async (
    e: React.FormEvent,
    personId: MemberId
  ) => {
    e.preventDefault();
    const title = quickWishDrafts[personId].trim();
    const key = `wish:${personId}`;
    if (!title || savingQuickKey === key) return;
    setSavingQuickKey(key);
    try {
      const created = await createWishlist({
        recipientId: personId,
        title,
        status: 'pending',
        tagIds: [],
      });
      if (created) {
        setQuickWishDrafts((prev) => ({ ...prev, [personId]: '' }));
        onToast?.(`Added “${created.title}” to ${profiles[personId].name}'s wishlist`);
      }
    } finally {
      setSavingQuickKey(null);
    }
  };

  const renderProfileCard = (personId: MemberId) => {
    const member = profiles[personId];
    const isMe = currentUserId === personId;
    const accentHex = resolveProfileAccentHex(member);
    const bannerHex = resolveProfileBannerHex(member);
    const isFocused = personFocus === personId;

    return (
      <article
        key={personId}
        className={`profile-hero-card ${isFocused ? 'is-focused' : ''}`}
        style={getProfileStyleVars(accentHex, bannerHex)}
      >
        <div className="profile-card-banner">
          {isMe && (
            <button
              type="button"
              className="profile-customize-btn"
              onClick={() => setEditingProfileId(personId)}
            >
              <Palette size={12} aria-hidden="true" />
              Customize
            </button>
          )}
        </div>

        <div className="profile-card-body">
          <div className="profile-card-avatar-slot">
            <MemberAvatar profile={member} size="xl" />
          </div>

          <div className="profile-name-row mt-2">
            <h2 className="profile-name">
              <button
                type="button"
                className="profile-name-btn"
                onClick={() => setPersonFocus(isFocused ? 'both' : personId)}
                aria-pressed={isFocused}
              >
                {member.name}
              </button>
            </h2>
            {isMe && <span className="profile-you-pill">You</span>}
            {isFocused && (
              <span className="ml-auto text-[0.72rem] font-semibold text-ink-muted">
                Focused
              </span>
            )}
          </div>
          {member.shortBio && <p className="profile-bio">{member.shortBio}</p>}
          {(() => {
            const bdayLabel = getBirthdayCountdown(member.birthday);
            return bdayLabel ? (
              <span className="profile-bday-pill">
                <Cake size={11} aria-hidden="true" />
                {bdayLabel}
              </span>
            ) : null;
          })()}
        </div>
      </article>
    );
  };

  const renderLikesSection = (personId: MemberId) => {
    const member = profiles[personId];
    const accentHex = resolveProfileAccentHex(member);
    const personPrefs = data.preferences
      .filter((p) => p.personId === personId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const categoryOrder = new Map(preferenceCategories.map((c, idx) => [c.slug, idx]));
    const groupedMap = new Map<string, PreferenceRecord[]>();
    for (const pref of personPrefs) {
      const slug = pref.category || 'other';
      const bucket = groupedMap.get(slug) ?? [];
      bucket.push(pref);
      groupedMap.set(slug, bucket);
    }

    const groups = Array.from(groupedMap.entries()).sort(
      ([slugA], [slugB]) => (categoryOrder.get(slugA) ?? 999) - (categoryOrder.get(slugB) ?? 999)
    );

    return (
      <section
        key={personId}
        className="profile-section-pane"
        style={getProfileStyleVars(accentHex)}
      >
        <div className="profile-pane-header">
          <div className="flex items-center gap-2 min-w-0">
            <MemberAvatar profile={member} size="sm" />
            <h3 className="profile-pane-title">{member.name}&apos;s cheat sheet</h3>
          </div>
          {personFocus === 'both' && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onOpenEditor({ kind: 'preference', defaultPersonId: personId })}
            >
              <Plus size={13} aria-hidden="true" />
              Details
            </button>
          )}
        </div>

        <form
          className="quick-add-form mb-3"
          onSubmit={(e) => void handleQuickAddPreference(e, personId)}
        >
          <input
            type="text"
            className="quick-add-input"
            value={quickPrefDrafts[personId]}
            onChange={(e) =>
              setQuickPrefDrafts((prev) => ({ ...prev, [personId]: e.target.value }))
            }
            placeholder={`Quick note for ${member.name} (order, size, favorite)...`}
            aria-label={`Quick add preference for ${member.name}`}
          />
          <select
            className="select compact-select !w-auto !max-w-[116px] !min-h-[28px] !py-0.5 text-[0.75rem]"
            aria-label={`Category for ${member.name}'s note`}
            value={quickPrefCats[personId]}
            onChange={(e) =>
              setQuickPrefCats((prev) => ({ ...prev, [personId]: e.target.value }))
            }
          >
            {preferenceCategories.map((cat) => (
              <option key={cat.slug} value={cat.slug}>
                {cat.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="btn btn-secondary btn-sm shrink-0"
            disabled={!quickPrefDrafts[personId].trim() || savingQuickKey === `pref:${personId}`}
          >
            <Plus size={13} aria-hidden="true" />
            Add
          </button>
        </form>

        {personPrefs.length === 0 ? (
          <div className="empty-state" aria-live="polite">
            <div className="empty-state-icon" aria-hidden="true">
              <Heart size={18} />
            </div>
            <p>
              Save {member.name}&apos;s go-to orders, sizes, favorites, or notes to remember.
            </p>
            <div className="empty-state-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenEditor({ kind: 'preference', defaultPersonId: personId })}
              >
                <Plus size={12} />
                Add first note
              </button>
            </div>
          </div>
        ) : (
          <div className={`pref-bento-grid ${personFocus !== 'both' ? 'is-expanded' : ''}`}>
            {groups.map(([catSlug, items]) => {
              const catLabel = getPreferenceCategoryLabel(catSlug);
              return (
                <div key={catSlug} className="pref-bento-card">
                  <div className="pref-bento-header">
                    <span className="pref-bento-cat">{catLabel}</span>
                    <span className="text-[0.72rem] text-ink-muted font-semibold">
                      {items.length}
                    </span>
                  </div>

                  <div className="pref-bento-items">
                    {items.map((pref) => {
                      const linkedSub = pref.subjectId ? subjectMap.get(pref.subjectId) : undefined;
                      return (
                        <article key={pref.id} className="pref-bento-item">
                          <div className="min-w-0 flex-1">
                            <h4 className="pref-item-title">{pref.title}</h4>
                            {pref.note && <p className="pref-item-note">{pref.note}</p>}
                            {(linkedSub || pref.subjectName) && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {linkedSub ? (
                                  <button
                                    type="button"
                                    className="entity-link-pill clickable"
                                    onClick={() => onOpenSubject(linkedSub.id)}
                                  >
                                    <Sparkles size={10} />
                                    {linkedSub.name}
                                  </button>
                                ) : (
                                  <span className="entity-link-pill">{pref.subjectName}</span>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="card-actions reveal-actions">
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => {
                                const text = pref.note ? `${pref.title} — ${pref.note}` : pref.title;
                                void navigator.clipboard?.writeText(text);
                                onToast?.(`Copied “${pref.title}”`);
                              }}
                              aria-label={`Copy ${pref.title}`}
                              title="Copy"
                            >
                              <Copy size={12} />
                            </button>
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
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  const renderWishlistSection = (personId: MemberId) => {
    const member = profiles[personId];
    const isMe = currentUserId === personId;
    const accentHex = resolveProfileAccentHex(member);
    const personWishlist = data.wishlist
      .filter((w) => w.recipientId === personId)
      .sort((a, b) => {
        const rank = (s: WishlistStatus) => (s === 'acquired' ? 1 : 0);
        if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
    const acquiredCount = personWishlist.filter((w) => w.status === 'acquired').length;

    return (
      <section
        key={personId}
        className="profile-section-pane"
        style={getProfileStyleVars(accentHex)}
      >
        <div className="profile-pane-header">
          <div className="flex items-center gap-2 min-w-0">
            <MemberAvatar profile={member} size="sm" />
            <h3 className="profile-pane-title">Gifts for {member.name}</h3>
            {acquiredCount > 0 && (
              <span className="text-[0.74rem] text-ink-muted font-medium">
                · {acquiredCount} got it
              </span>
            )}
          </div>
          {personFocus === 'both' && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onOpenEditor({ kind: 'wishlist', defaultRecipientId: personId })}
            >
              <Plus size={13} aria-hidden="true" />
              Details
            </button>
          )}
        </div>

        <form
          className="quick-add-form mb-3"
          onSubmit={(e) => void handleQuickAddWishlist(e, personId)}
        >
          <input
            type="text"
            className="quick-add-input"
            value={quickWishDrafts[personId]}
            onChange={(e) =>
              setQuickWishDrafts((prev) => ({ ...prev, [personId]: e.target.value }))
            }
            placeholder={`Quick gift idea for ${member.name}...`}
            aria-label={`Quick add gift idea for ${member.name}`}
          />
          <button
            type="submit"
            className="btn btn-secondary btn-sm shrink-0"
            disabled={!quickWishDrafts[personId].trim() || savingQuickKey === `wish:${personId}`}
          >
            <Plus size={13} aria-hidden="true" />
            Add
          </button>
        </form>

        {personWishlist.length === 0 ? (
          <div className="empty-state" aria-live="polite">
            <div className="empty-state-icon" aria-hidden="true">
              <Gift size={18} />
            </div>
            <p>Drop gift ideas for {member.name} here — big or small.</p>
            <div className="empty-state-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenEditor({ kind: 'wishlist', defaultRecipientId: personId })}
              >
                <Plus size={12} />
                Add gift idea
              </button>
            </div>
          </div>
        ) : (
          <div className={`gift-card-grid ${personFocus !== 'both' ? 'is-expanded' : ''}`}>
            {personWishlist.map((item) => {
              const visibleStatus = getVisibleWishlistStatus(item, currentUserId);
              const isAcquired = visibleStatus === 'acquired';
              const isReserved = !discreetWishlist && visibleStatus === 'reserved';
              const safeUrl = normalizeExternalUrl(item.url);

              return (
                <article
                  key={item.id}
                  className={`gift-card ${isAcquired ? 'is-acquired' : ''} ${isReserved ? 'is-reserved' : ''}`}
                >
                  <div className="gift-card-top">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={`gift-status-pill ${
                          isAcquired ? 'got-it' : isReserved ? 'reserved' : 'wanted'
                        }`}
                      >
                        {isAcquired ? (
                          <>
                            <Check size={11} aria-hidden="true" />
                            Got it
                          </>
                        ) : isReserved ? (
                          <>
                            <Gift size={11} aria-hidden="true" />
                            Reserved surprise
                          </>
                        ) : (
                          'Wanted'
                        )}
                      </span>
                      {item.occasion && (
                        <span className="gift-occasion-pill">{item.occasion}</span>
                      )}
                    </div>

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

                  <h4 className="gift-card-title">{item.title}</h4>
                  {item.notes && <p className="gift-card-notes">{item.notes}</p>}

                  {safeUrl && (
                    <div className="mt-1">
                      <a
                        href={safeUrl}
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

                  <div className="gift-card-footer">
                    {!isMe && visibleStatus === 'pending' && (
                      <button
                        type="button"
                        className="btn btn-warm btn-sm"
                        title={`Discreetly reserve (hidden from ${member.name})`}
                        onClick={() => void handleSetWishlistStatus(item, 'reserved')}
                      >
                        <Gift size={12} />
                        Reserve
                      </button>
                    )}
                    {!isMe && isReserved && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => void handleSetWishlistStatus(item, 'pending')}
                      >
                        Release
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        void handleSetWishlistStatus(item, isAcquired ? 'pending' : 'acquired')
                      }
                    >
                      {isAcquired ? (
                        <>
                          <RotateCcw size={12} />
                          Move back
                        </>
                      ) : (
                        <>
                          <Check size={12} />
                          Got it
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  const renderReviewsSection = (personId: MemberId) => {
    const member = profiles[personId];
    const accentHex = resolveProfileAccentHex(member);
    const allPersonReviews = data.reviews
      .filter((r) => r.authorId === personId)
      .sort((a, b) => b.date.localeCompare(a.date));
    const shownReviews = allPersonReviews.slice(0, MAX_RECENT_REVIEWS_PER_PERSON);
    const tasteProfile = computeMemberTasteProfile(data.reviews, subjectMap, personId);
    const maxDist = Math.max(1, ...tasteProfile.distribution);

    return (
      <section
        key={personId}
        className="profile-section-pane"
        style={getProfileStyleVars(accentHex)}
      >
        <div className="profile-pane-header">
          <div className="flex items-center gap-2 min-w-0">
            <MemberAvatar profile={member} size="sm" />
            <h3 className="profile-pane-title">{member.name}&apos;s takes</h3>
          </div>
          {personFocus === 'both' && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onOpenEditor({ kind: 'review', defaultAuthorId: personId })}
            >
              <Plus size={13} aria-hidden="true" />
              Write
            </button>
          )}
        </div>

        {tasteProfile.ratedCount > 0 && (
          <div className="taste-shelf-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[0.74rem] font-bold uppercase tracking-[0.04em] text-ink-muted">
                  Top favorites
                </span>
                {tasteProfile.archetype && (
                  <span className="type-pill">{tasteProfile.archetype}</span>
                )}
              </div>
              {tasteProfile.averageRating !== null && (
                <span className="text-[0.76rem] font-semibold text-ink-secondary tabular-nums">
                  Avg {tasteProfile.averageRating}★ ({tasteProfile.ratedCount})
                </span>
              )}
            </div>

            {tasteProfile.topFavorites.length > 0 && (
              <div className="top-favorites-grid">
                {tasteProfile.topFavorites.map((fav) => {
                  const imgUrl = fav.posterPath
                    ? getTmdbPosterUrl(fav.posterPath, 'w185')
                    : fav.photoUrl;
                  return (
                    <button
                      key={fav.subjectKey}
                      type="button"
                      className="top-favorite-tile"
                      disabled={!fav.subjectId}
                      onClick={() => fav.subjectId && onOpenSubject(fav.subjectId)}
                    >
                      <div className="top-favorite-art">
                        {imgUrl ? (
                          <img src={imgUrl} alt="" loading="lazy" />
                        ) : (
                          <Film size={16} aria-hidden="true" />
                        )}
                      </div>
                      <span className="text-[0.74rem] font-semibold text-ink truncate w-full">
                        {fav.subjectName}
                      </span>
                      <span className="text-[0.7rem] font-bold text-brown tabular-nums">
                        {fav.rating}★
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="rating-sparkbar" aria-label={`${member.name}'s rating distribution`}>
              {tasteProfile.distribution.map((count, i) => {
                const starVal = ((i + 1) * 0.5).toFixed(1);
                const heightPct = count === 0 ? 6 : Math.max(16, Math.round((count / maxDist) * 100));
                return (
                  <div
                    key={starVal}
                    className="rating-sparkbar-col"
                    title={`${starVal}★: ${count}`}
                  >
                    <span
                      className="rating-sparkbar-fill"
                      style={{ height: `${heightPct}%`, opacity: count === 0 ? 0.2 : 0.85 }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {shownReviews.length === 0 ? (
          <div className="empty-state" aria-live="polite">
            <div className="empty-state-icon" aria-hidden="true">
              <Star size={18} />
            </div>
            <p>{member.name} hasn&apos;t posted a review yet.</p>
            <div className="empty-state-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenEditor({ kind: 'review', defaultAuthorId: personId })}
              >
                <Plus size={12} />
                Write first review
              </button>
            </div>
          </div>
        ) : (
          <div className={`profile-reviews-grid ${personFocus !== 'both' ? 'is-expanded' : ''}`}>
            {shownReviews.map((rev) => {
              const linkedSub = rev.subjectId ? subjectMap.get(rev.subjectId) : undefined;
              const isMovie = linkedSub && getSubjectReviewBucket(linkedSub.kind) === 'movies';

              return (
                <article key={rev.id} className="profile-review-card">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {isMovie && (
                      <MoviePoster
                        posterPath={linkedSub.posterPath}
                        title={linkedSub.name}
                        size="sm"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="profile-review-title">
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
                          <span className="text-[0.75rem] text-ink-muted">
                            {formatCalendarDate(rev.date)}
                          </span>
                        </div>
                        <div className="card-actions reveal-actions">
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
                      </div>

                      {rev.rating !== undefined && (
                        <div className="mt-1">
                          <HalfStarDisplay rating={rev.rating} />
                        </div>
                      )}
                      {rev.text && <p className="profile-review-excerpt">{rev.text}</p>}
                    </div>
                  </div>
                </article>
              );
            })}
            {onOpenReviews && allPersonReviews.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm justify-start col-span-full text-blue"
                onClick={onOpenReviews}
              >
                See all {allPersonReviews.length} reviews
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </section>
    );
  };

  const focusedMember = personFocus !== 'both' ? profiles[personFocus] : null;
  const navBarStyle = focusedMember
    ? getProfileStyleVars(resolveProfileAccentHex(focusedMember))
    : undefined;

  const handleSinglePersonAdd = () => {
    if (personFocus === 'both') return;
    if (activeTab === 'likes') {
      onOpenEditor({ kind: 'preference', defaultPersonId: personFocus });
    } else if (activeTab === 'wishlist') {
      onOpenEditor({ kind: 'wishlist', defaultRecipientId: personFocus });
    } else {
      onOpenEditor({ kind: 'review', defaultAuthorId: personFocus });
    }
  };

  const singlePersonAddLabel = focusedMember
    ? activeTab === 'likes'
      ? `Add note for ${focusedMember.name}`
      : activeTab === 'wishlist'
        ? `Add gift for ${focusedMember.name}`
        : `Write review as ${focusedMember.name}`
    : '';

  const tabMeta: Record<
    ProfileSectionTab,
    { label: string; count: number; icon: React.ReactNode }
  > = {
    likes: {
      label: 'Likes & Cheat Sheet',
      count: tabCounts.likes,
      icon: <Heart size={13} aria-hidden="true" />,
    },
    wishlist: {
      label: 'Wishlist',
      count: tabCounts.wishlist,
      icon: <Gift size={13} aria-hidden="true" />,
    },
    reviews: {
      label: 'Reviews',
      count: tabCounts.reviews,
      icon: <Star size={13} aria-hidden="true" />,
    },
  };

  return (
    <div className="profiles-page">
      {/* Light Editorial Couple Masthead */}
      <section className="couple-hero" aria-label={`${recap.year} together`}>
        <div className="couple-hero-main">
          <div className="couple-hero-avatars" aria-hidden="true">
            <MemberAvatar profile={profiles.kari} size="lg" ring />
            <MemberAvatar profile={profiles.emi} size="lg" ring />
          </div>
          <div className="min-w-0">
            <h1 className="page-title">
              {profiles.kari.name} &amp; {profiles.emi.name}
            </h1>
            <p className="couple-hero-stats">
              <span>
                <strong><NumberFlow value={recap.completedEventsCount} /></strong>{' '}
                {recap.completedEventsCount === 1 ? 'memory' : 'memories'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong><NumberFlow value={recap.newPlacesCount} /></strong>{' '}
                {recap.newPlacesCount === 1 ? 'place' : 'places'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong><NumberFlow value={recap.moviesWatchedCount} /></strong>{' '}
                {recap.moviesWatchedCount === 1 ? 'movie' : 'movies'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong><NumberFlow value={pendingEventsCount} /></strong>{' '}
                {pendingEventsCount === 1 ? 'plan' : 'plans'}
              </span>
            </p>
          </div>
        </div>

        <div className="couple-hero-highlights">
          {tasteMatch && (
            <button
              type="button"
              className="couple-highlight-chip blue text-left cursor-pointer transition-colors hover:border-blue"
              onClick={() => setShowTasteModal(true)}
              title="See taste match breakdown"
            >
              <span className="couple-highlight-label">Taste match</span>
              <span className="couple-highlight-value tabular-nums">
                <NumberFlow value={tasteMatch.score} suffix="%" />
                <span className="couple-highlight-score">{tasteMatch.label}</span>
              </span>
            </button>
          )}
          {recap.topRatedTogether && (
            <div className="couple-highlight-chip warm">
              <span className="couple-highlight-label">Top together</span>
              <span className="couple-highlight-value">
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
                <span className="couple-highlight-score">
                  {recap.topRatedTogether.avgRating}★
                </span>
              </span>
            </div>
          )}

          {recap.biggestDisagreement && (
            <div className="couple-highlight-chip blue">
              <span className="couple-highlight-label">Biggest split</span>
              <span className="couple-highlight-value">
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
                <span className="couple-highlight-score">
                  {profiles.kari.name[0]} {recap.biggestDisagreement.kariRating}★ vs{' '}
                  {profiles.emi.name[0]} {recap.biggestDisagreement.emiRating}★
                </span>
              </span>
            </div>
          )}

          <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenTimeline}>
            <CalendarRange size={13} aria-hidden="true" />
            Timeline
            <ArrowRight size={12} aria-hidden="true" />
          </button>
          {onOpenManage && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              title="Manage tags, types & data"
              onClick={onOpenManage}
            >
              <LayoutDashboard size={13} aria-hidden="true" />
              Manage
            </button>
          )}
        </div>
      </section>

      {/* Expressive Customizable Profile Cards */}
      <div className="profile-cards-grid">
        {renderProfileCard('kari')}
        {renderProfileCard('emi')}
      </div>

      {/* Unified Person Focus + Accessible Editorial Section Tabs */}
      <div
        className="profile-nav-bar"
        data-focus={personFocus}
        style={navBarStyle}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="segmented" role="group" aria-label="Show profile content for">
            {([
              ['both', 'Both'],
              ['kari', profiles.kari.name],
              ['emi', profiles.emi.name],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`segmented-btn has-motion-pill ${personFocus === key ? 'active' : ''}`}
                aria-pressed={personFocus === key}
                onClick={() => setPersonFocus(key)}
              >
                {personFocus === key && <SlidingPillBg layoutId="profile-focus-pill" />}
                <span className="segmented-btn-label">{label}</span>
              </button>
            ))}
          </div>

          <div className="profile-section-tabs" role="tablist" aria-label="Profile sections">
            {SECTION_TABS.map((tab, idx) => {
              const info = tabMeta[tab];
              const isSelected = activeTab === tab;
              return (
                <button
                  key={tab}
                  id={`profile-tab-${tab}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`profile-panel-${tab}`}
                  tabIndex={isSelected ? 0 : -1}
                  className={`profile-tab-btn ${isSelected ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                >
                  {info.icon}
                  {info.label}
                  <span className="profile-tab-count">{info.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'wishlist' && (
            <button
              type="button"
              className={`tag-chip ${discreetWishlist ? 'active' : ''}`}
              aria-pressed={discreetWishlist}
              onClick={() => setDiscreetWishlist((v) => !v)}
              title="Hide gift reservations while browsing together on one screen"
            >
              {discreetWishlist ? <EyeOff size={12} /> : <Eye size={12} />}
              {discreetWishlist ? 'Discreet mode' : 'Showing surprises'}
            </button>
          )}
          {focusedMember && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleSinglePersonAdd}
            >
              <Plus size={14} aria-hidden="true" />
              {singlePersonAddLabel}
            </button>
          )}
        </div>
      </div>

      {/* Focused Section Content */}
      <div
        id={`profile-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`profile-tab-${activeTab}`}
        className={`profile-content-grid ${personFocus === 'both' ? 'is-split' : 'is-single'}`}
      >
        {visibleMembers.map((memberId) =>
          activeTab === 'likes'
            ? renderLikesSection(memberId)
            : activeTab === 'wishlist'
              ? renderWishlistSection(memberId)
              : renderReviewsSection(memberId)
        )}
      </div>

      {editingProfileId && (
        <EditProfileModal
          memberId={editingProfileId}
          onClose={() => setEditingProfileId(null)}
          onSaved={(savedName) => onToast?.(`Updated ${savedName}'s profile`)}
        />
      )}

      {showTasteModal && tasteMatch && (
        <Modal titleId="taste-match-modal-title" title="Taste match breakdown" onClose={() => setShowTasteModal(false)}>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[14px] bg-blue-soft/65 border border-blue-border">
              <div>
                <div className="text-[0.72rem] font-bold uppercase tracking-[0.06em] text-ink-muted">
                  Overall compatibility
                </div>
                <div className="font-display text-[1.5rem] font-bold text-ink tabular-nums">
                  {tasteMatch.score}% · {tasteMatch.label}
                </div>
                <div className="text-[0.78rem] text-ink-secondary">
                  Based on {tasteBreakdown.sharedCount} shared rated picks
                </div>
              </div>
              <div className="flex items-center gap-2">
                {tasteBreakdown.kariAvg !== null && (
                  <span className="movie-rating-pill member-rating-pill-kari tabular-nums">
                    {profiles.kari.name} avg {tasteBreakdown.kariAvg}★
                  </span>
                )}
                {tasteBreakdown.emiAvg !== null && (
                  <span className="movie-rating-pill member-rating-pill-emi tabular-nums">
                    {profiles.emi.name} avg {tasteBreakdown.emiAvg}★
                  </span>
                )}
              </div>
            </div>

            {tasteBreakdown.soulmates.length > 0 && (
              <div>
                <h4 className="m-0 mb-2 font-display text-[0.92rem] font-bold text-ink">
                  Both loved it (≤ 0.5★ apart)
                </h4>
                <div className="flex flex-col gap-1.5">
                  {tasteBreakdown.soulmates.slice(0, 6).map((item) => (
                    <div
                      key={item.subjectName}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-surface-tint border border-border text-[0.83rem]"
                    >
                      {item.subjectId ? (
                        <button
                          type="button"
                          className="card-title-btn font-semibold text-ink truncate"
                          onClick={() => {
                            setShowTasteModal(false);
                            onOpenSubject(item.subjectId!);
                          }}
                        >
                          {item.subjectName}
                        </button>
                      ) : (
                        <span className="font-semibold text-ink truncate">{item.subjectName}</span>
                      )}
                      <span className="text-[0.76rem] text-ink-secondary shrink-0 tabular-nums">
                        {profiles.kari.name[0]} {item.kari}★ · {profiles.emi.name[0]} {item.emi}★
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tasteBreakdown.splits.length > 0 && (
              <div>
                <h4 className="m-0 mb-2 font-display text-[0.92rem] font-bold text-ink">
                  Biggest splits (≥ 1.5★ apart)
                </h4>
                <div className="flex flex-col gap-1.5">
                  {tasteBreakdown.splits.slice(0, 5).map((item) => (
                    <div
                      key={item.subjectName}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-surface-tint border border-border text-[0.83rem]"
                    >
                      {item.subjectId ? (
                        <button
                          type="button"
                          className="card-title-btn font-semibold text-ink truncate"
                          onClick={() => {
                            setShowTasteModal(false);
                            onOpenSubject(item.subjectId!);
                          }}
                        >
                          {item.subjectName}
                        </button>
                      ) : (
                        <span className="font-semibold text-ink truncate">{item.subjectName}</span>
                      )}
                      <span className="text-[0.76rem] text-brown font-semibold shrink-0 tabular-nums">
                        {profiles.kari.name[0]} {item.kari}★ vs {profiles.emi.name[0]} {item.emi}★
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};
