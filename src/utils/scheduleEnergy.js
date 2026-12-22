// What a schedule block's color means: how the activity leaves you feeling.
// The level is stored as the block's `color`, so no extra column is needed.
// Blocks saved with any other color (from the old free palette) show as unrated gray.
export const SCHEDULE_ENERGY = [
    { id: 'fulfilling', label: 'Fulfilling', description: 'Gives you energy', color: '#22c55e' },
    { id: 'neutral', label: 'Neutral', description: 'Not too draining, not too fulfilling', color: '#eab308' },
    { id: 'draining', label: 'Draining', description: 'Takes energy out of you', color: '#ef4444' }
];

export const DEFAULT_ENERGY_COLOR = SCHEDULE_ENERGY[1].color;
export const UNRATED_ENERGY_COLOR = '#8e8e93';

export const scheduleEnergyOf = (color) => (
    SCHEDULE_ENERGY.find((level) => level.color === String(color || '').toLowerCase()) || null
);

export const scheduleEnergyId = (color) => scheduleEnergyOf(color)?.id || 'unrated';

// Color to draw a block with: the soft hue for its level (tokens.css), or gray
// when it has none. The stored color only says which level it is.
export const scheduleEnergyColor = (color) => `var(--energy-${scheduleEnergyId(color)})`;

// How a day's planned minutes split between the levels, leaving out empty ones.
// Blocks nested in a flexible shell already count through the shell.
export const energyLoad = (items = []) => {
    const minutes = new Map([...SCHEDULE_ENERGY.map(({ id }) => [id, 0]), ['unrated', 0]]);
    items.forEach((item) => {
        if (item.parentItemId || item.parent_item_id) return;
        const id = scheduleEnergyId(item.color);
        minutes.set(id, minutes.get(id) + (Number(item.duration) || 0));
    });
    return [...minutes].filter(([, total]) => total > 0).map(([id, total]) => ({ id, minutes: total }));
};

export const scheduleEnergyLabel = (color) => scheduleEnergyOf(color)?.label || 'Not rated';
