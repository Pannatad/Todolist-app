import { DAY_MINUTES } from './dayDial.js';

// Times of day as minutes from midnight, and the ways people write them.
export const MIN_LENGTH = 5;
export const MAX_LENGTH = DAY_MINUTES - 5;
const SNAP = 15;
// How near another event's edge a dragged block has to be to rest against it.
const MAGNET = 8;

export const wrapMinute = (minute) => ((minute % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;

// The short way round the clock from one time to another: 11 PM to 1 AM is +120.
export const turnBetween = (from, to) => wrapMinute(to - from + DAY_MINUTES / 2) - DAY_MINUTES / 2;

export const clampLength = (minutes) => Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.round(minutes)));

// A start and length kept between two minutes of the day. When both cannot stay,
// `keep` says which one does. Without bounds a span may run past midnight.
export const fitSpan = ({ start, length }, bounds = null, keep = 'start') => {
    if (!bounds) return { start: wrapMinute(start), length: clampLength(length) };
    const { from, to } = bounds;
    const wanted = Math.min(clampLength(length), Math.max(MIN_LENGTH, to - from));
    const latest = to - (keep === 'length' ? wanted : MIN_LENGTH);
    const at = Math.max(from, Math.min(start, latest));
    return { start: at, length: Math.max(MIN_LENGTH, Math.min(wanted, to - at)) };
};

// "17:05", as schedule items store it.
export const toClock = (minute) => {
    const at = wrapMinute(minute);
    return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
};

export const fromClock = (clock) => {
    const [hours, minutes] = String(clock || '').split(':').map(Number);
    return Number.isFinite(hours) && Number.isFinite(minutes) ? wrapMinute(hours * 60 + minutes) : 9 * 60;
};

export const clockLabel = (minute) => new Date(2000, 0, 1, 0, wrapMinute(minute))
    .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export const usesHalfDays = () => /[ap]\.?\s?m/i.test(clockLabel(0));

// "45 min", "2 hr", "1 hr 30 min".
export const lengthLabel = (minutes) => {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return [hours && `${hours} hr`, (rest || !hours) && `${rest} min`].filter(Boolean).join(' ');
};

// Reads "5", "5pm", "5:30 p", "530", "17:30" or "noon". On a 12-hour clock a bare
// "5" could be morning or evening: `after` picks the first one past that time (for
// an end), otherwise 12 to 6 mean the afternoon and the rest stay near `near`.
export const parseClock = (text, { near = 12 * 60, after = null, halfDays = usesHalfDays() } = {}) => {
    const input = String(text || '').trim().toLowerCase().replace(/\./g, (dot, at, all) => (/\d/.test(all[at + 1] || '') ? ':' : ''));
    if (input === 'noon') return 12 * 60;
    if (input === 'midnight') return 0;
    const match = /^(\d{1,2})(?::?(\d{2}))?\s*([ap])?m?$/.exec(input);
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2] || 0);
    if (hours > 23 || minutes > 59) return null;
    const exact = hours * 60 + minutes;
    if (hours > 12) return exact;
    const morning = (hours % 12) * 60 + minutes;
    if (match[3]) return match[3] === 'a' ? morning : morning + 12 * 60;
    if (!halfDays || match[1].startsWith('0')) return exact;
    const evening = morning + 12 * 60;
    if (after !== null) {
        const wait = (at) => wrapMinute(at - after) || DAY_MINUTES;
        return wait(morning) < wait(evening) ? morning : evening;
    }
    if (hours === 12 || hours < 7) return near < 6 * 60 ? morning : evening;
    return Math.abs(morning - near) <= Math.abs(evening - near) ? morning : evening;
};

// Where a dragged time comes to rest: against an edge of another event when it is
// close to one, otherwise on the quarter hour.
export const snapMinute = (minute, edges = []) => {
    const edge = edges
        .map((at) => ({ at, away: Math.abs(turnBetween(minute, at)) }))
        .filter(({ away }) => away < MAGNET)
        .sort((left, right) => left.away - right.away)[0];
    return wrapMinute(edge ? edge.at : Math.round(minute / SNAP) * SNAP);
};
