import { getColorForSubject } from '../constants/subjects';
import { toLocalDateKey } from '../utils/scheduleOccurrences';
import { scheduleEnergyColor } from '../utils/scheduleEnergy';

const getMonday = (date) => {
    const copy = new Date(date);
    const day = copy.getDay();
    copy.setDate(copy.getDate() - day + (day === 0 ? -6 : 1));
    copy.setHours(0, 0, 0, 0);
    return copy;
};

// The hue a list entry is marked with: energy for events, the path's color for
// study time, the category's for tasks.
const getItemTone = (item) => {
    if (item.type === 'schedule') return { style: { '--tone': scheduleEnergyColor(item.color) } };
    if (item.type === 'learning') return { 'data-tone': item.pathColor || 'purple' };
    return { 'data-tone': getColorForSubject(item.subject || item.category).tone };
};

const toDateInputValue = (value) => {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return toLocalDateKey(date);
};

const toTimeInputValue = (value) => {
    if (!value) return '09:00';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '09:00';
    return date.toTimeString().slice(0, 5);
};

export { getItemTone, getMonday, toDateInputValue, toTimeInputValue };

