import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  CalendarRange,
  Check,
  Home,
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
import {
  SUBJECT_KIND_LABELS,
  type MemberId,
  type SubjectKind,
} from './types/domain';
import { getEventCalendarDate, formatCalendarDate, formatEventDateTime, getTodayLocalDate } from './utils/dates';
import { getLocationHref } from './utils/links';
import { ResetPasswordScreen } from './components/ResetPasswordScreen';
import { LoginScreen } from './components/LoginScreen';
import { ContentCard } from './components/ContentCard';
import { SideBySideReviews, type ReviewCompareFilter } from './components/SideBySideReviews';
import { VisualTimeline } from './components/VisualTimeline';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { EntityFormModal, TagsManagerModal, type EditorState } from './components/EntityFormModal';
import { SubjectDetailView } from './components/SubjectDetailView';
import { ProfileView } from './components/ProfileView';

type CozyTab = 'home' | 'timeline' | 'subjects' | 'profiles';

interface DeletePrompt {
  title: string;
  typeLabel: string;
  detailMessage?: string;
  onConfirm: () => Promise<boolean>;
}

interface ToastState {
  id: number;
  message: string;
  onUndo?: () => Promise<boolean>;
}

function parseHashRoute(): { tab: CozyTab; subjectId: string | null } {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw || raw === 'home') return { tab: 'home', subjectId: null };
  if (raw === 'timeline') return { tab: 'timeline', subjectId: null };
  if (raw === 'profiles') return { tab: 'profiles', subjectId: null };
  if (raw === 'places') return { tab: 'subjects', subjectId: null };
  if (raw.startsWith('places/')) {
    const id = decodeURIComponent(raw.slice('places/'.length));
    return { tab: 'subjects', subjectId: id || null };
  }
  return { tab: 'home', subjectId: null };
}

function buildHashRoute(tab: CozyTab, subjectId: string | null): string {
  if (tab === 'subjects' && subjectId) {
    return `#/places/${encodeURIComponent(subjectId)}`;
  }
  if (tab === 'subjects') return '#/places';
  return `#/${tab}`;
}

