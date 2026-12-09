import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CalendarRange,
  Gift,
  Heart,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sliders,
  Star,
  Tag,
  UserCog,
} from 'lucide-react';
import { useStore } from '../data/store';
import type { MemberId, PreferenceCategory, SubjectKind } from '../types/domain';
import { findDuplicateSubjectGroups } from '../utils/duplicateMerge';
import { downloadBackupJson } from '../utils/exportBackup';
import { getSubjectPlaceContext } from '../utils/reviewLinking';
import { EditProfileModal } from './EditProfileModal';
import type { EditorState } from './EntityFormModal';
import { AdminTaxonomySection } from './admin/AdminTaxonomySection';
import { AdminTagsSection, type TagUsageStats } from './admin/AdminTagsSection';
import { AdminRecordsSection } from './admin/AdminRecordsSection';
import {
  AdminMaintenanceSection,
  type DuplicateGroupView,
} from './admin/AdminMaintenanceSection';

type ManageSection =
  | 'tags'
  | 'types'
  | 'maintenance'
  | 'events'
  | 'subjects'
  | 'reviews'
  | 'preferences'
  | 'wishlist';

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
    subjectTypes,
    preferenceCategories,
    getSubjectTypeLabel,
    mergeSubjects,
  } = useStore();

  const [section, setSection] = useState<ManageSection>('tags');
  const [query, setQuery] = useState('');
  const [editingProfileId, setEditingProfileId] = useState<MemberId | null>(null);

  const [eventFilter, setEventFilter] = useState<'all' | 'pending' | 'done' | 'someday'>('all');
  const [subjectKindFilter, setSubjectKindFilter] = useState<'all' | SubjectKind>('all');
  const [memberFilter, setMemberFilter] = useState<'all' | MemberId>('all');
  const [prefCategoryFilter, setPrefCategoryFilter] = useState<'all' | PreferenceCategory>('all');
  const [wishStatusFilter, setWishStatusFilter] = useState<'all' | 'pending' | 'acquired'>('all');

  const tagUsage = useMemo(() => {
    const map = new Map<string, TagUsageStats>();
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

  const duplicateGroupViews = useMemo<DuplicateGroupView[]>(() => {
    const rawGroups = findDuplicateSubjectGroups(data.subjects, data.reviews, data.events);
    const subjectMap = new Map(data.subjects.map((s) => [s.id, s]));
    const reviewCounts = new Map<string, number>();
    for (const r of data.reviews) {
      if (r.subjectId) reviewCounts.set(r.subjectId, (reviewCounts.get(r.subjectId) ?? 0) + 1);
    }
    const eventCounts = new Map<string, number>();
    for (const e of data.events) {
      if (e.subjectId) eventCounts.set(e.subjectId, (eventCounts.get(e.subjectId) ?? 0) + 1);
      if (e.placeId && e.placeId !== e.subjectId) {
        eventCounts.set(e.placeId, (eventCounts.get(e.placeId) ?? 0) + 1);
      }
    }
    return rawGroups.map((group) => ({
      key: group.key,
      kindLabel: getSubjectTypeLabel(group.kind),
      recommendedKeepId: group.recommendedKeepId,
      subjects: group.subjects.map((sub) => ({
        id: sub.id,
        name: sub.name,
        reviewCount: reviewCounts.get(sub.id) ?? 0,
        eventCount: eventCounts.get(sub.id) ?? 0,
        photoCount: sub.photos?.length ?? 0,
        locationSummary: getSubjectPlaceContext(sub, subjectMap),
      })),
    }));
  }, [data.subjects, data.reviews, data.events, getSubjectTypeLabel]);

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
        id: 'maintenance' as const,
        label: 'Data Tools',
        count: duplicateGroupViews.length,
        sub: duplicateGroupViews.length > 0 ? 'Duplicates · Backup' : 'Clean · Backup',
        icon: ShieldCheck,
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
  }, [
    data,
    profiles,
    tagUsage,
    subjectTypes.length,
    preferenceCategories.length,
    duplicateGroupViews.length,
  ]);

  const handleSwitchSection = (next: ManageSection) => {
    setSection(next);
    setQuery('');
  };

  const handleExportBackup = async () => {
    try {
      const filename = await downloadBackupJson(data, profiles);
      onToast(`Downloaded backup (${filename})`);
    } catch {
      onToast('Could not export every photo or avatar. Refresh the page and try again.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="compact-page-bar">
        <div>
          <h1 className="page-title">Manage Space</h1>
          <p className="m-0 mt-0.5 text-[0.84rem] text-ink-secondary">
            Shared admin dashboard for {profiles.kari.name} &amp; {profiles.emi.name} — edit,
            rename, merge duplicates, export backups, or organize anything in one place.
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
      <section className="grid grid-cols-4 gap-2.5 max-[760px]:grid-cols-2" aria-label="Space overview">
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
      {section !== 'maintenance' && (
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
      )}

      {section === 'types' ? (
        <AdminTaxonomySection
          query={query}
          onRequestDelete={onRequestDelete}
          onToast={(msg) => onToast(msg)}
        />
      ) : section === 'tags' ? (
        <AdminTagsSection
          query={query}
          tagUsage={tagUsage}
          onRequestDelete={onRequestDelete}
          onToast={(msg) => onToast(msg)}
        />
      ) : section === 'maintenance' ? (
        <AdminMaintenanceSection
          duplicateGroups={duplicateGroupViews}
          totalCounts={{
            events: data.events.length,
            subjects: data.subjects.length,
            reviews: data.reviews.length,
            preferences: data.preferences.length,
            wishlist: data.wishlist.length,
            tags: data.tags.length,
          }}
          onOpenSubject={onOpenSubject}
          onMergeSubjects={mergeSubjects}
          onExportBackup={handleExportBackup}
          onToast={(msg) => onToast(msg)}
        />
      ) : (
        <AdminRecordsSection
          section={section}
          query={query}
          eventFilter={eventFilter}
          subjectKindFilter={subjectKindFilter}
          memberFilter={memberFilter}
          prefCategoryFilter={prefCategoryFilter}
          wishStatusFilter={wishStatusFilter}
          onOpenSubject={onOpenSubject}
          onOpenEditor={onOpenEditor}
          onRequestDelete={onRequestDelete}
          onToast={onToast}
          onJumpToTag={(tagName) => {
            setSection('tags');
            setQuery(tagName);
          }}
        />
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
