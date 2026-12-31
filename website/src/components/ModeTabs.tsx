import { MODES } from '../lib/constants';
import type { StudyMode } from '../lib/types';

interface ModeTabsProps {
  value: StudyMode;
  onChange: (mode: StudyMode) => void;
  ariaLabel?: string;
}

export function ModeTabs({ value, onChange, ariaLabel = 'Response mode' }: ModeTabsProps) {
  return (
    <div className="mode-tablist" role="tablist" aria-label={ariaLabel}>
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          role="tab"
          aria-selected={value === m.id}
          className="mode-tab"
          onClick={() => onChange(m.id)}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}
