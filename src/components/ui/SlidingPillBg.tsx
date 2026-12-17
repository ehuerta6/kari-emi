import React from 'react';
import { motion } from 'motion/react';

export const EDITORIAL_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.78,
};

interface SlidingPillBgProps {
  layoutId: string;
  className?: string;
}

/**
 * Shared-element pill background (Motion Primitives pattern)
 * for segmented controls and tabs.
 */
export const SlidingPillBg: React.FC<SlidingPillBgProps> = ({ layoutId, className = '' }) => (
  <motion.span
    layoutId={layoutId}
    aria-hidden="true"
    className={`sliding-pill-bg ${className}`}
    transition={EDITORIAL_SPRING}
  />
);
