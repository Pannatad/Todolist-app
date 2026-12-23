import { useMemo } from 'react';
import { toLocalDateKey, toScheduleEntries } from '../../utils/scheduleOccurrences';
import { clockLabel, fromClock, parseClock, toClock } from '../../utils/clockTime';
import { defaultDueTime } from '../../utils/dueTime';
import { buildDialSegments, minuteOfDay, shortTime } from '../../utils/dayDial';
import { scheduleEnergyColor } from '../../utils/scheduleEnergy';
import DayPicker from './DayPicker';
import TimeDial from './TimeDial';
import TimeField from './TimeField';
import { useDayItems } from './useDayItems';
import './when.css';

const LAST_MINUTE = 23 * 60 + 59;
const TIMES = [
    { minute: 9 * 60 },
    { minute: 12 * 60, label: 'Noon' },
    { minute: 17 * 60 },
    { minute: LAST_MINUTE, label: clockLabel(LAST_MINUTE) },
].map(({ minute, label }) => ({ minute, label: label || shortTime(new Date(2000, 0, 1, 0, minute)) }));

/**
 * When a task is due: a day, then a moment on that day's dial among the events
 * already there. `onChange` gets `{ date, time }`. `dial` can be left out where
 * space is tight.
 */
const DuePicker = ({ date, time, onChange, dial = true }) => {
    const { itemsOn, loadFor } = useDayItems();
    const at = fromClock(time);
    const busy = useMemo(() => (dial && date ? buildDialSegments(toScheduleEntries(itemsOn(date))) : [])
        .map(({ key, entry, from, to }) => ({ key, from, to, color: scheduleEnergyColor(entry.item.color) })), [dial, itemsOn, date]);
    const now = new Date();
    const setTime = (minute) => onChange({ date, time: toClock(minute) });

    return (
        <div className={`when-field due-picker${dial ? '' : ' is-compact'}`}>
            <DayPicker label="Due date" value={date} loadFor={loadFor} onChange={(key) => onChange({ date: key, time: date ? toClock(at) : defaultDueTime(key) })} />
            {date && (
                <div className="when-field__time">
                    {dial && (
                        <TimeDial start={at} length={0} busy={busy} onChange={({ start }) => setTime(start)}
                            nowMinute={date === toLocalDateKey(now) ? minuteOfDay(now) : null} />
                    )}
                    <div className="when-field__fields">
                        <TimeField label="Time" minute={at} parse={(text) => parseClock(text, { near: at })} onCommit={setTime} onStep={(by) => setTime(at + by)} />
                        <div className="length-chips" role="group" aria-label="Due time">
                            {TIMES.map(({ minute, label }) => (
                                <button key={minute} type="button" aria-pressed={minute === at} onClick={() => setTime(minute)}>{label}</button>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default DuePicker;
