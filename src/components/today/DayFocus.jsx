import { Check } from 'lucide-react';
import AutoGrowField from './AutoGrowField';

const PLACEHOLDERS = ['Something to hold onto, like a social detox', 'And one more, like fewer snacks'];

/**
 * Two things to hold onto for the day: a habit to keep or a change to try.
 * Once written, each can be checked off at night as kept.
 */
const DayFocus = ({ focus, onChange }) => (
    <section className="plan-editor" aria-labelledby="day-focus-heading">
        <header className="today-head">
            <h2 id="day-focus-heading">Focus</h2>
        </header>
        <ul className="attention-list" role="list">
            {PLACEHOLDERS.map((placeholder, index) => {
                const item = focus[index] || { text: '', kept: false };
                const hasText = Boolean(item.text.trim());
                return (
                    <li key={placeholder} className={`attention-row focus-edit${item.kept ? ' is-kept' : ''}`}>
                        <button
                            type="button"
                            className="today-check"
                            onClick={() => onChange(index, { kept: !item.kept })}
                            disabled={!hasText}
                            aria-pressed={item.kept}
                            aria-label={hasText ? `${item.kept ? 'Kept' : 'Mark kept'}: ${item.text}` : `Focus ${index + 1} is empty`}
                        >
                            <Check size={13} strokeWidth={3} aria-hidden="true" />
                        </button>
                        <AutoGrowField
                            className="plan-field focus-edit__field"
                            value={item.text}
                            onChange={(text) => onChange(index, { text })}
                            placeholder={placeholder}
                            aria-label={`Today's focus ${index + 1}`}
                            maxLength={160}
                        />
                        {item.kept && <small>Kept</small>}
                    </li>
                );
            })}
        </ul>
    </section>
);

export default DayFocus;
