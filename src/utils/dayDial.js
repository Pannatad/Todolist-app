// Geometry and rows for the Today page. The dial is a 24-hour clock with noon
// at the top and midnight at the bottom, so the day reads left to right the
// way the sun crosses it. Angles are radians, clockwise from the top.

export const DAY_MINUTES = 24 * 60;
const MINUTE_MS = 60000;
const MIN_BLOCK = 15;

// Wall-clock minutes, so the dial stays put on days when the clocks change.
export const minuteOfDay = (date) => date.getHours() * 60 + date.getMinutes();

export const angleOfMinute = (minute) => ((minute - DAY_MINUTES / 2) / DAY_MINUTES) * Math.PI * 2;

export const pointAt = (radius, angle, center = 0) => ({
    x: center + radius * Math.sin(angle),
    y: center - radius * Math.cos(angle),
});

// The time under a pointer at (dx, dy) from the dial's center, rounded down to
// a quarter hour like the slots it stands for.
export const minuteAtPoint = (dx, dy, step = 15) => {
    const turn = Math.atan2(dx, -dy) / (Math.PI * 2);
    const minute = (turn * DAY_MINUTES + DAY_MINUTES * 1.5) % DAY_MINUTES;
    return Math.min(DAY_MINUTES - step, Math.floor(minute / step) * step);
};

const xy = (radius, angle, center) => {
    const { x, y } = pointAt(radius, angle, center);
    return `${x.toFixed(2)} ${y.toFixed(2)}`;
};

// A ring segment with softly rounded corners.
export const sectorPath = ({ from, to, inner, outer, center = 0, corner = 6, gap = 3 }) => {
    const inset = Math.min(gap / 2 / ((inner + outer) / 2), (to - from) / 4);
    const start = from + inset;
    const end = to - inset;
    const c = Math.min(corner, (outer - inner) / 2, ((end - start) * inner) / 2);
    const large = end - start > Math.PI ? 1 : 0;
    const o = c / outer;
    const i = c / inner;
    return [
        `M ${xy(outer, start + o, center)}`,
        `A ${outer} ${outer} 0 ${large} 1 ${xy(outer, end - o, center)}`,
        `Q ${xy(outer, end, center)} ${xy(outer - c, end, center)}`,
        `L ${xy(inner + c, end, center)}`,
        `Q ${xy(inner, end, center)} ${xy(inner, end - i, center)}`,
        `A ${inner} ${inner} 0 ${large} 0 ${xy(inner, start + i, center)}`,
        `Q ${xy(inner, start, center)} ${xy(inner + c, start, center)}`,
        `L ${xy(outer - c, start, center)}`,
        `Q ${xy(outer, start, center)} ${xy(outer, start + o, center)}`,
        'Z',
    ].join(' ');
};

export const entryKey = (entry) => entry.item.id || `${entry.start.toISOString()}-${entry.item.title}`;

export const entryMinutes = (entry) => Math.max(1, Math.round((entry.end - entry.start) / MINUTE_MS));

// One segment per entry. Entries that overlap share the ring's thickness.
export const buildDialSegments = (entries) => {
    const segments = [];
    let ends = [];
    for (const entry of entries) {
        const from = minuteOfDay(entry.start);
        const to = Math.min(DAY_MINUTES, from + Math.max(MIN_BLOCK, entryMinutes(entry)));
        if (ends.every((end) => end <= from)) ends = [];
        let lane = ends.findIndex((end) => end <= from);
        if (lane < 0) lane = ends.length;
        ends[lane] = to;
        segments.push({ key: entryKey(entry), entry, from, to, lane, lanes: ends });
    }
    return segments.map((segment) => ({ ...segment, lanes: segment.lanes.length }));
};

// Which minute of the day to put at the top of the schedule beside the dial,
// when `view` minutes of it fit. Now sits near the top, but what comes next never
// starts below the middle, so an early look skips the empty night. Once the day
// is over, now closes the view.
export const openingMinute = ({ now, current, next, view }) => {
    const line = minuteOfDay(now);
    if (current) return Math.max(0, minuteOfDay(current.start) - 20, line - view / 2);
    if (!next) return Math.max(0, line - view * 0.6);
    return Math.max(0, line - 45, minuteOfDay(next.start) - view * 0.45);
};

// The entry that gives a priority its hour, by linked task or matching title.
// A priority split over several entries follows the first one still ahead.
export const entryFor = ({ title, taskId }, entries, eventLinks, now) => {
    const name = String(title || '').trim().toLowerCase();
    const matches = entries.filter(({ item }) => (taskId != null && eventLinks[item.id] === taskId)
        || (name && String(item.title || '').trim().toLowerCase() === name));
    return matches.find((entry) => entry.end > now) || matches[matches.length - 1] || null;
};

// "10 AM", "7:30 PM": minutes only when there are any. Clocks without AM and PM
// keep them, because a bare "10" does not read as a time.
export const shortTime = (date) => {
    const full = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return date.getMinutes() === 0 && /[ap]m/i.test(full) ? full.replace(/:00/, '') : full;
};

// "32 min", "1h", "1h 5m": minutes are spelled out only when they stand alone.
export const spellMinutes = (minutes) => {
    const total = Math.max(1, Math.round(minutes));
    if (total < 60) return `${total} min`;
    const rest = total % 60;
    return rest ? `${Math.floor(total / 60)}h ${rest}m` : `${total / 60}h`;
};

const dayNumber = (key) => {
    const [year, month, day] = key.split('-').map(Number);
    return Date.UTC(year, month - 1, day) / 86400000;
};

// How late or how close a task is, from two YYYY-MM-DD keys.
export const dueDistance = (dueKey, todayKey) => {
    const days = dayNumber(dueKey) - dayNumber(todayKey);
    if (days < 0) return `${-days} ${days === -1 ? 'day' : 'days'} late`;
    if (days === 0) return 'Due today';
    if (days === 1) return 'Due tomorrow';
    return `Due in ${days} days`;
};
