import { Check } from 'lucide-react';

/**
 * A segmented progress display with a toggle for each priority.
 */
const HeaderChecks = ({ items, label }) => (
    <span className="head-checks" role="group" aria-label={label}>
        <span className="head-checks__summary">{items.filter((item) => item.checked).length} of {items.length} done</span>
        {items.map((item) => (
            <button
                key={item.key}
                type="button"
                className={`head-check${item.checked ? ' is-checked' : ''}`}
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
