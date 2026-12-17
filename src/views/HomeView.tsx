import React, { useMemo, useRef, useState } from 'react';
import NumberFlow from '@number-flow/react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  CalendarPlus,
  Camera,
  Check,
  Dices,
  ExternalLink,
  Heart,
  History,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { EventRecord, MemberId, MemberProfile, ReviewRecord, SubjectRecord, TagRecord } from '../types/domain';
import {
  formatCalendarDate,
  formatEventDateTime,
  getEventCalendarDate,
  getOffsetLocalDate,
  getTodayLocalDate,
} from '../utils/dates';
import { getLocationHref } from '../utils/links';
import { computeTasteMatch, getPlaceLocations, splitPendingEvents } from '../utils/subjects';
import { MemberAvatar } from '../components/MemberAvatar';
import { SideBySideReviews } from '../components/SideBySideReviews';
import type { EditorState } from '../components/EntityFormModal';

interface DeletePrompt {
  title: string;
  typeLabel: string;
  detailMessage?: string;
  onConfirm: () => Promise<boolean>;
}

interface HomeViewProps {
  currentMember: MemberProfile;
  currentMemberName: string;
  pendingEvents: EventRecord[];
  doneEvents?: EventRecord[];
  allReviews?: ReviewRecord[];
  filteredReviews: ReviewRecord[];
  missingMyReviewCount: number;
  subjectMap: Map<string, SubjectRecord>;
  eventMap: Map<string, EventRecord>;
  profiles: Record<MemberId, MemberProfile>;
  resolveTags: (ids: string[]) => TagRecord[];
  selectedTagId: string | null;
  searchQuery: string;
  hasActiveFilters: boolean;
  quickPlanTitle: string;
  quickPlanDate: string;
  quickPlanPlaceId: string;
  addingPlan: boolean;
  onQuickPlanTitleChange: (value: string) => void;
  onQuickPlanDateChange: (value: string) => void;
  onQuickPlanPlaceIdChange: (value: string) => void;
  onQuickAddPlan: (e: React.FormEvent) => void;
  onScheduleIdea: (ev: EventRecord, date: string) => Promise<boolean>;
  onCompletePlan: (ev: EventRecord) => Promise<void>;
  onTagClick: (tagId: string) => void;
  onClearFilters: () => void;
  onOpenSubject: (subjectId: string) => void;
  onOpenEvent: (eventId: string) => void;
  onOpenProfiles?: () => void;
  onOpenEditor: (editor: EditorState) => void;
  onRequestDelete: (prompt: DeletePrompt) => void;
  onDeleteEvent: (id: string) => Promise<boolean>;
  onDeleteReview: (id: string) => Promise<boolean>;
  onNavigateReviews: (openMissingMine?: boolean) => void;
  onOpenDatePicker: () => void;
  toolbar: React.ReactNode;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function getCountdownLabel(dateStr: string, todayStr: string): string | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const target = new Date(`${dateStr}T12:00:00`).getTime();
  const today = new Date(`${todayStr}T12:00:00`).getTime();
  const diffDays = Math.round((target - today) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'Overdue';
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays <= 7) return `In ${diffDays} days`;
  return null;
}

