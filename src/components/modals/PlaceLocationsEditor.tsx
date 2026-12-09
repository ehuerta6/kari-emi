import React from 'react';
import { MapPin, Plus, Trash2 } from 'lucide-react';

export interface LocationDraft {
  id: string;
  label: string;
  address: string;
}

interface PlaceLocationsEditorProps {
  drafts: LocationDraft[];
  onAdd: () => void;
  onUpdate: (id: string, field: 'label' | 'address', value: string) => void;
  onRemove: (id: string) => void;
}

export const PlaceLocationsEditor: React.FC<PlaceLocationsEditorProps> = ({
  drafts,
  onAdd,
  onUpdate,
  onRemove,
}) => (
  <div className="field">
    <div className="flex items-center justify-between gap-2">
      <label>Locations / branches (optional)</label>
      <button
        type="button"
        className="btn btn-ghost btn-sm !min-h-0 !py-0.5 text-[0.76rem]"
        onClick={onAdd}
      >
        <Plus size={12} />
        Add location
      </button>
    </div>
    <div className="flex flex-col gap-2">
      {drafts.map((row, idx) => (
        <div key={row.id} className="flex items-center gap-2 max-[520px]:flex-wrap">
          <input
            type="text"
            className="input flex-[0.75] min-w-[115px]"
            value={row.label}
            onChange={(e) => onUpdate(row.id, 'label', e.target.value)}
            placeholder={idx === 0 ? 'Label (e.g. Downtown)' : 'Branch label'}
            aria-label={`Location ${idx + 1} label`}
          />
          <div className="relative flex-[1.45] min-w-[180px] flex items-center">
            <MapPin
              size={13}
              className="pointer-events-none absolute left-2.5 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              className="input w-full !pl-7"
              value={row.address}
              onChange={(e) => onUpdate(row.id, 'address', e.target.value)}
              placeholder="Street address or Google Maps link"
              aria-label={`Location ${idx + 1} address`}
            />
          </div>
          {(drafts.length > 1 || row.label || row.address) && (
            <button
              type="button"
              className="icon-btn danger shrink-0"
              onClick={() => onRemove(row.id)}
              aria-label={`Remove location ${idx + 1}`}
              title="Remove location"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      ))}
    </div>
  </div>
);
