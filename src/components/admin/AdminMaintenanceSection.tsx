import React, { useState } from 'react';
import { CheckCircle2, Download, GitMerge, ShieldCheck } from 'lucide-react';
import { MAX_SUBJECT_PHOTOS } from '../../utils/duplicateMerge';

export interface DuplicateSubjectItemView {
  id: string;
  name: string;
  reviewCount: number;
  eventCount: number;
  photoCount: number;
  locationSummary?: string;
}

export interface DuplicateGroupView {
  key: string;
  kindLabel: string;
  subjects: DuplicateSubjectItemView[];
  recommendedKeepId: string;
}

interface AdminMaintenanceSectionProps {
  duplicateGroups: DuplicateGroupView[];
  totalCounts: {
    events: number;
    subjects: number;
    reviews: number;
    preferences: number;
    wishlist: number;
    tags: number;
  };
  onOpenSubject: (subjectId: string) => void;
  onMergeSubjects: (keepId: string, dropId: string) => Promise<boolean>;
  onExportBackup: () => void;
  onToast: (message: string) => void;
}

export const AdminMaintenanceSection: React.FC<AdminMaintenanceSectionProps> = ({
  duplicateGroups,
  totalCounts,
  onOpenSubject,
  onMergeSubjects,
  onExportBackup,
  onToast,
}) => {
  const [mergingKey, setMergingKey] = useState<string | null>(null);

  const handleMergePair = async (
    groupKey: string,
    keep: DuplicateSubjectItemView,
    drop: DuplicateSubjectItemView
  ) => {
    if (mergingKey) return;
    if (keep.photoCount + drop.photoCount > MAX_SUBJECT_PHOTOS) {
      onToast(`These items have more than ${MAX_SUBJECT_PHOTOS} photos between them. Remove a photo before merging.`);
      return;
    }
    setMergingKey(`${groupKey}:${drop.id}`);
    try {
      const ok = await onMergeSubjects(keep.id, drop.id);
      if (ok) {
        onToast(`Merged duplicate into “${keep.name}”`);
      } else {
        onToast('Could not merge those items. Check your connection and try again.');
      }
    } finally {
      setMergingKey(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4">
      {/* Duplicate catalog detector & 1-click merge */}
      <section className="rounded-[18px] border border-border bg-surface p-5 shadow-soft">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3.5">
          <div>
            <h2 className="m-0 font-display text-[1.1rem] font-bold text-ink flex items-center gap-2">
              <GitMerge size={16} className="text-blue" aria-hidden="true" />
              Duplicate catalog items
            </h2>
            <p className="m-0 mt-1 text-[0.82rem] text-ink-secondary">
              Finds places, movies, or dishes saved twice with the same name so you can merge their
              reviews, memories, tags, locations, and photos into one record. Menu items at different
              places stay separate; subjects with more than three combined photos need a photo removed first.
            </p>
          </div>
          <span className="section-count">
            {duplicateGroups.length === 0
              ? 'Clean'
              : `${duplicateGroups.length} ${duplicateGroups.length === 1 ? 'group' : 'groups'}`}
          </span>
        </div>

        {duplicateGroups.length === 0 ? (
          <div className="rounded-[14px] border border-border bg-surface-tint/60 px-4 py-3.5 flex items-center gap-2.5 text-[0.86rem] text-ink-secondary">
            <CheckCircle2 size={17} className="text-emerald-600 shrink-0" aria-hidden="true" />
            <span>No duplicate catalog items found — your places, movies, and menu items are clean.</span>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {duplicateGroups.map((group) => {
              const keepItem =
                group.subjects.find((s) => s.id === group.recommendedKeepId) ?? group.subjects[0];
              const dropItems = group.subjects.filter((s) => s.id !== keepItem.id);

              return (
                <div
                  key={group.key}
                  className="rounded-[14px] border border-border bg-surface-tint/50 p-3.5 flex flex-col gap-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="type-pill">{group.kindLabel}</span>
                      <button
                        type="button"
                        className="card-title-btn font-semibold text-[0.94rem] text-ink truncate"
                        onClick={() => onOpenSubject(keepItem.id)}
                      >
                        {keepItem.name}
                      </button>
                      <span className="text-[0.76rem] text-ink-muted">
                        ({group.subjects.length} copies)
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {group.subjects.map((item) => {
                      const isKeep = item.id === keepItem.id;
                      const busy = mergingKey === `${group.key}:${item.id}`;
                      return (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-border/80 bg-surface px-3 py-2"
                        >
                          <div className="min-w-0 flex items-center flex-wrap gap-2 text-[0.82rem]">
                            <button
                              type="button"
                              className="card-title-btn font-semibold text-ink"
                              onClick={() => onOpenSubject(item.id)}
                            >
                              {item.name}
                            </button>
                            {isKeep && (
                              <span className="sbs-consensus-pill warm">Keep</span>
                            )}
                            <span className="text-ink-muted">
                              {item.reviewCount} {item.reviewCount === 1 ? 'review' : 'reviews'} ·{' '}
                              {item.eventCount} {item.eventCount === 1 ? 'memory' : 'memories'}
                              {item.locationSummary ? ` · ${item.locationSummary}` : ''}
                            </span>
                          </div>

                          {!isKeep && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={Boolean(mergingKey)}
                              onClick={() => void handleMergePair(group.key, keepItem, item)}
                            >
                              <GitMerge size={12} aria-hidden="true" />
                              {busy ? 'Merging...' : `Merge into “${keepItem.name}”`}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {dropItems.length > 1 && (
                    <p className="m-0 text-[0.74rem] text-ink-muted">
                      Merge each extra copy into the recommended primary record above.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Data Backup Export */}
      <section className="rounded-[18px] border border-border bg-surface p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="m-0 font-display text-[1.1rem] font-bold text-ink flex items-center gap-2">
              <ShieldCheck size={16} className="text-blue" aria-hidden="true" />
              Export JSON backup
            </h2>
            <p className="m-0 mt-1 text-[0.82rem] text-ink-secondary">
              Download a full portable snapshot of your shared space ({totalCounts.events} events,{' '}
              {totalCounts.subjects} catalog items, {totalCounts.reviews} reviews,{' '}
              {totalCounts.preferences} preferences, {totalCounts.wishlist} wishlist items, and{' '}
              {totalCounts.tags} tags).
            </p>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm shrink-0"
            onClick={onExportBackup}
          >
            <Download size={14} aria-hidden="true" />
            Export JSON backup
          </button>
        </div>
      </section>
    </div>
  );
};
