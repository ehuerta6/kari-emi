import React from 'react';
import type { MemberProfile } from '../types/domain';
import { getProfileStyleVars, resolveProfileAccentHex } from '../utils/profileTheme';

export type MemberAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface MemberAvatarProps {
  profile: MemberProfile;
  size?: MemberAvatarSize;
  ring?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<MemberAvatarSize, string> = {
  xs: 'member-avatar-xs',
  sm: 'member-avatar-sm',
  md: 'member-avatar-md',
  lg: 'member-avatar-lg',
  xl: 'member-avatar-xl',
};

export const MemberAvatar: React.FC<MemberAvatarProps> = ({
  profile,
  size = 'sm',
  ring = false,
  className = '',
}) => {
  const accentHex = resolveProfileAccentHex(profile);
  const initial = profile.name.trim()[0]?.toUpperCase() ?? '?';

  return (
    <span
      className={`member-avatar ${SIZE_CLASSES[size]} ${ring ? 'has-ring' : ''} ${className}`.trim()}
      style={getProfileStyleVars(accentHex)}
      aria-hidden="true"
    >
      {profile.avatarUrl ? (
        <img src={profile.avatarUrl} alt="" />
      ) : (
        <span>{initial}</span>
      )}
    </span>
  );
};
