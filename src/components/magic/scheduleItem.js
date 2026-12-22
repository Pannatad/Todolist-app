import { SCHEDULE_ITEM_KINDS } from '../../services/magicSchedule';

// Schedule records reach the calendar in both the app's and the database's
// spelling, so read them through these.
export const itemStart = (item) => new Date(item.displayTime || item.startTime || item.start_time || item.deadline);
export const itemDuration = (item) => Number(item.duration || item.estimatedTime || item.estimated_time || 60);
export const itemEnd = (item) => new Date(itemStart(item).getTime() + itemDuration(item) * 60000);
export const itemKind = (item) => item.itemKind || item.item_kind || SCHEDULE_ITEM_KINDS.EVENT;
export const parentId = (item) => item.parentItemId || item.parent_item_id || null;
export const recurrenceType = (item) => item.recurrenceType || item.recurrence_type || 'none';

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
export const timeLabel = (date) => clock.format(new Date(date));
export const rangeLabel = (item) => clock.formatRange(itemStart(item), itemEnd(item)).replace(/\s*–\s*/, '–');
