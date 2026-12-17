import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CalendarPlus,
  Check,
  Dices,
  ExternalLink,
  LayoutGrid,
  Map as MapIcon,
  MapPin,
  Plus,
  RotateCcw,
  Star,
} from 'lucide-react';
import { useStore } from '../data/store';
import type { EventRecord, ReviewRecord, SubjectRecord, TagRecord } from '../types/domain';
import { computeSubjectRatingSummary, getCompletedVisitCounts, type PlaceSortMode } from '../utils/catalogSort';
import { getLocationHref } from '../utils/links';
import { getPlaceLocations } from '../utils/subjects';
import { buildPlaceMapPins, type PlaceMapPin } from '../utils/placesMap';
import { buildPlacesHashRoute, getPlacesViewMode, type PlacesViewMode } from '../utils/hashRoute';
import { PlaceMapPanel } from '../components/places/PlaceMapPanel';
import { ContentCard } from '../components/ContentCard';
import { MemberAvatar } from '../components/MemberAvatar';
import { SlidingPillBg } from '../components/ui/SlidingPillBg';
import type { EditorState } from '../components/EntityFormModal';

export type PlaceTryFilter = 'all' | 'want_to_try' | 'tried';

const PlacesMap = lazy(() => import('../components/places/PlacesMap'));

interface DeletePrompt {
  title: string;
  typeLabel: string;
  detailMessage?: string;
  onConfirm: () => Promise<boolean>;
}

interface PlacesViewProps {
  places: SubjectRecord[];
  allPlacesCount: number;
  wantToTryCount: number;
  triedCount: number;
  tryFilter: PlaceTryFilter;
  onTryFilterChange: (next: PlaceTryFilter) => void;
  sortMode: PlaceSortMode;
  onSortModeChange: (next: PlaceSortMode) => void;
  allReviews: ReviewRecord[];
  allSubjects: SubjectRecord[];
  allEvents: EventRecord[];
  resolveTags: (ids: string[]) => TagRecord[];
  selectedTagId: string | null;
  searchQuery: string;
  hasActiveFilters: boolean;
  onTagClick: (tagId: string) => void;
  onClearFilters: () => void;
  onOpenSubject: (subjectId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onMarkVisited: (place: SubjectRecord) => Promise<void>;
  onRequestDelete: (prompt: DeletePrompt) => void;
  onDeleteSubject: (id: string) => Promise<boolean>;
  onOpenDatePicker: () => void;
  toolbar: React.ReactNode;
}

export const PlacesView: React.FC<PlacesViewProps> = ({
  places,
  allPlacesCount,
  wantToTryCount,
  triedCount,
  tryFilter,
  onTryFilterChange,
  sortMode,
  onSortModeChange,
  allReviews,
  allSubjects,
  allEvents,
  resolveTags,
  selectedTagId,
  searchQuery,
  hasActiveFilters,
  onTagClick,
  onClearFilters,
  onOpenSubject,
  onOpenEditor,
  onMarkVisited,
  onRequestDelete,
  onDeleteSubject,
  onOpenDatePicker,
  toolbar,
}) => {
  const { profiles, locateMissingPins, isBackendConfigured, isLocalDemo } = useStore();
  const [selectedArea, setSelectedArea] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<PlacesViewMode>(() => getPlacesViewMode(window.location.hash));
  const [selectedPinKey, setSelectedPinKey] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateMessage, setLocateMessage] = useState<string | null>(null);
  const pinTriggerRef = useRef<HTMLElement | null>(null);
  const visitCounts = useMemo(() => getCompletedVisitCounts(allEvents), [allEvents]);

