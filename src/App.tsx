import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarPlus,
  CalendarRange,
  ChevronDown,
  Film,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  Moon,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Sun,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { useStore } from './data/store';
import type { EventRecord, MemberId, SubjectRecord } from './types/domain';
import {
  computeReviewCompareCounts,
  sortMovies,
  sortPlaces,
  type MovieSortMode,
  type PlaceSortMode,
} from './utils/catalogSort';
import { getEventCalendarDate, getTodayLocalDate } from './utils/dates';
import { buildHashRoute, parseHashRoute, type CozyTab } from './utils/hashRoute';
import { getTimelineReviewsForFilter } from './utils/outingFlow';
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
import { MoviesView, type MovieTryFilter } from './views/MoviesView';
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

type OpenHeaderMenu = 'add' | 'account' | null;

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

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem('kari-emi-theme');
      if (saved === 'dark' || saved === 'light') return saved;
      if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
    } catch {
      // ignore storage errors
    }
    return 'light';
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem('kari-emi-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const initialRoute = useMemo(() => parseHashRoute(window.location.hash), []);
  const [tab, setTab] = useState<CozyTab>(initialRoute.tab);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(initialRoute.subjectId);
  const [reviewCompareFilter, setReviewCompareFilter] = useState<ReviewCompareFilter>('all');
  const [reviewCategoryFilter, setReviewCategoryFilter] = useState<ReviewCategoryFilter>('all');
  const [placeTryFilter, setPlaceTryFilter] = useState<PlaceTryFilter>('all');
  const [placeSortMode, setPlaceSortMode] = useState<PlaceSortMode>('recent');
  const [movieTryFilter, setMovieTryFilter] = useState<MovieTryFilter>('all');
  const [movieSortMode, setMovieSortMode] = useState<MovieSortMode>('recent');
  const [timelineFilter, setTimelineFilter] = useState<TimelineItemFilter>('all');
  const [focusedTimelineEventId, setFocusedTimelineEventId] = useState<string | null>(null);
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

  // Mutually exclusive header menus (+ Add & Account) with full keyboard navigation
  const [openHeaderMenu, setOpenHeaderMenu] = useState<OpenHeaderMenu>(null);
  const quickAddWrapRef = useRef<HTMLDivElement | null>(null);
  const quickAddTriggerRef = useRef<HTMLButtonElement | null>(null);
  const quickAddMenuRef = useRef<HTMLDivElement | null>(null);
  const accountWrapRef = useRef<HTMLDivElement | null>(null);
  const accountTriggerRef = useRef<HTMLButtonElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  const [deletePrompt, setDeletePrompt] = useState<DeletePrompt | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const quickAddOpen = openHeaderMenu === 'add';
  const accountMenuOpen = openHeaderMenu === 'account';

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

  // Focus first menuitem when a header menu opens, and close on outside pointerdown
  useEffect(() => {
    if (!openHeaderMenu) return;

    const activeMenuRef = openHeaderMenu === 'add' ? quickAddMenuRef : accountMenuRef;
    const activeWrapRef = openHeaderMenu === 'add' ? quickAddWrapRef : accountWrapRef;

    const rafId = window.requestAnimationFrame(() => {
      const firstItem = activeMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
      firstItem?.focus();
    });

    const handlePointerDown = (e: PointerEvent) => {
      if (activeWrapRef.current && !activeWrapRef.current.contains(e.target as Node)) {
        setOpenHeaderMenu(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [openHeaderMenu]);

  const handleMenuKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>,
    menuRef: React.RefObject<HTMLDivElement | null>,
    triggerRef: React.RefObject<HTMLButtonElement | null>
  ) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []
    );
    if (items.length === 0) return;

    const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(currentIdx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(currentIdx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpenHeaderMenu(null);
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      triggerRef.current?.focus();
      setOpenHeaderMenu(null);
    }
  };

  // Browser Back/Forward sync via URL hash
  useEffect(() => {
    const handleHashChange = () => {
      const next = parseHashRoute(window.location.hash);
      setTab(next.tab);
      setSelectedSubjectId(next.subjectId);
      if (next.tab !== 'timeline') setFocusedTimelineEventId(null);
      setOpenHeaderMenu(null);
      setSearchQuery('');
      setSelectedTagId(null);
      setShowTagDrawer(false);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Global "/" (local search), "n" (quick + Add menu), and Cmd/Ctrl+K (global search) shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || !currentUserId || authLoading || recoveringPassword) {
        return;
      }
      const anotherDialogOpen = editor || showTagsModal || pickerMode || deletePrompt;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (anotherDialogOpen || e.repeat) return;
        e.preventDefault();
        setOpenHeaderMenu(null);
        setShowGlobalSearch((prev) => !prev);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || anotherDialogOpen || showGlobalSearch) return;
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
      if (e.key === '/') {
        setOpenHeaderMenu(null);
        if (searchInputRef.current) {
          e.preventDefault();
          searchInputRef.current.focus();
        } else {
          e.preventDefault();
          setShowGlobalSearch(true);
        }
      } else if (e.key.toLowerCase() === 'n' && !e.shiftKey && !e.repeat) {
        e.preventDefault();
        setOpenHeaderMenu((prev) => {
          const next = prev === 'add' ? null : 'add';
          if (next === null) {
            window.requestAnimationFrame(() => quickAddTriggerRef.current?.focus());
          }
          return next;
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    authLoading,
    currentUserId,
    recoveringPassword,
    editor,
    showTagsModal,
    showGlobalSearch,
    pickerMode,
    deletePrompt,
  ]);

  const tagMap = useMemo(() => new Map(data.tags.map((t) => [t.id, t])), [data.tags]);
  const tagNameMap = useMemo(() => new Map(data.tags.map((t) => [t.id, t.name])), [data.tags]);
  const selectedTagId = tagFilterId && tagMap.has(tagFilterId) ? tagFilterId : null;
  const subjectMap = useMemo(() => new Map(data.subjects.map((s) => [s.id, s])), [data.subjects]);
  const eventMap = useMemo(() => new Map(data.events.map((e) => [e.id, e])), [data.events]);
  const reviewsByEvent = useMemo(() => {
    const grouped = new Map<string, typeof data.reviews>();
    for (const review of data.reviews) {
      if (!review.eventId) continue;
      const group = grouped.get(review.eventId);
      if (group) group.push(review);
      else grouped.set(review.eventId, [review]);
    }
    return grouped;
  }, [data.reviews]);

  // Reconcile deep-linked movie URLs if opened via legacy #/places/<movieId>
  useEffect(() => {
    if (!selectedSubjectId) return;
    const target = subjectMap.get(selectedSubjectId);
    if (!target) return;
    const expectedTab: CozyTab =
      getSubjectReviewBucket(target.kind) === 'movies' ? 'movies' : 'places';
    if (tab !== expectedTab) {
      setTab(expectedTab);
      const nextHash = buildHashRoute(expectedTab, selectedSubjectId);
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash);
      }
    }
  }, [selectedSubjectId, subjectMap, tab, getSubjectReviewBucket]);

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
      (tab === 'movies' && movieTryFilter !== 'all') ||
      (tab === 'timeline' && timelineFilter !== 'all')
  );

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedTagId(null);
    setReviewCategoryFilter('all');
    setPlaceTryFilter('all');
    setMovieTryFilter('all');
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

  const navigateTo = (next: CozyTab, compareFilter: ReviewCompareFilter = 'all') => {
    const isChangingTab = next !== tab || Boolean(selectedSubjectId);
    setSelectedSubjectId(null);
    setTab(next);
    setReviewCompareFilter(compareFilter);
    setFocusedTimelineEventId(null);
    setOpenHeaderMenu(null);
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
    window.scrollTo(0, 0);
  };

  const openSubjectDetail = (subjectId: string) => {
    const target = subjectMap.get(subjectId);
    if (!target) return;
    const destTab: CozyTab =
      getSubjectReviewBucket(target.kind) === 'movies' ? 'movies' : 'places';
    setSelectedSubjectId(subjectId);
    setTab(destTab);
    setOpenHeaderMenu(null);
    const nextHash = buildHashRoute(destTab, subjectId);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo(0, 0);
  };

  const openTimelineEvent = (eventId: string) => {
    navigateTo('timeline');
    setFocusedTimelineEventId(eventId);
  };

  const openQuickEditor = (nextEditor: EditorState) => {
    quickAddTriggerRef.current?.focus();
    setOpenHeaderMenu(null);
    setEditor(nextEditor);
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

  const handleScheduleIdea = async (ev: EventRecord, date: string): Promise<boolean> => {
    const prevDate = ev.date;
    if (!(await updateEvent(ev.id, { date }))) return false;
    showToast(`Scheduled “${ev.title}” for ${date}`, () =>
      updateEvent(ev.id, { date: prevDate })
    );
    return true;
  };

  const handleCompletePlan = async (ev: EventRecord) => {
    const hadDate = Boolean(ev.date);
    const completedDate = hadDate ? ev.date : getTodayLocalDate();
    const patch: Partial<EventRecord> = {
      status: 'done',
      ...(hadDate ? {} : { date: completedDate }),
    };
    if (await updateEvent(ev.id, patch)) {
      const completedEvent: EventRecord = { ...ev, ...patch, status: 'done', date: completedDate };
      showToast(
        `Moved “${ev.title}” to Timeline`,
        () =>
          updateEvent(ev.id, {
            status: 'pending',
            ...(hadDate ? {} : { date: undefined }),
          }),
        {
          label: 'Add reviews',
          onClick: () =>
            setEditor({
              kind: 'outing',
              existingEvent: completedEvent,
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

  const datedMemories = data.events.filter((e) => e.status === 'done' && getEventCalendarDate(e));
  const doneEventIds = new Set(datedMemories.map((e) => e.id));
  const doneEvents = datedMemories.filter((event) => {
    const linkedReviews = reviewsByEvent.get(event.id) ?? [];
    return matchesTagAndSearch(
      [...event.tagIds, ...linkedReviews.flatMap((review) => review.tagIds)],
      [
        event.title,
        event.notes,
        event.subjectId ? subjectMap.get(event.subjectId)?.name : undefined,
        event.placeId ? subjectMap.get(event.placeId)?.name : undefined,
        ...linkedReviews.flatMap((review) => [
          review.subjectName,
          review.text,
          profiles[review.authorId].name,
        ]),
      ]
    );
  });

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

  const filteredAllDatedReviews = data.reviews
    .filter(
      (r) =>
        Boolean(r.date) &&
        matchesTagAndSearch(r.tagIds, [
          r.subjectName,
          r.text,
          profiles[r.authorId].name,
          r.eventId ? eventMap.get(r.eventId)?.title : undefined,
        ])
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const filteredStandaloneReviews = filteredAllDatedReviews.filter(
    (r) =>
      !(r.eventId && doneEventIds.has(r.eventId)) &&
      !(r.subjectId && datedSubjectIds.has(r.subjectId))
  );

  const timelineEvents = doneEvents.filter((event) => {
    if (timelineFilter === 'all' || timelineFilter === 'events') return true;
    const linkedSubject = event.subjectId ? subjectMap.get(event.subjectId) : undefined;
    if (timelineFilter === 'places') return Boolean(event.placeId || linkedSubject?.kind === 'place');
    if (timelineFilter !== 'movies') return false;

    return (
      getSubjectReviewBucket(linkedSubject?.kind) === 'movies' ||
      event.tagIds.some((id) => MOVIE_TAG_NAMES.has(tagMap.get(id)?.name.toLowerCase() ?? '')) ||
      Boolean(reviewsByEvent.get(event.id)?.some(
        (review) =>
          review.subjectId &&
          getSubjectReviewBucket(subjectMap.get(review.subjectId)?.kind) === 'movies'
      ))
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
  const timelineReviews = getTimelineReviewsForFilter(
    filteredAllDatedReviews,
    filteredStandaloneReviews,
    timelineFilter
  );
  const timelineTotalCount = timelineEvents.length + timelineSubjects.length + timelineReviews.length;

  const baseFilteredReviews = data.reviews.filter((r) =>
    matchesTagAndSearch(r.tagIds, [
      r.subjectName,
      r.text,
      profiles[r.authorId].name,
      r.eventId ? eventMap.get(r.eventId)?.title : undefined,
    ])
  );

  const reviewCategoryCounts: Record<ReviewCategoryFilter, number> = {
    all: baseFilteredReviews.length,
    food: 0,
    movies: 0,
    places: 0,
    other: 0,
  };
  for (const r of baseFilteredReviews) {
    const linkedSub = r.subjectId ? subjectMap.get(r.subjectId) : undefined;
    const bucket = getSubjectReviewBucket(linkedSub?.kind);
    reviewCategoryCounts[bucket] += 1;
  }

  const filteredReviews = baseFilteredReviews
    .filter((r) => {
      if (tab === 'reviews' && reviewCategoryFilter !== 'all') {
        const linkedSub = r.subjectId ? subjectMap.get(r.subjectId) : undefined;
        if (getSubjectReviewBucket(linkedSub?.kind) !== reviewCategoryFilter) return false;
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const missingMyReviewCount = computeReviewCompareCounts(data.reviews, currentUserId).missing_mine;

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

  const filteredPlaces = sortPlaces(
    searchAndTagFilteredPlaces.filter((s) => {
      if (placeTryFilter === 'want_to_try' && s.tryStatus !== 'want_to_try') return false;
      if (placeTryFilter === 'tried' && s.tryStatus === 'want_to_try') return false;
      return true;
    }),
    placeSortMode,
    data.reviews,
    data.events
  );

  // Movies & Shows in the dedicated Movies tab
  const searchAndTagFilteredMovies = data.subjects.filter((s) => {
    if (getSubjectReviewBucket(s.kind) !== 'movies') return false;
    if (selectedTagId && !s.tagIds.includes(selectedTagId)) return false;
    return matchesSubjectQuery(s, searchQuery, tagNameMap);
  });
  const watchlistMoviesCount = searchAndTagFilteredMovies.filter(
    (m) => m.tryStatus === 'want_to_try'
  ).length;
  const watchedMoviesCount = searchAndTagFilteredMovies.length - watchlistMoviesCount;

  const subjectRecencyKey = (s: SubjectRecord) => s.date || s.updatedAt || '';

  const filteredMovies = sortMovies(
    searchAndTagFilteredMovies.filter((s) => {
      if (movieTryFilter === 'want_to_try' && s.tryStatus !== 'want_to_try') return false;
      if (movieTryFilter === 'tried' && s.tryStatus === 'want_to_try') return false;
      return true;
    }),
    movieSortMode,
    data.reviews
  );

  const reviewedSubjectIds = new Set(
    data.reviews.map((r) => r.subjectId).filter((id): id is string => Boolean(id))
  );
  // Non-place, non-movie catalog items (e.g. dishes/other) waiting for a review
  const unreviewedCatalogItems = data.subjects
    .filter((s) => {
      const bucket = getSubjectReviewBucket(s.kind);
      if (s.kind === 'place' || bucket === 'places' || bucket === 'movies') return false;
      if (reviewedSubjectIds.has(s.id)) return false;
      if (reviewCategoryFilter !== 'all' && bucket !== reviewCategoryFilter) {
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
    .sort((a, b) => subjectRecencyKey(b).localeCompare(subjectRecencyKey(a)));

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
            aria-pressed={selectedTagId === null}
            onClick={() => setSelectedTagId(null)}
          >
            All tags
          </button>
          {data.tags.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tag-chip ${selectedTagId === t.id ? 'active' : ''}`}
              aria-pressed={selectedTagId === t.id}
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
          <button
            type="button"
            className="brand-mark border-0 bg-transparent p-0 cursor-pointer min-w-0"
            onClick={() => navigateTo('home')}
            aria-label="Go to Home"
          >
            <img
              src="/logo-192.png"
              alt=""
              className="brand-logo"
              width={30}
              height={30}
            />
            <span>{profiles.kari.name}</span>
            <span className="brand-separator">+</span>
            <span>{profiles.emi.name}</span>
          </button>

          {/* Option A: 5 clean content tabs */}
          <nav className="cozy-nav" aria-label="Primary navigation">
            <button
              type="button"
              className={`cozy-nav-btn ${tab === 'home' ? 'active' : ''}`}
              aria-current={tab === 'home' ? 'page' : undefined}
              onClick={() => navigateTo('home')}
            >
              <Home size={14} aria-hidden="true" />
              Home
            </button>
            <button
              type="button"
              className={`cozy-nav-btn ${tab === 'timeline' ? 'active' : ''}`}
              aria-current={tab === 'timeline' ? 'page' : undefined}
              onClick={() => navigateTo('timeline')}
            >
              <CalendarRange size={14} aria-hidden="true" />
              Timeline
            </button>
            <button
              type="button"
              className={`cozy-nav-btn ${tab === 'places' ? 'active' : ''}`}
              aria-current={tab === 'places' ? 'page' : undefined}
              onClick={() => navigateTo('places')}
            >
              <MapPin size={14} aria-hidden="true" />
              Places
            </button>
            <button
              type="button"
              className={`cozy-nav-btn ${tab === 'movies' ? 'active' : ''}`}
              aria-current={tab === 'movies' ? 'page' : undefined}
              onClick={() => navigateTo('movies')}
            >
              <Film size={14} aria-hidden="true" />
              Movies
            </button>
            <button
              type="button"
              className={`cozy-nav-btn ${tab === 'reviews' ? 'active' : ''}`}
              aria-current={tab === 'reviews' ? 'page' : undefined}
              onClick={() => navigateTo('reviews')}
            >
              <Star size={14} aria-hidden="true" />
              Reviews
            </button>
          </nav>

          <div className="header-right">
            {/* Global + Add button (always accessible on desktop & mobile) */}
            <div className="quick-add-menu-wrap" ref={quickAddWrapRef}>
              <button
                ref={quickAddTriggerRef}
                type="button"
                className="header-add-btn"
                aria-expanded={quickAddOpen}
                aria-haspopup="menu"
                aria-controls={quickAddOpen ? 'quick-add-menu' : undefined}
                aria-keyshortcuts="n"
                aria-label="Quick add"
                title="Add anything (N)"
                onClick={() => setOpenHeaderMenu((prev) => (prev === 'add' ? null : 'add'))}
              >
                <Plus size={14} aria-hidden="true" focusable="false" />
                <span>Add</span>
              </button>

              {quickAddOpen && (
                <div
                  id="quick-add-menu"
                  ref={quickAddMenuRef}
                  className="account-menu-dropdown"
                  role="menu"
                  aria-label="Create new"
                  onKeyDown={(e) => handleMenuKeyDown(e, quickAddMenuRef, quickAddTriggerRef)}
                >
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className="account-menu-item"
                    onClick={() => openQuickEditor({ kind: 'outing' })}
                  >
                    <CalendarRange size={14} aria-hidden="true" />
                    Log memory
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className="account-menu-item"
                    onClick={() => openQuickEditor({ kind: 'event', defaultStatus: 'pending' })}
                  >
                    <CalendarPlus size={14} aria-hidden="true" />
                    Plan / Idea
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className="account-menu-item"
                    onClick={() => openQuickEditor({ kind: 'review' })}
                  >
                    <Star size={14} aria-hidden="true" />
                    Review
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className="account-menu-item"
                    onClick={() =>
                      openQuickEditor({ kind: 'subject', defaultKind: 'movie', lockKind: true })
                    }
                  >
                    <Film size={14} aria-hidden="true" />
                    Movie / Show
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className="account-menu-item"
                    onClick={() =>
                      openQuickEditor({ kind: 'subject', defaultKind: 'place', lockKind: true })
                    }
                  >
                    <MapPin size={14} aria-hidden="true" />
                    Place
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="icon-btn shrink-0"
              title="Search everything (⌘/Ctrl + K)"
              aria-label="Search everything"
              onClick={() => {
                setOpenHeaderMenu(null);
                setShowGlobalSearch(true);
              }}
            >
              <Search size={15} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="icon-btn shrink-0"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
            </button>

            {/* Desktop controls (>= 960px): Kari & Emi profile pill + Manage + Sign out */}
            <div className="header-desktop-controls">
              <button
                type="button"
                className={`member-switch-pill ${tab === 'profiles' ? 'active' : ''}`}
                aria-current={tab === 'profiles' ? 'page' : undefined}
                title={`${coupleLabel} — profiles, preferences, wishlist & recap`}
                aria-label={coupleLabel}
                onClick={() => navigateTo('profiles')}
              >
                <Users size={13} aria-hidden="true" />
                {coupleLabel}
              </button>
              <button
                type="button"
                className={`header-manage-btn ${tab === 'manage' ? 'active' : ''}`}
                aria-current={tab === 'manage' ? 'page' : undefined}
                title="Manage (tags, types & admin dashboard)"
                aria-label="Manage"
                onClick={() => navigateTo('manage')}
              >
                <LayoutDashboard size={14} aria-hidden="true" />
                <span>Manage</span>
              </button>
              {isLocalDemo && (
                <button
                  type="button"
                  className="icon-btn"
                  title={`Switch to ${profiles[otherMemberId].name} (local demo)`}
                  aria-label={`Switch to ${profiles[otherMemberId].name}`}
                  onClick={() => switchMember(otherMemberId)}
                >
                  <ArrowLeftRight size={14} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                title="Sign out"
                aria-label="Sign out"
                onClick={() => void logout()}
              >
                <LogOut size={15} aria-hidden="true" />
              </button>
            </div>

            {/* Compact mobile/tablet account dropdown (< 960px) */}
            <div className="account-menu-wrap" ref={accountWrapRef}>
              <button
                ref={accountTriggerRef}
                type="button"
                className={`account-menu-trigger ${tab === 'profiles' || tab === 'manage' ? 'active' : ''}`}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                aria-controls={accountMenuOpen ? 'account-menu' : undefined}
                aria-label="Profiles and space options"
                onClick={() => setOpenHeaderMenu((prev) => (prev === 'account' ? null : 'account'))}
              >
                <span className={`sbs-avatar-dot ${currentUserId}`}>
                  {currentMember.name.charAt(0).toUpperCase()}
                </span>
                <span>{currentMember.name}</span>
                <ChevronDown size={13} aria-hidden="true" />
              </button>

              {accountMenuOpen && (
                <div
                  id="account-menu"
                  ref={accountMenuRef}
                  className="account-menu-dropdown"
                  role="menu"
                  aria-label="Profiles and space options"
                  onKeyDown={(e) => handleMenuKeyDown(e, accountMenuRef, accountTriggerRef)}
                >
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    aria-current={tab === 'profiles' ? 'page' : undefined}
                    className={`account-menu-item ${tab === 'profiles' ? 'active' : ''}`}
                    onClick={() => navigateTo('profiles')}
                  >
                    <Users size={14} aria-hidden="true" />
                    {coupleLabel}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    aria-current={tab === 'manage' ? 'page' : undefined}
                    className={`account-menu-item ${tab === 'manage' ? 'active' : ''}`}
                    onClick={() => navigateTo('manage')}
                  >
                    <LayoutDashboard size={14} aria-hidden="true" />
                    Manage
                  </button>
                  {isLocalDemo && (
                    <button
                      type="button"
                      role="menuitem"
                      tabIndex={-1}
                      className="account-menu-item"
                      onClick={() => {
                        switchMember(otherMemberId);
                        setOpenHeaderMenu(null);
                      }}
                    >
                      <ArrowLeftRight size={14} aria-hidden="true" />
                      Switch to {profiles[otherMemberId].name}
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className="account-menu-item danger"
                    onClick={() => {
                      setOpenHeaderMenu(null);
                      void logout();
                    }}
                  >
                    <LogOut size={14} aria-hidden="true" />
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
                onBack={() =>
                  navigateTo(
                    activeSubject.kind === 'place'
                      ? 'places'
                      : getSubjectReviewBucket(activeSubject.kind) === 'movies'
                        ? 'movies'
                        : 'reviews'
                  )
                }
                onOpenSubject={openSubjectDetail}
                onOpenEvent={openTimelineEvent}
                onOpenEditor={setEditor}
                onRequestDelete={setDeletePrompt}
              />
            ) : tab === 'home' ? (
              <HomeView
                currentMemberName={currentMember.name}
                pendingEvents={pendingEvents}
                filteredReviews={filteredReviews}
                missingMyReviewCount={missingMyReviewCount}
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
                onOpenEvent={openTimelineEvent}
                onOpenEditor={setEditor}
                onRequestDelete={setDeletePrompt}
                onDeleteEvent={deleteEvent}
                onDeleteReview={deleteReview}
                onNavigateReviews={(openMissingMine) =>
                  navigateTo('reviews', openMissingMine ? 'missing_mine' : 'all')
                }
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
                    onClick={() => setEditor({ kind: 'outing' })}
                  >
                    <Plus size={14} />
                    Log memory
                  </button>
                </div>

                {renderCompactToolbar(
                  'Search memories, movies, places, or reviews...',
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
                  eventMap={eventMap}
                  focusedEventId={focusedTimelineEventId}
                  resolveTags={resolveTags}
                  activeTagId={selectedTagId}
                  onTagClick={handleTagClick}
                  onOpenSubject={openSubjectDetail}
                  onOpenEditor={setEditor}
                  onDeleteEvent={(ev) =>
                    setDeletePrompt({
                      title: ev.title,
                      typeLabel: 'Memory',
                      detailMessage: 'Linked reviews stay saved.',
                      onConfirm: () => deleteEvent(ev.id),
                    })
                  }
                  onDeleteSubject={(sub) =>
                    setDeletePrompt({
                      title: sub.name,
                      typeLabel: getSubjectTypeLabel(sub.kind),
                      detailMessage: 'Existing reviews keep the name as text.',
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
                sortMode={placeSortMode}
                onSortModeChange={setPlaceSortMode}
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
                onOpenDatePicker={() => setPickerMode('places')}
                toolbar={renderCompactToolbar('Search cafes, restaurants, or neighborhoods...')}
              />
            ) : tab === 'movies' ? (
              <MoviesView
                movies={filteredMovies}
                allMoviesCount={searchAndTagFilteredMovies.length}
                watchlistCount={watchlistMoviesCount}
                watchedCount={watchedMoviesCount}
                tryFilter={movieTryFilter}
                onTryFilterChange={setMovieTryFilter}
                sortMode={movieSortMode}
                onSortModeChange={setMovieSortMode}
                allReviews={data.reviews}
                profiles={profiles}
                getSubjectTypeLabel={getSubjectTypeLabel}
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
                onOpenDatePicker={() => setPickerMode('movies')}
                toolbar={renderCompactToolbar('Search movies, shows, or release years...')}
              />
            ) : tab === 'reviews' ? (
              <ReviewsView
                currentUserId={currentUserId}
                filteredReviews={filteredReviews}
                categoryCounts={reviewCategoryCounts}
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
                onOpenEvent={openTimelineEvent}
                onOpenEditor={setEditor}
                onRequestDelete={setDeletePrompt}
                onDeleteReview={deleteReview}
                onDeleteSubject={deleteSubject}
                toolbar={renderCompactToolbar('Search dishes, movies, places, or notes...')}
              />
            ) : tab === 'profiles' ? (
              <div key="profiles" className="tab-panel-enter">
                <ProfileView
                  onOpenSubject={openSubjectDetail}
                  onOpenTimeline={() => navigateTo('timeline')}
                  onOpenReviews={() => navigateTo('reviews')}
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

      {/* Mobile Bottom Navigation (5 clean content tabs — Option A) */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={`mobile-nav-btn ${tab === 'home' ? 'active' : ''}`}
          aria-current={tab === 'home' ? 'page' : undefined}
          onClick={() => navigateTo('home')}
        >
          <Home size={18} aria-hidden="true" />
          <span>Home</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${tab === 'timeline' ? 'active' : ''}`}
          aria-current={tab === 'timeline' ? 'page' : undefined}
          onClick={() => navigateTo('timeline')}
        >
          <CalendarRange size={18} aria-hidden="true" />
          <span>Timeline</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${tab === 'places' ? 'active' : ''}`}
          aria-current={tab === 'places' ? 'page' : undefined}
          onClick={() => navigateTo('places')}
        >
          <MapPin size={18} aria-hidden="true" />
          <span>Places</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${tab === 'movies' ? 'active' : ''}`}
          aria-current={tab === 'movies' ? 'page' : undefined}
          onClick={() => navigateTo('movies')}
        >
          <Film size={18} aria-hidden="true" />
          <span>Movies</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${tab === 'reviews' ? 'active' : ''}`}
          aria-current={tab === 'reviews' ? 'page' : undefined}
          onClick={() => navigateTo('reviews')}
        >
          <Star size={18} aria-hidden="true" />
          <span>Reviews</span>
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
