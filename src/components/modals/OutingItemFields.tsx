import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useStore } from '../../data/store';
import { formatTitleWithYear } from '../../lib/tmdb';
import type { MemberId, SubjectRecord } from '../../types/domain';
import { hasMemberReviewContent, type MemberReviewDraft, type OutingSaveInput } from '../../utils/outingFlow';
import { findExactSubjectMatches, getSubjectPlaceContext } from '../../utils/reviewLinking';
import { isMovieSubject } from '../../utils/subjects';
import { HalfStarPicker } from '../HalfStarRating';
import { MemberAvatar } from '../MemberAvatar';
import { MoviePoster } from '../MoviePoster';
import { SubjectCombobox } from './SubjectCombobox';

export interface OutingItemDraft {
  key: string;
  subjectId: string;
  subjectName: string;
  draft?: OutingSaveInput['subject'];
  parentPlaceId?: string;
  reviews: Record<MemberId, MemberReviewDraft>;
}

export function emptyOutingItem(key: string): OutingItemDraft {
  return { key, subjectId: '', subjectName: '', reviews: { kari: { text: '' }, emi: { text: '' } } };
}

const reviewAuthors: MemberId[] = ['kari', 'emi'];

interface Props {
  item: OutingItemDraft;
  index: number;
  existingEvent: boolean;
  placeId: string;
  newPlace?: OutingSaveInput['subject'];
  subjectMap: Map<string, SubjectRecord>;
  onChange: (item: OutingItemDraft) => void;
  onRemove?: () => void;
}

