import { dateOfKey } from './calendarGrid.js';
import { fromClock } from './clockTime.js';
import { shortTime } from './dayDial.js';
import { toLocalDateKey } from './scheduleOccurrences.js';

const MORNING = '09:00';
const END_OF_DAY = '23:59';

/** When a task is due if only its day was chosen: 9 AM, or the end of today once that has passed. */
export const defaultDueTime = (date, now = new Date()) => (
    date === toLocalDateKey(now) && now.getHours() >= 9 ? END_OF_DAY : MORNING
);

/** "Thu, Dec 24, 5 PM", with the year once it is not this one. */
export const formatDue = (date, time, now = new Date()) => {
    const day = dateOfKey(date);
    const year = day.getFullYear() === now.getFullYear() ? undefined : 'numeric';
    const at = new Date(2000, 0, 1, 0, fromClock(time));
    return `${day.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year })}, ${shortTime(at)}`;
};