export const HomeView: React.FC<HomeViewProps> = ({
  currentMember,
  currentMemberName,
  pendingEvents,
  doneEvents = [],
  allReviews,
  filteredReviews,
  missingMyReviewCount,
  subjectMap,
  eventMap,
  profiles,
  resolveTags,
  selectedTagId,
  searchQuery,
  hasActiveFilters,
  quickPlanTitle,
  quickPlanDate,
  quickPlanPlaceId,
  addingPlan,
  onQuickPlanTitleChange,
  onQuickPlanDateChange,
  onQuickPlanPlaceIdChange,
  onQuickAddPlan,
  onScheduleIdea,
  onCompletePlan,
  onTagClick,
  onClearFilters,
  onOpenSubject,
  onOpenEvent,
  onOpenProfiles,
  onOpenEditor,
  onRequestDelete,
  onDeleteEvent,
  onDeleteReview,
  onNavigateReviews,
  onOpenDatePicker,
  toolbar,
}) => {
  const { scheduled: scheduledPlans, ideas: ideaEvents } = useMemo(
    () => splitPendingEvents(pendingEvents),
    [pendingEvents]
  );

  const savedPlaces = useMemo(
    () =>
      Array.from(subjectMap.values())
        .filter((s) => s.kind === 'place')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [subjectMap]
  );

  const [schedulingIdeaId, setSchedulingIdeaId] = useState<string | null>(null);
  const [scheduleDate, setScheduleDate] = useState<string>(getTodayLocalDate);
  const [schedulingBusy, setSchedulingBusy] = useState(false);
  const [throwbackOffset, setThrowbackOffset] = useState(0);
  const scheduleBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const today = getTodayLocalDate();
  const tasteMatch = useMemo(() => computeTasteMatch(allReviews ?? filteredReviews), [allReviews, filteredReviews]);
  const throwbackMemory = useMemo(() => {
    if (doneEvents.length === 0) return null;
    const daySeed = Number(today.replace(/-/g, '')) || 0;
    const idx = (daySeed + throwbackOffset) % doneEvents.length;
    return doneEvents[idx] ?? null;
  }, [doneEvents, today, throwbackOffset]);
  const nextUpPlan = !hasActiveFilters ? scheduledPlans[0] : undefined;
  const remainingScheduledPlans = nextUpPlan ? scheduledPlans.slice(1) : scheduledPlans;
  const nextUpPlace = nextUpPlan?.placeId ? subjectMap.get(nextUpPlan.placeId) : undefined;
  const nextUpTags = nextUpPlan ? resolveTags(nextUpPlan.tagIds) : [];
  const nextUpMapHref = nextUpPlace
    ? getPlaceLocations(nextUpPlace)
        .map((loc) => getLocationHref(loc.address))
        .find(Boolean)
    : undefined;
  const nextUpBadge = nextUpPlan ? getCountdownLabel(getEventCalendarDate(nextUpPlan), today) : null;

  const openSchedulePicker = (ev: EventRecord) => {
    setSchedulingIdeaId(ev.id);
    setScheduleDate(getTodayLocalDate());
  };

  const cancelSchedulePicker = (eventId: string) => {
    setSchedulingIdeaId((cur) => (cur === eventId ? null : cur));
    window.requestAnimationFrame(() => {
      scheduleBtnRefs.current[eventId]?.focus();
    });
  };

  const commitScheduleIdea = async (ev: EventRecord) => {
    if (!scheduleDate || schedulingBusy) return;
    setSchedulingBusy(true);
    try {
      if (await onScheduleIdea(ev, scheduleDate)) {
        setSchedulingIdeaId((cur) => (cur === ev.id ? null : cur));
      }
    } finally {
      setSchedulingBusy(false);
    }
  };

  const renderEventRow = (ev: EventRecord, isIdea: boolean) => {
    const place = ev.placeId ? subjectMap.get(ev.placeId) : undefined;
    const mapHref = place
      ? getPlaceLocations(place)
          .map((loc) => getLocationHref(loc.address))
          .find(Boolean)
      : undefined;
    const tags = resolveTags(ev.tagIds);
    const isScheduling = isIdea && schedulingIdeaId === ev.id;

    return (
      <article key={ev.id} className="compact-row">
        <div className="compact-row-main">
          <div className="compact-row-headline">
            <h3 className="compact-row-title">{ev.title}</h3>
          </div>
          <div className="compact-row-meta-line">
            {!isIdea && <span>{formatEventDateTime(ev.date, ev.startsAt)}</span>}
            {isIdea && <span>Someday</span>}
            {place && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className="inline-place-link"
                  onClick={() => onOpenSubject(place.id)}
                >
                  <MapPin size={11} />
                  {place.name}
                </button>
              </>
            )}
            {mapHref && !isIdea && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={mapHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-place-link"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={10} />
                  Maps
                </a>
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
                  onClick={() => onTagClick(tag.id)}
                >
                  #{tag.name}
                </button>
              ))}
            </div>
          )}

          {isScheduling && (
            <form
              className="flex flex-wrap items-center gap-1.5 mt-2"
              onSubmit={(e) => {
                e.preventDefault();
                void commitScheduleIdea(ev);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  cancelSchedulePicker(ev.id);
                }
              }}
            >
              <input
                type="date"
                className="input !w-auto !py-1 !px-2 text-[0.8rem]"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
                aria-label={`Choose date for ${ev.title}`}
                required
                autoFocus
              />
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={!scheduleDate || schedulingBusy}
              >
                Schedule
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Cancel scheduling"
                onClick={() => cancelSchedulePicker(ev.id)}
              >
                <X size={13} />
              </button>
            </form>
          )}
        </div>

        <div className="compact-row-actions">
          {isIdea && !isScheduling && (
            <button
              ref={(el) => {
                scheduleBtnRefs.current[ev.id] = el;
              }}
              type="button"
              className="btn btn-ghost btn-sm"
              title="Give this idea a date"
              onClick={() => openSchedulePicker(ev)}
            >
              <CalendarPlus size={12} />
              Set date
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void onCompletePlan(ev)}
          >
            <Check size={12} />
            Done
          </button>
          <div className="card-actions reveal-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => onOpenEditor({ kind: 'event', existing: ev })}
              aria-label={`Edit ${ev.title}`}
              title="Edit"
            >
              <Pencil size={13} />
            </button>
            <button
              type="button"
              className="icon-btn danger"
              onClick={() =>
                onRequestDelete({
                  title: ev.title,
                  typeLabel: isIdea ? 'Idea' : 'Scheduled plan',
                  detailMessage: 'Linked reviews stay saved.',
                  onConfirm: () => onDeleteEvent(ev.id),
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
  };

  return (
    <div key="home" className="tab-panel-enter">
      <div className="compact-page-bar">
        <div className="compact-page-title-wrap">
          <MemberAvatar profile={currentMember} size="md" />
          <h1 className="page-title">{getTimeGreeting()}, {currentMemberName}</h1>
          {tasteMatch && (
            <button
              type="button"
              className="taste-match-pill tabular-nums"
              title={`${tasteMatch.label} across ${tasteMatch.sharedCount} shared ratings`}
              onClick={() => onOpenProfiles?.()}
            >
              <Heart size={11} aria-hidden="true" />
              <NumberFlow value={tasteMatch.score} suffix="% match" />
            </button>
          )}
        </div>

        <div className="quick-create-bar">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onOpenEditor({ kind: 'event', defaultStatus: 'pending' })}
          >
            <Plus size={14} />
            New plan
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenEditor({ kind: 'outing' })}
          >
            <Camera size={13} />
            Log memory
          </button>
        </div>
      </div>

      {toolbar}

      {nextUpPlan && (
        <section className="home-up-next-card mb-5" aria-label="Up next">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="type-pill">Up next</span>
              {nextUpBadge && (
                <span className="want-to-try-badge">{nextUpBadge}</span>
              )}
              <span className="text-[0.8rem] text-ink-muted">
                {formatEventDateTime(nextUpPlan.date, nextUpPlan.startsAt)}
              </span>
            </div>
            <h2 className="m-0 font-display text-[1.12rem] font-bold text-ink">
              {nextUpPlan.title}
            </h2>
            {nextUpPlace && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.82rem] text-ink-secondary">
                <button
                  type="button"
                  className="inline-place-link"
                  onClick={() => onOpenSubject(nextUpPlace.id)}
                >
                  <MapPin size={12} />
                  {nextUpPlace.name}
                </button>
              </div>
            )}
            {nextUpPlan.notes && (
              <p className="compact-row-sub mt-1">{nextUpPlan.notes}</p>
            )}
            {nextUpTags.length > 0 && (
              <div className="card-tags mt-1.5">
                {nextUpTags.map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    className={`tag-chip ${selectedTagId === tag.id ? 'active' : ''}`}
                    onClick={() => onTagClick(tag.id)}
                  >
                    #{tag.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {nextUpMapHref && (
              <a
                href={nextUpMapHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <ExternalLink size={13} />
                Open in Maps
              </a>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void onCompletePlan(nextUpPlan)}
            >
              <Check size={13} />
              Mark done
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => onOpenEditor({ kind: 'event', existing: nextUpPlan })}
              aria-label={`Edit ${nextUpPlan.title}`}
              title="Edit"
            >
              <Pencil size={13} />
            </button>
          </div>
        </section>
      )}

      {!hasActiveFilters && throwbackMemory && (
        <section className="home-throwback-card" aria-label="Memory box throwback">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={throwbackMemory.id}
              className="flex items-center gap-3 min-w-0 flex-1"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >
              {throwbackMemory.photos?.[0]?.url ? (
                <img
                  src={throwbackMemory.photos[0].url}
                  alt=""
                  className="w-11 h-11 rounded-[10px] object-cover shrink-0 border border-border"
                />
              ) : (
                <span className="w-10 h-10 rounded-[10px] bg-brown-soft text-brown inline-flex items-center justify-center shrink-0">
                  <History size={16} aria-hidden="true" />
                </span>
              )}
              <div className="min-w-0">
                <div className="text-[0.71rem] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                  From the memory box · {formatCalendarDate(getEventCalendarDate(throwbackMemory))}
                </div>
                <button
                  type="button"
                  className="card-title-btn font-display text-[0.96rem] font-semibold text-ink truncate block max-w-full"
                  onClick={() => onOpenEvent(throwbackMemory.id)}
                >
                  {throwbackMemory.title}
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
          <div className="flex items-center gap-1.5 shrink-0">
            {doneEvents.length > 1 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                title="Show another memory"
                onClick={() => setThrowbackOffset((prev) => prev + 1)}
              >
                <Shuffle size={12} aria-hidden="true" />
                Shuffle
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onOpenEvent(throwbackMemory.id)}
            >
              Open
            </button>
          </div>
        </section>
      )}

      <div className="home-two-col">
        {/* Left Column: Quick capture + Scheduled Plans + Ideas */}
        <div className="home-col-plans">
          <form className="flex flex-col gap-2 mb-5" onSubmit={onQuickAddPlan}>
            <div className="quick-add-form !mb-0">
              <input
                type="text"
                className="quick-add-input"
                value={quickPlanTitle}
                onChange={(e) => onQuickPlanTitleChange(e.target.value)}
                placeholder="Add a plan or someday idea..."
                aria-label="Quick add plan or idea"
                disabled={addingPlan}
              />
              {quickPlanTitle.trim() && (
                <button type="submit" className="btn btn-primary btn-sm" disabled={addingPlan}>
                  {quickPlanDate ? 'Schedule' : 'Add'}
                </button>
              )}
            </div>
            {(quickPlanTitle.trim() || quickPlanDate || quickPlanPlaceId) && (
              <div className="flex flex-wrap items-center gap-1.5 px-0.5" role="group" aria-label="Quick date and place">
                {(() => {
                  const tomorrow = getOffsetLocalDate(1);
                  return (
                    <>
                      <button
                        type="button"
                        className={`tag-chip ${!quickPlanDate ? 'active' : ''}`}
                        aria-pressed={!quickPlanDate}
                        onClick={() => onQuickPlanDateChange('')}
                      >
                        Someday
                      </button>
                      <button
                        type="button"
                        className={`tag-chip ${quickPlanDate === today ? 'active' : ''}`}
                        aria-pressed={quickPlanDate === today}
                        onClick={() => onQuickPlanDateChange(today)}
                      >
                        Today
                      </button>
                      <button
                        type="button"
                        className={`tag-chip ${quickPlanDate === tomorrow ? 'active' : ''}`}
                        aria-pressed={quickPlanDate === tomorrow}
                        onClick={() => onQuickPlanDateChange(tomorrow)}
                      >
                        Tomorrow
                      </button>
                      <input
                        type="date"
                        className="input !w-auto !py-0.5 !px-2 !min-h-[26px] text-[0.76rem]"
                        value={quickPlanDate}
                        onChange={(e) => onQuickPlanDateChange(e.target.value)}
                        aria-label="Pick a custom date"
                      />
                      {savedPlaces.length > 0 && (
                        <select
                          className="select compact-select !min-h-[26px] !py-0.5 text-[0.76rem]"
                          aria-label="Link a saved place (optional)"
                          value={quickPlanPlaceId}
                          onChange={(e) => onQuickPlanPlaceIdChange(e.target.value)}
                        >
                          <option value="">No place linked</option>
                          {savedPlaces.map((place) => (
                            <option key={place.id} value={place.id}>
                              {place.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </form>

          {(pendingEvents.length === 0 || remainingScheduledPlans.length > 0 || !nextUpPlan) && (
            <section aria-label="Scheduled plans">
              <div className="section-header">
                <h2 className="section-title">
                  {nextUpPlan ? 'Coming up after' : 'Plans'}
                  <span className="section-count">{remainingScheduledPlans.length}</span>
                </h2>
              </div>

              {pendingEvents.length === 0 ? (
                <div
                  className={`empty-state ${!hasActiveFilters ? 'empty-state-celebrate' : ''}`}
                  aria-live="polite"
                >
                  <div className="empty-state-icon" aria-hidden="true">
                    <Sparkles size={18} />
                  </div>
                  <h3>{hasActiveFilters ? 'No matching plans or ideas' : 'All caught up'}</h3>
                  <p>
                    {searchQuery.trim()
                      ? `Nothing matched “${searchQuery.trim()}”.`
                      : hasActiveFilters
                        ? 'No plans or ideas match this tag.'
                        : 'Nothing on the calendar right now. Type above to add a plan or idea.'}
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
              ) : remainingScheduledPlans.length === 0 ? (
                <div className="empty-state" aria-live="polite">
                  <p>No scheduled dates yet. Type above with a date, or set a date on an idea below.</p>
                </div>
              ) : (
                <div className="compact-list">
                  {remainingScheduledPlans.map((ev) => renderEventRow(ev, false))}
                </div>
              )}
            </section>
          )}

          <section className={pendingEvents.length === 0 || remainingScheduledPlans.length > 0 || !nextUpPlan ? 'mt-7' : ''} aria-label="Ideas for someday">
            <div className="section-header">
              <h2 className="section-title">
                Ideas
                <span className="section-count">{ideaEvents.length}</span>
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onOpenDatePicker}
              >
                <Dices size={13} />
                Pick an idea
              </button>
            </div>

            {ideaEvents.length === 0 ? (
              pendingEvents.length > 0 ? (
                <div className="empty-state" aria-live="polite">
                  <p>
                    {hasActiveFilters
                      ? 'No matching ideas.'
                      : 'Save ideas for later and give them a date whenever you are ready.'}
                  </p>
                </div>
              ) : null
            ) : (
              <div className="compact-list">
                {ideaEvents.map((ev) => renderEventRow(ev, true))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Latest Reviews Preview + Pending Reviews Nudge */}
        <section className="home-col-reviews">
          <div className="section-header section-header-wrap">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="section-title">
                Latest reviews
                <span className="section-count">{filteredReviews.length}</span>
              </h2>
              {missingMyReviewCount > 0 && (
                <button
                  type="button"
                  className="nudge-pill"
                  onClick={() => onNavigateReviews(true)}
                >
                  <Star size={11} aria-hidden="true" />
                  {missingMyReviewCount} waiting for your take
                </button>
              )}
            </div>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigateReviews(false)}
            >
              All reviews
              <ArrowRight size={13} />
            </button>
          </div>

          <SideBySideReviews
            reviews={filteredReviews}
            compareFilter="all"
            maxGroups={3}
            subjectMap={subjectMap}
            eventMap={eventMap}
            resolveTags={resolveTags}
            activeTagId={selectedTagId}
            onTagClick={onTagClick}
            onOpenSubject={onOpenSubject}
            onOpenEvent={onOpenEvent}
            onOpenEditor={onOpenEditor}
            onDeleteReview={(rev) =>
              onRequestDelete({
                title: `${profiles[rev.authorId].name}'s review of ${rev.subjectName}`,
                typeLabel: 'Review',
                onConfirm: () => onDeleteReview(rev.id),
              })
            }
            hasActiveFilters={hasActiveFilters}
            onClearFilters={onClearFilters}
          />
        </section>
      </div>
    </div>
  );
};
