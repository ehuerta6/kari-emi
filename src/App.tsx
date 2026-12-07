import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  CalendarRange,
  Check,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useStore } from './data/store';
import type { EventRecord, MemberId } from './types/domain';
import {
  formatCalendarDate,
  formatEventDateTime,
  getEventCalendarDate,
  getTodayLocalDate,
} from './utils/dates';
import { getLocationHref } from './utils/links';
import { formatTitleWithYear } from './lib/tmdb';
import { ResetPasswordScreen } from './components/ResetPasswordScreen';
import { LoginScreen } from './components/LoginScreen';
import { ContentCard } from './components/ContentCard';
import { MoviePoster } from './components/MoviePoster';
import { SideBySideReviews, type ReviewCompareFilter } from './components/SideBySideReviews';
import { VisualTimeline, type TimelineItemFilter } from './components/VisualTimeline';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { EntityFormModal, TagsManagerModal, type EditorState } from './components/EntityFormModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { SubjectDetailView } from './components/SubjectDetailView';
import { ProfileView } from './components/ProfileView';
import { AdminDashboard } from './components/AdminDashboard';
import { AppShellSkeleton, TabSkeleton } from './components/TabSkeletons';

type CozyTab = 'home' | 'timeline' | 'places' | 'reviews' | 'profiles' | 'manage';
type ReviewCategoryFilter = 'all' | 'food' | 'movies' | 'places' | 'other';

const REVIEW_CATEGORY_LABELS: Record<ReviewCategoryFilter, string> = {
  all: 'All',
  food: 'Food & Drinks',
  movies: 'Movies & Shows',
  places: 'Places',
  other: 'Other',
};

const MOVIE_TAG_NAMES = new Set(['movie', 'movies', 'cine', 'cinema', 'película', 'películas']);
interface DeletePrompt {
  title: string;
  typeLabel: string;
  detailMessage?: string;
  onConfirm: () => Promise<boolean>;
}

interface ToastState {
  id: number;
  message: string;
  action?: { label: string; onClick: () => void };
  onUndo?: () => Promise<boolean>;
}

function parseHashRoute(): { tab: CozyTab; subjectId: string | null } {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw || raw === 'home') return { tab: 'home', subjectId: null };
  if (raw === 'timeline') return { tab: 'timeline', subjectId: null };
  if (raw === 'reviews') return { tab: 'reviews', subjectId: null };
  if (raw === 'profiles') return { tab: 'profiles', subjectId: null };
  if (raw === 'manage') return { tab: 'manage', subjectId: null };
  if (raw === 'places') return { tab: 'places', subjectId: null };
  if (raw.startsWith('places/')) {
    const id = decodeURIComponent(raw.slice('places/'.length));
    return { tab: 'places', subjectId: id || null };
  }
  return { tab: 'home', subjectId: null };
}

function buildHashRoute(tab: CozyTab, subjectId: string | null): string {
  if (tab === 'places' && subjectId) {
    return `#/places/${encodeURIComponent(subjectId)}`;
  }
  return `#/${tab}`;
}

