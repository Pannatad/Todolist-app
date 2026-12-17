import { isTaskActive } from './taskState.js';

import { toLocalDateKey as dateKey } from './scheduleOccurrences.js';

export function attentionQueue(tasks, priorities, events, links, date, now) {
    const day = dateKey(date);
    const viewingToday = day === dateKey(now);
    const next = new Date(date);
    next.setDate(next.getDate() + 1);
    const tomorrow = dateKey(next);
    const pinned = new Set(priorities.map(slot => slot.taskId));
    const scheduled = new Map();
    for (const event of events) {
        const id = links.events[event.id];
        if (!id) continue;
        const end = Date.parse(event.startTime || event.start_time) + Number(event.duration || 60) * 60000;
        if (Number.isFinite(end)) scheduled.set(id, Math.max(end, scheduled.get(id) || 0));
    }
    const rows = [];
    for (const task of tasks) {
        if (!isTaskActive(task) || pinned.has(task.id)) continue;
        const later = links.later[task.id];
        if (later > day) continue;
        const end = scheduled.get(task.id);
        const due = dateKey(task.deadline);
        if (end > now.getTime() && (!due || due > day || dateKey(new Date(end)) <= due)) continue;
        const missed = end && end <= now.getTime();
        const urgent = due && due <= day;
        const rank = urgent ? 0 : missed ? 1 : later ? 2 : due === tomorrow ? 3 : due ? 5 : 4;
        const label = urgent ? (due < dateKey(now) ? 'Overdue' : viewingToday ? 'Due today' : 'Due tomorrow')
            : missed ? 'Time block ended' : later ? (viewingToday ? 'Reminder' : 'Reminder for tomorrow')
            : due === tomorrow && viewingToday ? 'Due tomorrow'
            : due ? 'Due ' + new Date(due + 'T12:00').toLocaleDateString([], { month: 'short', day: 'numeric' })
            : 'No date';
        rows.push({ task, rank, label, due });
    }
    return rows.sort((a, b) => a.rank - b.rank || a.due.localeCompare(b.due)
        || String(a.task.created_at || '').localeCompare(String(b.task.created_at || '')));
}

export function nextOpening(entries, date, now, duration) {
    const start = new Date(date);
    start.setHours(9, 0, 0, 0);
    if (dateKey(date) === dateKey(now)) start.setTime(Math.ceil(now.getTime() / 900000) * 900000);
    for (const entry of entries) {
        if (entry.start.getTime() >= start.getTime() + duration * 60000) break;
        if (entry.end > start) start.setTime(entry.end.getTime());
    }
    return start;
}

export function deadlineCountdown(deadline, now) {
    if (!deadline) return null;
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(deadline);
    const due = new Date(dateOnly ? deadline + 'T23:59:59.999' : deadline);
    const hours = (due - now) / 3600000;
    if (!Number.isFinite(hours)) return null;
    if (hours <= 0) return { overdue: true };
    if (hours >= 24) return { value: Math.floor(hours / 24), unit: 'days' };
    return { value: hours < 1 ? '<1' : Math.floor(hours), unit: 'hrs' };
}
