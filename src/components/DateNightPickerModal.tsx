import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  Dices,
  ExternalLink,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useStore } from '../data/store';
import { getOffsetLocalDate, getTodayLocalDate } from '../utils/dates';
import { getLocationHref } from '../utils/links';
import {
  getDateIdeaCandidates,
  getPlaceLocations,
  pickRandomDateIdea,
  type DatePickerMode,
} from '../utils/subjects';
import { Modal } from './modals/Modal';
import type { EditorState } from './EntityFormModal';

interface DateNightPickerModalProps {
  initialMode?: DatePickerMode;
  onClose: () => void;
  onOpenSubject: (subjectId: string) => void;
  onOpenEditor: (editor: EditorState) => void;
  onToast?: (message: string, onUndo?: () => Promise<boolean>) => void;
}

const MODE_OPTIONS: Array<{ value: DatePickerMode; label: string }> = [
  { value: 'all', label: 'Surprise us' },
  { value: 'places', label: 'Places' },
  { value: 'want_to_try', label: 'Want to try' },
  { value: 'movies', label: 'Movies' },
  { value: 'plans', label: 'Plans' },
];

export const DateNightPickerModal: React.FC<DateNightPickerModalProps> = ({
  initialMode = 'all',
  onClose,
  onOpenSubject,
  onOpenEditor,
  onToast,
}) => {
  const { data, getSubjectReviewBucket, createEvent, updateEvent, deleteEvent } = useStore();
  const [mode, setMode] = useState<DatePickerMode>(initialMode);
  const [tagId, setTagId] = useState<string>('');
  const [pickedId, setPickedId] = useState<string | null>(
    () =>
      pickRandomDateIdea(data, {
        mode: initialMode,
        getReviewBucket: getSubjectReviewBucket,
      })?.id ?? null
  );
  const [showSchedule, setShowSchedule] = useState(false);
  const [scheduleDate, setScheduleDate] = useState<string>(getTodayLocalDate);
  const [schedulingBusy, setSchedulingBusy] = useState(false);

  const candidates = useMemo(
    () =>
      getDateIdeaCandidates(data, {
        mode,
        tagId: tagId || undefined,
        getReviewBucket: getSubjectReviewBucket,
      }),
    [data, mode, tagId, getSubjectReviewBucket]
  );

  const picked = useMemo(
    () => (pickedId ? candidates.find((c) => c.id === pickedId) : undefined) ?? candidates[0] ?? null,
    [candidates, pickedId]
  );

  const pickedSubject = useMemo(
    () => (picked?.subjectId ? data.subjects.find((s) => s.id === picked.subjectId) : undefined),
    [data.subjects, picked]
  );

  const primaryMapHref = useMemo(() => {
    if (!pickedSubject || pickedSubject.kind !== 'place') return undefined;
    return getPlaceLocations(pickedSubject)
      .map((loc) => getLocationHref(loc.address))
      .find(Boolean);
  }, [pickedSubject]);

  const roll = (nextMode = mode, nextTagId = tagId, excludeId?: string) => {
    const next = pickRandomDateIdea(data, {
      mode: nextMode,
      tagId: nextTagId || undefined,
      excludeId,
      getReviewBucket: getSubjectReviewBucket,
    });
    setPickedId(next?.id ?? null);
    setShowSchedule(false);
  };

  const handleOpenPicked = () => {
    if (!picked) return;
    if (picked.subjectId) {
      onOpenSubject(picked.subjectId);
      onClose();
      return;
    }
    if (picked.eventId) {
      const ev = data.events.find((e) => e.id === picked.eventId);
      if (ev) {
        onOpenEditor({ kind: 'event', existing: ev });
        onClose();
      }
    }
  };

  const handleSchedulePicked = async (chosenDate: string) => {
    if (!picked || !chosenDate || schedulingBusy) return;
    setSchedulingBusy(true);
    try {
      if (picked.eventId) {
        const existing = data.events.find((e) => e.id === picked.eventId);
        if (!existing) return;
        const prevDate = existing.date;
        if (await updateEvent(existing.id, { date: chosenDate })) {
          onToast?.(`Scheduled “${existing.title}” for ${chosenDate}`, () =>
            updateEvent(existing.id, { date: prevDate })
          );
          onClose();
        }
        return;
      }

      const created = await createEvent({
        title: picked.title,
        status: 'pending',
        date: chosenDate,
        placeId: pickedSubject?.kind === 'place' ? pickedSubject.id : undefined,
        subjectId: pickedSubject?.id,
        subjectName: pickedSubject?.name,
        tagIds: pickedSubject?.tagIds ?? [],
      });
      if (created) {
        onToast?.(`Scheduled “${created.title}” for ${chosenDate}`, () =>
          deleteEvent(created.id)
        );
        onClose();
      }
    } finally {
      setSchedulingBusy(false);
    }
  };

  const today = getTodayLocalDate();
  const tomorrow = getOffsetLocalDate(1);

  return (
    <Modal
      title="What should we do?"
      titleId="date-night-picker-title"
      maxWidth={500}
      onClose={onClose}
    >
      <div className="form-grid" style={{ gap: 14 }}>
        <div className="picker-mode-tabs" role="tablist" aria-label="Picker category">
          {MODE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={mode === opt.value}
              className={`seg-btn ${mode === opt.value ? 'active' : ''}`}
              onClick={() => {
                setMode(opt.value);
                roll(opt.value, tagId);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {data.tags.length > 0 && (
          <div className="field">
            <label htmlFor="picker-tag-filter">Filter by tag (optional)</label>
            <select
              id="picker-tag-filter"
              className="select"
              value={tagId}
              onChange={(e) => {
                setTagId(e.target.value);
                roll(mode, e.target.value);
              }}
            >
              <option value="">Any tag ({candidates.length} options)</option>
              {data.tags.map((t) => (
                <option key={t.id} value={t.id}>
                  #{t.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {picked ? (
          <div className="picker-result-card">
            <div className="flex items-center gap-2 text-[0.76rem] font-semibold uppercase tracking-wide text-ink-muted">
              <Sparkles size={13} aria-hidden="true" />
              {picked.tryStatus === 'want_to_try'
                ? 'Want to try'
                : picked.kind === 'event'
                  ? 'Pending plan'
                  : 'Saved pick'}
              <span className="ml-auto font-normal normal-case">
                1 of {candidates.length}
              </span>
            </div>
            <h3 className="m-0 mt-1.5 text-[1.18rem] font-bold text-ink">{picked.title}</h3>
            {picked.subtitle && (
              <p className="m-0 mt-1 text-[0.86rem] text-ink-secondary">{picked.subtitle}</p>
            )}

            <div className="flex items-center gap-2 flex-wrap mt-3">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowSchedule((prev) => !prev)}
                aria-expanded={showSchedule}
              >
                <CalendarPlus size={13} />
                Schedule it
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => roll(mode, tagId, picked.id)}
                disabled={candidates.length <= 1}
              >
                <RefreshCw size={13} />
                Pick another
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleOpenPicked}
              >
                Open card
                <ArrowRight size={13} />
              </button>
              {primaryMapHref && (
                <a
                  href={primaryMapHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-sm"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={13} />
                  Maps
                </a>
              )}
            </div>

            {showSchedule && (
              <form
                className="mt-3 pt-3 border-t border-border flex flex-wrap items-center gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSchedulePicked(scheduleDate);
                }}
              >
                <button
                  type="button"
                  className={`tag-chip ${scheduleDate === today ? 'active' : ''}`}
                  disabled={schedulingBusy}
                  onClick={() => void handleSchedulePicked(today)}
                >
                  Tonight
                </button>
                <button
                  type="button"
                  className={`tag-chip ${scheduleDate === tomorrow ? 'active' : ''}`}
                  disabled={schedulingBusy}
                  onClick={() => void handleSchedulePicked(tomorrow)}
                >
                  Tomorrow
                </button>
                <input
                  type="date"
                  className="input !w-auto !py-1 !px-2 !min-h-[28px] text-[0.78rem]"
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  aria-label={`Choose date for ${picked.title}`}
                  required
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={!scheduleDate || schedulingBusy}
                >
                  {schedulingBusy ? 'Saving…' : 'Save plan'}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Cancel scheduling"
                  onClick={() => setShowSchedule(false)}
                >
                  <X size={13} />
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="empty-state" aria-live="polite">
            <Dices size={20} className="mx-auto mb-1.5 text-ink-muted" aria-hidden="true" />
            <p className="m-0">No saved items match this filter yet.</p>
          </div>
        )}
      </div>
    </Modal>
  );
};
