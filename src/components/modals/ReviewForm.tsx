import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronUp, Link2, Pencil, Plus } from 'lucide-react';
import { useStore } from '../../data/store';
import { MAX_ENTITY_PHOTOS, validatePhotoFile } from '../../lib/storage';
import type { MemberId, ReviewRecord } from '../../types/domain';
import {
  formatCalendarDate,
  formatEventDateTime,
  getEventCalendarDate,
  getTodayLocalDate,
} from '../../utils/dates';
import { buildOutingReviewInputs, resolveOutingTitle } from '../../utils/outingFlow';
import { findExactSubjectMatches, getSubjectPlaceContext } from '../../utils/reviewLinking';
import {
  findDuplicateAuthorReview,
  isMovieSubject,
  resolveAutoReviewDate,
  sortEventsNewestFirst,
} from '../../utils/subjects';
import { HalfStarPicker } from '../HalfStarRating';
import { MemberAvatar } from '../MemberAvatar';
import { PendingPhotoPicker } from '../PhotoStrip';
import { DateFieldWithQuickPicks } from './DateFieldWithQuickPicks';
import { MemberSegmentedPicker } from './MemberSegmentedPicker';
import { SubjectCombobox } from './SubjectCombobox';

interface ReviewFormProps {
  existing?: ReviewRecord;
  defaultAuthorId?: MemberId;
  defaultSubjectId?: string;
  defaultSubjectName?: string;
  defaultEventId?: string;
  onEditExisting?: (review: ReviewRecord) => void;
  onToast?: (
    message: string,
    onUndo?: () => Promise<boolean>,
    action?: { label: string; onClick: () => void }
  ) => void;
  onClose: () => void;
}