export const App: React.FC = () => {
  const {
    data,
    profiles,
    currentUserId,
    authLoading,
    dataLoading,
    recoveringPassword,
    isLocalDemo,
    syncError,
    getSubjectTypeLabel,
    getSubjectReviewBucket,
    logout,
    switchMember,
    createEvent,
    updateEvent,
    deleteEvent,
    deleteReview,
    deleteSubject,
  } = useStore();

  const initialRoute = useMemo(() => parseHashRoute(), []);
  const [tab, setTab] = useState<CozyTab>(initialRoute.tab);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(initialRoute.subjectId);
  const [reviewCompareFilter, setReviewCompareFilter] = useState<ReviewCompareFilter>('all');
  const [reviewCategoryFilter, setReviewCategoryFilter] = useState<ReviewCategoryFilter>('all');
  const [timelineFilter, setTimelineFilter] = useState<TimelineItemFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilterId, setSelectedTagId] = useState<string | null>(null);
  const [showTagDrawer, setShowTagDrawer] = useState(false);
  const [quickPlanTitle, setQuickPlanTitle] = useState('');
  const [addingPlan, setAddingPlan] = useState(false);

  const [tabTransitioning, setTabTransitioning] = useState(false);
  const tabTimerRef = useRef<number | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [showTagsModal, setShowTagsModal] = useState(false);
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [deletePrompt, setDeletePrompt] = useState<DeletePrompt | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback(
    (
      message: string,
      onUndo?: () => Promise<boolean>,
      action?: { label: string; onClick: () => void }
    ) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), message, onUndo, action });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 6500);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (tabTimerRef.current) window.clearTimeout(tabTimerRef.current);
    };
  }, []);

  // Browser Back/Forward sync via URL hash
  useEffect(() => {
    const handleHashChange = () => {
      const next = parseHashRoute();
      setTab(next.tab);
      setSelectedSubjectId(next.subjectId);
      setSearchQuery('');
      setSelectedTagId(null);
      setShowTagDrawer(false);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Global "/" (local search) and Cmd/Ctrl+K (global search) shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowGlobalSearch((prev) => !prev);
        return;
      }
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (editor || showTagsModal || showGlobalSearch || deletePrompt) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current.focus();
      } else {
        e.preventDefault();
        setShowGlobalSearch(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editor, showTagsModal, showGlobalSearch, deletePrompt]);

  const tagMap = useMemo(() => new Map(data.tags.map((t) => [t.id, t])), [data.tags]);
  const selectedTagId = tagFilterId && tagMap.has(tagFilterId) ? tagFilterId : null;
  const subjectMap = useMemo(() => new Map(data.subjects.map((s) => [s.id, s])), [data.subjects]);
  const eventMap = useMemo(() => new Map(data.events.map((e) => [e.id, e])), [data.events]);

  if (authLoading) {
    return <AppShellSkeleton tab={tab} />;
  }

  if (recoveringPassword) return <ResetPasswordScreen />;

  if (!currentUserId) {
    return <LoginScreen />;
  }

  const currentMember = profiles[currentUserId];
  const otherMemberId: MemberId = currentUserId === 'kari' ? 'emi' : 'kari';
  const activeTagObj = selectedTagId ? tagMap.get(selectedTagId) : undefined;
  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      selectedTagId ||
      (tab === 'reviews' && reviewCategoryFilter !== 'all') ||
      (tab === 'timeline' && timelineFilter !== 'all')
  );

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedTagId(null);
    setReviewCategoryFilter('all');
    setTimelineFilter('all');
    setShowTagDrawer(false);
  };

  const resolveTags = (ids: string[]) =>
    ids.map((id) => tagMap.get(id)).filter((t): t is NonNullable<typeof t> => Boolean(t));

  const matchesTagAndSearch = (tagIds: string[], searchableParts: Array<string | undefined>) => {
    if (selectedTagId && !tagIds.includes(selectedTagId)) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return searchableParts.some((p) => p?.toLowerCase().includes(q));
  };

  const navigateTo = (next: CozyTab) => {
    const isChangingTab = next !== tab || Boolean(selectedSubjectId);
    setSelectedSubjectId(null);
    setTab(next);
    clearFilters();
    if (isChangingTab) {
      if (tabTimerRef.current) window.clearTimeout(tabTimerRef.current);
      setTabTransitioning(true);
      tabTimerRef.current = window.setTimeout(() => {
        setTabTransitioning(false);
        tabTimerRef.current = null;
      }, 150);
    }
    const nextHash = buildHashRoute(next, null);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const openSubjectDetail = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    setTab('places');
    const nextHash = buildHashRoute('places', subjectId);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleTagClick = (tagId: string) => {
    setSelectedTagId((prev) => (prev === tagId ? null : tagId));
  };

  const handleQuickAddPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickPlanTitle.trim();
    if (!title || addingPlan) return;
    setAddingPlan(true);
    try {
      const created = await createEvent({
        title,
        status: 'pending',
        date: undefined,
        tagIds: selectedTagId ? [selectedTagId] : [],
      });
      if (!created) return;
      setQuickPlanTitle('');
      showToast(`Added “${created.title}” to plans (Someday)`, async () => {
        setDeletePrompt({
          title: created.title,
          typeLabel: 'Pending plan',
          onConfirm: () => deleteEvent(created.id),
        });
        return true;
      });
    } finally {
      setAddingPlan(false);
    }
  };

  const handleCompletePlan = async (ev: EventRecord) => {
    const hadDate = Boolean(ev.date);
    const patch: Partial<EventRecord> = {
      status: 'done',
      ...(hadDate ? {} : { date: getTodayLocalDate() }),
    };
    if (await updateEvent(ev.id, patch)) {
      showToast(
        `Moved “${ev.title}” to Timeline`,
        () =>
          updateEvent(ev.id, {
            status: 'pending',
            ...(hadDate ? {} : { date: undefined }),
          }),
        {
          label: 'Add review',
          onClick: () =>
            setEditor({
              kind: 'review',
              defaultEventId: ev.id,
              defaultSubjectId: ev.placeId,
            }),
        }
      );
    }
  };

  // --- Filtered datasets ---
  const pendingEvents = data.events
    .filter(
      (e) =>
        e.status === 'pending' &&
        matchesTagAndSearch(e.tagIds, [
          e.title,
          e.notes,
          e.placeId ? subjectMap.get(e.placeId)?.name : undefined,
        ])
    )
    .sort((a, b) => {
      const da = getEventCalendarDate(a);
      const db = getEventCalendarDate(b);
      if (da && db) return da.localeCompare(db);
      if (da) return -1;
      if (db) return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });

  const doneEvents = data.events
    .filter(
      (e) =>
        e.status === 'done' &&
        matchesTagAndSearch(e.tagIds, [
          e.title,
          e.notes,
          e.placeId ? subjectMap.get(e.placeId)?.name : undefined,
        ])
    )
    .sort((a, b) => getEventCalendarDate(b).localeCompare(getEventCalendarDate(a)));

  const doneEventIds = new Set(data.events.filter((e) => e.status === 'done').map((e) => e.id));

  // Any dated subject (e.g. movies/shows/places logged with a date) appears on the unified Timeline!
  const filteredDatedSubjects = data.subjects
    .filter(
      (s) =>
        Boolean(s.date) &&
        matchesTagAndSearch(s.tagIds, [
          s.name,
          s.notes,
          s.location,
          getSubjectTypeLabel(s.kind),
          s.parentPlaceId ? subjectMap.get(s.parentPlaceId)?.name : undefined,
        ])
    )
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));

  const datedSubjectIds = new Set(data.subjects.filter((s) => Boolean(s.date)).map((s) => s.id));

  // Standalone dated reviews (not already nested under a done event or dated subject on the timeline)
  const filteredStandaloneReviews = data.reviews
    .filter(
      (r) =>
        Boolean(r.date) &&
        !(r.eventId && doneEventIds.has(r.eventId)) &&
        !(r.subjectId && datedSubjectIds.has(r.subjectId)) &&
        matchesTagAndSearch(r.tagIds, [
          r.subjectName,
          r.text,
          profiles[r.authorId].name,
        ])
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const timelineEvents = doneEvents.filter((event) => {
    if (!getEventCalendarDate(event)) return false;
    if (timelineFilter === 'all' || timelineFilter === 'events') return true;
    if (timelineFilter !== 'movies') return false;

    return (
      event.tagIds.some((id) => MOVIE_TAG_NAMES.has(tagMap.get(id)?.name.toLowerCase() ?? '')) ||
      data.reviews.some(
        (review) =>
          review.eventId === event.id &&
          review.subjectId &&
          getSubjectReviewBucket(subjectMap.get(review.subjectId)?.kind) === 'movies'
      )
    );
  });
  const timelineSubjects =
    timelineFilter === 'all'
      ? filteredDatedSubjects
      : timelineFilter === 'movies'
        ? filteredDatedSubjects.filter((s) => getSubjectReviewBucket(s.kind) === 'movies')
        : timelineFilter === 'places'
          ? filteredDatedSubjects.filter((s) => s.kind === 'place')
          : [];
  const timelineReviews =
    timelineFilter === 'all' || timelineFilter === 'reviews' ? filteredStandaloneReviews : [];
  const timelineTotalCount = timelineEvents.length + timelineSubjects.length + timelineReviews.length;

  const filteredReviews = data.reviews
    .filter((r) => {
      if (tab === 'reviews' && reviewCategoryFilter !== 'all') {
        const linkedSub = r.subjectId ? subjectMap.get(r.subjectId) : undefined;
        if (getSubjectReviewBucket(linkedSub?.kind) !== reviewCategoryFilter) return false;
      }
      return matchesTagAndSearch(r.tagIds, [
        r.subjectName,
        r.text,
        profiles[r.authorId].name,
        r.eventId ? eventMap.get(r.eventId)?.title : undefined,
      ]);
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  // Physical places ONLY in the dedicated Places tab
  const filteredPlaces = data.subjects
    .filter(
      (s) =>
        s.kind === 'place' &&
        matchesTagAndSearch(s.tagIds, [
          s.name,
          s.notes,
          s.location,
          ...(s.locations?.flatMap((loc) => [loc.label, loc.address]) ?? []),
        ])
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  // Unreviewed saved non-place things (like movies, dishes, snacks) surfaced inside Reviews so nothing is ever lost
  const reviewedSubjectIds = new Set(
    data.reviews.map((r) => r.subjectId).filter((id): id is string => Boolean(id))
  );
  const unreviewedCatalogItems = data.subjects
    .filter((s) => {
      if (s.kind === 'place') return false;
      if (reviewedSubjectIds.has(s.id)) return false;
      if (reviewCategoryFilter !== 'all' && getSubjectReviewBucket(s.kind) !== reviewCategoryFilter) {
        return false;
      }
      return matchesTagAndSearch(s.tagIds, [s.name, s.notes, getSubjectTypeLabel(s.kind)]);
    })
    .sort((a, b) => (b.date ?? b.updatedAt).localeCompare(a.date ?? a.updatedAt));

  const activeSubject = selectedSubjectId ? subjectMap.get(selectedSubjectId) : undefined;
  const coupleLabel = `${profiles.kari.name} & ${profiles.emi.name}`;

  const renderCompactToolbar = (placeholder: string, extraControl?: React.ReactNode) => (
    <div className="compact-toolbar-wrap">
      <div className="compact-toolbar">
        <div className="search-input-wrap">
          <Search size={14} aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="search"
            className="search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
          />
          {!searchQuery && (
            <kbd className="search-kbd-hint" aria-hidden="true" title="Press / to search">
              /
            </kbd>
          )}
        </div>

        {extraControl}

        <button
          type="button"
          className={`btn btn-secondary btn-sm ${showTagDrawer || selectedTagId ? 'btn-filter-active' : ''}`}
          onClick={() => setShowTagDrawer((prev) => !prev)}
          aria-expanded={showTagDrawer}
        >
          <SlidersHorizontal size={13} />
          {activeTagObj ? `#${activeTagObj.name}` : 'Tags'}
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={clearFilters}
            aria-label="Clear active filters"
          >
            <X size={13} />
            Clear
          </button>
        )}
      </div>

      {showTagDrawer && (
        <div className="tag-drawer" aria-label="Filter by tag">
          <button
            type="button"
            className={`tag-chip ${selectedTagId === null ? 'active' : ''}`}
            onClick={() => setSelectedTagId(null)}
          >
            All tags
          </button>
          {data.tags.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tag-chip ${selectedTagId === t.id ? 'active' : ''}`}
              onClick={() => handleTagClick(t.id)}
            >
              #{t.name}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '2px 8px', minHeight: 26, fontSize: '0.76rem' }}
            onClick={() => setShowTagsModal(true)}
          >
            <Tag size={12} />
            Manage tags
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="app-shell">
      <header className="cozy-header">
        <div className="cozy-header-inner">
          <p className="brand-mark">
            {profiles.kari.name} <span>+</span> {profiles.emi.name}
          </p>

          <nav className="cozy-nav" aria-label="Primary navigation">
            <button
              type="button"
              className={`cozy-nav-btn ${tab === 'home' ? 'active' : ''}`}
              onClick={() => navigateTo('home')}
            >
              <Home size={14} />
              Home
            </button>
            <button
              type="button"
              className={`cozy-nav-btn ${tab === 'timeline' ? 'active' : ''}`}
              onClick={() => navigateTo('timeline')}
            >
              <CalendarRange size={14} />
              Timeline
            </button>
            <button
              type="button"
              className={`cozy-nav-btn ${tab === 'places' ? 'active' : ''}`}
              onClick={() => navigateTo('places')}
            >
              <MapPin size={14} />
              Places
            </button>
            <button
              type="button"
              className={`cozy-nav-btn ${tab === 'reviews' ? 'active' : ''}`}
              onClick={() => navigateTo('reviews')}
            >
              <Star size={14} />
              Reviews
            </button>
            <button
              type="button"
              className={`cozy-nav-btn ${tab === 'profiles' ? 'active' : ''}`}
              onClick={() => navigateTo('profiles')}
            >
              <Users size={14} />
              {coupleLabel}
            </button>
          </nav>

          <div className="header-right">
            <button
              type="button"
              className="icon-btn"
              title="Search everything (⌘/Ctrl + K)"
              aria-label="Search everything"
              onClick={() => setShowGlobalSearch(true)}
            >
              <Search size={15} />
            </button>
            <button
              type="button"
              className={`header-manage-btn ${tab === 'manage' ? 'active' : ''}`}
              title="Manage Space (tags, types & admin dashboard)"
              aria-label="Manage Space"
              onClick={() => navigateTo('manage')}
            >
              <LayoutDashboard size={14} />
              <span className="max-[960px]:hidden">Manage</span>
            </button>
            {isLocalDemo ? (
              <button
                type="button"
                className="member-switch-pill"
                title={`Switch to ${profiles[otherMemberId].name} (local demo)`}
                onClick={() => switchMember(otherMemberId)}
              >
                <ArrowLeftRight size={13} />
                {currentMember.name}
              </button>
            ) : (
              <span className="member-switch-pill" title={`Signed in as ${currentMember.name}`}>
                {currentMember.name}
              </span>
            )}
            <button
              type="button"
              className="icon-btn"
              title="Sign out"
              aria-label="Sign out"
              onClick={() => void logout()}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </header>

      <main className="cozy-main">
        {syncError && (
          <div className="form-error mb-3" role="alert">
            {syncError}
          </div>
        )}
        {dataLoading || tabTransitioning ? (
          <TabSkeleton tab={tab} />
        ) : activeSubject ? (
          <SubjectDetailView
            subject={activeSubject}
            onBack={() => navigateTo(activeSubject.kind === 'place' ? 'places' : 'reviews')}
            onOpenSubject={openSubjectDetail}
            onOpenEditor={setEditor}
            onRequestDelete={setDeletePrompt}
          />
        ) : tab === 'home' ? (
          /* ---------- HOME: Focused Plans & Latest Reviews Preview ---------- */
          <div key="home" className="tab-panel-enter">
            <div className="compact-page-bar">
              <div className="compact-page-title-wrap">
                <h1 className="page-title">Hey, {currentMember.name}</h1>
              </div>

              <div className="quick-create-bar">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setEditor({ kind: 'event', defaultStatus: 'pending' })}
                >
                  <Plus size={14} />
                  New plan
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditor({ kind: 'review' })}
                >
                  <Star size={13} />
                  Review
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditor({ kind: 'event', defaultStatus: 'done' })}
                >
                  <Plus size={13} />
                  Past event
                </button>
              </div>
            </div>

            {renderCompactToolbar('Search plans or reviews...')}

            <div className="home-two-col">
              {/* Left Column: Compact Upcoming Plans & Someday Ideas */}
              <section className="home-col-plans">
                <div className="section-header">
                  <h2 className="section-title">
                    Plans &amp; ideas
                    <span className="section-count">{pendingEvents.length}</span>
                  </h2>
                </div>

                <form className="quick-add-form" onSubmit={handleQuickAddPlan}>
                  <input
                    type="text"
                    className="quick-add-input"
                    value={quickPlanTitle}
                    onChange={(e) => setQuickPlanTitle(e.target.value)}
                    placeholder="Jot down an idea (Someday)..."
                    aria-label="Quick add plan idea"
                    disabled={addingPlan}
                  />
                  {quickPlanTitle.trim() && (
                    <button type="submit" className="btn btn-primary btn-sm" disabled={addingPlan}>
                      Add
                    </button>
                  )}
                </form>

                {pendingEvents.length === 0 ? (
                  <div
                    className={`empty-state ${!hasActiveFilters ? 'empty-state-celebrate' : ''}`}
                    aria-live="polite"
                  >
                    <h3>{hasActiveFilters ? 'No matching plans' : 'All caught up!'}</h3>
                    <p>
                      {searchQuery.trim()
                        ? `No upcoming plans matched “${searchQuery.trim()}”.`
                        : hasActiveFilters
                          ? 'No pending plans match the active tag.'
                          : 'Nothing pending right now—ready to plan something fun together?'}
                    </p>
                    <div className="empty-state-actions">
                      {hasActiveFilters && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={clearFilters}
                        >
                          <RotateCcw size={12} />
                          Clear filters
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() =>
                          setEditor({
                            kind: 'event',
                            defaultStatus: 'pending',
                            defaultTitle: searchQuery.trim() || undefined,
                          })
                        }
                      >
                        <Plus size={12} />
                        {searchQuery.trim()
                          ? `Add “${searchQuery.trim()}” as a plan`
                          : 'New plan'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="compact-list">
                    {pendingEvents.map((ev) => {
                      const place = ev.placeId ? subjectMap.get(ev.placeId) : undefined;
                      const tags = resolveTags(ev.tagIds);
                      return (
                        <article key={ev.id} className="compact-row">
                          <div className="compact-row-main">
                            <div className="compact-row-headline">
                              <h3 className="compact-row-title">{ev.title}</h3>
                            </div>
                            <div className="compact-row-meta-line">
                              <span>{formatEventDateTime(ev.date, ev.startsAt)}</span>
                              {place && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <button
                                    type="button"
                                    className="inline-place-link"
                                    onClick={() => openSubjectDetail(place.id)}
                                  >
                                    <MapPin size={11} />
                                    {place.name}
                                  </button>
                                </>
                              )}
                            </div>
                            {ev.notes && <p className="compact-row-sub">{ev.notes}</p>}
                            {tags.length > 0 && (
                              <div className="card-tags" style={{ marginTop: 4 }}>
                                {tags.map((tag) => (
                                  <button
                                    key={tag.id}
                                    type="button"
                                    className={`tag-chip ${selectedTagId === tag.id ? 'active' : ''}`}
                                    onClick={() => handleTagClick(tag.id)}
                                  >
                                    #{tag.name}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="compact-row-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => void handleCompletePlan(ev)}
                            >
                              <Check size={12} />
                              Done
                            </button>
                            <div className="card-actions reveal-actions">
                              <button
                                type="button"
                                className="icon-btn"
                                onClick={() => setEditor({ kind: 'event', existing: ev })}
                                aria-label={`Edit ${ev.title}`}
                                title="Edit"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn danger"
                                onClick={() =>
                                  setDeletePrompt({
                                    title: ev.title,
                                    typeLabel: 'Pending plan',
                                    detailMessage:
                                      'Canceling this plan removes only this card and leaves any linked reviews untouched.',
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
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Right Column: Latest Reviews Preview + Link to Reviews tab */}
              <section className="home-col-reviews">
                <div className="section-header section-header-wrap">
                  <h2 className="section-title">
                    Latest reviews
                    <span className="section-count">{filteredReviews.length}</span>
                  </h2>

                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => navigateTo('reviews')}
                  >
                    All reviews
                    <ArrowRight size={13} />
                  </button>
                </div>

                <SideBySideReviews
                  reviews={filteredReviews}
                  compareFilter="all"
                  maxGroups={3}
                  subjectMap={subjectMap}
                  eventMap={eventMap}
                  resolveTags={resolveTags}
                  activeTagId={selectedTagId}
                  onTagClick={handleTagClick}
                  onOpenSubject={openSubjectDetail}
                  onOpenEditor={setEditor}
                  onDeleteReview={(rev) =>
                    setDeletePrompt({
                      title: `${profiles[rev.authorId].name}'s review of ${rev.subjectName}`,
                      typeLabel: 'Review',
                      onConfirm: () => deleteReview(rev.id),
                    })
                  }
                  hasActiveFilters={hasActiveFilters}
                  onClearFilters={clearFilters}
                />
              </section>
            </div>
          </div>
        ) : tab === 'timeline' ? (
          /* ---------- UNIFIED TIMELINE TAB (Events + Movies + Places + Reviews) ---------- */
          <div key="timeline" className="tab-panel-enter">
            <div className="compact-page-bar">
              <div className="compact-page-title-wrap">
                <h1 className="page-title">Timeline</h1>
                <span className="section-count">
                  {timelineTotalCount} {timelineTotalCount === 1 ? 'entry' : 'entries'}
                </span>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setEditor({ kind: 'event', defaultStatus: 'done' })}
              >
                <Plus size={14} />
                Log event
              </button>
            </div>

            {renderCompactToolbar(
              'Search events, movies, places, or reviews...',
              <div className="segmented segmented-compact" role="group" aria-label="Filter timeline">
                {(
                  [
                    ['all', 'All'],
                    ['events', 'Events'],
                    ['movies', 'Movies'],
                    ['places', 'Places'],
                    ['reviews', 'Reviews'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`segmented-btn ${timelineFilter === key ? 'active' : ''}`}
                    aria-pressed={timelineFilter === key}
                    onClick={() => setTimelineFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <VisualTimeline
              events={timelineEvents}
              datedSubjects={timelineSubjects}
              allReviews={data.reviews}
              standaloneReviews={timelineReviews}
              subjectMap={subjectMap}
              resolveTags={resolveTags}
              activeTagId={selectedTagId}
              onTagClick={handleTagClick}
              onOpenSubject={openSubjectDetail}
              onOpenEditor={setEditor}
              onDeleteEvent={(ev) =>
                setDeletePrompt({
                  title: ev.title,
                  typeLabel: 'Past event',
                  detailMessage:
                    'Any reviews linked to this event will remain saved, with only their event link cleared.',
                  onConfirm: () => deleteEvent(ev.id),
                })
              }
              onDeleteSubject={(sub) =>
                setDeletePrompt({
                  title: sub.name,
                  typeLabel: getSubjectTypeLabel(sub.kind),
                  detailMessage:
                    'Existing reviews will keep this subject name as visible text, and only the reusable link will be removed.',
                  onConfirm: () => deleteSubject(sub.id),
                })
              }
              onDeleteReview={(rev) =>
                setDeletePrompt({
                  title: `${profiles[rev.authorId].name}'s review of ${rev.subjectName}`,
                  typeLabel: 'Review',
                  onConfirm: () => deleteReview(rev.id),
                })
              }
              hasActiveFilters={hasActiveFilters}
              searchQuery={searchQuery}
              onClearFilters={clearFilters}
            />
          </div>
        ) : tab === 'places' ? (
          /* ---------- PLACES TAB (Physical locations with map, visits & nested menu items) ---------- */
          <div key="places" className="tab-panel-enter">
            <div className="compact-page-bar">
              <div className="compact-page-title-wrap">
                <h1 className="page-title">Places</h1>
                <span className="section-count">{filteredPlaces.length}</span>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setEditor({ kind: 'subject', defaultKind: 'place', lockKind: true })}
              >
                <Plus size={14} />
                New place
              </button>
            </div>

            {renderCompactToolbar('Search cafes, restaurants, or neighborhoods...')}

            {filteredPlaces.length === 0 ? (
              <div className="empty-state" aria-live="polite">
                <h3>{hasActiveFilters ? 'No matching places' : 'No places saved yet'}</h3>
                <p>
                  {searchQuery.trim()
                    ? `No places matched “${searchQuery.trim()}”.`
                    : 'Save your favorite cafes, restaurants, and hangouts with their map links and menu items.'}
                </p>
                <div className="empty-state-actions">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={clearFilters}
                    >
                      <RotateCcw size={12} />
                      Clear filters
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      setEditor({
                        kind: 'subject',
                        defaultKind: 'place',
                        lockKind: true,
                        defaultName: searchQuery.trim() || undefined,
                      })
                    }
                  >
                    <Plus size={12} />
                    {searchQuery.trim() ? `Save “${searchQuery.trim()}”` : 'New place'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="card-grid">
                {filteredPlaces.map((place) => {
                  const reviewCount = data.reviews.filter((r) => r.subjectId === place.id).length;
                  const menuCount = data.subjects.filter((m) => m.parentPlaceId === place.id).length;
                  const visitCount = data.events.filter((e) => e.placeId === place.id).length;
                  const placeLocations =
                    place.locations && place.locations.length > 0
                      ? place.locations
                      : place.location
                        ? [{ id: 'primary', address: place.location, sortOrder: 0 }]
                        : [];
                  const statsParts: string[] = [];
                  if (placeLocations.length > 1) {
                    statsParts.push(`${placeLocations.length} locations`);
                  }
                  if (menuCount > 0) {
                    statsParts.push(`${menuCount} ${menuCount === 1 ? 'menu item' : 'menu items'}`);
                  }
                  if (reviewCount > 0) {
                    statsParts.push(`${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'}`);
                  }
                  if (visitCount > 0) {
                    statsParts.push(`${visitCount} ${visitCount === 1 ? 'visit' : 'visits'}`);
                  }
                  return (
                    <ContentCard
                      key={place.id}
                      title={place.name}
                      onTitleClick={() => openSubjectDetail(place.id)}
                      tags={resolveTags(place.tagIds)}
                      activeTagId={selectedTagId}
                      onTagClick={handleTagClick}
                      createdBy={place.createdBy}
                      updatedBy={place.updatedBy}
                      onEdit={() => setEditor({ kind: 'subject', existing: place })}
                      onDelete={() =>
                        setDeletePrompt({
                          title: place.name,
                          typeLabel: 'Place',
                          detailMessage:
                            'Existing reviews will keep this place name as visible text, and only the reusable link will be removed.',
                          onConfirm: () => deleteSubject(place.id),
                        })
                      }
                    >
                      {place.notes && <p>{place.notes}</p>}
                      {placeLocations.length > 0 && (
                        <div className="link-pills-row">
                          {placeLocations.slice(0, 2).map((loc) => {
                            const href = getLocationHref(loc.address);
                            if (!href) return null;
                            const labelText =
                              loc.label ||
                              (/^https?:\/\//i.test(loc.address) ? 'Open map' : loc.address);
                            return (
                              <a
                                key={loc.id}
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="entity-link-pill clickable"
                                style={{ textDecoration: 'none' }}
                              >
                                <MapPin size={11} />
                                {labelText}
                              </a>
                            );
                          })}
                          {placeLocations.length > 2 && (
                            <button
                              type="button"
                              className="entity-link-pill clickable"
                              onClick={() => openSubjectDetail(place.id)}
                            >
                              +{placeLocations.length - 2} more
                            </button>
                          )}
                        </div>
                      )}
                      {statsParts.length > 0 && (
                        <div className="compact-row-meta-line">{statsParts.join(' · ')}</div>
                      )}
                    </ContentCard>
                  );
                })}
              </div>
            )}
          </div>
        ) : tab === 'reviews' ? (
          /* ---------- DEDICATED REVIEWS TAB (Food, Movies, Places & Saved Unreviewed Items) ---------- */
          <div key="reviews" className="tab-panel-enter">
            <div className="compact-page-bar">
              <div className="compact-page-title-wrap">
                <h1 className="page-title">Reviews</h1>
                <span className="section-count">{filteredReviews.length}</span>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setEditor({ kind: 'review' })}
              >
                <Plus size={14} />
                Write review
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 mb-2.5">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter reviews by category">
                {(Object.keys(REVIEW_CATEGORY_LABELS) as ReviewCategoryFilter[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`tag-chip ${reviewCategoryFilter === cat ? 'active' : ''}`}
                    onClick={() => setReviewCategoryFilter(cat)}
                  >
                    {REVIEW_CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>

              <div className="segmented segmented-compact" role="group" aria-label="Filter reviews by comparison">
                {(
                  [
                    ['all', 'Everyone'],
                    ['both', 'Both rated'],
                    ['missing_mine', 'Missing mine'],
                    ['waiting', 'Waiting'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`segmented-btn ${reviewCompareFilter === key ? 'active' : ''}`}
                    onClick={() => setReviewCompareFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {renderCompactToolbar('Search dishes, movies, places, or notes...')}

            <SideBySideReviews
              reviews={filteredReviews}
              compareFilter={reviewCompareFilter}
              subjectMap={subjectMap}
              eventMap={eventMap}
              resolveTags={resolveTags}
              activeTagId={selectedTagId}
              onTagClick={handleTagClick}
              onOpenSubject={openSubjectDetail}
              onOpenEditor={setEditor}
              onDeleteReview={(rev) =>
                setDeletePrompt({
                  title: `${profiles[rev.authorId].name}'s review of ${rev.subjectName}`,
                  typeLabel: 'Review',
                  onConfirm: () => deleteReview(rev.id),
                })
              }
              hasActiveFilters={hasActiveFilters}
              onClearFilters={clearFilters}
            />

            {/* Saved non-place items (e.g. movies/dishes) without reviews yet — ready to rate in 1 click */}
            {unreviewedCatalogItems.length > 0 && (
              <section className="mt-7">
                <div className="section-header">
                  <h2 className="section-title">
                    Saved to review
                    <span className="section-count">{unreviewedCatalogItems.length}</span>
                  </h2>
                </div>

                <div className="card-grid">
                  {unreviewedCatalogItems.map((item) => {
                    const isMovie = Boolean(
                      item.posterPath ||
                        item.tmdbId ||
                        getSubjectReviewBucket(item.kind) === 'movies'
                    );
                    return (
                      <ContentCard
                        key={item.id}
                        typeLabel={getSubjectTypeLabel(item.kind)}
                        dateLabel={item.date ? formatCalendarDate(item.date) : undefined}
                        title={formatTitleWithYear(item.name, item.releaseYear)}
                        onTitleClick={() => openSubjectDetail(item.id)}
                        tags={resolveTags(item.tagIds)}
                        activeTagId={selectedTagId}
                        onTagClick={handleTagClick}
                        createdBy={item.createdBy}
                        updatedBy={item.updatedBy}
                        onEdit={() => setEditor({ kind: 'subject', existing: item })}
                        onDelete={() =>
                          setDeletePrompt({
                            title: item.name,
                            typeLabel: getSubjectTypeLabel(item.kind),
                            onConfirm: () => deleteSubject(item.id),
                          })
                        }
                      >
                        <div className={isMovie ? 'flex items-start gap-3' : undefined}>
                          {isMovie && (
                            <MoviePoster posterPath={item.posterPath} title={item.name} size="sm" />
                          )}
                          <div className="min-w-0 flex-1">
                            {item.notes && <p>{item.notes}</p>}
                            <div className="pt-1">
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() =>
                                  setEditor({
                                    kind: 'review',
                                    defaultSubjectId: item.id,
                                    defaultSubjectName: item.name,
                                  })
                                }
                              >
                                <Star size={12} />
                                Add review
                              </button>
                            </div>
                          </div>
                        </div>
                      </ContentCard>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        ) : tab === 'profiles' ? (
          /* ---------- KARI & EMI (Side-by-Side Profiles) ---------- */
          <div key="profiles" className="tab-panel-enter">
            <ProfileView
              onOpenSubject={openSubjectDetail}
              onOpenTimeline={() => navigateTo('timeline')}
              onOpenEditor={setEditor}
              onRequestDelete={setDeletePrompt}
              onToast={showToast}
            />
          </div>
        ) : (
          /* ---------- SHARED ADMIN / MANAGE DASHBOARD ---------- */
          <div key="manage" className="tab-panel-enter">
            <AdminDashboard
              onOpenSubject={openSubjectDetail}
              onOpenEditor={setEditor}
              onRequestDelete={setDeletePrompt}
              onToast={showToast}
            />
          </div>
        )}
      </main>

      {/* Accessible Toast with optional chained action & Undo */}
      {toast && (
        <div key={toast.id} className="cozy-toast" role="status" aria-live="polite">
          <span>{toast.message}</span>
          <div className="cozy-toast-actions">
            {toast.action && (
              <button
                type="button"
                className="cozy-toast-undo"
                onClick={() => {
                  toast.action?.onClick();
                  setToast(null);
                }}
              >
                {toast.action.label}
              </button>
            )}
            {toast.onUndo && (
              <button
                type="button"
                className="cozy-toast-undo"
                onClick={async () => {
                  if (await toast.onUndo?.()) {
                    setToast((current) => (current?.id === toast.id ? null : current));
                  }
                }}
              >
                Undo
              </button>
            )}
            <button
              type="button"
              className="cozy-toast-close"
              aria-label="Dismiss notification"
              onClick={() => setToast(null)}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation (5 clean top-level tabs) */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={`mobile-nav-btn ${tab === 'home' ? 'active' : ''}`}
          onClick={() => navigateTo('home')}
        >
          <Home size={18} />
          <span>Home</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${tab === 'timeline' ? 'active' : ''}`}
          onClick={() => navigateTo('timeline')}
        >
          <CalendarRange size={18} />
          <span>Timeline</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${tab === 'places' ? 'active' : ''}`}
          onClick={() => navigateTo('places')}
        >
          <MapPin size={18} />
          <span>Places</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${tab === 'reviews' ? 'active' : ''}`}
          onClick={() => navigateTo('reviews')}
        >
          <Star size={18} />
          <span>Reviews</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${tab === 'profiles' ? 'active' : ''}`}
          onClick={() => navigateTo('profiles')}
        >
          <Users size={18} />
          <span>{coupleLabel}</span>
        </button>
      </nav>

      {/* Modals */}
      {editor && <EntityFormModal editor={editor} onClose={() => setEditor(null)} />}
      {showTagsModal && <TagsManagerModal onClose={() => setShowTagsModal(false)} />}
      {showGlobalSearch && (
        <GlobalSearchModal
          onClose={() => setShowGlobalSearch(false)}
          onOpenSubject={openSubjectDetail}
          onOpenEditor={setEditor}
        />
      )}
      {deletePrompt && (
        <ConfirmDeleteModal
          itemTitle={deletePrompt.title}
          itemTypeLabel={deletePrompt.typeLabel}
          detailMessage={deletePrompt.detailMessage}
          onCancel={() => setDeletePrompt(null)}
          onConfirm={deletePrompt.onConfirm}
          onDeleted={() => setDeletePrompt(null)}
        />
      )}
    </div>
  );
};

export default App;
