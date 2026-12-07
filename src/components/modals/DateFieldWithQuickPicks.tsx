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
}

export const DateFieldWithQuickPicks: React.FC<DateFieldWithQuickPicksProps> = ({
  id,
  label = 'Date',
  value,
  onChange,
  showQuickPicks = true,
  required = true,
  allowSomeday = false,
}) => {
  const today = getTodayLocalDate();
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
              onClick={() => onChange('')}
            >
              Someday
            </button>
          )}
          <button
            type="button"
            className={`tag-chip ${value === today ? 'active' : ''}`}
            onClick={() => onChange(today)}
          >
            Today
          </button>
          <button
            type="button"
            className={`tag-chip ${value === tomorrow ? 'active' : ''}`}
            onClick={() => onChange(tomorrow)}
          >
            Tomorrow
          </button>
          <button
            type="button"
            className={`tag-chip ${value === weekend ? 'active' : ''}`}
            onClick={() => onChange(weekend)}
          >
            This weekend
          </button>
        </div>
      )}
    </div>
  );
};
