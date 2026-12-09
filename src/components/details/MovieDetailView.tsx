import React from 'react';
import { Check, Plus, Star } from 'lucide-react';
import { useStore } from '../../data/store';
import { MoviePoster } from '../MoviePoster';
import {
  DetailEventsSection,
  DetailHeaderBanner,
  DetailPreferencesSection,
  DetailReviewsSection,
  useSubjectDetailData,
  type EntityDetailViewProps,
} from './DetailShared';

export const MovieDetailView: React.FC<EntityDetailViewProps> = ({
  subject,
  onBack,
  onOpenSubject,
  onOpenEvent,
  onOpenEditor,
  onRequestDelete,
}) => {
  const { getSubjectTypeLabel, deleteSubject, updateSubject } = useStore();
  const { subjectMap, eventMap, resolveTags, linkedReviews, linkedEvents, linkedPreferences } =
    useSubjectDetailData(subject);

  const isWantToTry = subject.tryStatus === 'want_to_try';

  return (
    <div>
      <DetailHeaderBanner
        subject={subject}
        backLabel="Back to Movies"
        onBack={onBack}
        onEdit={() => onOpenEditor({ kind: 'subject', existing: subject })}
        onDelete={() =>
          onRequestDelete({
            title: subject.name,
            typeLabel: getSubjectTypeLabel(subject.kind),
            detailMessage:
              'Existing reviews will keep this title as visible text, and only the catalog entry will be removed.',
            onConfirm: async () => {
              const deleted = await deleteSubject(subject.id);
              if (deleted) onBack();
              return deleted;
            },
          })
        }
        leftMedia={
          <MoviePoster posterPath={subject.posterPath} title={subject.name} size="lg" />
        }
        badges={
          <>
            {subject.tmdbMediaType && (
              <span className="type-pill">
                {subject.tmdbMediaType === 'tv' ? 'TV Show' : 'Movie'}
              </span>
            )}
            {isWantToTry && <span className="want-to-try-badge">Want to watch</span>}
          </>
        }
        primaryActions={
          <>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                onOpenEditor({
                  kind: 'review',
                  defaultSubjectId: subject.id,
                  defaultSubjectName: subject.name,
                })
              }
            >
              {isWantToTry ? <Check size={13} /> : <Star size={13} />}
              {isWantToTry ? 'Mark watched' : linkedReviews.length > 0 ? 'Add review' : 'Rate'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onOpenEditor({ kind: 'outing', defaultSubjectId: subject.id })}
            >
              <Plus size={13} />
              {isWantToTry ? 'Log watch' : 'Log rewatch'}
            </button>
            {!isWantToTry && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void updateSubject(subject.id, { tryStatus: 'want_to_try' })}
              >
                Move to watchlist
              </button>
            )}
          </>
        }
      />

      <DetailReviewsSection
        subject={subject}
        linkedReviews={linkedReviews}
        subjectMap={subjectMap}
        eventMap={eventMap}
        resolveTags={resolveTags}
        onOpenSubject={onOpenSubject}
        onOpenEvent={onOpenEvent}
        onOpenEditor={onOpenEditor}
        onRequestDelete={onRequestDelete}
      />

      <DetailPreferencesSection
        subject={subject}
        onOpenEditor={onOpenEditor}
        onRequestDelete={onRequestDelete}
      />

      {linkedEvents.length > 0 && (
        <DetailEventsSection
          title="Watch history"
          subject={subject}
          linkedEvents={linkedEvents}
          onOpenEvent={onOpenEvent}
          onOpenEditor={onOpenEditor}
          onRequestDelete={onRequestDelete}
        />
      )}

      {linkedPreferences.length === 0 && (
        <div className="flex flex-wrap items-center gap-2 mt-6 pt-4 border-t border-border/60">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onOpenEditor({ kind: 'preference', defaultSubjectId: subject.id })}
          >
            <Plus size={13} />
            Add preference
          </button>
        </div>
      )}
    </div>
  );
};
