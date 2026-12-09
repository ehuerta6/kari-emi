import React from 'react';
import { Check, ExternalLink, MapPin, Pencil, Plus, Star, Trash2, UtensilsCrossed } from 'lucide-react';
import { useStore } from '../../data/store';
import { getLocationHref } from '../../utils/links';
import { getPlaceLocations } from '../../utils/subjects';
import {
  DetailEventsSection,
  DetailHeaderBanner,
  DetailPreferencesSection,
  DetailReviewsSection,
  useSubjectDetailData,
  type EntityDetailViewProps,
} from './DetailShared';

export const PlaceDetailView: React.FC<EntityDetailViewProps> = ({
  subject,
  onBack,
  onOpenSubject,
  onOpenEvent,
  onOpenEditor,
  onRequestDelete,
}) => {
  const { getSubjectTypeLabel, deleteSubject, updateSubject } = useStore();
  const {
    data,
    subjectMap,
    eventMap,
    resolveTags,
    linkedReviews,
    linkedEvents,
    linkedPreferences,
  } = useSubjectDetailData(subject);

  const isWantToTry = subject.tryStatus === 'want_to_try';
  const placeLocations = getPlaceLocations(subject);
  const menuItems = data.subjects
    .filter((s) => s.parentPlaceId === subject.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <div>
      <DetailHeaderBanner
        subject={subject}
        backLabel="Back to Places"
        onBack={onBack}
        onEdit={() => onOpenEditor({ kind: 'subject', existing: subject })}
        onDelete={() =>
          onRequestDelete({
            title: subject.name,
            typeLabel: getSubjectTypeLabel(subject.kind),
            detailMessage:
              'Existing reviews will keep this place name as visible text, and only the reusable link will be removed.',
            onConfirm: async () => {
              const deleted = await deleteSubject(subject.id);
              if (deleted) onBack();
              return deleted;
            },
          })
        }
        badges={isWantToTry ? <span className="want-to-try-badge">Want to try</span> : undefined}
        metaPills={
          placeLocations.length > 0 ? (
            <div className="link-pills-row" style={{ marginTop: 10 }}>
              {placeLocations.map((loc) => {
                const href = getLocationHref(loc.address);
                const displayAddr = /^https?:\/\//i.test(loc.address)
                  ? 'Open in Maps'
                  : loc.address;
                const pillText = loc.label ? `${loc.label} · ${displayAddr}` : displayAddr;
                return href ? (
                  <a
                    key={loc.id}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="entity-link-pill clickable"
                    style={{ textDecoration: 'none' }}
                  >
                    <MapPin size={12} />
                    {pillText}
                    <ExternalLink size={11} />
                  </a>
                ) : null;
              })}
            </div>
          ) : undefined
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
              {isWantToTry ? 'Mark visited' : linkedReviews.length > 0 ? 'Add review' : 'Rate'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onOpenEditor({ kind: 'outing', defaultSubjectId: subject.id })}
            >
              <Plus size={13} />
              Log visit
            </button>
            {!isWantToTry && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void updateSubject(subject.id, { tryStatus: 'want_to_try' })}
              >
                Want to try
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

      {menuItems.length > 0 && (
        <section className="detail-section">
          <div className="detail-section-header">
            <h2 className="detail-section-title">
              Menu items
              <span className="section-count">{menuItems.length}</span>
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                onOpenEditor({
                  kind: 'subject',
                  defaultKind: 'menu_item',
                  lockKind: true,
                  defaultParentPlaceId: subject.id,
                })
              }
            >
              <UtensilsCrossed size={13} />
              Add menu item
            </button>
          </div>
          <div className="compact-list">
            {menuItems.map((item) => (
              <article key={item.id} className="compact-row">
                <div className="compact-row-main">
                  <div className="compact-row-headline">
                    <h3 className="compact-row-title">
                      <button
                        type="button"
                        className="card-title-btn"
                        onClick={() => onOpenSubject(item.id)}
                      >
                        {item.name}
                      </button>
                    </h3>
                  </div>
                  {item.notes && <p className="compact-row-sub">{item.notes}</p>}
                </div>
                <div className="compact-row-actions reveal-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => onOpenEditor({ kind: 'subject', existing: item })}
                    aria-label={`Edit ${item.name}`}
                    title="Edit"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() =>
                      onRequestDelete({
                        title: item.name,
                        typeLabel: 'Menu item',
                        onConfirm: () => deleteSubject(item.id),
                      })
                    }
                    aria-label={`Delete ${item.name}`}
                    title="Delete"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <DetailPreferencesSection
        subject={subject}
        onOpenEditor={onOpenEditor}
        onRequestDelete={onRequestDelete}
      />

      <DetailEventsSection
        title="Memories & plans here"
        subject={subject}
        linkedEvents={linkedEvents}
        onOpenEvent={onOpenEvent}
        onOpenEditor={onOpenEditor}
        onRequestDelete={onRequestDelete}
        headerAction={
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() =>
              onOpenEditor({
                kind: 'event',
                defaultStatus: 'pending',
                defaultPlaceId: subject.id,
              })
            }
          >
            <Plus size={13} />
            Plan here
          </button>
        }
      />

      {(menuItems.length === 0 || linkedPreferences.length === 0 || linkedEvents.length === 0) && (
        <div className="flex flex-wrap items-center gap-2 mt-6 pt-4 border-t border-border/60">
          {menuItems.length === 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                onOpenEditor({
                  kind: 'subject',
                  defaultKind: 'menu_item',
                  lockKind: true,
                  defaultParentPlaceId: subject.id,
                })
              }
            >
              <UtensilsCrossed size={13} />
              Add menu item
            </button>
          )}
          {linkedPreferences.length === 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onOpenEditor({ kind: 'preference', defaultSubjectId: subject.id })}
            >
              <Plus size={13} />
              Add preference
            </button>
          )}
          {linkedEvents.length === 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                onOpenEditor({
                  kind: 'event',
                  defaultStatus: 'pending',
                  defaultPlaceId: subject.id,
                })
              }
            >
              <Plus size={13} />
              Plan here
            </button>
          )}
        </div>
      )}
    </div>
  );
};
