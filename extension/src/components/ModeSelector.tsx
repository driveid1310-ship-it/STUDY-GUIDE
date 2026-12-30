import { MODES } from '../shared/constants';
import type { StudyMode } from '../shared/types';

interface ModeSelectorProps {
  value: StudyMode;
  onChange: (mode: StudyMode) => void;
}

export function ModeSelector({ value, onChange }: ModeSelectorProps) {
  return (
    <div className="sg-mode-grid" role="tablist" aria-label="AI response mode">
      {MODES.map((m) => {
        const active = value === m.id;
        return (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={active}
            title={m.description}
            className={`sg-mode-tab${active ? ' sg-mode-tab-active' : ''}`}
            onClick={() => onChange(m.id)}
          >
            {m.shortLabel}
          </button>
        );
      })}
    </div>
  );
}
