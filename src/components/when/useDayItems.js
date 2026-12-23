import { useCallback } from 'react';
import { useTask } from '../../context/TaskContext';
import { getScheduleItemsForDate } from '../../utils/scheduleOccurrences';
import { dateOfKey } from '../../utils/calendarGrid';
import { energyLoad } from '../../utils/scheduleEnergy';

/**
 * What is planned on a day, by YYYY-MM-DD key, and how its energy splits. Pass
 * the event being edited to leave it out: a block does not clash with itself, or
 * with the shell it sits in.
 */
export const useDayItems = (event = null) => {
    const { scheduleItems } = useTask();
    const eventId = event?.id;
    const parentId = event?.parentItemId || event?.parent_item_id;
    const itemsOn = useCallback((key) => getScheduleItemsForDate(scheduleItems, dateOfKey(key))
        .filter((item) => !eventId || (item.id !== eventId && item.id !== parentId && (item.parentItemId || item.parent_item_id) !== eventId)),
    [scheduleItems, eventId, parentId]);
    const loadFor = useCallback((key) => energyLoad(itemsOn(key)), [itemsOn]);
    return { itemsOn, loadFor };
};