  const areaOptions = useMemo(() => {
    const labels = new Map<string, string>();
    for (const place of places) {
      for (const loc of getPlaceLocations(place)) {
        const clean = loc.label?.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (!labels.has(key)) labels.set(key, clean);
      }
    }
    return Array.from(labels.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [places]);

  const activeArea =
    selectedArea && areaOptions.some((a) => a.key === selectedArea) ? selectedArea : null;

  const visiblePlaces = useMemo(() => {
    if (!activeArea) return places;
    return places.filter((place) =>
      getPlaceLocations(place).some((loc) => loc.label?.trim().toLowerCase() === activeArea)
    );
  }, [places, activeArea]);

  const anyFilterActive = hasActiveFilters || Boolean(activeArea);

  const { pins, unlocatedPlaces } = useMemo(
    () => buildPlaceMapPins(visiblePlaces, activeArea),
    [visiblePlaces, activeArea]
  );
  const selectedPin = selectedPinKey ? pins.find((p) => p.key === selectedPinKey) ?? null : null;
  const selectedPlace = selectedPin ? visiblePlaces.find((p) => p.id === selectedPin.placeId) ?? null : null;

  const changeViewMode = (next: PlacesViewMode) => {
    setViewMode(next);
    setSelectedPinKey(null);
    // replaceState keeps Back/Forward history clean and doesn't trigger the app's hashchange reset.
    window.history.replaceState(null, '', buildPlacesHashRoute(next));
  };

  const closePanel = () => {
    setSelectedPinKey(null);
    const trigger = pinTriggerRef.current;
    pinTriggerRef.current = null;
    if (trigger && document.contains(trigger)) trigger.focus();
  };

  const selectPin = (pin: PlaceMapPin, trigger: HTMLElement | null) => {
    pinTriggerRef.current = trigger;
    setSelectedPinKey(pin.key);
  };

  useEffect(() => {
    if (!selectedPinKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) closePanel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // closePanel only reads refs/setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPinKey]);

  const handleLocateMissing = async () => {
    setLocating(true);
    setLocateMessage(null);
    const result = await locateMissingPins();
    setLocating(false);
    const parts: string[] = [];
    if (result.located > 0) parts.push(`Found ${result.located} ${result.located === 1 ? 'spot' : 'spots'}.`);
    if (result.notFound > 0)
      parts.push(
        `${result.notFound} ${result.notFound === 1 ? 'address' : 'addresses'} couldn't be found; try a fuller street address or a Google Maps link.`
      );
    if (result.unavailable > 0) parts.push('The map lookup is unavailable right now; try again later.');
    setLocateMessage(parts.join(' ') || 'Nothing new to find.');
  };
  const handleClearAll = () => {
    setSelectedArea(null);
    onClearFilters();
  };

  return (
    <div key="places" className="tab-panel-enter">
      <div className="compact-page-bar">
        <div className="compact-page-title-wrap">
          <h1 className="page-title">Places</h1>
          <span className="section-count">{visiblePlaces.length}</span>
        </div>

        <div className="quick-create-bar">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onOpenDatePicker}
          >
            <Dices size={13} />
            Pick a place
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenEditor({ kind: 'subject', defaultKind: 'place', lockKind: true })}
          >
            <Plus size={14} />
            New place
          </button>
        </div>
      </div>

      {toolbar}

      {/* Compact status, area & sort row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter places by status">
          <button
            type="button"
            className={`tag-chip ${tryFilter === 'all' ? 'active' : ''}`}
            aria-pressed={tryFilter === 'all'}
            onClick={() => onTryFilterChange('all')}
          >
            All ({allPlacesCount})
          </button>
          <button
            type="button"
            className={`tag-chip ${tryFilter === 'want_to_try' ? 'active' : ''}`}
            aria-pressed={tryFilter === 'want_to_try'}
            onClick={() => onTryFilterChange('want_to_try')}
          >
            Want to try ({wantToTryCount})
          </button>
          <button
            type="button"
            className={`tag-chip ${tryFilter === 'tried' ? 'active' : ''}`}
            aria-pressed={tryFilter === 'tried'}
            onClick={() => onTryFilterChange('tried')}
          >
            Visited ({triedCount})
          </button>
          {areaOptions.length >= 2 && (
            <select
              className="select compact-select"
              aria-label="Filter places by area"
              value={activeArea ?? ''}
              onChange={(e) => setSelectedArea(e.target.value || null)}
            >
              <option value="">All areas</option>
              {areaOptions.map((area) => (
                <option key={area.key} value={area.key}>
                  {area.label}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {viewMode === 'list' && (
            <select
              className="select compact-select"
              aria-label="Sort places"
              value={sortMode}
              onChange={(e) => onSortModeChange(e.target.value as PlaceSortMode)}
            >
              <option value="recent">Recently updated</option>
              <option value="highest_rated">Highest individual rating</option>
              <option value="most_visited">Most visited</option>
              <option value="az">A–Z</option>
            </select>
          )}
          <div className="segmented segmented-compact places-view-toggle" role="group" aria-label="Places view">
            <button
              type="button"
              className={`segmented-btn has-motion-pill ${viewMode === 'list' ? 'active' : ''}`}
              aria-pressed={viewMode === 'list'}
              onClick={() => changeViewMode('list')}
            >
              {viewMode === 'list' && <SlidingPillBg layoutId="places-view-mode-pill" />}
              <span className="segmented-btn-label">
                <LayoutGrid size={12} />
                List
              </span>
            </button>
            <button
              type="button"
              className={`segmented-btn has-motion-pill ${viewMode === 'map' ? 'active' : ''}`}
              aria-pressed={viewMode === 'map'}
              onClick={() => changeViewMode('map')}
            >
              {viewMode === 'map' && <SlidingPillBg layoutId="places-view-mode-pill" />}
              <span className="segmented-btn-label">
                <MapIcon size={12} />
                Map
              </span>
            </button>
          </div>
        </div>
      </div>

      {visiblePlaces.length === 0 ? (
        <div className="empty-state" aria-live="polite">
          <div className="empty-state-icon" aria-hidden="true">
            <MapPin size={18} />
          </div>
          <h3>{anyFilterActive ? 'No matching places' : 'No places saved yet'}</h3>
          <p>
            {searchQuery.trim()
              ? `Nothing matched “${searchQuery.trim()}”.`
              : tryFilter === 'want_to_try'
                ? 'No spots on your want-to-try list yet.'
                : 'Save cafes, restaurants, and favorite spots with map links and menu items.'}
          </p>
          <div className="empty-state-actions">
            {anyFilterActive && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleClearAll}
              >
                <RotateCcw size={12} />
                Clear filters
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                onOpenEditor({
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
      ) : viewMode === 'map' ? (
        <div className="places-map-view">
          {unlocatedPlaces.length > 0 && (
            <div className="places-map-note" aria-live="polite">
              <span>
                {unlocatedPlaces.length === 1
                  ? `${unlocatedPlaces[0].name} isn't on the map yet.`
                  : `${unlocatedPlaces.length} places aren't on the map yet.`}
              </span>
              {(isBackendConfigured || isLocalDemo) && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void handleLocateMissing()}
                  disabled={locating}
                >
                  <MapPin size={12} />
                  {locating ? 'Finding them… (about a second each)' : 'Find them on the map'}
                </button>
              )}
              {locateMessage && <span className="places-map-note-result">{locateMessage}</span>}
            </div>
          )}
          <div className="places-map-frame">
            <Suspense fallback={<div className="places-map-canvas places-map-loading">Loading map…</div>}>
              <PlacesMap
                pins={pins}
                selectedKey={selectedPin?.key ?? null}
                onSelectPin={selectPin}
                onBackgroundClick={() => setSelectedPinKey(null)}
              />
            </Suspense>
            {pins.length === 0 && (
              <div className="places-map-empty">
                <MapPin size={16} aria-hidden="true" />
                <span>No pins to show yet. Add an address to a place and it'll appear here.</span>
              </div>
            )}
            {selectedPin && selectedPlace && (
              <PlaceMapPanel
                key={selectedPin.key}
                place={selectedPlace}
                pin={selectedPin}
                allReviews={allReviews}
                allSubjects={allSubjects}
                resolveTags={resolveTags}
                selectedTagId={selectedTagId}
                onTagClick={onTagClick}
                onOpenSubject={onOpenSubject}
                onOpenEditor={onOpenEditor}
                onClose={closePanel}
              />
            )}
          </div>
        </div>
      ) : (
        <div className="card-grid">
          {visiblePlaces.map((place) => {
            const summary = computeSubjectRatingSummary(place.id, allReviews);
            const menuCount = allSubjects.filter((m) => m.parentPlaceId === place.id).length;
            const visitCount = visitCounts.get(place.id) ?? 0;
            const placeLocations = getPlaceLocations(place);
            const primaryMapHref = placeLocations
              .map((loc) => getLocationHref(loc.address))
              .find(Boolean);
            const isWantToTry = place.tryStatus === 'want_to_try';
            const statsParts: string[] = [];
            if (placeLocations.length > 1) {
              statsParts.push(`${placeLocations.length} locations`);
            }
            if (menuCount > 0) {
              statsParts.push(`${menuCount} ${menuCount === 1 ? 'menu item' : 'menu items'}`);
            }
            if (summary.reviewCount > 0) {
              statsParts.push(`${summary.reviewCount} ${summary.reviewCount === 1 ? 'review' : 'reviews'}`);
            }
            if (visitCount > 0) {
              statsParts.push(`${visitCount} ${visitCount === 1 ? 'visit' : 'visits'}`);
            }
            return (
              <ContentCard
                key={place.id}
                title={place.name}
                onTitleClick={() => onOpenSubject(place.id)}
                tags={resolveTags(place.tagIds)}
                activeTagId={selectedTagId}
                onTagClick={onTagClick}
                createdBy={place.createdBy}
                updatedBy={place.updatedBy}
                onEdit={() => onOpenEditor({ kind: 'subject', existing: place })}
                onDelete={() =>
                  onRequestDelete({
                    title: place.name,
                    typeLabel: 'Place',
                    detailMessage: 'Existing reviews keep the place name as text.',
                    onConfirm: () => onDeleteSubject(place.id),
                  })
                }
              >
                <div className="flex items-start gap-3 min-w-0">
                  {place.photos?.[0]?.url && (
                    <button
                      type="button"
                      className="place-card-thumb border-0 p-0 cursor-pointer"
                      onClick={() => onOpenSubject(place.id)}
                      aria-label={`Open ${place.name}`}
                    >
                      <img
                        src={place.photos[0].url}
                        alt={place.photos[0].caption || place.name}
                      />
                    </button>
                  )}
                  <div className="min-w-0 flex-1 flex flex-col gap-[7px]">
                    {(isWantToTry || summary.kariRating !== undefined || summary.emiRating !== undefined) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isWantToTry && (
                          <span className="want-to-try-badge">
                            <Bookmark size={11} />
                            Want to try
                          </span>
                        )}
                        {(['kari', 'emi'] as const).map((memberId) => {
                          const score = memberId === 'kari' ? summary.kariRating : summary.emiRating;
                          if (score === undefined) return null;
                          return (
                            <span className={`movie-rating-pill member-rating-pill-${memberId}`} key={memberId}>
                              <MemberAvatar profile={profiles[memberId]} size="xs" />
                              <span className="sr-only">{profiles[memberId].name} rated </span>
                              {score}★
                            </span>
                          );
                        })}
                        {summary.consensus && (
                          <span className={`sbs-consensus-pill ${summary.consensus.tone}`}>
                            {summary.consensus.label}
                          </span>
                        )}
                      </div>
                    )}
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
                            onClick={() => onOpenSubject(place.id)}
                          >
                            +{placeLocations.length - 2} more
                          </button>
                        )}
                      </div>
                    )}
                    {statsParts.length > 0 && (
                      <div className="compact-row-meta-line">{statsParts.join(' · ')}</div>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {isWantToTry ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => void onMarkVisited(place)}
                        >
                          <Check size={12} />
                          Mark visited
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            onOpenEditor({
                              kind: 'review',
                              defaultSubjectId: place.id,
                              defaultSubjectName: place.name,
                            })
                          }
                        >
                          <Star size={12} />
                          {summary.reviewCount > 0 ? 'Add review' : 'Rate'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          onOpenEditor({
                            kind: 'event',
                            defaultStatus: 'pending',
                            defaultPlaceId: place.id,
                            defaultTitle: place.name,
                          })
                        }
                      >
                        <CalendarPlus size={12} />
                        Plan
                      </button>
                      {primaryMapHref && (
                        <a
                          href={primaryMapHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm"
                          style={{ textDecoration: 'none' }}
                          aria-label={`Open ${place.name} in Maps`}
                        >
                          <ExternalLink size={12} />
                          Maps
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </ContentCard>
            );
          })}
        </div>
      )}
    </div>
  );
};
