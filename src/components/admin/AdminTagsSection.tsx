import React, { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../../data/store';

export interface TagUsageStats {
  total: number;
  events: number;
  subjects: number;
  reviews: number;
  prefs: number;
  wish: number;
}

interface DeletePrompt {
  title: string;
  typeLabel: string;
  detailMessage?: string;
  onConfirm: () => Promise<boolean>;
}

interface AdminTagsSectionProps {
  query: string;
  tagUsage: Map<string, TagUsageStats>;
  onRequestDelete: (prompt: DeletePrompt) => void;
  onToast: (message: string) => void;
}

export const AdminTagsSection: React.FC<AdminTagsSectionProps> = ({
  query,
  tagUsage,
  onRequestDelete,
  onToast,
}) => {
  const { data, createTag, renameTag, deleteTag } = useStore();

  const [newTagName, setNewTagName] = useState('');
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editingTagValue, setEditingTagValue] = useState('');
  const [tagBusy, setTagBusy] = useState(false);

  const q = query.trim().toLowerCase();

  const filteredTags = useMemo(
    () =>
      data.tags
        .filter((t) => !q || t.name.toLowerCase().includes(q))
        .sort((a, b) => {
          const ca = tagUsage.get(a.id)?.total ?? 0;
          const cb = tagUsage.get(b.id)?.total ?? 0;
          if (cb !== ca) return cb - ca;
          return a.name.localeCompare(b.name);
        }),
    [data.tags, q, tagUsage]
  );

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim() || tagBusy) return;
    setTagBusy(true);
    try {
      const created = await createTag(newTagName);
      if (created) {
        setNewTagName('');
        onToast(`Created tag #${created.name}`);
      }
    } finally {
      setTagBusy(false);
    }
  };

  const handleRenameTag = async (tagId: string, oldName: string) => {
    const clean = editingTagValue.trim().toLowerCase().replace(/^#+/, '');
    if (!clean || tagBusy) return;
    if (clean === oldName.toLowerCase()) {
      setEditingTagId(null);
      return;
    }
    const count = tagUsage.get(tagId)?.total ?? 0;
    const cardLabel = count === 1 ? '1 card' : `${count} cards`;
    setTagBusy(true);
    try {
      const res = await renameTag(tagId, clean);
      if (res.ok) {
        setEditingTagId(null);
        if (res.mergedInto) {
          onToast(`Merged #${oldName} into #${res.mergedInto} across ${cardLabel}`);
        } else {
          onToast(`Renamed #${oldName} → #${clean} across ${cardLabel}`);
        }
      }
    } finally {
      setTagBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="bg-surface border border-border rounded-[16px] p-4 shadow-soft flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-[0.98rem] font-semibold m-0 text-ink">
            Cascading tag editor
          </h2>
          <p className="m-0 mt-0.5 text-[0.8rem] text-ink-secondary">
            Rename any tag (e.g. <code>#snacks</code> → <code>#snack</code>) to update every
            tagged card automatically. Renaming to an existing tag merges them cleanly.
          </p>
        </div>
        <form className="flex items-center gap-2 shrink-0" onSubmit={handleCreateTag}>
          <input
            type="text"
            className="input !py-1.5 !px-3 !w-48 !rounded-full text-[0.84rem]"
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
            placeholder="New tag name..."
            aria-label="New tag name"
          />
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={tagBusy || !newTagName.trim()}
          >
            <Plus size={13} />
            Create
          </button>
        </form>
      </div>

      {filteredTags.length === 0 ? (
        <div className="empty-state">
          <h3>No tags found</h3>
          <p>Create a shared tag above to start organizing plans, reviews, and wishlist items.</p>
        </div>
      ) : (
        <div className="compact-list">
          {filteredTags.map((tag) => {
            const stats = tagUsage.get(tag.id) ?? {
              total: 0,
              events: 0,
              subjects: 0,
              reviews: 0,
              prefs: 0,
              wish: 0,
            };
            const parts: string[] = [];
            if (stats.events) parts.push(`${stats.events} ${stats.events === 1 ? 'event' : 'events'}`);
            if (stats.subjects) parts.push(`${stats.subjects} ${stats.subjects === 1 ? 'place/item' : 'places/items'}`);
            if (stats.reviews) parts.push(`${stats.reviews} ${stats.reviews === 1 ? 'review' : 'reviews'}`);
            if (stats.prefs) parts.push(`${stats.prefs} ${stats.prefs === 1 ? 'pref' : 'prefs'}`);
            if (stats.wish) parts.push(`${stats.wish} wishlist`);

            return (
              <div key={tag.id} className="compact-row items-center">
                {editingTagId === tag.id ? (
                  <form
                    className="flex flex-wrap items-center gap-2 flex-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleRenameTag(tag.id, tag.name);
                    }}
                  >
                    <input
                      className="input !py-1 !px-2.5 !w-56 text-[0.86rem]"
                      value={editingTagValue}
                      onChange={(e) => setEditingTagValue(e.target.value)}
                      aria-label={`Rename #${tag.name}`}
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setEditingTagId(null);
                      }}
                    />
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={tagBusy || !editingTagValue.trim()}
                    >
                      <Check size={13} />
                      Save &amp; cascade
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setEditingTagId(null)}
                    >
                      <X size={13} />
                      Cancel
                    </button>
                  </form>
                ) : (
                  <>
                    <div className="compact-row-main">
                      <div className="compact-row-headline">
                        <span className="font-display font-semibold text-[0.96rem] text-ink">
                          #{tag.name}
                        </span>
                        <span className="section-count">
                          {stats.total} {stats.total === 1 ? 'card' : 'cards'}
                        </span>
                      </div>
                      <div className="compact-row-meta-line">
                        {parts.length > 0 ? parts.join(' · ') : 'Not used on any card yet'}
                      </div>
                    </div>

                    <div className="compact-row-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setEditingTagId(tag.id);
                          setEditingTagValue(tag.name);
                        }}
                      >
                        <Pencil size={12} />
                        Rename
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        aria-label={`Delete #${tag.name}`}
                        title="Delete tag"
                        onClick={() =>
                          onRequestDelete({
                            title: `#${tag.name}`,
                            typeLabel: 'Shared tag',
                            detailMessage:
                              stats.total > 0
                                ? `Removing #${tag.name} unlinks it from ${stats.total} ${stats.total === 1 ? 'card' : 'cards'} without deleting the cards themselves.`
                                : 'This tag is not currently used on any cards.',
                            onConfirm: () => deleteTag(tag.id),
                          })
                        }
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
