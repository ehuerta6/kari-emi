import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useStore } from '../data/store';
import type { MemberId, TagRecord } from '../types/domain';
import { MemberAvatar } from './MemberAvatar';

interface ContentCardProps {
  typeLabel?: string;
  dateLabel?: string;
  title: string;
  onTitleClick?: () => void;
  tags: TagRecord[];
  activeTagId?: string | null;
  onTagClick?: (tagId: string) => void;
  createdBy: MemberId;
  updatedBy: MemberId;
  onEdit: () => void;
  onDelete: () => void;
  primaryAction?: React.ReactNode;
  children?: React.ReactNode;
}

export const ContentCard: React.FC<ContentCardProps> = ({
  typeLabel,
  dateLabel,
  title,
  onTitleClick,
  tags,
  activeTagId,
  onTagClick,
  createdBy,
  updatedBy,
  onEdit,
  onDelete,
  primaryAction,
  children,
}) => {
  const { profiles } = useStore();
  const creatorName = profiles[createdBy].name;
  const editorName = profiles[updatedBy].name;
  const auditText =
    createdBy === updatedBy
      ? `By ${creatorName}`
      : `Added by ${creatorName} · Edited by ${editorName}`;

  const hasTopMeta = Boolean(typeLabel || dateLabel);

  return (
    <article className="content-card">
      {hasTopMeta ? (
        <>
          <div className="card-top">
            <div className="card-meta-left">
              {typeLabel && <span className="type-pill">{typeLabel}</span>}
              {dateLabel && <span className="card-date">{dateLabel}</span>}
            </div>

            <div className="card-actions reveal-actions">
              {primaryAction}
              <button
                type="button"
                className="icon-btn"
                onClick={onEdit}
                aria-label={`Edit ${title}`}
                title="Edit"
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                className="icon-btn danger"
                onClick={onDelete}
                aria-label={`Delete ${title}`}
                title="Delete"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          <h3 className="card-title">
            {onTitleClick ? (
              <button type="button" className="card-title-btn" onClick={onTitleClick}>
                {title}
              </button>
            ) : (
              title
            )}
          </h3>
        </>
      ) : (
        <div className="card-top items-start">
          <h3 className="card-title min-w-0 flex-1">
            {onTitleClick ? (
              <button type="button" className="card-title-btn" onClick={onTitleClick}>
                {title}
              </button>
            ) : (
              title
            )}
          </h3>

          <div className="card-actions reveal-actions">
            {primaryAction}
            <button
              type="button"
              className="icon-btn"
              onClick={onEdit}
              aria-label={`Edit ${title}`}
              title="Edit"
            >
              <Pencil size={14} />
            </button>
            <button
              type="button"
              className="icon-btn danger"
              onClick={onDelete}
              aria-label={`Delete ${title}`}
              title="Delete"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      )}

      {children && <div className="card-body">{children}</div>}

      <div className="card-footer">
        <div className="card-tags">
          {tags.map((tag) => (
            <button
              key={tag.id}
              type="button"
              className={`tag-chip ${activeTagId === tag.id ? 'active' : ''}`}
              onClick={() => onTagClick?.(tag.id)}
            >
              #{tag.name}
            </button>
          ))}
        </div>
        <span className="card-audit inline-flex items-center gap-1.5">
          <MemberAvatar profile={profiles[createdBy]} size="xs" />
          <span>{auditText}</span>
        </span>
      </div>
    </article>
  );
};
