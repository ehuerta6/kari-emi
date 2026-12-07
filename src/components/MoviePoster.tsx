import React, { useEffect, useState } from 'react';
import { Film } from 'lucide-react';
import { getTmdbPosterUrl } from '../lib/tmdb';

interface MoviePosterProps {
  posterPath?: string;
  title: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<MoviePosterProps['size']>, string> = {
  xs: 'w-9 h-[54px] rounded-[7px]',
  sm: 'w-11 h-[66px] rounded-[8px]',
  md: 'w-14 h-[84px] rounded-[10px]',
  lg: 'w-[76px] h-[114px] rounded-[12px]',
};

const ICON_SIZES: Record<NonNullable<MoviePosterProps['size']>, number> = {
  xs: 14,
  sm: 16,
  md: 18,
  lg: 24,
};

export const MoviePoster: React.FC<MoviePosterProps> = ({
  posterPath,
  title,
  size = 'sm',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const imgSize = size === 'lg' ? 'w342' : 'w185';
  const src = getTmdbPosterUrl(posterPath, imgSize);

  useEffect(() => {
    setFailed(false);
  }, [posterPath]);

  if (!src || failed) {
    return (
      <div
        className={`shrink-0 flex items-center justify-center bg-blue-soft/75 border border-blue-border/80 text-blue/80 ${SIZE_CLASSES[size]} ${className}`}
        aria-hidden="true"
      >
        <Film size={ICON_SIZES[size]} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${title} poster`}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`shrink-0 object-cover border border-border bg-surface-tint ${SIZE_CLASSES[size]} ${className}`}
    />
  );
};
