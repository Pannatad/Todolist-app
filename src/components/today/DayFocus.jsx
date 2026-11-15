import { Check, Leaf, Sun } from 'lucide-react';
import AutoGrowField from './AutoGrowField';
import HeaderChecks from './HeaderChecks';

const TILES = [
    { tone: 'mint', color: '#2fb463', icon: Leaf, placeholder: 'Social detox' },
    { tone: 'peach', color: '#ff8a3d', icon: Sun, placeholder: 'Eat fewer snacks' },
];

/**
 * Two things to hold onto for the day: a habit to keep or a change to try.
 * Once written, each can be checked off at night as kept.
 */
const DayFocus = ({ focus, isTomorrow = false, onChange }) => {

    return (
        <section className="plan-section" aria-labelledby="day-focus-heading">
            <header className="plan-head">
                <h2 id="day-focus-heading">Focus</h2>
                <HeaderChecks
                    label="Focus kept"
                    items={TILES.map((tile, index) => {
                        const item = focus[index] || { text: '', kept: false };
                        const hasText = Boolean(item.text.trim());
                        return {
                            key: tile.tone,
                            color: tile.color,
                            checked: item.kept,
                            disabled: !hasText,
                            label: hasText ? `${item.kept ? 'Kept' : 'Mark kept'}: ${item.text}` : `Focus ${index + 1} is empty`,
                            onToggle: () => onChange(index, { kept: !item.kept }),
                        };
                    })}
                />
            </header>
            <div className="focus-tiles">
                {TILES.map((tile, index) => {
                    const item = focus[index] || { text: '', kept: false };
                    const hasText = Boolean(item.text.trim());
                    const Icon = tile.icon;
                    return (
                        <div key={tile.tone} className={`focus-tile focus-tile--${tile.tone}${item.kept ? ' is-kept' : ''}`}>
                            <span className="focus-tile__orb" aria-hidden="true" />
                            <span className="focus-tile__icon" aria-hidden="true"><Icon size={17} strokeWidth={2.3} /></span>
                            <AutoGrowField
                                className="focus-tile__field"
                                value={item.text}
                                onChange={(text) => onChange(index, { text })}
                                placeholder={tile.placeholder}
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
