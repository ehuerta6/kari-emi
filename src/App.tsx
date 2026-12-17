import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Toaster } from 'sonner';
import { Drawer } from 'vaul';
import {
  ArrowLeftRight,
  CalendarPlus,
  CalendarRange,
  Camera,
  Dices,
  Film,
  Home,
  Images,
  LayoutDashboard,
  LogOut,
  MapPin,
  Moon,
  Palette,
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
import { MemberAvatar } from './components/MemberAvatar';
import { SlidingPillBg } from './components/ui/SlidingPillBg';
import { useAppearance } from './hooks/useAppearance';
import { useToast } from './hooks/useToast';
import type { EventRecord, MemberId, SubjectRecord } from './types/domain';
import {
  computeReviewCompareCounts,
  sortMovies,
  sortPlaces,
  type MovieSortMode,
  type PlaceSortMode,
} from './utils/catalogSort';
import { getEventCalendarDate, getTodayLocalDate } from './utils/dates';
import {
  buildHashRoute,
  buildSubjectHashRoute,
  getSubjectTab,
  parseHashRoute,
  type CozyTab,
} from './utils/hashRoute';
import { getGlobalMemberVars } from './utils/profileTheme';
import { getTimelineReviewsForFilter } from './utils/outingFlow';
import { matchesSubjectQuery, type DatePickerMode } from './utils/subjects';
import { ResetPasswordScreen } from './components/ResetPasswordScreen';
import { LoginScreen } from './components/LoginScreen';
import { AppSidebar, type OpenHeaderMenu } from './components/AppSidebar';
import { AppearanceDrawer } from './components/AppearanceDrawer';
import type { ReviewCompareFilter, ReviewSortMode } from './components/SideBySideReviews';
import type { TimelineItemFilter } from './components/VisualTimeline';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import type { EditorState } from './components/EntityFormModal';
import { AppShellSkeleton, TabSkeleton } from './components/TabSkeletons';
import { HomeView } from './views/HomeView';
import { PlacesView, type PlaceTryFilter } from './views/PlacesView';
import { MoviesView, type MovieTryFilter } from './views/MoviesView';
import { ReviewsView, type ReviewCategoryFilter } from './views/ReviewsView';
import { PhotosView } from './views/PhotosView';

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

const subjectRecencyKey = (s: SubjectRecord) => s.date || s.updatedAt || '';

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

  const {
    appearance,
    updateAppearance,
    toggleTheme,
    toggleSidebarCollapsed,
    resetAppearance,
  } = useAppearance(currentUserId);
  const { showToast } = useToast();

  const initialRoute = useMemo(() => parseHashRoute(window.location.hash), []);
  const [tab, setTab] = useState<CozyTab>(initialRoute.tab);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(initialRoute.subjectId);
  const [reviewCompareFilter, setReviewCompareFilter] = useState<ReviewCompareFilter>('all');
  const [reviewSortMode, setReviewSortMode] = useState<ReviewSortMode>('recent');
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
  const [quickPlanDate, setQuickPlanDate] = useState('');
  const [quickPlanPlaceId, setQuickPlanPlaceId] = useState('');
  const [addingPlan, setAddingPlan] = useState(false);

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [showTagsModal, setShowTagsModal] = useState(false);
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [showAppearance, setShowAppearance] = useState(false);
  const [showMobileMore, setShowMobileMore] = useState(false);
  const [showMobileCapture, setShowMobileCapture] = useState(false);
  const [pickerMode, setPickerMode] = useState<DatePickerMode | null>(null);
  const [openHeaderMenu, setOpenHeaderMenu] = useState<OpenHeaderMenu>(null);
  const [deletePrompt, setDeletePrompt] = useState<DeletePrompt | null>(null);

  const quickAddTriggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const gChordUntilRef = useRef<number>(0);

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
      const anotherDialogOpen = editor || showTagsModal || pickerMode || deletePrompt || showAppearance;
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
      const keyLower = e.key.toLowerCase();
      const now = Date.now();
      if (gChordUntilRef.current > now && !e.repeat) {
        const chordMap: Record<string, CozyTab> = {
          h: 'home',
          t: 'timeline',
          a: 'photos',
          p: 'places',
          m: 'movies',
          r: 'reviews',
          k: 'profiles',
        };
        const dest = chordMap[keyLower];
        gChordUntilRef.current = 0;
        if (dest) {
          e.preventDefault();
          setSelectedSubjectId(null);
          setTab(dest);
          setOpenHeaderMenu(null);
          const nextHash = buildHashRoute(dest, null);
          if (window.location.hash !== nextHash) window.location.hash = nextHash;
          window.scrollTo(0, 0);
          return;
        }
      }
      if (keyLower === 'g' && !e.shiftKey && !e.repeat) {
        gChordUntilRef.current = now + 700;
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
      } else if (e.key === '[' && !e.repeat) {
        e.preventDefault();
        toggleSidebarCollapsed();
      } else if (keyLower === 'n' && !e.shiftKey && !e.repeat) {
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
    showAppearance,
    pickerMode,
    deletePrompt,
    toggleSidebarCollapsed,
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

  // Reconcile deep-linked entity URLs (e.g. legacy #/places/<menuItemId> -> #/menu-items/<id>)
  useEffect(() => {
    if (!selectedSubjectId) return;
    const target = subjectMap.get(selectedSubjectId);
    if (!target) return;
    const isMovie = getSubjectReviewBucket(target.kind) === 'movies';
    const expectedTab = getSubjectTab(target.kind, isMovie);
    const expectedHash = buildSubjectHashRoute(target.id, target.kind, isMovie);
    if (tab !== expectedTab) {
      setTab(expectedTab);
    }
    if (window.location.hash !== expectedHash) {
      window.history.replaceState(null, '', expectedHash);
    }
  }, [selectedSubjectId, subjectMap, tab, getSubjectReviewBucket]);

  const matchesTagAndSearch = useCallback(
    (tagIds: string[], searchableParts: Array<string | undefined>) => {
      if (selectedTagId && !tagIds.includes(selectedTagId)) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return searchableParts.some((p) => p?.toLowerCase().includes(q));
    },
    [selectedTagId, searchQuery]
  );

  // --- Memoized filtered datasets ---
  const pendingEvents = useMemo(
    () =>
      data.events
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
        }),
    [data.events, matchesTagAndSearch, subjectMap]
  );

  const { doneEventIds, doneEvents } = useMemo(() => {
    const datedMemories = data.events.filter((e) => e.status === 'done' && getEventCalendarDate(e));
    const ids = new Set(datedMemories.map((e) => e.id));
    const filtered = datedMemories.filter((event) => {
      const linkedReviews = reviewsByEvent.get(event.id) ?? [];
      return matchesTagAndSearch(
        [...event.tagIds, ...linkedReviews.flatMap((review) => review.tagIds)],
        [
          event.title,
          event.notes,
          ...(event.itemIds ?? []).map(id => subjectMap.get(id)?.name),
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
    return { doneEventIds: ids, doneEvents: filtered };
  }, [data.events, reviewsByEvent, matchesTagAndSearch, subjectMap, profiles]);

  const { filteredDatedSubjects, datedSubjectIds } = useMemo(() => {
    const ids = new Set(data.subjects.filter((s) => Boolean(s.date)).map((s) => s.id));
    const q = searchQuery.trim().toLowerCase();
    const filtered = data.subjects
      .filter((s) => {
        if (!s.date) return false;
        if (selectedTagId && !s.tagIds.includes(selectedTagId)) return false;
        if (!q) return true;
        return (
          matchesSubjectQuery(s, q, tagNameMap) ||
          getSubjectTypeLabel(s.kind).toLowerCase().includes(q) ||
          Boolean(s.parentPlaceId && subjectMap.get(s.parentPlaceId)?.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
    return { filteredDatedSubjects: filtered, datedSubjectIds: ids };
  }, [data.subjects, searchQuery, selectedTagId, tagNameMap, getSubjectTypeLabel, subjectMap]);

  const filteredAllDatedReviews = useMemo(
    () =>
      data.reviews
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
        .sort((a, b) => b.date.localeCompare(a.date)),
    [data.reviews, matchesTagAndSearch, profiles, eventMap]
  );

  const { timelineEvents, timelineSubjects, timelineReviews, timelineTotalCount } = useMemo(() => {
    const standalone = filteredAllDatedReviews.filter(
      (r) =>
        !(r.eventId && doneEventIds.has(r.eventId)) &&
        !(r.subjectId && datedSubjectIds.has(r.subjectId))
    );
    const events = doneEvents.filter((event) => {
      if (timelineFilter === 'all' || timelineFilter === 'events') return true;
      const linkedSubject = event.subjectId ? subjectMap.get(event.subjectId) : undefined;
      if (timelineFilter === 'places') {
        return Boolean(event.placeId || linkedSubject?.kind === 'place' || event.itemIds?.some(id => subjectMap.get(id)?.kind === 'place'));
      }
      if (timelineFilter !== 'movies') return false;

      return (
        getSubjectReviewBucket(linkedSubject?.kind) === 'movies' ||
        event.itemIds?.some(id => getSubjectReviewBucket(subjectMap.get(id)?.kind) === 'movies') ||
        event.tagIds.some((id) => MOVIE_TAG_NAMES.has(tagMap.get(id)?.name.toLowerCase() ?? '')) ||
        Boolean(
          reviewsByEvent.get(event.id)?.some(
            (review) =>
              review.subjectId &&
              getSubjectReviewBucket(subjectMap.get(review.subjectId)?.kind) === 'movies'
          )
        )
      );
    });
    const subjects =
      timelineFilter === 'all'
        ? filteredDatedSubjects
        : timelineFilter === 'movies'
          ? filteredDatedSubjects.filter((s) => getSubjectReviewBucket(s.kind) === 'movies')
          : timelineFilter === 'places'
            ? filteredDatedSubjects.filter((s) => s.kind === 'place')
            : [];
    const reviews = getTimelineReviewsForFilter(
      filteredAllDatedReviews,
      standalone,
      timelineFilter
    );
    return {
      timelineEvents: events,
      timelineSubjects: subjects,
      timelineReviews: reviews,
      timelineTotalCount: events.length + subjects.length + reviews.length,
    };
  }, [
    filteredAllDatedReviews,
    doneEventIds,
    datedSubjectIds,
    doneEvents,
    timelineFilter,
    subjectMap,
    getSubjectReviewBucket,
    tagMap,
    reviewsByEvent,
    filteredDatedSubjects,
  ]);

  const { reviewCategoryCounts, filteredReviews } = useMemo(() => {
    const base = data.reviews.filter((r) => {
      const linkedSub = r.subjectId ? subjectMap.get(r.subjectId) : undefined;
      const linkedEvent = r.eventId ? eventMap.get(r.eventId) : undefined;
      const inheritedTagIds = [
        ...r.tagIds,
        ...(linkedSub?.tagIds ?? []),
        ...(linkedEvent?.tagIds ?? []),
      ];
      return matchesTagAndSearch(inheritedTagIds, [
        r.subjectName,
        r.text,
        profiles[r.authorId].name,
        linkedEvent?.title,
      ]);
    });
    const counts: Record<ReviewCategoryFilter, number> = {
      all: base.length,
      food: 0,
      movies: 0,
      places: 0,
      other: 0,
    };
    for (const r of base) {
      const linkedSub = r.subjectId ? subjectMap.get(r.subjectId) : undefined;
      counts[getSubjectReviewBucket(linkedSub?.kind)] += 1;
    }
    const filtered = base
      .filter((r) => {
        if (tab === 'reviews' && reviewCategoryFilter !== 'all') {
          const linkedSub = r.subjectId ? subjectMap.get(r.subjectId) : undefined;
          if (getSubjectReviewBucket(linkedSub?.kind) !== reviewCategoryFilter) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
    return { reviewCategoryCounts: counts, filteredReviews: filtered };
  }, [
    data.reviews,
    matchesTagAndSearch,
    profiles,
    eventMap,
    subjectMap,
    getSubjectReviewBucket,
    tab,
    reviewCategoryFilter,
  ]);

  const missingMyReviewCount = useMemo(
    () => (currentUserId ? computeReviewCompareCounts(data.reviews, currentUserId).missing_mine : 0),
    [data.reviews, currentUserId]
  );

  // Physical places ONLY in the dedicated Places tab
  const { searchAndTagFilteredPlaces, wantToTryPlacesCount, triedPlacesCount, filteredPlaces } =
    useMemo(() => {
      const base = data.subjects.filter((s) => {
        if (s.kind !== 'place') return false;
        if (selectedTagId && !s.tagIds.includes(selectedTagId)) return false;
        return matchesSubjectQuery(s, searchQuery, tagNameMap);
      });
      const wantCount = base.filter((p) => p.tryStatus === 'want_to_try').length;
      const sorted = sortPlaces(
        base.filter((s) => {
          if (placeTryFilter === 'want_to_try' && s.tryStatus !== 'want_to_try') return false;
          if (placeTryFilter === 'tried' && s.tryStatus === 'want_to_try') return false;
          return true;
        }),
        placeSortMode,
        data.reviews,
        data.events
      );
      return {
        searchAndTagFilteredPlaces: base,
        wantToTryPlacesCount: wantCount,
        triedPlacesCount: base.length - wantCount,
        filteredPlaces: sorted,
      };
    }, [data.subjects, data.reviews, data.events, selectedTagId, searchQuery, tagNameMap, placeTryFilter, placeSortMode]);

  // Movies & Shows in the dedicated Movies tab
  const { searchAndTagFilteredMovies, watchlistMoviesCount, watchedMoviesCount, filteredMovies } =
    useMemo(() => {
      const base = data.subjects.filter((s) => {
        if (getSubjectReviewBucket(s.kind) !== 'movies') return false;
        if (selectedTagId && !s.tagIds.includes(selectedTagId)) return false;
        return matchesSubjectQuery(s, searchQuery, tagNameMap);
      });
      const wantCount = base.filter((m) => m.tryStatus === 'want_to_try').length;
      const sorted = sortMovies(
        base.filter((s) => {
          if (movieTryFilter === 'want_to_try' && s.tryStatus !== 'want_to_try') return false;
          if (movieTryFilter === 'tried' && s.tryStatus === 'want_to_try') return false;
          return true;
        }),
        movieSortMode,
        data.reviews
      );
      return {
        searchAndTagFilteredMovies: base,
        watchlistMoviesCount: wantCount,
        watchedMoviesCount: base.length - wantCount,
        filteredMovies: sorted,
      };
    }, [
      data.subjects,
      data.reviews,
      getSubjectReviewBucket,
      selectedTagId,
      searchQuery,
      tagNameMap,
      movieTryFilter,
      movieSortMode,
    ]);

  // Non-place, non-movie catalog items (e.g. dishes/other) waiting for a review
  const unreviewedCatalogItems = useMemo(() => {
    const reviewedIds = new Set(
      data.reviews.map((r) => r.subjectId).filter((id): id is string => Boolean(id))
    );
    const q = searchQuery.trim().toLowerCase();
    return data.subjects
      .filter((s) => {
        const bucket = getSubjectReviewBucket(s.kind);
        if (s.kind === 'place' || bucket === 'places' || bucket === 'movies') return false;
        if (reviewedIds.has(s.id)) return false;
        if (reviewCategoryFilter !== 'all' && bucket !== reviewCategoryFilter) return false;
        if (selectedTagId && !s.tagIds.includes(selectedTagId)) return false;
        if (!q) return true;
        return (
          matchesSubjectQuery(s, q, tagNameMap) ||
          getSubjectTypeLabel(s.kind).toLowerCase().includes(q) ||
          Boolean(s.parentPlaceId && subjectMap.get(s.parentPlaceId)?.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => subjectRecencyKey(b).localeCompare(subjectRecencyKey(a)));
  }, [
    data.reviews,
    data.subjects,
    getSubjectReviewBucket,
    reviewCategoryFilter,
    selectedTagId,
    searchQuery,
    tagNameMap,
    getSubjectTypeLabel,
    subjectMap,
  ]);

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

  const navigateTo = (next: CozyTab, compareFilter: ReviewCompareFilter = 'all') => {
    setSelectedSubjectId(null);
    setTab(next);
    setReviewCompareFilter(compareFilter);
    setFocusedTimelineEventId(null);
    setOpenHeaderMenu(null);
    clearFilters();
    const nextHash = buildHashRoute(next, null);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo(0, 0);
  };

  const openSubjectDetail = (subjectId: string) => {
    const target = subjectMap.get(subjectId);
    if (!target) return;
    const isMovie = getSubjectReviewBucket(target.kind) === 'movies';
    const destTab = getSubjectTab(target.kind, isMovie);
    setSelectedSubjectId(subjectId);
    setTab(destTab);
    setOpenHeaderMenu(null);
    const nextHash = buildSubjectHashRoute(subjectId, target.kind, isMovie);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo(0, 0);
  };

  const openTimelineEvent = (eventId: string) => {
    navigateTo('timeline');
    setFocusedTimelineEventId(eventId);
  };

  const handleTagClick = (tagId: string) => {
    setSelectedTagId((prev) => (prev === tagId ? null : tagId));
  };

  const handleQuickAddPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickPlanTitle.trim();
    if (!title || addingPlan) return;
    const chosenDate = quickPlanDate.trim() || undefined;
    const chosenPlaceId = quickPlanPlaceId || undefined;
    setAddingPlan(true);
    try {
      const created = await createEvent({
        title,
        status: 'pending',
        date: chosenDate,
        placeId: chosenPlaceId,
        tagIds: selectedTagId ? [selectedTagId] : [],
      });
      if (!created) return;
      setQuickPlanTitle('');
      setQuickPlanDate('');
      setQuickPlanPlaceId('');
      showToast(
        chosenDate
          ? `Scheduled “${created.title}” for ${chosenDate}`
          : `Added “${created.title}” to Ideas`,
        async () => {
          setDeletePrompt({
            title: created.title,
            typeLabel: chosenDate ? 'Scheduled plan' : 'Idea',
            onConfirm: () => deleteEvent(created.id),
          });
          return true;
        }
      );
    } finally {
      setAddingPlan(false);
    }
  };

  const handleMarkSubjectTried = async (subject: SubjectRecord, verb: 'visited' | 'watched') => {
    const prevTryStatus = subject.tryStatus;
    const prevDate = subject.date;
    const ok = await updateSubject(subject.id, {
      tryStatus: 'tried',
      date: subject.date || getTodayLocalDate(),
    });
    if (!ok) return;
    showToast(
      `Marked “${subject.name}” as ${verb}`,
      () => updateSubject(subject.id, { tryStatus: prevTryStatus, date: prevDate }),
      {
        label: 'Rate it',
        onClick: () =>
          setEditor({
            kind: 'review',
            defaultSubjectId: subject.id,
            defaultSubjectName: subject.name,
          }),
      }
    );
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

  const activeSubject = selectedSubjectId ? subjectMap.get(selectedSubjectId) : undefined;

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
    <div
      className="app-shell"
      style={getGlobalMemberVars(
        profiles,
        appearance.useMemberAccent
          ? { profile: currentMember, mode: appearance.theme }
          : undefined
      )}
    >
      <AppSidebar
        tab={tab}
        profiles={profiles}
        currentMember={currentMember}
        otherMemberId={otherMemberId}
        theme={appearance.theme}
        collapsed={appearance.sidebarCollapsed}
        isLocalDemo={isLocalDemo}
        missingMyReviewCount={missingMyReviewCount}
        openHeaderMenu={openHeaderMenu}
        onOpenHeaderMenuChange={setOpenHeaderMenu}
        quickAddTriggerRef={quickAddTriggerRef}
        onNavigate={(next) => navigateTo(next)}
        onOpenEditor={setEditor}
        onOpenGlobalSearch={() => setShowGlobalSearch(true)}
        onOpenAppearance={() => setShowAppearance(true)}
        onToggleTheme={toggleTheme}
        onToggleCollapsed={toggleSidebarCollapsed}
        onSwitchMember={switchMember}
        onLogout={logout}
      />

      <div className="app-content-area">
      <main className="cozy-main">
        {syncError && (
          <div className="form-error mb-3" role="alert">
            {syncError}
          </div>
        )}
        {dataLoading ? (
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
                currentMember={currentMember}
                currentMemberName={currentMember.name}
                pendingEvents={pendingEvents}
                doneEvents={doneEvents}
                allReviews={data.reviews}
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
                quickPlanDate={quickPlanDate}
                quickPlanPlaceId={quickPlanPlaceId}
                addingPlan={addingPlan}
                onQuickPlanTitleChange={setQuickPlanTitle}
                onQuickPlanDateChange={setQuickPlanDate}
                onQuickPlanPlaceIdChange={setQuickPlanPlaceId}
                onQuickAddPlan={handleQuickAddPlan}
                onScheduleIdea={handleScheduleIdea}
                onCompletePlan={handleCompletePlan}
                onTagClick={handleTagClick}
                onClearFilters={clearFilters}
                onOpenSubject={openSubjectDetail}
                onOpenEvent={openTimelineEvent}
                onOpenProfiles={() => navigateTo('profiles')}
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
                        className={`segmented-btn has-motion-pill ${timelineFilter === key ? 'active' : ''}`}
                        aria-pressed={timelineFilter === key}
                        onClick={() => setTimelineFilter(key)}
                      >
                        {timelineFilter === key && <SlidingPillBg layoutId="timeline-filter-pill" />}
                        <span className="segmented-btn-label">{label}</span>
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
            ) : tab === 'photos' ? (
              <PhotosView
                events={data.events}
                subjects={data.subjects}
                onOpenEvent={openTimelineEvent}
                onOpenSubject={openSubjectDetail}
                onLogMemory={(defaultDate, defaultFiles) =>
                  setEditor({ kind: 'outing', defaultDate, defaultFiles })
                }
                onAddPhotosToEvent={(ev) => setEditor({ kind: 'outing', existingEvent: ev })}
              />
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
                onMarkVisited={(place) => handleMarkSubjectTried(place, 'visited')}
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
                onMarkWatched={(movie) => handleMarkSubjectTried(movie, 'watched')}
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
                reviewSortMode={reviewSortMode}
                onReviewSortModeChange={setReviewSortMode}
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
                  onOpenManage={() => navigateTo('manage')}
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
      </div>

      {/* Stackable, swipeable Sonner toasts with optional action & Undo */}
      <Toaster
        position="bottom-center"
        theme={appearance.theme}
        offset={24}
        mobileOffset={82}
        visibleToasts={3}
        toastOptions={{
          unstyled: true,
        }}
      />

      {/* Mobile Thumb-Zone Quick Capture FAB */}
      <button
        type="button"
        className="mobile-fab-btn"
        aria-label="Quick add"
        onClick={() => setShowMobileCapture(true)}
      >
        <Plus size={22} aria-hidden="true" />
      </button>

      {/* Mobile Bottom Navigation (5 ergonomic slots: Home, Timeline, Album, Reviews, More) */}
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
          className={`mobile-nav-btn ${tab === 'photos' ? 'active' : ''}`}
          aria-current={tab === 'photos' ? 'page' : undefined}
          onClick={() => navigateTo('photos')}
        >
          <Images size={18} aria-hidden="true" />
          <span>Album</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn relative ${tab === 'reviews' ? 'active' : ''}`}
          aria-current={tab === 'reviews' ? 'page' : undefined}
          onClick={() => navigateTo('reviews')}
        >
          <span className="relative inline-flex">
            <Star size={18} aria-hidden="true" />
            {missingMyReviewCount > 0 && (
              <span className="mobile-nav-badge tabular-nums" aria-hidden="true">
                {missingMyReviewCount}
              </span>
            )}
          </span>
          <span>Reviews</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${['places', 'movies', 'profiles', 'manage'].includes(tab) || showMobileMore ? 'active' : ''}`}
          aria-expanded={showMobileMore}
          onClick={() => setShowMobileMore(true)}
        >
          <MemberAvatar profile={currentMember} size="xs" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Sheet (Vaul) */}
      <Drawer.Root open={showMobileMore} onOpenChange={setShowMobileMore}>
        <Drawer.Portal>
          <Drawer.Overlay className="vaul-overlay" />
          <Drawer.Content className="vaul-sheet-content" aria-label="More navigation and settings">
            <div className="vaul-handle-wrap" aria-hidden="true"><div className="vaul-handle" /></div>
            <div className="px-4 pb-5 pt-1 flex flex-col gap-1">
              <Drawer.Title className="font-display text-[1.02rem] font-bold text-ink px-2 pb-2">
                Explore &amp; Settings
              </Drawer.Title>
              <button
                type="button"
                className={`account-menu-item ${tab === 'places' ? 'active' : ''}`}
                onClick={() => {
                  setShowMobileMore(false);
                  navigateTo('places');
                }}
              >
                <MapPin size={16} aria-hidden="true" />
                Places
              </button>
              <button
                type="button"
                className={`account-menu-item ${tab === 'movies' ? 'active' : ''}`}
                onClick={() => {
                  setShowMobileMore(false);
                  navigateTo('movies');
                }}
              >
                <Film size={16} aria-hidden="true" />
                Movies &amp; Shows
              </button>
              <button
                type="button"
                className={`account-menu-item ${tab === 'profiles' ? 'active' : ''}`}
                onClick={() => {
                  setShowMobileMore(false);
                  navigateTo('profiles');
                }}
              >
                <Users size={16} aria-hidden="true" />
                {profiles.kari.name} &amp; {profiles.emi.name}
              </button>
              <button
                type="button"
                className={`account-menu-item ${tab === 'manage' ? 'active' : ''}`}
                onClick={() => {
                  setShowMobileMore(false);
                  navigateTo('manage');
                }}
              >
                <LayoutDashboard size={16} aria-hidden="true" />
                Manage
              </button>
              <div className="my-1 h-px bg-border/80" />
              <button
                type="button"
                className="account-menu-item"
                onClick={() => {
                  setShowMobileMore(false);
                  setShowGlobalSearch(true);
                }}
              >
                <Search size={16} aria-hidden="true" />
                Search everything
              </button>
              <button
                type="button"
                className="account-menu-item"
                onClick={() => {
                  setShowMobileMore(false);
                  setShowAppearance(true);
                }}
              >
                <Palette size={16} aria-hidden="true" />
                Appearance
              </button>
              <button
                type="button"
                className="account-menu-item"
                onClick={() => {
                  toggleTheme();
                  setShowMobileMore(false);
                }}
              >
                {appearance.theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
                {appearance.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              </button>
              {isLocalDemo && (
                <button
                  type="button"
                  className="account-menu-item"
                  onClick={() => {
                    switchMember(otherMemberId);
                    setShowMobileMore(false);
                  }}
                >
                  <ArrowLeftRight size={16} aria-hidden="true" />
                  Switch to {profiles[otherMemberId].name}
                </button>
              )}
              <button
                type="button"
                className="account-menu-item danger"
                onClick={() => {
                  setShowMobileMore(false);
                  void logout();
                }}
              >
                <LogOut size={16} aria-hidden="true" />
                Sign out
              </button>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Mobile Quick Capture Sheet (Vaul) */}
      <Drawer.Root open={showMobileCapture} onOpenChange={setShowMobileCapture}>
        <Drawer.Portal>
          <Drawer.Overlay className="vaul-overlay" />
          <Drawer.Content className="vaul-sheet-content" aria-label="Quick capture">
            <div className="vaul-handle-wrap" aria-hidden="true"><div className="vaul-handle" /></div>
            <div className="px-4 pb-5 pt-1 flex flex-col gap-1">
              <Drawer.Title className="font-display text-[1.02rem] font-bold text-ink px-2 pb-2">
                Quick add
              </Drawer.Title>
              <button
                type="button"
                className="account-menu-item"
                onClick={() => {
                  setShowMobileCapture(false);
                  setEditor({ kind: 'outing' });
                }}
              >
                <Camera size={16} aria-hidden="true" />
                Log memory (photos + reviews)
              </button>
              <button
                type="button"
                className="account-menu-item"
                onClick={() => {
                  setShowMobileCapture(false);
                  setEditor({ kind: 'event', defaultStatus: 'pending' });
                }}
              >
                <CalendarPlus size={16} aria-hidden="true" />
                New plan / idea
              </button>
              <button
                type="button"
                className="account-menu-item"
                onClick={() => {
                  setShowMobileCapture(false);
                  setEditor({ kind: 'review' });
                }}
              >
                <Star size={16} aria-hidden="true" />
                Write review
              </button>
              <button
                type="button"
                className="account-menu-item"
                onClick={() => {
                  setShowMobileCapture(false);
                  setEditor({ kind: 'subject', defaultKind: 'place', lockKind: true });
                }}
              >
                <MapPin size={16} aria-hidden="true" />
                Add place
              </button>
              <button
                type="button"
                className="account-menu-item"
                onClick={() => {
                  setShowMobileCapture(false);
                  setEditor({ kind: 'subject', defaultKind: 'movie', lockKind: true });
                }}
              >
                <Film size={16} aria-hidden="true" />
                Add movie / show
              </button>
              <button
                type="button"
                className="account-menu-item"
                onClick={() => {
                  setShowMobileCapture(false);
                  setPickerMode('all');
                }}
              >
                <Dices size={16} aria-hidden="true" />
                Pick a random idea
              </button>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Lazy-loaded Modals */}
      <Suspense fallback={null}>
        {editor && (
          <EntityFormModal
            editor={editor}
            onSwitchEditor={setEditor}
            onToast={showToast}
            onClose={() => setEditor(null)}
          />
        )}
        {showTagsModal && <TagsManagerModal onClose={() => setShowTagsModal(false)} />}
        {showGlobalSearch && (
          <GlobalSearchModal
            onClose={() => setShowGlobalSearch(false)}
            onOpenSubject={openSubjectDetail}
            onOpenEvent={openTimelineEvent}
            onOpenEditor={setEditor}
            onNavigate={(next) => navigateTo(next)}
            onOpenDatePicker={() => setPickerMode('all')}
            onOpenAppearance={() => setShowAppearance(true)}
            onToggleTheme={toggleTheme}
            theme={appearance.theme}
            onSwitchMember={isLocalDemo ? () => switchMember(otherMemberId) : undefined}
          />
        )}
        {pickerMode && (
          <DateNightPickerModal
            initialMode={pickerMode}
            onClose={() => setPickerMode(null)}
            onOpenSubject={openSubjectDetail}
            onOpenEditor={setEditor}
            onToast={showToast}
          />
        )}
      </Suspense>
      {showAppearance && (
        <AppearanceDrawer
          appearance={appearance}
          currentMember={currentMember}
          onUpdate={updateAppearance}
          onReset={resetAppearance}
          onClose={() => setShowAppearance(false)}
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
