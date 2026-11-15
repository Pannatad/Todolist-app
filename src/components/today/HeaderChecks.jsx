import { Check } from 'lucide-react';

/**
 * A row of small check circles for a section head, one per item, each in the
 * item's color. Tapping one checks that item; empty items show a faint ring.
 */
const HeaderChecks = ({ items, label }) => (
    <span className="head-checks" role="group" aria-label={label}>
        {items.map((item) => (
            <button
                key={item.key}
                type="button"
                className={`head-check${item.checked ? ' is-checked' : ''}`}
                style={{ '--check': item.color }}
                onClick={item.onToggle}
                disabled={item.disabled}
                aria-pressed={item.checked}
                aria-label={item.label}
                title={item.label}
            >
                {item.checked && <Check size={13} strokeWidth={3.4} aria-hidden="true" />}
            </button>
        ))}
    </span>
);

export default HeaderChecks;
