import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CalendarRange,
  Check,
  CheckCircle2,
  ExternalLink,
  Gift,
  Heart,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sliders,
  Star,
  Tag,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import { useStore } from '../data/store';
import type {
  EventRecord,
  MemberId,
  PreferenceCategory,
  ReviewBucket,
  SubjectKind,
  TaxonomyRecord,
  WishlistRecord,
} from '../types/domain';
import { formatCalendarDate, formatEventDateTime } from '../utils/dates';
import { getLocationHref, normalizeExternalUrl } from '../utils/links';
import { EditProfileModal } from './EditProfileModal';
import type { EditorState } from './EntityFormModal';

type ManageSection = 'tags' | 'types' | 'events' | 'subjects' | 'reviews' | 'preferences' | 'wishlist';

const REVIEW_BUCKET_OPTIONS: Array<{ value: ReviewBucket; label: string }> = [
  { value: 'food', label: 'Food & Drinks' },
  { value: 'movies', label: 'Movies & Shows' },
  { value: 'places', label: 'Places' },
  { value: 'other', label: 'Other' },
];

interface DeletePrompt {
  title: string;
  typeLabel: string;
  detailMessage?: string;
  onConfirm: () => Promise<boolean>;
}

interface AdminDashboardProps {
  onOpenSubject: (subjectId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onRequestDelete: (prompt: DeletePrompt) => void;
  onToast: (
    message: string,
    onUndo?: () => Promise<boolean>,
    action?: { label: string; onClick: () => void }
  ) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onOpenSubject,
  onOpenEditor,
  onRequestDelete,
  onToast,
}) => {
  const {
    data,
    profiles,
    currentUserId,
    isLocalDemo,
    dataLoading,
    refreshData,
    resetDemoData,
    createTag,
    renameTag,
    deleteTag,
    subjectTypes,
    preferenceCategories,
    getSubjectTypeLabel,
    getPreferenceCategoryLabel,
    createTaxonomy,
    updateTaxonomy,
    deleteTaxonomy,
    toggleEventStatus,
    deleteEvent,
    deleteSubject,
    deleteReview,
    deletePreference,
    updateWishlist,
    deleteWishlist,
  } = useStore();

  const [section, setSection] = useState<ManageSection>('tags');
  const [query, setQuery] = useState('');
  const [editingProfileId, setEditingProfileId] = useState<MemberId | null>(null);

  // Section-specific lightweight filters
  const [eventFilter, setEventFilter] = useState<'all' | 'pending' | 'done' | 'someday'>('all');
  const [subjectKindFilter, setSubjectKindFilter] = useState<'all' | SubjectKind>('all');
  const [memberFilter, setMemberFilter] = useState<'all' | MemberId>('all');
  const [prefCategoryFilter, setPrefCategoryFilter] = useState<'all' | PreferenceCategory>('all');
  const [wishStatusFilter, setWishStatusFilter] = useState<'all' | 'pending' | 'acquired'>('all');

  // Inline Tag management state
  const [newTagName, setNewTagName] = useState('');
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editingTagValue, setEditingTagValue] = useState('');
  const [tagBusy, setTagBusy] = useState(false);

  // Inline Taxonomy (Types & Categories) management state
  const [newSubjectTypeLabel, setNewSubjectTypeLabel] = useState('');
  const [newSubjectTypeBucket, setNewSubjectTypeBucket] = useState<ReviewBucket>('other');
  const [newPrefCatLabel, setNewPrefCatLabel] = useState('');
  const [editingTaxId, setEditingTaxId] = useState<string | null>(null);
  const [editingTaxLabel, setEditingTaxLabel] = useState('');
  const [editingTaxBucket, setEditingTaxBucket] = useState<ReviewBucket>('other');
  const [taxBusy, setTaxBusy] = useState(false);
  const [subjectTypeError, setSubjectTypeError] = useState<string | null>(null);
  const [preferenceCategoryError, setPreferenceCategoryError] = useState<string | null>(null);

  const tagMap = useMemo(() => new Map(data.tags.map((t) => [t.id, t])), [data.tags]);
  const subjectMap = useMemo(() => new Map(data.subjects.map((s) => [s.id, s])), [data.subjects]);
  const eventMap = useMemo(() => new Map(data.events.map((e) => [e.id, e])), [data.events]);

  // Usage breakdown per tag across all 5 card tables
  const tagUsage = useMemo(() => {
    const map = new Map<
      string,
      { total: number; events: number; subjects: number; reviews: number; prefs: number; wish: number }
    >();
    const bump = (tid: string, key: 'events' | 'subjects' | 'reviews' | 'prefs' | 'wish') => {
      const cur = map.get(tid) ?? { total: 0, events: 0, subjects: 0, reviews: 0, prefs: 0, wish: 0 };
      cur.total += 1;
      cur[key] += 1;
      map.set(tid, cur);
    };
    data.events.forEach((e) => e.tagIds.forEach((tid) => bump(tid, 'events')));
    data.subjects.forEach((s) => s.tagIds.forEach((tid) => bump(tid, 'subjects')));
    data.reviews.forEach((r) => r.tagIds.forEach((tid) => bump(tid, 'reviews')));
    data.preferences.forEach((p) => p.tagIds.forEach((tid) => bump(tid, 'prefs')));
    data.wishlist.forEach((w) => w.tagIds.forEach((tid) => bump(tid, 'wish')));
    return map;
  }, [data]);

  const q = query.trim().toLowerCase();

  const kpis = useMemo(() => {
    const unusedTags = data.tags.filter((t) => (tagUsage.get(t.id)?.total ?? 0) === 0).length;
    const pendingPlans = data.events.filter((e) => e.status === 'pending').length;
    const somedayPlans = data.events.filter((e) => e.status === 'pending' && !e.date).length;
    const pendingWishes = data.wishlist.filter((w) => w.status !== 'acquired').length;
    return [
      {
        id: 'tags' as const,
        label: 'Tags',
        count: data.tags.length,
        sub: unusedTags > 0 ? `${unusedTags} unused` : 'All in use',
        icon: Tag,
      },
      {
        id: 'types' as const,
        label: 'Types',
        count: subjectTypes.length + preferenceCategories.length,
        sub: `${subjectTypes.length} item · ${preferenceCategories.length} pref`,
        icon: Sliders,
      },
      {
        id: 'events' as const,
        label: 'Events',
        count: data.events.length,
        sub: somedayPlans > 0 ? `${pendingPlans} pending · ${somedayPlans} someday` : `${pendingPlans} pending`,
        icon: CalendarRange,
      },
      {
        id: 'subjects' as const,
        label: 'Places & Items',
        count: data.subjects.length,
        sub: `${data.subjects.filter((s) => s.kind === 'place').length} places`,
        icon: Bookmark,
      },
      {
        id: 'reviews' as const,
        label: 'Reviews',
        count: data.reviews.length,
        sub: `${data.reviews.filter((r) => r.authorId === 'kari').length} ${profiles.kari.name} · ${data.reviews.filter((r) => r.authorId === 'emi').length} ${profiles.emi.name}`,
        icon: Star,
      },
      {
        id: 'preferences' as const,
        label: 'Preferences',
        count: data.preferences.length,
        sub: `${data.preferences.filter((p) => p.personId === 'kari').length} ${profiles.kari.name} · ${data.preferences.filter((p) => p.personId === 'emi').length} ${profiles.emi.name}`,
        icon: Heart,
      },
      {
        id: 'wishlist' as const,
        label: 'Wishlist',
        count: data.wishlist.length,
        sub: `${pendingWishes} open`,
        icon: Gift,
      },
    ];
  }, [data, profiles, tagUsage, subjectTypes.length, preferenceCategories.length]);

  const handleSwitchSection = (next: ManageSection) => {
    setSection(next);
    setQuery('');
    setEditingTagId(null);
    setEditingTaxId(null);
  };

  // --- Taxonomy actions ---
  const handleCreateSubjectType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectTypeLabel.trim() || taxBusy) return;
    setTaxBusy(true);
    setSubjectTypeError(null);
    try {
      const created = await createTaxonomy('subject_kind', newSubjectTypeLabel, newSubjectTypeBucket);
      if (created) {
        setNewSubjectTypeLabel('');
        setNewSubjectTypeBucket('other');
        onToast(`Added type “${created.label}”`);
      } else {
        setSubjectTypeError('Could not save that type. Check your connection or database setup.');
      }
    } finally {
      setTaxBusy(false);
    }
  };

  const handleCreatePrefCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrefCatLabel.trim() || taxBusy) return;
    setTaxBusy(true);
    setPreferenceCategoryError(null);
    try {
      const created = await createTaxonomy('preference_category', newPrefCatLabel);
      if (created) {
        setNewPrefCatLabel('');
        onToast(`Added category “${created.label}”`);
      } else {
        setPreferenceCategoryError('Could not save that category. Check your connection or database setup.');
      }
    } finally {
      setTaxBusy(false);
    }
  };

  const handleSaveTaxonomy = async (tax: TaxonomyRecord) => {
    const clean = editingTaxLabel.trim();
    if (!clean || taxBusy) return;
    setTaxBusy(true);
    try {
      const ok = await updateTaxonomy(tax.id, {
        label: clean,
        reviewBucket: tax.groupKey === 'subject_kind' ? editingTaxBucket : undefined,
      });
      if (ok) {
        setEditingTaxId(null);
        onToast(`Updated “${clean}” everywhere`);
      }
    } finally {
      setTaxBusy(false);
    }
  };

  // --- Tag actions ---
  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim() || tagBusy) return;
    setTagBusy(true);
    try {
      const created = await createTag(newTagName);
      if (created) {
        setNewTagName('');
        onToast(`Created tag #${created.name}`);
      }
    } finally {
      setTagBusy(false);
    }
  };

  const handleRenameTag = async (tagId: string, oldName: string) => {
    const clean = editingTagValue.trim().toLowerCase().replace(/^#+/, '');
    if (!clean || tagBusy) return;
    if (clean === oldName.toLowerCase()) {
      setEditingTagId(null);
      return;
    }
    const count = tagUsage.get(tagId)?.total ?? 0;
    const cardLabel = count === 1 ? '1 card' : `${count} cards`;
    setTagBusy(true);
    try {
      const res = await renameTag(tagId, clean);
      if (res.ok) {
        setEditingTagId(null);
        if (res.mergedInto) {
          onToast(`Merged #${oldName} into #${res.mergedInto} across ${cardLabel}`);
        } else {
          onToast(`Renamed #${oldName} → #${clean} across ${cardLabel}`);
        }
      }
    } finally {
      setTagBusy(false);
    }
  };

  // --- Filtered datasets ---
  const filteredTags = useMemo(
    () =>
      data.tags
        .filter((t) => !q || t.name.toLowerCase().includes(q))
        .sort((a, b) => {
          const ca = tagUsage.get(a.id)?.total ?? 0;
          const cb = tagUsage.get(b.id)?.total ?? 0;
          if (cb !== ca) return cb - ca;
          return a.name.localeCompare(b.name);
        }),
    [data.tags, q, tagUsage]
  );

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
          s.name.toLowerCase().includes(q) ||
          (s.notes?.toLowerCase().includes(q) ?? false) ||
          (s.location?.toLowerCase().includes(q) ?? false) ||
          getSubjectTypeLabel(s.kind).toLowerCase().includes(q)
        );
      }),
    [data.subjects, subjectKindFilter, q, getSubjectTypeLabel]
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
              onClick={() => {
                setSection('tags');
                setQuery(t.name);
              }}
              title={`Manage #${t.name}`}
            >
              #{t.name}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="compact-page-bar">
        <div>
          <h1 className="page-title">Manage Space</h1>
          <p className="m-0 mt-0.5 text-[0.84rem] text-ink-secondary">
            Shared admin dashboard for {profiles.kari.name} &amp; {profiles.emi.name} — edit,
            rename, organize, or delete anything in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void refreshData()}
            disabled={dataLoading}
            title="Refresh data"
          >
            <RefreshCw size={13} className={dataLoading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setEditingProfileId(currentUserId ?? 'kari')}
          >
            <UserCog size={13} />
            Edit profile
          </button>
          {isLocalDemo && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                resetDemoData();
                onToast('Reset local demo data to defaults');
              }}
            >
              <RotateCcw size={13} />
              Reset demo
            </button>
          )}
        </div>
      </div>

      {/* Overview KPI Bento */}
      <section className="grid grid-cols-7 gap-2.5 max-[1080px]:grid-cols-4 max-[540px]:grid-cols-2" aria-label="Space overview">
        {kpis.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSwitchSection(item.id)}
              className={`text-left rounded-[16px] p-3.5 border transition-all duration-150 ${
                active
                  ? 'bg-blue-soft/70 border-blue text-ink shadow-soft'
                  : 'bg-surface border-border hover:border-border-strong hover:bg-surface-tint/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 text-ink-muted mb-1">
                <span className="text-[0.75rem] font-semibold truncate">{item.label}</span>
                <Icon size={14} className={active ? 'text-blue shrink-0' : 'shrink-0'} />
              </div>
              <div className="font-display text-[1.45rem] font-bold leading-none text-ink">
                {item.count}
              </div>
              <div className="mt-1.5 text-[0.72rem] text-ink-muted truncate">{item.sub}</div>
            </button>
          );
        })}
      </section>

      {/* Toolbar: Search + Filters + Quick Add */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="search-input-wrap">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Filter ${kpis.find((k) => k.id === section)?.label.toLowerCase()}...`}
              aria-label="Filter items in dashboard"
            />
          </div>

          {section === 'events' && (
            <div className="segmented segmented-compact" role="group" aria-label="Filter events">
              {(
                [
                  ['all', 'All'],
                  ['pending', 'Pending'],
                  ['someday', 'Someday'],
                  ['done', 'Done'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className={`segmented-btn ${eventFilter === val ? 'active' : ''}`}
                  onClick={() => setEventFilter(val)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {section === 'subjects' && (
            <select
              className="select compact-select"
              value={subjectKindFilter}
              onChange={(e) => setSubjectKindFilter(e.target.value as 'all' | SubjectKind)}
              aria-label="Filter items by type"
            >
              <option value="all">All types</option>
              {subjectTypes.map((t) => (
                <option key={t.slug} value={t.slug}>
                  {t.label}
                </option>
              ))}
            </select>
          )}

          {(section === 'reviews' || section === 'preferences' || section === 'wishlist') && (
            <div className="segmented segmented-compact" role="group" aria-label="Filter by person">
              {(
                [
                  ['all', 'Both'],
                  ['kari', profiles.kari.name],
                  ['emi', profiles.emi.name],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className={`segmented-btn ${memberFilter === val ? 'active' : ''}`}
                  onClick={() => setMemberFilter(val)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {section === 'preferences' && (
            <select
              className="select compact-select"
              value={prefCategoryFilter}
              onChange={(e) => setPrefCategoryFilter(e.target.value as 'all' | PreferenceCategory)}
              aria-label="Filter preferences by category"
            >
              <option value="all">All categories</option>
              {preferenceCategories.map((cat) => (
                <option key={cat.slug} value={cat.slug}>
                  {cat.label}
                </option>
              ))}
            </select>
          )}

          {section === 'wishlist' && (
            <div className="segmented segmented-compact" role="group" aria-label="Filter wishlist status">
              {(
                [
                  ['all', 'All'],
                  ['pending', 'Open'],
                  ['acquired', 'Acquired'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className={`segmented-btn ${wishStatusFilter === val ? 'active' : ''}`}
                  onClick={() => setWishStatusFilter(val)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Section-matched primary create button */}
        {section === 'events' && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenEditor({ kind: 'event', defaultStatus: 'pending' })}
          >
            <Plus size={14} />
            New plan
          </button>
        )}
        {section === 'subjects' && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenEditor({ kind: 'subject' })}
          >
            <Plus size={14} />
            New item
          </button>
        )}
        {section === 'reviews' && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenEditor({ kind: 'review' })}
          >
            <Plus size={14} />
            New review
          </button>
        )}
        {section === 'preferences' && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenEditor({ kind: 'preference', defaultPersonId: currentUserId ?? 'kari' })}
          >
            <Plus size={14} />
            New preference
          </button>
        )}
        {section === 'wishlist' && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenEditor({ kind: 'wishlist', defaultRecipientId: currentUserId ?? 'kari' })}
          >
            <Plus size={14} />
            New wishlist item
          </button>
        )}
      </div>

      {/* ---------- SECTION: TYPES & CATEGORIES (100% Editable without Code) ---------- */}
      {section === 'types' && (
        <div className="space-y-6">
          {/* Group A: Item & Review Types */}
          <div className="space-y-3">
            <div className="bg-surface border border-border rounded-[16px] p-4 shadow-soft flex flex-col gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-[0.98rem] font-semibold m-0 text-ink">
                  Item &amp; Review Types
                </h2>
                <p className="m-0 mt-0.5 text-[0.8rem] text-ink-secondary">
                  Customize the types available when saving items or writing reviews (e.g. Board Game, Anime, Dessert). Renaming updates every card live.
                </p>
              </div>
              <form className="flex flex-wrap items-center gap-2" onSubmit={handleCreateSubjectType}>
                <input
                  type="text"
                  className="input !py-1.5 !px-3 !w-44 !rounded-full text-[0.84rem]"
                  value={newSubjectTypeLabel}
                  onChange={(e) => {
                    setNewSubjectTypeLabel(e.target.value);
                    setSubjectTypeError(null);
                  }}
                  placeholder="New type (e.g. Anime)..."
                  aria-label="New item type name"
                />
                <select
                  className="select compact-select"
                  value={newSubjectTypeBucket}
                  onChange={(e) => setNewSubjectTypeBucket(e.target.value as ReviewBucket)}
                  aria-label="Reviews tab filter bucket"
                >
                  {REVIEW_BUCKET_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Reviews: {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={taxBusy || !newSubjectTypeLabel.trim()}
                >
                  <Plus size={13} />
                  Add type
                </button>
              </form>
              {subjectTypeError && <div className="form-error" role="alert">{subjectTypeError}</div>}
            </div>

            <div className="compact-list">
              {subjectTypes
                .filter((t) => !q || t.label.toLowerCase().includes(q) || t.slug.includes(q))
                .map((tax) => {
                  const usageCount = data.subjects.filter((s) => s.kind === tax.slug).length;
                  const bucketLabel =
                    REVIEW_BUCKET_OPTIONS.find((o) => o.value === (tax.reviewBucket ?? 'other'))?.label ??
                    'Other';
                  return (
                    <div key={tax.id} className="compact-row items-center">
                      {editingTaxId === tax.id ? (
                        <form
                          className="flex flex-wrap items-center gap-2 flex-1"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleSaveTaxonomy(tax);
                          }}
                        >
                          <input
                            className="input !py-1 !px-2.5 !w-48 text-[0.86rem]"
                            value={editingTaxLabel}
                            onChange={(e) => setEditingTaxLabel(e.target.value)}
                            aria-label={`Rename ${tax.label}`}
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingTaxId(null);
                            }}
                          />
                          <select
                            className="select compact-select"
                            value={editingTaxBucket}
                            onChange={(e) => setEditingTaxBucket(e.target.value as ReviewBucket)}
                            aria-label="Reviews bucket"
                          >
                            {REVIEW_BUCKET_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                Reviews: {opt.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="submit"
                            className="btn btn-primary btn-sm"
                            disabled={taxBusy || !editingTaxLabel.trim()}
                          >
                            <Check size={13} />
                            Save
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setEditingTaxId(null)}
                          >
                            <X size={13} />
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <>
                          <div className="compact-row-main">
                            <div className="compact-row-headline">
                              <span className="font-display font-semibold text-[0.95rem] text-ink">
                                {tax.label}
                              </span>
                              <span className="section-count">
                                {usageCount} {usageCount === 1 ? 'item' : 'items'}
                              </span>
                              {tax.isSystem && <span className="type-pill">Built-in</span>}
                            </div>
                            <div className="compact-row-meta-line">
                              <span>Reviews filter: {bucketLabel}</span>
                            </div>
                          </div>
                          <div className="compact-row-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setEditingTaxId(tax.id);
                                setEditingTaxLabel(tax.label);
                                setEditingTaxBucket(tax.reviewBucket ?? 'other');
                              }}
                            >
                              <Pencil size={12} />
                              Edit
                            </button>
                            {!tax.isSystem ? (
                              <button
                                type="button"
                                className="icon-btn danger"
                                aria-label={`Delete ${tax.label}`}
                                title="Delete type"
                                onClick={() =>
                                  onRequestDelete({
                                    title: tax.label,
                                    typeLabel: 'Item type',
                                    detailMessage:
                                      usageCount > 0
                                        ? `${usageCount} ${usageCount === 1 ? 'item' : 'items'} using “${tax.label}” will safely move to “Other” — no cards will be deleted.`
                                        : 'No items currently use this type.',
                                    onConfirm: () => deleteTaxonomy(tax.id),
                                  })
                                }
                              >
                                <Trash2 size={14} />
                              </button>
                            ) : (
                              <span className="w-7 h-7 inline-block shrink-0" aria-hidden="true" />
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Group B: Preference Categories */}
          <div className="space-y-3">
            <div className="bg-surface border border-border rounded-[16px] p-4 shadow-soft flex flex-col gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-[0.98rem] font-semibold m-0 text-ink">
                  Preference Categories
                </h2>
                <p className="m-0 mt-0.5 text-[0.8rem] text-ink-secondary">
                  Edit or add categories for {profiles.kari.name} &amp; {profiles.emi.name}&apos;s preferences (e.g. Music, Skincare, Travel).
                </p>
              </div>
              <form className="flex flex-wrap items-center gap-2" onSubmit={handleCreatePrefCategory}>
                <input
                  type="text"
                  className="input !py-1.5 !px-3 !w-48 !rounded-full text-[0.84rem]"
                  value={newPrefCatLabel}
                  onChange={(e) => {
                    setNewPrefCatLabel(e.target.value);
                    setPreferenceCategoryError(null);
                  }}
                  placeholder="New category..."
                  aria-label="New preference category name"
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={taxBusy || !newPrefCatLabel.trim()}
                >
                  <Plus size={13} />
                  Add category
                </button>
              </form>
              {preferenceCategoryError && (
                <div className="form-error" role="alert">
                  {preferenceCategoryError}
                </div>
              )}
            </div>

            <div className="compact-list">
              {preferenceCategories
                .filter((c) => !q || c.label.toLowerCase().includes(q) || c.slug.includes(q))
                .map((cat) => {
                  const usageCount = data.preferences.filter(
                    (p) => (p.category ?? 'other') === cat.slug
                  ).length;
                  return (
                    <div key={cat.id} className="compact-row items-center">
                      {editingTaxId === cat.id ? (
                        <form
                          className="flex flex-wrap items-center gap-2 flex-1"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleSaveTaxonomy(cat);
                          }}
                        >
                          <input
                            className="input !py-1 !px-2.5 !w-56 text-[0.86rem]"
                            value={editingTaxLabel}
                            onChange={(e) => setEditingTaxLabel(e.target.value)}
                            aria-label={`Rename ${cat.label}`}
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingTaxId(null);
                            }}
                          />
                          <button
                            type="submit"
                            className="btn btn-primary btn-sm"
                            disabled={taxBusy || !editingTaxLabel.trim()}
                          >
                            <Check size={13} />
                            Save
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setEditingTaxId(null)}
                          >
                            <X size={13} />
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <>
                          <div className="compact-row-main">
                            <div className="compact-row-headline">
                              <span className="font-display font-semibold text-[0.95rem] text-ink">
                                {cat.label}
                              </span>
                              <span className="section-count">
                                {usageCount} {usageCount === 1 ? 'pref' : 'prefs'}
                              </span>
                              {cat.isSystem && <span className="type-pill">Built-in</span>}
                            </div>
                          </div>
                          <div className="compact-row-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setEditingTaxId(cat.id);
                                setEditingTaxLabel(cat.label);
                              }}
                            >
                              <Pencil size={12} />
                              Rename
                            </button>
                            {!cat.isSystem ? (
                              <button
                                type="button"
                                className="icon-btn danger"
                                aria-label={`Delete ${cat.label}`}
                                title="Delete category"
                                onClick={() =>
                                  onRequestDelete({
                                    title: cat.label,
                                    typeLabel: 'Preference category',
                                    detailMessage:
                                      usageCount > 0
                                        ? `${usageCount} ${usageCount === 1 ? 'preference' : 'preferences'} in “${cat.label}” will safely move to “Other”.`
                                        : 'No preferences currently use this category.',
                                    onConfirm: () => deleteTaxonomy(cat.id),
                                  })
                                }
                              >
                                <Trash2 size={14} />
                              </button>
                            ) : (
                              <span className="w-7 h-7 inline-block shrink-0" aria-hidden="true" />
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* ---------- SECTION 1: TAGS (Cascading Rename + Merge) ---------- */}
      {section === 'tags' && (
        <div className="space-y-3">
          <div className="bg-surface border border-border rounded-[16px] p-4 shadow-soft flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-[0.98rem] font-semibold m-0 text-ink">
                Cascading tag editor
              </h2>
              <p className="m-0 mt-0.5 text-[0.8rem] text-ink-secondary">
                Rename any tag (e.g. <code>#snacks</code> → <code>#snack</code>) to update every
                tagged card automatically. Renaming to an existing tag merges them cleanly.
              </p>
            </div>
            <form className="flex items-center gap-2 shrink-0" onSubmit={handleCreateTag}>
              <input
                type="text"
                className="input !py-1.5 !px-3 !w-48 !rounded-full text-[0.84rem]"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="New tag name..."
                aria-label="New tag name"
              />
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={tagBusy || !newTagName.trim()}
              >
                <Plus size={13} />
                Create
              </button>
            </form>
          </div>

          {filteredTags.length === 0 ? (
            <div className="empty-state">
              <h3>No tags found</h3>
              <p>Create a shared tag above to start organizing plans, reviews, and wishlist items.</p>
            </div>
          ) : (
            <div className="compact-list">
              {filteredTags.map((tag) => {
                const stats = tagUsage.get(tag.id) ?? {
                  total: 0,
                  events: 0,
                  subjects: 0,
                  reviews: 0,
                  prefs: 0,
                  wish: 0,
                };
                const parts: string[] = [];
                if (stats.events) parts.push(`${stats.events} ${stats.events === 1 ? 'event' : 'events'}`);
                if (stats.subjects) parts.push(`${stats.subjects} ${stats.subjects === 1 ? 'place/item' : 'places/items'}`);
                if (stats.reviews) parts.push(`${stats.reviews} ${stats.reviews === 1 ? 'review' : 'reviews'}`);
                if (stats.prefs) parts.push(`${stats.prefs} ${stats.prefs === 1 ? 'pref' : 'prefs'}`);
                if (stats.wish) parts.push(`${stats.wish} wishlist`);

                return (
                  <div key={tag.id} className="compact-row items-center">
                    {editingTagId === tag.id ? (
                      <form
                        className="flex flex-wrap items-center gap-2 flex-1"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenameTag(tag.id, tag.name);
                        }}
                      >
                        <input
                          className="input !py-1 !px-2.5 !w-56 text-[0.86rem]"
                          value={editingTagValue}
                          onChange={(e) => setEditingTagValue(e.target.value)}
                          aria-label={`Rename #${tag.name}`}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setEditingTagId(null);
                          }}
                        />
                        <button
                          type="submit"
                          className="btn btn-primary btn-sm"
                          disabled={tagBusy || !editingTagValue.trim()}
                        >
                          <Check size={13} />
                          Save &amp; cascade
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setEditingTagId(null)}
                        >
                          <X size={13} />
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <>
                        <div className="compact-row-main">
                          <div className="compact-row-headline">
                            <span className="font-display font-semibold text-[0.96rem] text-ink">
                              #{tag.name}
                            </span>
                            <span className="section-count">
                              {stats.total} {stats.total === 1 ? 'card' : 'cards'}
                            </span>
                          </div>
                          <div className="compact-row-meta-line">
                            {parts.length > 0 ? parts.join(' · ') : 'Not used on any card yet'}
                          </div>
                        </div>

                        <div className="compact-row-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setEditingTagId(tag.id);
                              setEditingTagValue(tag.name);
                            }}
                          >
                            <Pencil size={12} />
                            Rename
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger"
                            aria-label={`Delete #${tag.name}`}
                            title="Delete tag"
                            onClick={() =>
                              onRequestDelete({
                                title: `#${tag.name}`,
                                typeLabel: 'Shared tag',
                                detailMessage:
                                  stats.total > 0
                                    ? `Removing #${tag.name} unlinks it from ${stats.total} ${stats.total === 1 ? 'card' : 'cards'} without deleting the cards themselves.`
                                    : 'This tag is not currently used on any cards.',
                                onConfirm: () => deleteTag(tag.id),
                              })
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ---------- SECTION 2: EVENTS & PLANS ---------- */}
      {section === 'events' && (
        filteredEvents.length === 0 ? (
          <div className="empty-state">
            <h3>No events or plans match</h3>
            <p>Try clearing the filter or create a new plan.</p>
          </div>
        ) : (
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
        )
      )}

      {/* ---------- SECTION 3: PLACES, MOVIES & ITEMS ---------- */}
      {section === 'subjects' && (
        filteredSubjects.length === 0 ? (
          <div className="empty-state">
            <h3>No places or items match</h3>
            <p>Adjust your search or add a new place, dish, or movie.</p>
          </div>
        ) : (
          <div className="compact-list">
            {filteredSubjects.map((sub) => {
              const parent = sub.parentPlaceId ? subjectMap.get(sub.parentPlaceId) : undefined;
              const revCount = data.reviews.filter((r) => r.subjectId === sub.id).length;
              const locHref = sub.location ? getLocationHref(sub.location) : undefined;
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
                        {sub.name}
                      </button>
                    </div>
                    <div className="compact-row-meta-line">
                      {parent && <span>At {parent.name}</span>}
                      {parent && revCount > 0 && <span>·</span>}
                      <span>
                        {revCount} {revCount === 1 ? 'review' : 'reviews'}
                      </span>
                      {locHref && (
                        <>
                          <span>·</span>
                          <a
                            href={locHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-place-link"
                          >
                            <MapPin size={11} />
                            Map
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
        )
      )}

      {/* ---------- SECTION 4: REVIEWS ---------- */}
      {section === 'reviews' && (
        filteredReviews.length === 0 ? (
          <div className="empty-state">
            <h3>No reviews match</h3>
            <p>Try another filter or write a new review.</p>
          </div>
        ) : (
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
        )
      )}

      {/* ---------- SECTION 5: PREFERENCES ---------- */}
      {section === 'preferences' && (
        filteredPreferences.length === 0 ? (
          <div className="empty-state">
            <h3>No preferences match</h3>
            <p>Save favorite orders, sizes, or dislikes so you both remember them.</p>
          </div>
        ) : (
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
        )
      )}

      {/* ---------- SECTION 6: WISHLIST ---------- */}
      {section === 'wishlist' && (
        filteredWishlist.length === 0 ? (
          <div className="empty-state">
            <h3>No wishlist items match</h3>
            <p>Add gift ideas or links for either of you.</p>
          </div>
        ) : (
          <div className="compact-list">
            {filteredWishlist.map((wish) => {
              // Keep partner's surprise reservation discreet from the recipient
              const hideReservation =
                wish.status === 'reserved' &&
                wish.recipientId === currentUserId &&
                wish.reservedBy !== currentUserId;
              const visibleStatus = hideReservation ? 'pending' : wish.status;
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
        )
      )}

      {editingProfileId && (
        <EditProfileModal
          memberId={editingProfileId}
          onClose={() => setEditingProfileId(null)}
          onSaved={(savedName) => onToast(`Updated ${savedName}'s profile`)}
        />
      )}
    </div>
  );
};