export const App: React.FC = () => {
  const {
    data,
    profiles,
    currentUserId,
    authLoading,
    recoveringPassword,
    isLocalDemo,
    syncError,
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
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [showTagDrawer, setShowTagDrawer] = useState(false);
  const [subjectKindFilter, setSubjectKindFilter] = useState<'all' | SubjectKind>('all');
  const [quickPlanTitle, setQuickPlanTitle] = useState('');
  const [addingPlan, setAddingPlan] = useState(false);

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [showTagsModal, setShowTagsModal] = useState(false);
  const [deletePrompt, setDeletePrompt] = useState<DeletePrompt | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((message: string, onUndo?: () => Promise<boolean>) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), message, onUndo });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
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
      setSubjectKindFilter('all');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Global "/" shortcut to focus search input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (editor || showTagsModal || deletePrompt) return;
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
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editor, showTagsModal, deletePrompt]);

  const tagMap = useMemo(() => new Map(data.tags.map((t) => [t.id, t])), [data.tags]);
  const subjectMap = useMemo(() => new Map(data.subjects.map((s) => [s.id, s])), [data.subjects]);
  const eventMap = useMemo(() => new Map(data.events.map((e) => [e.id, e])), [data.events]);

  if (authLoading) {
    return (
      <div className="login-page">
        <div className="login-card" role="status" aria-live="polite" style={{ textAlign: 'center' }}>
          <p className="brand-mark" style={{ marginBottom: 8 }}>
            {profiles.kari.name} <span>+</span> {profiles.emi.name}
          </p>
          <p className="login-sub" style={{ marginBottom: 0 }}>Checking your session...</p>
        </div>
      </div>
    );
  }

  if (recoveringPassword) return <ResetPasswordScreen />;

  if (!currentUserId) {
    return <LoginScreen />;
  }

  const currentMember = profiles[currentUserId];
  const otherMemberId: MemberId = currentUserId === 'kari' ? 'emi' : 'kari';
  const activeTagObj = selectedTagId ? tagMap.get(selectedTagId) : undefined;
  const hasActiveFilters = Boolean(
    searchQuery.trim() || selectedTagId || (tab === 'subjects' && subjectKindFilter !== 'all')
  );

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedTagId(null);
    setSubjectKindFilter('all');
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
    setSelectedSubjectId(null);
    setTab(next);
    clearFilters();
    const nextHash = buildHashRoute(next, null);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const openSubjectDetail = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    setTab('subjects');
    const nextHash = buildHashRoute('subjects', subjectId);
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
        date: getTodayLocalDate(),
        tagIds: selectedTagId ? [selectedTagId] : [],
      });
      if (!created) return;
      setQuickPlanTitle('');
      showToast(`Added “${created.title}” to Upcoming plans`, async () => {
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

  const handleCompletePlan = async (id: string, title: string) => {
    if (await updateEvent(id, { status: 'done' })) {
      showToast(`Moved “${title}” to Timeline`, () => updateEvent(id, { status: 'pending' }));
    }
  };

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
    .sort((a, b) => getEventCalendarDate(a).localeCompare(getEventCalendarDate(b)));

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

  const filteredReviews = data.reviews
    .filter((r) =>
      matchesTagAndSearch(r.tagIds, [
        r.subjectName,
        r.text,
        profiles[r.authorId].name,
        r.eventId ? eventMap.get(r.eventId)?.title : undefined,
      ])
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const filteredSubjects = data.subjects
    .filter((s) => {
      if (subjectKindFilter !== 'all' && s.kind !== subjectKindFilter) return false;
      return matchesTagAndSearch(s.tagIds, [
        s.name,
        s.notes,
        s.location,
        SUBJECT_KIND_LABELS[s.kind],
        s.parentPlaceId ? subjectMap.get(s.parentPlaceId)?.name : undefined,
      ]);
    })
    .sort((a, b) => b.date.localeCompare(a.date));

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
            Manage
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
              className={`cozy-nav-btn ${tab === 'subjects' ? 'active' : ''}`}
              onClick={() => navigateTo('subjects')}
            >
              <Bookmark size={14} />
              Places &amp; Things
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
          <div className="form-error" role="alert" style={{ marginBottom: 12 }}>
            {syncError}
          </div>
        )}
        {activeSubject ? (
          <SubjectDetailView
            subject={activeSubject}
            onBack={() => navigateTo('subjects')}
            onOpenSubject={openSubjectDetail}
            onOpenEditor={setEditor}
            onRequestDelete={setDeletePrompt}
          />
        ) : tab === 'home' ? (
          /* ---------- HOME: 2-Column Desktop Bento (Plans | Side-by-Side Reviews) ---------- */
          <div>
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
                  Memory
                </button>
              </div>
            </div>

            {renderCompactToolbar('Search plans or reviews...')}

            <div className="home-two-col">
              {/* Left Column: Compact Upcoming Plans */}
              <section className="home-col-plans">
                <div className="section-header">
                  <h2 className="section-title">
                    Upcoming plans
                    <span className="section-count">{pendingEvents.length}</span>
                  </h2>
                </div>

                <form className="quick-add-form" onSubmit={handleQuickAddPlan}>
                  <input
                    type="text"
                    className="quick-add-input"
                    value={quickPlanTitle}
                    onChange={(e) => setQuickPlanTitle(e.target.value)}
                    placeholder="Add a quick plan for today..."
                    aria-label="Quick add plan"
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
                              onClick={() => handleCompletePlan(ev.id, ev.title)}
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

              {/* Right Column: Side-by-Side Reviews */}
              <section className="home-col-reviews">
                <div className="section-header section-header-wrap">
                  <h2 className="section-title">
                    Reviews · Side by side
                    <span className="section-count">{filteredReviews.length}</span>
                  </h2>

                  <div
                    className="segmented segmented-compact"
                    role="group"
                    aria-label="Filter reviews"
                  >
                    {(
                      [
                        ['all', 'All'],
                        ['both', 'Both'],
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
              </section>
            </div>
          </div>
        ) : tab === 'timeline' ? (
          /* ---------- DEDICATED TIMELINE TAB ---------- */
          <div>
            <div className="compact-page-bar">
              <div className="compact-page-title-wrap">
                <h1 className="page-title">Timeline</h1>
                <span className="section-count">{doneEvents.length} memories</span>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setEditor({ kind: 'event', defaultStatus: 'done' })}
              >
                <Plus size={14} />
                Log memory
              </button>
            </div>

            {renderCompactToolbar('Search memories, dates, or places...')}

            <VisualTimeline
              events={doneEvents}
              reviews={data.reviews}
              subjectMap={subjectMap}
              resolveTags={resolveTags}
              activeTagId={selectedTagId}
              onTagClick={handleTagClick}
              onOpenSubject={openSubjectDetail}
              onOpenEditor={setEditor}
              onDeleteEvent={(ev) =>
                setDeletePrompt({
                  title: ev.title,
                  typeLabel: 'Memory',
                  detailMessage:
                    'Any reviews linked to this event will remain saved, with only their event link cleared.',
                  onConfirm: () => deleteEvent(ev.id),
                })
              }
              hasActiveFilters={hasActiveFilters}
              searchQuery={searchQuery}
              onClearFilters={clearFilters}
            />
          </div>
        ) : tab === 'subjects' ? (
          /* ---------- PLACES & THINGS (3-col Desktop Grid) ---------- */
          <div>
            <div className="compact-page-bar">
              <div className="compact-page-title-wrap">
                <h1 className="page-title">Places &amp; Things</h1>
                <span className="section-count">{filteredSubjects.length}</span>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setEditor({ kind: 'subject' })}
              >
                <Plus size={14} />
                New place or thing
              </button>
            </div>

            {renderCompactToolbar(
              'Search places, menu items, or movies...',
              <select
                className="select compact-select"
                value={subjectKindFilter}
                onChange={(e) => setSubjectKindFilter(e.target.value as 'all' | SubjectKind)}
                aria-label="Filter by subject type"
              >
                <option value="all">All types</option>
                {(Object.keys(SUBJECT_KIND_LABELS) as SubjectKind[]).map((k) => (
                  <option key={k} value={k}>
                    {SUBJECT_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            )}

            {filteredSubjects.length === 0 ? (
              <div className="empty-state" aria-live="polite">
                <h3>{hasActiveFilters ? 'No matches found' : 'Nothing saved yet'}</h3>
                <p>
                  {searchQuery.trim()
                    ? `No places or things matched “${searchQuery.trim()}”.`
                    : 'Save a place, dish, or movie to connect its reviews and memories.'}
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
                        defaultName: searchQuery.trim() || undefined,
                      })
                    }
                  >
                    <Plus size={12} />
                    {searchQuery.trim()
                      ? `Save “${searchQuery.trim()}”`
                      : 'New place or thing'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="card-grid">
                {filteredSubjects.map((sub) => {
                  const parentPlace = sub.parentPlaceId
                    ? subjectMap.get(sub.parentPlaceId)
                    : undefined;
                  const reviewCount = data.reviews.filter((r) => r.subjectId === sub.id).length;
                  const menuCount = data.subjects.filter((m) => m.parentPlaceId === sub.id).length;
                  return (
                    <ContentCard
                      key={sub.id}
                      typeLabel={SUBJECT_KIND_LABELS[sub.kind]}
                      dateLabel={formatCalendarDate(sub.date)}
                      title={sub.name}
                      onTitleClick={() => openSubjectDetail(sub.id)}
                      tags={resolveTags(sub.tagIds)}
                      activeTagId={selectedTagId}
                      onTagClick={handleTagClick}
                      createdBy={sub.createdBy}
                      updatedBy={sub.updatedBy}
                      onEdit={() => setEditor({ kind: 'subject', existing: sub })}
                      onDelete={() =>
                        setDeletePrompt({
                          title: sub.name,
                          typeLabel: SUBJECT_KIND_LABELS[sub.kind],
                          detailMessage:
                            'Existing reviews will keep this subject name as visible text, and only the reusable link will be removed.',
                          onConfirm: () => deleteSubject(sub.id),
                        })
                      }
                    >
                      {sub.notes && <p>{sub.notes}</p>}
                      <div className="link-pills-row">
                        {sub.location && getLocationHref(sub.location) && (
                          <a
                            href={getLocationHref(sub.location)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="entity-link-pill clickable"
                            style={{ textDecoration: 'none' }}
                          >
                            <MapPin size={11} />
                            {/^https?:\/\//i.test(sub.location) ? 'Open map' : sub.location}
                          </a>
                        )}
                        {parentPlace && (
                          <button
                            type="button"
                            className="entity-link-pill clickable"
                            onClick={() => openSubjectDetail(parentPlace.id)}
                          >
                            <MapPin size={11} />
                            At {parentPlace.name}
                          </button>
                        )}
                        {reviewCount > 0 && (
                          <span className="entity-link-pill">
                            {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}
                          </span>
                        )}
                        {menuCount > 0 && (
                          <span className="entity-link-pill">
                            {menuCount} {menuCount === 1 ? 'menu item' : 'menu items'}
                          </span>
                        )}
                      </div>
                    </ContentCard>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* ---------- KARI & EMI (Side-by-Side Profiles) ---------- */
          <ProfileView
            onOpenSubject={openSubjectDetail}
            onOpenEditor={setEditor}
            onRequestDelete={setDeletePrompt}
            onToast={showToast}
          />
        )}
      </main>

      {/* Accessible Toast with Undo */}
      {toast && (
        <div key={toast.id} className="cozy-toast" role="status" aria-live="polite">
          <span>{toast.message}</span>
          <div className="cozy-toast-actions">
            {toast.onUndo && (
              <button
                type="button"
                className="cozy-toast-undo"
                onClick={async () => {
                  if (await toast.onUndo?.()) setToast((current) => current?.id === toast.id ? null : current);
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

      {/* Mobile Bottom Navigation (4 clean tabs) */}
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
          className={`mobile-nav-btn ${tab === 'subjects' ? 'active' : ''}`}
          onClick={() => navigateTo('subjects')}
        >
          <Bookmark size={18} />
          <span>Places</span>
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
