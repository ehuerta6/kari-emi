import React from 'react';
import { Star, StarHalf } from 'lucide-react';

const RATING_STEPS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

export const HalfStarDisplay: React.FC<{ rating?: number }> = ({ rating }) => {
  if (rating === undefined) return null;
  const full = Math.floor(rating);
  const hasHalf = rating - full >= 0.5;
  const empty = 5 - full - (hasHalf ? 1 : 0);

  return (
    <span className="star-display" aria-label={`Rated ${rating} out of 5 stars`}>
      <span className="star-icons" aria-hidden="true">
        {Array.from({ length: full }).map((_, i) => (
          <Star key={`f-${i}`} size={15} fill="currentColor" strokeWidth={1.8} />
        ))}
        {hasHalf && <StarHalf size={15} fill="currentColor" strokeWidth={1.8} />}
        {Array.from({ length: empty }).map((_, i) => (
          <Star key={`e-${i}`} size={15} strokeWidth={1.6} opacity={0.3} />
        ))}
      </span>
      <span>{rating.toFixed(1)}</span>
    </span>
  );
};

export const HalfStarPicker: React.FC<{
  value?: number;
  onChange: (next?: number) => void;
}> = ({ value, onChange }) => {
  return (
    <div className="star-picker" role="group" aria-label="Rating from 1 to 5 in half-star steps">
      <button
        type="button"
        className={`star-step-btn ${value === undefined ? 'selected' : ''}`}
        onClick={() => onChange(undefined)}
      >
        No rating
      </button>
      {RATING_STEPS.map((step) => (
        <button
          key={step}
          type="button"
          className={`star-step-btn ${value === step ? 'selected' : ''}`}
          onClick={() => onChange(step)}
          aria-pressed={value === step}
        >
          {step}★
        </button>
      ))}
    </div>
  );
};
