import { useMemo } from 'react';
import { toLocalDateKey, toScheduleEntries } from '../../utils/scheduleOccurrences';
import { clampLength, clockLabel, fromClock, toClock } from '../../utils/clockTime';
import { buildDialSegments, minuteOfDay } from '../../utils/dayDial';
import { scheduleEnergyColor } from '../../utils/scheduleEnergy';
import DayPicker from './DayPicker';
import SpanField from './SpanField';
import { useDayItems } from './useDayItems';
import './when.css';

const listTitles = (titles) => (titles.length < 3 ? titles.join(' and ') : `${titles[0]} and ${titles.length - 1} more`);

/**
 * The day, start and length of an event in one place. `onChange` gets a function
 * from the previous `{ date, startTime, duration }` to the fields that changed.
 * Leave `showDate` off when the day is already settled.
 */
const WhenField = ({ date, startTime, duration, color, event = null, showDate = true, onChange }) => {
    const { itemsOn, loadFor } = useDayItems(event);
    const start = fromClock(startTime);
    const length = clampLength(Number(duration) || 60);
    const busy = useMemo(() => (date ? buildDialSegments(toScheduleEntries(itemsOn(date))) : [])
        .map(({ key, entry, from, to }) => ({ key, from, to, title: entry.item.title, color: scheduleEnergyColor(entry.item.color) })), [itemsOn, date]);

    const clashes = busy.filter(({ from, to }) => from < start + length && to > start);
    const now = new Date();

    const change = (next) => onChange((previous) => {
        const span = next({ start: fromClock(previous.startTime), length: clampLength(Number(previous.duration) || 60) });
        return { startTime: toClock(span.start), duration: span.length };
    });

    return (
        <div className="when-field">
            {showDate && (
                <DayPicker value={date} onChange={(key) => onChange(() => ({ date: key }))} loadFor={loadFor} />
            )}
            <SpanField start={start} length={length} color={scheduleEnergyColor(color)} busy={busy} onChange={change}
                nowMinute={date === toLocalDateKey(now) ? minuteOfDay(now) : null} />
            <p className="when-field__clash" role="status">
                {clashes.length > 0 && `Overlaps ${listTitles(clashes.map(({ title }) => title || 'Untitled'))}, ${clockLabel(clashes[0].from)} to ${clockLabel(Math.max(...clashes.map(({ to }) => to)))}`}
            </p>
        </div>
    );
};

export default WhenField;
