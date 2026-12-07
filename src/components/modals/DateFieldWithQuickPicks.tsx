import React from 'react';
import {
  getOffsetLocalDate,
  getThisWeekendLocalDate,
  getTodayLocalDate,
} from '../../utils/dates';

interface DateFieldWithQuickPicksProps {
  id: string;
  label?: string;
  value: string;
  onChange: (next: string) => void;
  showQuickPicks?: boolean;
  required?: boolean;
  allowSomeday?: boolean;
  presetMode?: 'future' | 'past';
}

export const DateFieldWithQuickPicks: React.FC<DateFieldWithQuickPicksProps> = ({
  id,
  label = 'Date',
  value,
  onChange,
  showQuickPicks = true,
  required = true,
  allowSomeday = false,
  presetMode = 'future',
}) => {
  const today = getTodayLocalDate();
  const yesterday = getOffsetLocalDate(-1);
  const tomorrow = getOffsetLocalDate(1);
  const weekend = getThisWeekendLocalDate();

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="date"
        className="input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
      />
      {showQuickPicks && (
        <div className="date-quick-picks" role="group" aria-label="Quick date presets">
          {allowSomeday && (
            <button
              type="button"
              className={`tag-chip ${value === '' ? 'active' : ''}`}
              aria-pressed={value === ''}
              onClick={() => onChange('')}
            >
              Someday
            </button>
          )}
          <button
            type="button"
            className={`tag-chip ${value === today ? 'active' : ''}`}
            aria-pressed={value === today}
            onClick={() => onChange(today)}
          >
            Today
          </button>
          {presetMode === 'past' ? (
            <button
              type="button"
              className={`tag-chip ${value === yesterday ? 'active' : ''}`}
              aria-pressed={value === yesterday}
              onClick={() => onChange(yesterday)}
            >
              Yesterday
            </button>
          ) : (
            <>
              <button
                type="button"
                className={`tag-chip ${value === tomorrow ? 'active' : ''}`}
                aria-pressed={value === tomorrow}
                onClick={() => onChange(tomorrow)}
              >
                Tomorrow
              </button>
              <button
                type="button"
                className={`tag-chip ${value === weekend ? 'active' : ''}`}
                aria-pressed={value === weekend}
                onClick={() => onChange(weekend)}
              >
                This weekend
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