export const ReviewForm: React.FC<ReviewFormProps> = ({
  existing,
  defaultAuthorId,
  defaultSubjectId = '',
  defaultSubjectName,
  defaultEventId = '',
  onEditExisting,
  onToast,
  onClose,
}) => {
  const {
    data,
    profiles,
    currentUserId,
    getSubjectTypeLabel,
    getSubjectReviewBucket,
    createReview,
    updateReview,
    updateSubject,
    saveOuting,
    addEntityPhoto,
  } = useStore();

  const defaultSubject = defaultSubjectId
    ? data.subjects.find((s) => s.id === defaultSubjectId)
    : undefined;
  const defaultEvent = defaultEventId
    ? data.events.find((e) => e.id === defaultEventId)
    : undefined;

  const initialDate =
    existing?.date ??
    resolveAutoReviewDate({
      eventDate: defaultEvent ? getEventCalendarDate(defaultEvent) : undefined,
      subjectDate: defaultSubject?.date,
      fallbackDate: getTodayLocalDate(),
    });

  const [authorId, setAuthorId] = useState<MemberId>(
    existing?.authorId ?? defaultAuthorId ?? currentUserId ?? 'kari'
  );
  const [date, setDate] = useState(initialDate);
  const [dateManuallyEdited, setDateManuallyEdited] = useState(false);
  const [subjectId, setSubjectId] = useState(existing?.subjectId ?? defaultSubjectId);
  const [subjectName, setSubjectName] = useState(
    existing?.subjectName ?? defaultSubjectName ?? defaultSubject?.name ?? ''
  );
  const [eventId, setEventId] = useState(existing?.eventId ?? defaultEventId);
  const [rating, setRating] = useState<number | undefined>(existing?.rating);
  const [text, setText] = useState(existing?.text ?? '');
  const [includePartner, setIncludePartner] = useState(false);
  const [partnerRating, setPartnerRating] = useState<number | undefined>(undefined);
  const [partnerText, setPartnerText] = useState('');
  const [alsoSaveMemory, setAlsoSaveMemory] = useState(false);
  const [memoryTitle, setMemoryTitle] = useState('');
  const [memoryPhotos, setMemoryPhotos] = useState<File[]>([]);
  const [showMore, setShowMore] = useState<boolean>(
    Boolean(existing?.eventId) || Boolean(defaultEventId)
  );
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Reviews inherit tags from their linked Subject/Event; preserve any legacy tags on edit silently
  const preservedTagIds = existing?.tagIds ?? [];

  const partnerId: MemberId = authorId === 'kari' ? 'emi' : 'kari';
  const selectedSubject = subjectId
    ? data.subjects.find((s) => s.id === subjectId)
    : undefined;
  const isMovie = Boolean(
    selectedSubject && isMovieSubject(selectedSubject, getSubjectReviewBucket)
  );
  const isWantToTry = Boolean(!existing && selectedSubject?.tryStatus === 'want_to_try');

  const sortedEvents = useMemo(() => sortEventsNewestFirst(data.events), [data.events]);

  const subjectMap = useMemo(
    () => new Map(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );

  const unlinkedExactMatches = useMemo(() => {
    if (subjectId) return [];
    return findExactSubjectMatches(data.subjects, subjectName);
  }, [data.subjects, subjectId, subjectName]);

  const duplicateReview = useMemo(() => {
    if (existing) return undefined;
    const effectiveId =
      subjectId || (unlinkedExactMatches.length === 1 ? unlinkedExactMatches[0].id : '');
    return findDuplicateAuthorReview(data.reviews, authorId, effectiveId, subjectName);
  }, [existing, data.reviews, authorId, subjectId, unlinkedExactMatches, subjectName]);

  const handleSubjectChange = (next: { subjectId: string; subjectName: string }) => {
    setSubjectId(next.subjectId);
    setSubjectName(next.subjectName);
    setSavedBanner(null);
    if (!existing && !dateManuallyEdited) {
      const matchedSubject = next.subjectId
        ? data.subjects.find((s) => s.id === next.subjectId)
        : undefined;
      const matchedEvent = eventId ? data.events.find((ev) => ev.id === eventId) : undefined;
      setDate(
        resolveAutoReviewDate({
          eventDate: matchedEvent ? getEventCalendarDate(matchedEvent) : undefined,
          subjectDate: matchedSubject?.date,
          fallbackDate: getTodayLocalDate(),
        })
      );
    }
  };

  const handleEventChange = (nextEventId: string) => {
    setEventId(nextEventId);
    if (!existing && !dateManuallyEdited) {
      const matchedEvent = nextEventId
        ? data.events.find((ev) => ev.id === nextEventId)
        : undefined;
      const matchedSubject = subjectId
        ? data.subjects.find((s) => s.id === subjectId)
        : undefined;
      setDate(
        resolveAutoReviewDate({
          eventDate: matchedEvent ? getEventCalendarDate(matchedEvent) : undefined,
          subjectDate: matchedSubject?.date,
          fallbackDate: getTodayLocalDate(),
        })
      );
    }
  };

  const handleManualDateChange = (nextDate: string) => {
    setDate(nextDate);
    setDateManuallyEdited(true);
  };

  const notifyPromotedIfNeeded = (targetSubject = selectedSubject) => {
    if (existing || !targetSubject || targetSubject.tryStatus !== 'want_to_try') return;
    const targetIsMovie = isMovieSubject(targetSubject, getSubjectReviewBucket);
    const statusLabel = targetIsMovie ? 'watched' : 'visited';
    onToast?.(
      `Marked “${targetSubject.name}” as ${statusLabel}`,
      () => updateSubject(targetSubject.id, { tryStatus: 'want_to_try' })
    );
  };

  const handleMarkTriedOnly = async () => {
    if (saving || !selectedSubject) return;
    setSaving(true);
    setError(null);
    try {
      const ok = await updateSubject(selectedSubject.id, { tryStatus: 'tried' });
      if (ok) {
        notifyPromotedIfNeeded(selectedSubject);
        onClose();
      } else {
        setError('Could not update status. Check your connection and try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const resetForNextReview = (savedName: string) => {
    setSubjectId('');
    setSubjectName('');
    setRating(undefined);
    setText('');
    setPartnerRating(undefined);
    setPartnerText('');
    setSavedBanner(`Saved “${savedName}” — ready for the next one (same date${eventId ? ' & memory' : ''}).`);
    window.requestAnimationFrame(() => {
      document.getElementById('rev-subject')?.focus();
    });
  };

  const submit = async (addAnother = false) => {
    if (saving) return;
    setError(null);
    if (!date) {
      setError('Date is required.');
      return;
    }
    const trimmedName = subjectName.trim();
    if (!trimmedName) {
      setError('Name what you are reviewing (a place, menu item, movie, or anything else).');
      return;
    }

    // Auto-link silently on unique exact catalog match so users never create duplicate orphan cards
    const autoMatchedSubject =
      !subjectId && unlinkedExactMatches.length === 1 ? unlinkedExactMatches[0] : undefined;
    const resolvedSubjectId = subjectId || autoMatchedSubject?.id || undefined;
    const resolvedSubject = resolvedSubjectId ? subjectMap.get(resolvedSubjectId) : undefined;
    const finalSubjectName = resolvedSubject?.name ?? trimmedName;

    if (!existing && alsoSaveMemory) {
      for (const file of memoryPhotos) {
        const photoErr = validatePhotoFile(file);
        if (photoErr) {
          setError(photoErr);
          return;
        }
      }
      const newEventId = 'evt-' + crypto.randomUUID();
      const finalTitle = resolveOutingTitle(memoryTitle, finalSubjectName);
      const partnerDraft = includePartner
        ? { rating: partnerRating, text: partnerText }
        : { text: '' };
      const primaryDraft = { rating, text };
      const kariDraft = authorId === 'kari' ? primaryDraft : partnerDraft;
      const emiDraft = authorId === 'emi' ? primaryDraft : partnerDraft;

      const builtReviews = buildOutingReviewInputs({
        kari: kariDraft,
        emi: emiDraft,
        date,
        eventId: newEventId,
        subjectId: resolvedSubjectId,
        subjectName: finalSubjectName,
        tagIds: [],
      }).map((rev) => ({ ...rev, id: 'rev-' + crypto.randomUUID() }));

      if (builtReviews.length === 0) {
        builtReviews.push({
          id: 'rev-' + crypto.randomUUID(),
          authorId,
          subjectId: resolvedSubjectId,
          subjectName: finalSubjectName,
          eventId: newEventId,
          rating,
          text: text.trim() || undefined,
          date,
          tagIds: [],
        });
      }

      setSaving(true);
      try {
        const result = await saveOuting({
          eventId: newEventId,
          event: {
            title: finalTitle,
            date,
            placeId:
              resolvedSubject?.kind === 'place'
                ? resolvedSubject.id
                : resolvedSubject?.parentPlaceId,
            subjectId: resolvedSubjectId,
            subjectName: finalSubjectName,
            tagIds: [],
          },
          reviews: builtReviews,
        });
        if (result !== 'saved') {
          setError('Could not save this review and memory. Check your connection and try again.');
          return;
        }
        for (const file of memoryPhotos) {
          await addEntityPhoto('event', newEventId, file);
        }
        notifyPromotedIfNeeded(resolvedSubject);
        onClose();
      } finally {
        setSaving(false);
      }
      return;
    }

    const payload = {
      authorId,
      subjectName: finalSubjectName,
      subjectId: resolvedSubjectId,
      eventId: eventId || undefined,
      rating,
      text: text.trim() || undefined,
      date,
      tagIds: preservedTagIds,
    };
    setSaving(true);
    try {
      const saved = existing
        ? await updateReview(existing.id, payload)
        : await createReview(payload);
      if (!saved) {
        setError('Could not save this card. Check your connection and try again.');
        return;
      }

      if (!existing && includePartner && (partnerRating !== undefined || partnerText.trim())) {
        await createReview({
          authorId: partnerId,
          subjectName: finalSubjectName,
          subjectId: resolvedSubjectId,
          eventId: eventId || undefined,
          rating: partnerRating,
          text: partnerText.trim() || undefined,
          date,
          tagIds: [],
        });
      }

      notifyPromotedIfNeeded(resolvedSubject);
      if (addAnother && !existing) {
        resetForNextReview(finalSubjectName);
      } else {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  const isCurrentUserAuthor = currentUserId === authorId;

  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(false);
      }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          void submit(Boolean(e.shiftKey && !existing && !alsoSaveMemory));
        }
      }}
    >
      {savedBanner && (
        <div
          className="rounded-[12px] border border-blue-border bg-blue-soft/60 px-3 py-2 text-[0.82rem] text-ink flex items-center gap-2"
          role="status"
          aria-live="polite"
        >
          <Check size={14} className="shrink-0 text-blue" aria-hidden="true" />
          <span>{savedBanner}</span>
        </div>
      )}

      <div className="field">
        <label>Who is reviewing?</label>
        <MemberSegmentedPicker
          value={authorId}
          onChange={setAuthorId}
          ariaLabel="Review author"
        />
      </div>

      <SubjectCombobox
        id="rev-subject"
        explicitSelection={false}
        contextPlaceId={alsoSaveMemory ? undefined : data.events.find((event) => event.id === eventId)?.placeId}
        label="What are you reviewing? *"
        placeholder="Search or create a place, dish, or movie..."
        valueId={subjectId}
        valueName={subjectName}
        defaultCreateKind="place"
        allowFreeText
        required
        autoFocus
        hint="Exact matches link automatically. Tags are inherited from the place or movie."
        onChange={handleSubjectChange}
      />

      {unlinkedExactMatches.length > 1 && (
        <div
          className="rounded-[12px] border border-blue-border bg-blue-soft/45 px-3 py-2 text-[0.82rem] text-ink flex flex-col gap-1.5"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-1.5 font-medium">
            <Link2 size={14} className="shrink-0 text-blue" aria-hidden="true" />
            <span>Multiple saved items share this name — pick the right one to link:</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unlinkedExactMatches.map((match) => {
              const placeCtx = getSubjectPlaceContext(match, subjectMap);
              return (
                <button
                  key={match.id}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    handleSubjectChange({ subjectId: match.id, subjectName: match.name })
                  }
                >
                  <Link2 size={12} />
                  {match.name} · {getSubjectTypeLabel(match.kind)}
                  {placeCtx ? ` · ${placeCtx}` : ''}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {duplicateReview && (
        <div
          className="rounded-[12px] border border-amber-300 bg-amber-50/90 px-3 py-2.5 text-[0.83rem] text-amber-950 flex flex-col gap-2"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
            <div>
              <p className="m-0 font-semibold">
                {isCurrentUserAuthor ? 'You' : profiles[authorId].name} already reviewed “
                {duplicateReview.subjectName}”
                {duplicateReview.rating !== undefined ? ` (${duplicateReview.rating}★` : ' ('}
                {duplicateReview.rating !== undefined ? ' · ' : ''}
                {formatCalendarDate(duplicateReview.date)}).
              </p>
              <p className="m-0 mt-0.5 text-[0.78rem] text-amber-900/85">
                Edit that review, or save a new one to log a revisit, rewatch, or another day.
              </p>
            </div>
          </div>
          {onEditExisting && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onEditExisting(duplicateReview)}
              >
                <Pencil size={12} />
                Edit existing review
              </button>
            </div>
          )}
        </div>
      )}

      <div className="field">
        <label>Rating (optional, half-star steps)</label>
        <HalfStarPicker value={rating} onChange={setRating} />
      </div>

      <div className="field">
        <label htmlFor="rev-text">Your thoughts (optional)</label>
        <textarea
          id="rev-text"
          className="textarea"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What did you think? Worth ordering or watching again?"
        />
      </div>

      {!existing && (
        <div className="flex flex-col gap-2">
          {!includePartner ? (
            <div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ paddingLeft: 4 }}
                onClick={() => setIncludePartner(true)}
              >
                <Plus size={13} />
                Add {profiles[partnerId].name}&apos;s rating too
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-surface-tint/30 p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[0.84rem] font-semibold text-ink">
                  <MemberAvatar profile={profiles[partnerId]} size="xs" />
                  {profiles[partnerId].name}&apos;s rating
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setIncludePartner(false);
                    setPartnerRating(undefined);
                    setPartnerText('');
                  }}
                >
                  Remove
                </button>
              </div>
              <HalfStarPicker value={partnerRating} onChange={setPartnerRating} />
              <textarea
                rows={2}
                className="textarea !min-h-[58px] text-[0.83rem]"
                value={partnerText}
                onChange={(e) => setPartnerText(e.target.value)}
                placeholder={`${profiles[partnerId].name}'s thoughts (optional)...`}
                aria-label={`${profiles[partnerId].name}'s review note`}
              />
            </div>
          )}
        </div>
      )}

      <DateFieldWithQuickPicks id="rev-date" value={date} onChange={handleManualDateChange} />

      {!existing && (
        <div className="rounded-xl border border-border/80 bg-surface-tint/20 px-3 py-2.5 flex flex-col gap-2.5">
          <label className="inline-flex items-center gap-2 cursor-pointer text-[0.84rem] font-medium text-ink select-none">
            <input
              type="checkbox"
              className="accent-[var(--accent)]"
              checked={alsoSaveMemory}
              onChange={(e) => setAlsoSaveMemory(e.target.checked)}
            />
            <span>Also save as a Memory on Timeline</span>
          </label>
          {alsoSaveMemory && (
            <div className="flex flex-col gap-2.5 pt-1">
              <div className="field">
                <label htmlFor="rev-memory-title">Memory title (optional)</label>
                <input
                  id="rev-memory-title"
                  className="input"
                  value={memoryTitle}
                  onChange={(e) => setMemoryTitle(e.target.value)}
                  placeholder={subjectName || 'e.g. Friday movie night'}
                />
              </div>
              <div className="field">
                <label>Photos (optional)</label>
                <PendingPhotoPicker
                  files={memoryPhotos}
                  onChange={setMemoryPhotos}
                  maxFiles={MAX_ENTITY_PHOTOS}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {!alsoSaveMemory && (
        <>
          <div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ paddingLeft: 4 }}
              onClick={() => setShowMore((prev) => !prev)}
              aria-expanded={showMore}
            >
              {showMore ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              {showMore
                ? 'Hide linked memory'
                : eventId
                  ? 'Linked memory (1)'
                  : 'Link to a memory / outing (optional)'}
            </button>
          </div>

          {showMore && (
            <div className="field">
              <label htmlFor="rev-event">Memory / outing (optional)</label>
              <select
                id="rev-event"
                className="select"
                value={eventId}
                onChange={(e) => handleEventChange(e.target.value)}
              >
                <option value="">Not linked to an outing</option>
                {sortedEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({formatEventDateTime(ev.date, ev.startsAt)})
                  </option>
                ))}
              </select>
              <span className="field-hint">
                Linking reviews to the same memory keeps multi-day trips &amp; visits paired side-by-side.
              </span>
            </div>
          )}
        </>
      )}

      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}

      <div className="modal-footer flex-wrap gap-2">
        {isWantToTry ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={saving}
            onClick={() => void handleMarkTriedOnly()}
          >
            Just mark {isMovie ? 'watched' : 'visited'} without rating
          </button>
        ) : (
          <span className="modal-shortcut-hint" aria-hidden="true">
            ⌘/Ctrl + Enter to save
          </span>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {savedBanner ? 'Done' : 'Cancel'}
          </button>
          {!existing && !alsoSaveMemory && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => void submit(true)}
              title="Save and keep date & memory for the next review (⌘⇧↵)"
            >
              Save &amp; add another
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {existing ? 'Save changes' : duplicateReview ? 'Save anyway' : 'Save review'}
          </button>
        </div>
      </div>
    </form>
  );
};
