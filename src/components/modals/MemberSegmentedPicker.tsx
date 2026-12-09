import React from 'react';
import { useStore } from '../../data/store';
import type { MemberId } from '../../types/domain';
import { MemberAvatar } from '../MemberAvatar';

interface MemberSegmentedPickerProps {
  value: MemberId;
  onChange: (next: MemberId) => void;
  ariaLabel: string;
  compact?: boolean;
}

const MEMBERS: readonly MemberId[] = ['kari', 'emi'];

export const MemberSegmentedPicker: React.FC<MemberSegmentedPickerProps> = ({
  value,
  onChange,
  ariaLabel,
  compact = false,
}) => {
  const { profiles } = useStore();

  return (
    <div
      className={`segmented w-fit ${compact ? 'segmented-compact' : ''}`}
      role="group"
      aria-label={ariaLabel}
    >
      {MEMBERS.map((memberId) => (
        <button
          key={memberId}
          type="button"
          className={`segmented-btn is-member-${memberId} ${value === memberId ? 'active' : ''}`}
          aria-pressed={value === memberId}
          onClick={() => onChange(memberId)}
        >
          <span className="inline-flex items-center gap-1.5">
            <MemberAvatar profile={profiles[memberId]} size="xs" />
            <span>{profiles[memberId].name}</span>
          </span>
        </button>
      ))}
    </div>
  );
};
