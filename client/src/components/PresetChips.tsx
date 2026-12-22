import { PRESET_GROUPS, PRESETS, type PresetId } from '@duel/shared';

interface Props {
  labelId: string;
  /** One prompt for a race, or several for a suite. */
  multiple?: boolean;
  selected: readonly PresetId[];
  onPick: (id: PresetId) => void;
  disabled: boolean;
  /** Prompts this form does not offer. */
  omit?: readonly PresetId[];
}

/** The prompts to pick from, grouped by what they measure. */
export function PresetChips({ labelId, multiple, selected, onPick, disabled, omit = [] }: Props) {
  return (
    <div
      className="preset-groups"
      role={multiple ? 'group' : 'radiogroup'}
      aria-labelledby={labelId}
    >
      {PRESET_GROUPS.map((group) => (
        <div key={group.id} className="preset-group" data-group={group.id}>
          <span className="preset-group-label">{group.label}</span>
          <div className="toggle-chips">
            {PRESETS.filter((p) => p.group === group.id && !omit.includes(p.id)).map((option) => {
              const on = selected.includes(option.id);
              return (
                <button
                  key={option.id}
                  type="button"
                  {...(multiple ? { 'aria-pressed': on } : { role: 'radio', 'aria-checked': on })}
                  className={`toggle-chip${on ? ' toggle-chip-on' : ''}`}
                  onClick={() => onPick(option.id)}
                  disabled={disabled}
                  title={option.description}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