export const OutingItemFields: React.FC<Props> = ({
  item, index, existingEvent, placeId, newPlace, subjectMap, onChange, onRemove,
}) => {
  const { profiles, data, getSubjectTypeLabel, getSubjectReviewBucket } = useStore();
  const { subjectName, subjectId, draft, reviews } = item;
  const [open, setOpen] = useState(Boolean(existingEvent || (index === 0 && (subjectId || subjectName))));
  const catalogSubject = subjectMap.get(subjectId);
  const selectedSubject = draft ?? catalogSubject;
  const isMovie = Boolean(selectedSubject && isMovieSubject(selectedSubject, getSubjectReviewBucket));
  const parentId = item.parentPlaceId ?? placeId;
  const matches = !subjectId && subjectName.trim()
    ? findExactSubjectMatches(data.subjects, subjectName, draft?.kind)
        .filter((match) => !draft || match.parentPlaceId === (parentId || undefined))
    : [];
  const reviewCount = reviewAuthors.filter((id) => hasMemberReviewContent(reviews[id])).length;
  const setReview = (id: MemberId, review: MemberReviewDraft) =>
    onChange({ ...item, reviews: { ...reviews, [id]: review } });
  const inputId = index === 0 ? 'outing-subject' : 'outing-subject-' + item.key;
  const selectItem = (selection: {subjectId: string; subjectName: string}) =>
    onChange({ ...item, ...selection, draft: undefined, parentPlaceId: undefined });

  return (
    <section aria-labelledby={inputId + '-label'} className="flex min-w-0 flex-col gap-2">
      {onRemove && (
        <div className="flex items-center justify-between border-t border-border pt-3">
          <span className="text-sm font-semibold">Item {index + 1}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onRemove}
            aria-label={'Remove item ' + (index + 1)}>Remove</button>
        </div>
      )}
      <SubjectCombobox
        id={inputId}
        label={index ? 'What else did you try?' : existingEvent ? 'What would you like to add?' : 'What did you do?'}
        placeholder="Search or add a place, dish, movie…"
        valueId={subjectId}
        valueName={subjectName}
        defaultCreateKind={placeId ? 'menu_item' : 'movie'}
        explicitSelection
        contextPlaceId={parentId}
        allowFreeText={!index}
        draftSelected={Boolean(draft)}
        onDraftSubject={(next) => onChange({
          ...item, subjectId: '', subjectName: next.name,
          draft: { ...next, id: 'sub-' + crypto.randomUUID() },
        })}
        autoFocus={!index}
        onChange={selectItem}
      />
      {draft?.kind === 'menu_item' && (
        <div className="field">
          <label htmlFor={inputId + '-parent'}>Where is this dish from?</label>
          <select id={inputId + '-parent'} className="select" value={parentId}
            onChange={(event) => onChange({ ...item, parentPlaceId: event.target.value })}>
            <option value="">Leave unlinked</option>
            {newPlace && <option value={newPlace.id}>{newPlace.name} (new)</option>}
            {data.subjects.filter((subject) => subject.kind === 'place').map((place) => (
              <option key={place.id} value={place.id}>{place.name}</option>
            ))}
          </select>
          {parentId && item.parentPlaceId === undefined && (
            <span className="field-hint">Suggested from this memory. You can pick a different place.</span>
          )}
        </div>
      )}
      {matches.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Saved matches">
          {matches.map((match) => (
            <button type="button" className="btn btn-secondary btn-sm !whitespace-normal [overflow-wrap:anywhere]"
              key={match.id} onClick={() => selectItem({ subjectId: match.id, subjectName: match.name })}>
              Use {formatTitleWithYear(match.name, match.releaseYear)} · {getSubjectPlaceContext(match, subjectMap) || getSubjectTypeLabel(match.kind)}
            </button>
          ))}
        </div>
      )}
      {isMovie && selectedSubject && (
        <div className="flex items-center gap-2.5 rounded-xl border border-border bg-surface-tint/50 px-2.5 py-2">
          <MoviePoster posterPath={selectedSubject.posterPath} title={selectedSubject.name} size="xs" />
          <div className="min-w-0 flex-1">
            <div className="text-[0.84rem] font-semibold text-ink truncate">
              {formatTitleWithYear(selectedSubject.name, selectedSubject.releaseYear)}
            </div>
            {!existingEvent && catalogSubject?.tryStatus === 'want_to_try' && (
              <div className="text-[0.74rem] text-ink-muted">Marks as watched when saved</div>
            )}
          </div>
        </div>
      )}
      <div>
        <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open}
          aria-controls={inputId + '-reviews'} onClick={() => setOpen(!open)}>
          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {open ? 'Hide reviews' : reviewCount ? 'Reviews (' + reviewCount + ')' : 'Add reviews (optional)'}
        </button>
      </div>
      <div hidden={!open} id={inputId + '-reviews'}>
        <fieldset className="field m-0 min-w-0 border-0 p-0">
          <legend className="mb-1 text-[0.82rem] font-semibold">Reviews (optional)</legend>
          <div className="grid grid-cols-2 gap-2.5 max-[560px]:grid-cols-1">
            {reviewAuthors.map((id) => (
              <div
                key={id}
                role="group"
                aria-label={profiles[id].name + "'s review"}
                className="min-w-0 rounded-xl border border-border bg-surface-tint/30 p-2.5 flex flex-col gap-2"
              >
                <span className="inline-flex items-center gap-1.5 text-[0.84rem] font-semibold text-ink">
                  <MemberAvatar profile={profiles[id]} size="xs" />
                  <span>{profiles[id].name}</span>
                </span>
                <HalfStarPicker
                  value={reviews[id].rating}
                  onChange={(rating) => setReview(id, { ...reviews[id], rating })}
                />
                <textarea
                  rows={2}
                  className="textarea !min-h-[58px] text-[0.83rem]"
                  value={reviews[id].text}
                  onChange={(event) => {
                    const text = event.target.value;
                    setReview(id, { ...reviews[id], text });
                  }}
                  placeholder={`${profiles[id].name}'s thoughts (optional)...`}
                  aria-label={profiles[id].name + "'s review note"}
                />
              </div>
            ))}
          </div>
        </fieldset>
      </div>
    </section>
  );
};
