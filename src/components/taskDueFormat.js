import { deadlineCountdown } from '../utils/todayQueue.js';
import { dueDistance, shortTime } from '../utils/dayDial.js';
import { toLocalDateKey } from '../utils/scheduleOccurrences.js';

const HOUR_MS = 60 * 60 * 1000;
const isDateOnly = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value);

const lateness = (value, due, now) => {
    const dueKey = toLocalDateKey(value);
    const todayKey = toLocalDateKey(now);
    if (dueKey < todayKey) return dueDistance(dueKey, todayKey);
    return `${Math.max(1, Math.floor((now - due) / HOUR_MS))}h late`;
};

/**
 * A deadline in two parts: `lead` is read first and `note` completes it. Rows
 * lead with the date ("date") or with how long is left ("relative"). Under a day
 * heading ("time") the time is enough, plus the hours left when that day is today.
 */
export const describeDue = (value, { now = new Date(), mode = 'date', completed = false } = {}) => {
    const due = value ? new Date(isDateOnly(value) ? `${value}T23:59:59.999` : value) : null;
    if (!due || Number.isNaN(due.getTime())) return null;

    const isToday = due.toDateString() === now.toDateString();
    const date = due.toLocaleDateString([], { month: 'short', day: 'numeric' });
    if (completed) return { lead: date, note: null, isLate: false };

    const time = isDateOnly(value) ? null : shortTime(due);
    const countdown = deadlineCountdown(value, now);
    const isLate = Boolean(countdown.overdue);
    const left = isLate
        ? lateness(value, due, now)
        : countdown.unit === 'hrs'
            ? `${countdown.value}h left`
            : `${countdown.value} ${countdown.value === 1 ? 'day' : 'days'} left`;
    const when = mode === 'time' ? time : isToday ? time || 'Today' : date;

    if (!when) return { lead: left, note: null, isLate };
    if (mode === 'relative') return { lead: left, note: when, isLate };
    return { lead: when, note: mode === 'time' && !isToday ? null : left, isLate };
};
