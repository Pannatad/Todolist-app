import { toLocalDateKey } from './scheduleOccurrences.js';

// Days as YYYY-MM-DD keys, laid out in Monday-first weeks. Dates are held at
// noon so a clock change never moves one to its neighbor.
export const dateOfKey = (key) => {
    const [year, month, day] = key.split('-').map(Number);
    return new Date(year, month - 1, day, 12);
};

export const shiftDays = (key, days) => {
    const date = dateOfKey(key);
    date.setDate(date.getDate() + days);
    return toLocalDateKey(date);
};

// Jan 31 plus a month is the end of February, not early March.
export const shiftMonths = (key, months) => {
    const date = dateOfKey(key);
    const last = new Date(date.getFullYear(), date.getMonth() + months + 1, 0, 12);
    return toLocalDateKey(new Date(last.getFullYear(), last.getMonth(), Math.min(date.getDate(), last.getDate()), 12));
};

export const weekStartOf = (key) => shiftDays(key, -((dateOfKey(key).getDay() + 6) % 7));

export const weekDays = (key) => {
    const start = weekStartOf(key);
    return Array.from({ length: 7 }, (_, index) => shiftDays(start, index));
};

// Every week that touches the month the key falls in.
export const monthWeeks = (key) => {
    const month = key.slice(0, 7);
    const weeks = [];
    for (let week = weekDays(`${month}-01`); week.some((day) => day.startsWith(month)); week = weekDays(shiftDays(week[0], 7))) {
        weeks.push(week);
    }
    return weeks;
};
