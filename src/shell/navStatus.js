import { isTaskActive } from '../utils/taskState.js';
import { getScheduleItemsForDate, toLocalDateKey, toScheduleEntries } from '../utils/scheduleOccurrences.js';
import { shortTime } from '../utils/dayDial.js';

/**
 * What the sidebar can say about a page without opening it: the next event, the
 * tasks that are due or late, and how many of today's habits are done. Pages
 * with nothing to report stay silent.
 */
export const navStatus = ({ tasks = [], scheduleItems = [], habits = [], now }) => {
  const today = toLocalDateKey(now);
  const next = toScheduleEntries(getScheduleItemsForDate(scheduleItems, now)).find((entry) => entry.start > now);
  const due = tasks.filter((task) => {
    const deadline = isTaskActive(task) && toLocalDateKey(task.deadline);
    return deadline && deadline <= today;
  }).length;
  const done = habits.filter((habit) => habit.completed).length;

  return {
    plan: next && { text: shortTime(next.start), label: `next is ${next.item.title} at ${shortTime(next.start)}` },
    tasks: due > 0 && { text: String(due), label: `${due} due or late` },
    habits: habits.length > 0 && { progress: done / habits.length, label: `${done} of ${habits.length} done today` },
  };
};
