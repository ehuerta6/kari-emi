import React from 'react';
import { Bookmark, Check, Dices, MapPin, Plus, RotateCcw } from 'lucide-react';
import type { EventRecord, ReviewRecord, SubjectRecord, TagRecord, TryStatus } from '../types/domain';
import { getLocationHref } from '../utils/links';
import { getPlaceLocations } from '../utils/subjects';
import { ContentCard } from '../components/ContentCard';
import type { EditorState } from '../components/EntityFormModal';

export type PlaceTryFilter = 'all' | 'want_to_try' | 'tried';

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
  onRequestDelete: (prompt: DeletePrompt) => void;
  onDeleteSubject: (id: string) => Promise<boolean>;
  onToggleTryStatus: (subject: SubjectRecord, nextStatus: TryStatus) => Promise<void>;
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
  onRequestDelete,
  onDeleteSubject,
  onToggleTryStatus,
  onOpenDatePicker,
  toolbar,
}) => {
  return (
    <div key="places" className="tab-panel-enter">
      <div className="compact-page-bar">
        <div className="compact-page-title-wrap">
          <h1 className="page-title">Places</h1>
          <span className="section-count">{places.length}</span>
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

      <div className="flex flex-wrap items-center gap-1.5 mb-2.5" role="group" aria-label="Filter places by status">
        <button
          type="button"
          className={`tag-chip ${tryFilter === 'all' ? 'active' : ''}`}
          onClick={() => onTryFilterChange('all')}
        >
          All ({allPlacesCount})
        </button>
        <button
          type="button"
          className={`tag-chip ${tryFilter === 'want_to_try' ? 'active' : ''}`}
          onClick={() => onTryFilterChange('want_to_try')}
        >
          Want to try ({wantToTryCount})
        </button>
        <button
          type="button"
          className={`tag-chip ${tryFilter === 'tried' ? 'active' : ''}`}
          onClick={() => onTryFilterChange('tried')}
        >
          Visited ({triedCount})
        </button>
      </div>

      {toolbar}

      {places.length === 0 ? (
        <div className="empty-state" aria-live="polite">
          <h3>{hasActiveFilters ? 'No matching places' : 'No places saved yet'}</h3>
          <p>
            {searchQuery.trim()
              ? `No places matched “${searchQuery.trim()}”.`
              : tryFilter === 'want_to_try'
                ? 'No places on your want-to-try list yet. Save a new spot and mark it as Want to try!'
                : 'Save your favorite cafes, restaurants, and hangouts with their map links and menu items.'}
          </p>
          <div className="empty-state-actions">
            {hasActiveFilters && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onClearFilters}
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
      ) : (
        <div className="card-grid">
          {places.map((place) => {
            const reviewCount = allReviews.filter((r) => r.subjectId === place.id).length;
            const menuCount = allSubjects.filter((m) => m.parentPlaceId === place.id).length;
            const visitCount = allEvents.filter((e) => e.placeId === place.id).length;
            const placeLocations = getPlaceLocations(place);
            const isWantToTry = place.tryStatus === 'want_to_try';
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
                    detailMessage:
                      'Existing reviews will keep this place name as visible text, and only the reusable link will be removed.',
                    onConfirm: () => onDeleteSubject(place.id),
                  })
                }
              >
                {isWantToTry && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="want-to-try-badge">
                      <Bookmark size={11} />
                      Want to try
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void onToggleTryStatus(place, 'tried')}
                    >
                      <Check size={12} />
                      Mark visited
                    </button>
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
              </ContentCard>
            );
          })}
        </div>
      )}
    </div>
  );
};
