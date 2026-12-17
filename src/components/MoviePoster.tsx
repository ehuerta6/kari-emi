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
    const cleanTitle = title.replace(/\s*\(\d{4}\)\s*$/, '').trim() || title;
    const yearMatch = title.match(/\((\d{4})\)/);
    const initials = cleanTitle
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
    return (
      <div
        className={`shrink-0 relative overflow-hidden flex flex-col items-center justify-between p-1.5 text-center bg-gradient-to-br from-blue-soft via-surface-tint to-brown-soft/75 border border-blue-border/80 text-ink ${SIZE_CLASSES[size]} ${className}`}
        aria-hidden="true"
      >
        <Film size={ICON_SIZES[size] - 2} className="text-blue/70 shrink-0" />
        <span
          className={`font-display font-bold tracking-[-0.03em] leading-none text-ink/90 ${
            size === 'xs' ? 'text-[0.68rem]' : size === 'sm' ? 'text-[0.78rem]' : size === 'md' ? 'text-[0.95rem]' : 'text-[1.18rem]'
          }`}
        >
          {initials || '•'}
        </span>
        {yearMatch && size !== 'xs' ? (
          <span className="text-[0.58rem] font-semibold text-ink-muted leading-none">
            {yearMatch[1]}
          </span>
        ) : (
          <span className="h-[3px] w-4 rounded-full bg-blue/30" />
        )}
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
