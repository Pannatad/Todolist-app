import { clampLength, fitSpan, lengthLabel, parseClock, wrapMinute } from '../../utils/clockTime';
import { DAY_MINUTES } from '../../utils/dayDial';
import TimeDial from './TimeDial';
import TimeField from './TimeField';
import './when.css';

const LENGTHS = [15, 30, 45, 60, 90, 120, 180, 240];
const NOTHING = [];
const chipLabel = (minutes) => (minutes === 90 ? '1.5 hr' : lengthLabel(minutes));

/**
 * A start and a length, as one block on the dial with its times beside it.
 * `onChange` gets a function from the previous `{ start, length }`, in minutes,
 * to the next one, so a held step counts every repeat. `bounds` keeps the span
 * between two minutes of the day; without it an event may run past midnight.
 */
const SpanField = ({ start, length, color, busy = NOTHING, nowMinute = null, bounds = null, lengths = LENGTHS, dial = true, onChange }) => {
    // Moving keeps the length; choosing an exact start or end keeps the start.
    const set = (change, keep) => onChange((previous) => fitSpan({ ...previous, ...change(previous) }, bounds, keep));

    return (
        <div className={`when-field__time${dial ? '' : ' is-plain'}`}>
            {dial && (
                <TimeDial start={start} length={length} color={color} busy={busy} nowMinute={nowMinute}
                    onChange={(next) => set(() => next, next.length === undefined ? 'length' : 'start')} />
            )}
            <div className="when-field__fields">
                <TimeField label="Starts" minute={start}
                    parse={(text) => parseClock(text, { near: start })}
                    onCommit={(minute) => set(() => ({ start: minute }), 'start')}
                    onStep={(by) => set((previous) => ({ start: previous.start + by }), 'length')} />
                <TimeField label="Ends" minute={start + length} note={start + length >= DAY_MINUTES ? 'next day' : ''}
                    parse={(text) => parseClock(text, { after: start })}
                    onCommit={(minute) => { if (minute !== start) set(() => ({ length: wrapMinute(minute - start) }), 'start'); }}
                    onStep={(by) => set((previous) => ({ length: clampLength(previous.length + by) }), 'start')} />
                <div className="length-chips" role="group" aria-label="Length">
                    {lengths.map((minutes) => (
                        <button key={minutes} type="button" aria-pressed={minutes === length} disabled={bounds ? minutes > bounds.to - start : false}
                            onClick={() => set(() => ({ length: minutes }), 'start')}>{chipLabel(minutes)}</button>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default SpanField;
