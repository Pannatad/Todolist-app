import { Check, Leaf, Sun } from 'lucide-react';
import AutoGrowField from './AutoGrowField';

const FOCUS_ITEMS = [
    { id: 'leaf', icon: Leaf, placeholder: 'Social detox' },
    { id: 'sun', icon: Sun, placeholder: 'Eat fewer snacks' },
];

/**
 * Two things to hold onto for the day: a habit to keep or a change to try.
 * Once written, each can be checked off at night as kept.
 */
const DayFocus = ({ focus, isTomorrow = false, onChange }) => {

    return (
        <section className="day-focus" aria-labelledby="day-focus-heading">
            <header className="plan-head">
                <h2 id="day-focus-heading">Focus</h2>
            </header>
            <div className="focus-list">
                {FOCUS_ITEMS.map(({ id, icon, placeholder }, index) => {
                    const item = focus[index] || { text: '', kept: false };
                    const hasText = Boolean(item.text.trim());
                    const Icon = icon;
                    return (
                        <div key={id} className={`focus-row${item.kept ? ' is-kept' : ''}`}>
                            <span className="focus-row__icon" aria-hidden="true"><Icon size={17} strokeWidth={2} /></span>
                            <AutoGrowField
                                className="focus-row__field"
                                value={item.text}
                                onChange={(text) => onChange(index, { text })}
                                placeholder={placeholder}
                                aria-label={`${isTomorrow ? 'Tomorrow' : 'Today'}'s focus ${index + 1}`}
                                maxLength={160}
                            />
                            {hasText && (
                                <button
                                    type="button"
                                    className="focus-kept"
                                    onClick={() => onChange(index, { kept: !item.kept })}
                                    aria-pressed={item.kept}
                                    aria-label={`${item.kept ? 'Kept' : 'Mark kept'}: ${item.text}`}
                                >
                                    <span className="focus-kept__mark" aria-hidden="true"><Check size={12} strokeWidth={3.4} /></span>
                                    {item.kept ? 'Kept' : 'Kept it'}
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>
        </section>
    );
};

export default DayFocus;
