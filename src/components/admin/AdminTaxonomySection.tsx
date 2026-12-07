import React, { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../../data/store';
import type { ReviewBucket, TaxonomyRecord } from '../../types/domain';

const REVIEW_BUCKET_OPTIONS: Array<{ value: ReviewBucket; label: string }> = [
  { value: 'food', label: 'Food & Drinks' },
  { value: 'movies', label: 'Movies & Shows' },
  { value: 'places', label: 'Places' },
  { value: 'other', label: 'Other' },
];

interface DeletePrompt {
  title: string;
  typeLabel: string;
  detailMessage?: string;
  onConfirm: () => Promise<boolean>;
}

interface AdminTaxonomySectionProps {
  query: string;
  onRequestDelete: (prompt: DeletePrompt) => void;
  onToast: (message: string) => void;
}

export const AdminTaxonomySection: React.FC<AdminTaxonomySectionProps> = ({
  query,
  onRequestDelete,
  onToast,
}) => {
  const {
    data,
    profiles,
    subjectTypes,
    preferenceCategories,
    createTaxonomy,
    updateTaxonomy,
    deleteTaxonomy,
  } = useStore();

  const [newSubjectTypeLabel, setNewSubjectTypeLabel] = useState('');
  const [newSubjectTypeBucket, setNewSubjectTypeBucket] = useState<ReviewBucket>('other');
  const [newPrefCatLabel, setNewPrefCatLabel] = useState('');
  const [editingTaxId, setEditingTaxId] = useState<string | null>(null);
  const [editingTaxLabel, setEditingTaxLabel] = useState('');
  const [editingTaxBucket, setEditingTaxBucket] = useState<ReviewBucket>('other');
  const [taxBusy, setTaxBusy] = useState(false);
  const [subjectTypeError, setSubjectTypeError] = useState<string | null>(null);
  const [preferenceCategoryError, setPreferenceCategoryError] = useState<string | null>(null);

  const q = query.trim().toLowerCase();

  const handleCreateSubjectType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectTypeLabel.trim() || taxBusy) return;
    setTaxBusy(true);
    setSubjectTypeError(null);
    try {
      const created = await createTaxonomy('subject_kind', newSubjectTypeLabel, newSubjectTypeBucket);
      if (created) {
        setNewSubjectTypeLabel('');
        setNewSubjectTypeBucket('other');
        onToast(`Added type “${created.label}”`);
      } else {
        setSubjectTypeError('Could not save that type. Check your connection or database setup.');
      }
    } finally {
      setTaxBusy(false);
    }
  };

  const handleCreatePrefCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrefCatLabel.trim() || taxBusy) return;
    setTaxBusy(true);
    setPreferenceCategoryError(null);
    try {
      const created = await createTaxonomy('preference_category', newPrefCatLabel);
      if (created) {
        setNewPrefCatLabel('');
        onToast(`Added category “${created.label}”`);
      } else {
        setPreferenceCategoryError('Could not save that category. Check your connection or database setup.');
      }
    } finally {
      setTaxBusy(false);
    }
  };

  const handleSaveTaxonomy = async (tax: TaxonomyRecord) => {
    const clean = editingTaxLabel.trim();
    if (!clean || taxBusy) return;
    setTaxBusy(true);
    try {
      const ok = await updateTaxonomy(tax.id, {
        label: clean,
        reviewBucket: tax.groupKey === 'subject_kind' ? editingTaxBucket : undefined,
      });
      if (ok) {
        setEditingTaxId(null);
        onToast(`Updated “${clean}” everywhere`);
      }
    } finally {
      setTaxBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Group A: Item & Review Types */}
      <div className="space-y-3">
        <div className="bg-surface border border-border rounded-[16px] p-4 shadow-soft flex flex-col gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-[0.98rem] font-semibold m-0 text-ink">
              Item &amp; Review Types
            </h2>
            <p className="m-0 mt-0.5 text-[0.8rem] text-ink-secondary">
              Customize the types available when saving items or writing reviews (e.g. Board Game, Anime, Dessert). Renaming updates every card live.
            </p>
          </div>
          <form className="flex flex-wrap items-center gap-2" onSubmit={handleCreateSubjectType}>
            <input
              type="text"
              className="input !py-1.5 !px-3 !w-44 !rounded-full text-[0.84rem]"
              value={newSubjectTypeLabel}
              onChange={(e) => {
                setNewSubjectTypeLabel(e.target.value);
                setSubjectTypeError(null);
              }}
              placeholder="New type (e.g. Anime)..."
              aria-label="New item type name"
            />
            <select
              className="select compact-select"
              value={newSubjectTypeBucket}
              onChange={(e) => setNewSubjectTypeBucket(e.target.value as ReviewBucket)}
              aria-label="Reviews tab filter bucket"
            >
              {REVIEW_BUCKET_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Reviews: {opt.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={taxBusy || !newSubjectTypeLabel.trim()}
            >
              <Plus size={13} />
              Add type
            </button>
          </form>
          {subjectTypeError && <div className="form-error" role="alert">{subjectTypeError}</div>}
        </div>

        <div className="compact-list">
          {subjectTypes
            .filter((t) => !q || t.label.toLowerCase().includes(q) || t.slug.includes(q))
            .map((tax) => {
              const usageCount = data.subjects.filter((s) => s.kind === tax.slug).length;
              const bucketLabel =
                REVIEW_BUCKET_OPTIONS.find((o) => o.value === (tax.reviewBucket ?? 'other'))?.label ??
                'Other';
              return (
                <div key={tax.id} className="compact-row items-center">
                  {editingTaxId === tax.id ? (
                    <form
                      className="flex flex-wrap items-center gap-2 flex-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSaveTaxonomy(tax);
                      }}
                    >
                      <input
                        className="input !py-1 !px-2.5 !w-48 text-[0.86rem]"
                        value={editingTaxLabel}
                        onChange={(e) => setEditingTaxLabel(e.target.value)}
                        aria-label={`Rename ${tax.label}`}
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setEditingTaxId(null);
                        }}
                      />
                      <select
                        className="select compact-select"
                        value={editingTaxBucket}
                        onChange={(e) => setEditingTaxBucket(e.target.value as ReviewBucket)}
                        aria-label="Reviews bucket"
                      >
                        {REVIEW_BUCKET_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            Reviews: {opt.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={taxBusy || !editingTaxLabel.trim()}
                      >
                        <Check size={13} />
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setEditingTaxId(null)}
                      >
                        <X size={13} />
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="compact-row-main">
                        <div className="compact-row-headline">
                          <span className="font-display font-semibold text-[0.95rem] text-ink">
                            {tax.label}
                          </span>
                          <span className="section-count">
                            {usageCount} {usageCount === 1 ? 'item' : 'items'}
                          </span>
                          {tax.isSystem && <span className="type-pill">Built-in</span>}
                        </div>
                        <div className="compact-row-meta-line">
                          <span>Reviews filter: {bucketLabel}</span>
                        </div>
                      </div>
                      <div className="compact-row-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setEditingTaxId(tax.id);
                            setEditingTaxLabel(tax.label);
                            setEditingTaxBucket(tax.reviewBucket ?? 'other');
                          }}
                        >
                          <Pencil size={12} />
                          Edit
                        </button>
                        {!tax.isSystem ? (
                          <button
                            type="button"
                            className="icon-btn danger"
                            aria-label={`Delete ${tax.label}`}
                            title="Delete type"
                            onClick={() =>
                              onRequestDelete({
                                title: tax.label,
                                typeLabel: 'Item type',
                                detailMessage:
                                  usageCount > 0
                                    ? `${usageCount} ${usageCount === 1 ? 'item' : 'items'} using “${tax.label}” will safely move to “Other” — no cards will be deleted.`
                                    : 'No items currently use this type.',
                                onConfirm: () => deleteTaxonomy(tax.id),
                              })
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        ) : (
                          <span className="w-7 h-7 inline-block shrink-0" aria-hidden="true" />
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
        </div>
      </div>

      {/* Group B: Preference Categories */}
      <div className="space-y-3">
        <div className="bg-surface border border-border rounded-[16px] p-4 shadow-soft flex flex-col gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-[0.98rem] font-semibold m-0 text-ink">
              Preference Categories
            </h2>
            <p className="m-0 mt-0.5 text-[0.8rem] text-ink-secondary">
              Edit or add categories for {profiles.kari.name} &amp; {profiles.emi.name}&apos;s preferences (e.g. Music, Skincare, Travel).
            </p>
          </div>
          <form className="flex flex-wrap items-center gap-2" onSubmit={handleCreatePrefCategory}>
            <input
              type="text"
              className="input !py-1.5 !px-3 !w-48 !rounded-full text-[0.84rem]"
              value={newPrefCatLabel}
              onChange={(e) => {
                setNewPrefCatLabel(e.target.value);
                setPreferenceCategoryError(null);
              }}
              placeholder="New category..."
              aria-label="New preference category name"
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={taxBusy || !newPrefCatLabel.trim()}
            >
              <Plus size={13} />
              Add category
            </button>
          </form>
          {preferenceCategoryError && (
            <div className="form-error" role="alert">
              {preferenceCategoryError}
            </div>
          )}
        </div>

        <div className="compact-list">
          {preferenceCategories
            .filter((c) => !q || c.label.toLowerCase().includes(q) || c.slug.includes(q))
            .map((cat) => {
              const usageCount = data.preferences.filter(
                (p) => (p.category ?? 'other') === cat.slug
              ).length;
              return (
                <div key={cat.id} className="compact-row items-center">
                  {editingTaxId === cat.id ? (
                    <form
                      className="flex flex-wrap items-center gap-2 flex-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSaveTaxonomy(cat);
                      }}
                    >
                      <input
                        className="input !py-1 !px-2.5 !w-56 text-[0.86rem]"
                        value={editingTaxLabel}
                        onChange={(e) => setEditingTaxLabel(e.target.value)}
                        aria-label={`Rename ${cat.label}`}
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setEditingTaxId(null);
                        }}
                      />
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={taxBusy || !editingTaxLabel.trim()}
                      >
                        <Check size={13} />
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setEditingTaxId(null)}
                      >
                        <X size={13} />
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="compact-row-main">
                        <div className="compact-row-headline">
                          <span className="font-display font-semibold text-[0.95rem] text-ink">
                            {cat.label}
                          </span>
                          <span className="section-count">
                            {usageCount} {usageCount === 1 ? 'pref' : 'prefs'}
                          </span>
                          {cat.isSystem && <span className="type-pill">Built-in</span>}
                        </div>
                      </div>
                      <div className="compact-row-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setEditingTaxId(cat.id);
                            setEditingTaxLabel(cat.label);
                          }}
                        >
                          <Pencil size={12} />
                          Rename
                        </button>
                        {!cat.isSystem ? (
                          <button
                            type="button"
                            className="icon-btn danger"
                            aria-label={`Delete ${cat.label}`}
                            title="Delete category"
                            onClick={() =>
                              onRequestDelete({
                                title: cat.label,
                                typeLabel: 'Preference category',
                                detailMessage:
                                  usageCount > 0
                                    ? `${usageCount} ${usageCount === 1 ? 'preference' : 'preferences'} in “${cat.label}” will safely move to “Other”.`
                                    : 'No preferences currently use this category.',
                                onConfirm: () => deleteTaxonomy(cat.id),
                              })
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        ) : (
                          <span className="w-7 h-7 inline-block shrink-0" aria-hidden="true" />
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
};
