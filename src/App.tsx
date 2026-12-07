import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarRange,
  ChevronDown,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { useStore } from './data/store';
import type { EventRecord, MemberId, SubjectRecord, TryStatus } from './types/domain';
import { getEventCalendarDate, getTodayLocalDate } from './utils/dates';
import { matchesSubjectQuery, type DatePickerMode } from './utils/subjects';
import { ResetPasswordScreen } from './components/ResetPasswordScreen';
import { LoginScreen } from './components/LoginScreen';
import type { ReviewCompareFilter } from './components/SideBySideReviews';
import type { TimelineItemFilter } from './components/VisualTimeline';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import type { EditorState } from './components/EntityFormModal';
import { AppShellSkeleton, TabSkeleton } from './components/TabSkeletons';
import { HomeView } from './views/HomeView';
import { PlacesView, type PlaceTryFilter } from './views/PlacesView';
import { ReviewsView, type ReviewCategoryFilter } from './views/ReviewsView';

const VisualTimeline = lazy(() =>
  import('./components/VisualTimeline').then((m) => ({ default: m.VisualTimeline }))
);
const SubjectDetailView = lazy(() =>
  import('./components/SubjectDetailView').then((m) => ({ default: m.SubjectDetailView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const EntityFormModal = lazy(() =>
  import('./components/EntityFormModal').then((m) => ({ default: m.EntityFormModal }))
);
const TagsManagerModal = lazy(() =>
  import('./components/EntityFormModal').then((m) => ({ default: m.TagsManagerModal }))
);
const GlobalSearchModal = lazy(() =>
  import('./components/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal }))
);
const DateNightPickerModal = lazy(() =>
  import('./components/DateNightPickerModal').then((m) => ({ default: m.DateNightPickerModal }))
);

type CozyTab = 'home' | 'timeline' | 'places' | 'reviews' | 'profiles' | 'manage';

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
    updateSubject,
    deleteSubject,
  } = useStore();

  const initialRoute = useMemo(() => parseHashRoute(), []);
  const [tab, setTab] = useState<CozyTab>(initialRoute.tab);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(initialRoute.subjectId);
  const [reviewCompareFilter, setReviewCompareFilter] = useState<ReviewCompareFilter>('all');
  const [reviewCategoryFilter, setReviewCategoryFilter] = useState<ReviewCategoryFilter>('all');
  const [placeTryFilter, setPlaceTryFilter] = useState<PlaceTryFilter>('all');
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
  const [pickerMode, setPickerMode] = useState<DatePickerMode | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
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

  // Close mobile account menu on outside click or Escape
  useEffect(() => {
    if (!accountMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [accountMenuOpen]);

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
      if (editor || showTagsModal || showGlobalSearch || pickerMode || deletePrompt) return;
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
  }, [editor, showTagsModal, showGlobalSearch, pickerMode, deletePrompt]);

  const tagMap = useMemo(() => new Map(data.tags.map((t) => [t.id, t])), [data.tags]);
  const tagNameMap = useMemo(() => new Map(data.tags.map((t) => [t.id, t.name])), [data.tags]);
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
      (tab === 'places' && placeTryFilter !== 'all') ||
      (tab === 'timeline' && timelineFilter !== 'all')
  );

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedTagId(null);
    setReviewCategoryFilter('all');
    setPlaceTryFilter('all');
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
    setAccountMenuOpen(false);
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
      showToast(`Added “${created.title}” to Ideas`, async () => {
        setDeletePrompt({
          title: created.title,
          typeLabel: 'Idea',
          onConfirm: () => deleteEvent(created.id),
        });
        return true;
      });
    } finally {
      setAddingPlan(false);
    }
  };

  const handleScheduleIdea = async (ev: EventRecord, date: string) => {
    const prevDate = ev.date;
    if (!(await updateEvent(ev.id, { date }))) return false;
    showToast(`Scheduled “${ev.title}” for ${date}`, () =>
      updateEvent(ev.id, { date: prevDate })
    );
    return true;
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

  const handleToggleTryStatus = async (subject: SubjectRecord, nextStatus: TryStatus) => {
    const previous = subject.tryStatus ?? 'tried';
    if (await updateSubject(subject.id, { tryStatus: nextStatus })) {
      showToast(
        nextStatus === 'tried'
          ? `Marked “${subject.name}” as tried`
          : `Moved “${subject.name}” to Want to try`,
        () => updateSubject(subject.id, { tryStatus: previous })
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

  const filteredDatedSubjects = data.subjects
    .filter((s) => {
      if (!s.date) return false;
      if (selectedTagId && !s.tagIds.includes(selectedTagId)) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        matchesSubjectQuery(s, q, tagNameMap) ||
        getSubjectTypeLabel(s.kind).toLowerCase().includes(q) ||
        Boolean(s.parentPlaceId && subjectMap.get(s.parentPlaceId)?.name.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));

  const datedSubjectIds = new Set(data.subjects.filter((s) => Boolean(s.date)).map((s) => s.id));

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
  const searchAndTagFilteredPlaces = data.subjects.filter((s) => {
    if (s.kind !== 'place') return false;
    if (selectedTagId && !s.tagIds.includes(selectedTagId)) return false;
    return matchesSubjectQuery(s, searchQuery, tagNameMap);
  });
  const wantToTryPlacesCount = searchAndTagFilteredPlaces.filter(
    (p) => p.tryStatus === 'want_to_try'
  ).length;
  const triedPlacesCount = searchAndTagFilteredPlaces.length - wantToTryPlacesCount;

  const filteredPlaces = searchAndTagFilteredPlaces
    .filter((s) => {
      if (placeTryFilter === 'want_to_try' && s.tryStatus !== 'want_to_try') return false;
      if (placeTryFilter === 'tried' && s.tryStatus === 'want_to_try') return false;
      return true;
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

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
      if (selectedTagId && !s.tagIds.includes(selectedTagId)) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        matchesSubjectQuery(s, q, tagNameMap) ||
        getSubjectTypeLabel(s.kind).toLowerCase().includes(q) ||
        Boolean(s.parentPlaceId && subjectMap.get(s.parentPlaceId)?.name.toLowerCase().includes(q))
      );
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

            {/* Desktop controls (>= 960px) */}
            <div className="header-desktop-controls">
              <button
                type="button"
                className={`header-manage-btn ${tab === 'manage' ? 'active' : ''}`}
                title="Manage Space (tags, types & admin dashboard)"
                aria-label="Manage Space"
                onClick={() => navigateTo('manage')}
              >
                <LayoutDashboard size={14} />
                <span>Manage</span>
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

            {/* Compact mobile/tablet account dropdown (< 960px) */}
            <div className="account-menu-wrap" ref={accountMenuRef}>
              <button
                type="button"
                className="account-menu-trigger"
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                aria-label="Account and space options"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
              >
                <span className={`sbs-avatar-dot ${currentUserId}`}>
                  {currentMember.name.charAt(0).toUpperCase()}
                </span>
                <span>{currentMember.name}</span>
                <ChevronDown size={13} />
              </button>

              {accountMenuOpen && (
                <div className="account-menu-dropdown" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className={`account-menu-item ${tab === 'manage' ? 'active' : ''}`}
                    onClick={() => navigateTo('manage')}
                  >
                    <LayoutDashboard size={14} />
                    Manage Space
                  </button>
                  {isLocalDemo && (
                    <button
                      type="button"
                      role="menuitem"
                      className="account-menu-item"
                      onClick={() => {
                        switchMember(otherMemberId);
                        setAccountMenuOpen(false);
                      }}
                    >
                      <ArrowLeftRight size={14} />
                      Switch to {profiles[otherMemberId].name}
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    className="account-menu-item danger"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      void logout();
                    }}
                  >
                    <LogOut size={14} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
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
        ) : (
          <Suspense fallback={<TabSkeleton tab={tab} />}>
            {activeSubject ? (
              <SubjectDetailView
                subject={activeSubject}
                onBack={() => navigateTo(activeSubject.kind === 'place' ? 'places' : 'reviews')}
                onOpenSubject={openSubjectDetail}
                onOpenEditor={setEditor}
                onRequestDelete={setDeletePrompt}
              />
            ) : tab === 'home' ? (
              <HomeView
                currentMemberName={currentMember.name}
                pendingEvents={pendingEvents}
                filteredReviews={filteredReviews}
                subjectMap={subjectMap}
                eventMap={eventMap}
                profiles={profiles}
                resolveTags={resolveTags}
                selectedTagId={selectedTagId}
                searchQuery={searchQuery}
                hasActiveFilters={hasActiveFilters}
                quickPlanTitle={quickPlanTitle}
                addingPlan={addingPlan}
                onQuickPlanTitleChange={setQuickPlanTitle}
                onQuickAddPlan={handleQuickAddPlan}
                onScheduleIdea={handleScheduleIdea}
                onCompletePlan={handleCompletePlan}
                onTagClick={handleTagClick}
                onClearFilters={clearFilters}
                onOpenSubject={openSubjectDetail}
                onOpenEditor={setEditor}
                onRequestDelete={setDeletePrompt}
                onDeleteEvent={deleteEvent}
                onDeleteReview={deleteReview}
                onNavigateReviews={() => navigateTo('reviews')}
                onOpenDatePicker={() => setPickerMode('all')}
                toolbar={renderCompactToolbar('Search plans or reviews...')}
              />
            ) : tab === 'timeline' ? (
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
              <PlacesView
                places={filteredPlaces}
                allPlacesCount={searchAndTagFilteredPlaces.length}
                wantToTryCount={wantToTryPlacesCount}
                triedCount={triedPlacesCount}
                tryFilter={placeTryFilter}
                onTryFilterChange={setPlaceTryFilter}
                allReviews={data.reviews}
                allSubjects={data.subjects}
                allEvents={data.events}
                resolveTags={resolveTags}
                selectedTagId={selectedTagId}
                searchQuery={searchQuery}
                hasActiveFilters={hasActiveFilters}
                onTagClick={handleTagClick}
                onClearFilters={clearFilters}
                onOpenSubject={openSubjectDetail}
                onOpenEditor={setEditor}
                onRequestDelete={setDeletePrompt}
                onDeleteSubject={deleteSubject}
                onToggleTryStatus={handleToggleTryStatus}
                onOpenDatePicker={() => setPickerMode('places')}
                toolbar={renderCompactToolbar('Search cafes, restaurants, or neighborhoods...')}
              />
            ) : tab === 'reviews' ? (
              <ReviewsView
                filteredReviews={filteredReviews}
                unreviewedCatalogItems={unreviewedCatalogItems}
                reviewCategoryFilter={reviewCategoryFilter}
                onReviewCategoryFilterChange={setReviewCategoryFilter}
                reviewCompareFilter={reviewCompareFilter}
                onReviewCompareFilterChange={setReviewCompareFilter}
                subjectMap={subjectMap}
                eventMap={eventMap}
                profiles={profiles}
                getSubjectTypeLabel={getSubjectTypeLabel}
                getSubjectReviewBucket={getSubjectReviewBucket}
                resolveTags={resolveTags}
                selectedTagId={selectedTagId}
                hasActiveFilters={hasActiveFilters}
                onTagClick={handleTagClick}
                onClearFilters={clearFilters}
                onOpenSubject={openSubjectDetail}
                onOpenEditor={setEditor}
                onRequestDelete={setDeletePrompt}
                onDeleteReview={deleteReview}
                onDeleteSubject={deleteSubject}
                onToggleTryStatus={handleToggleTryStatus}
                onOpenDatePicker={() => setPickerMode('movies')}
                toolbar={renderCompactToolbar('Search dishes, movies, places, or notes...')}
              />
            ) : tab === 'profiles' ? (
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
              <div key="manage" className="tab-panel-enter">
                <AdminDashboard
                  onOpenSubject={openSubjectDetail}
                  onOpenEditor={setEditor}
                  onRequestDelete={setDeletePrompt}
                  onToast={showToast}
                />
              </div>
            )}
          </Suspense>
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

      {/* Lazy-loaded Modals */}
      <Suspense fallback={null}>
        {editor && (
          <EntityFormModal
            editor={editor}
            onSwitchEditor={setEditor}
            onClose={() => setEditor(null)}
          />
        )}
        {showTagsModal && <TagsManagerModal onClose={() => setShowTagsModal(false)} />}
        {showGlobalSearch && (
          <GlobalSearchModal
            onClose={() => setShowGlobalSearch(false)}
            onOpenSubject={openSubjectDetail}
            onOpenEditor={setEditor}
          />
        )}
        {pickerMode && (
          <DateNightPickerModal
            initialMode={pickerMode}
            onClose={() => setPickerMode(null)}
            onOpenSubject={openSubjectDetail}
            onOpenEditor={setEditor}
          />
        )}
      </Suspense>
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
