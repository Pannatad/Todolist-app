import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { DateLeaf, WeekNav } from '../ui';
import { useLearning } from '../context/LearningContext';
import { getScheduleItemsForDate, toLocalDateKey } from '../utils/scheduleOccurrences';
import { isTaskActive } from '../utils/taskState';
import ScheduleEventModal from './ScheduleEventModal';
import TaskEditModal from './TaskEditModal';
import { getItemTone, getMonday } from './weeklyPlanUtils';
import { shortTime, spellMinutes } from '../utils/dayDial';
import { formatWeekRange } from '../utils/weekRange';
import './weekly-plan.css';

/** One line of a day: when, what, and for how long. Tasks can be ticked off here. */
const PlanEntry = ({ item, now, done, onOpen, onComplete }) => {
    const isTask = item.type === 'task';
    const time = item.displayTime ? new Date(item.displayTime) : null;
    const over = Boolean(time) && time.getTime() + (isTask ? 0 : item.duration * 60000) <= now;
    const text = (
        <>
            <span className="plan-entry__text">
                <strong>{item.title}</strong>
                {item.label && item.label !== item.title && item.label !== 'Other' && <span>{item.label}</span>}
            </span>
            <span className="plan-entry__length">{isTask ? (over ? 'Late' : 'Due') : spellMinutes(item.duration)}</span>
        </>
    );
    return (
        <div className={`plan-entry${done ? ' is-done' : over ? (isTask ? ' is-late' : ' is-past') : ''}`} {...getItemTone(item)}>
            <span className="plan-entry__time">{time && !Number.isNaN(time.getTime()) ? shortTime(time) : ''}</span>
            {isTask ? (
                <button type="button" className="task-check raised-check" aria-pressed={done} onClick={() => onComplete(item)} aria-label={`Complete ${item.title}`}>
                    <span>{done && <Check size={14} strokeWidth={3} aria-hidden="true" />}</span>
                </button>
            ) : <span className="plan-entry__mark" aria-hidden="true"><i className="tone-dot" /></span>}
            {onOpen
                ? <button type="button" className="plan-entry__open" onClick={() => onOpen(item)}>{text}</button>
                : <div className="plan-entry__open">{text}</div>}
        </div>
    );
};

const WeeklyPlan = ({ tasks = [], scheduleItems = [], onCompleteTask, onDeleteScheduleItem, onDeleteTask, onUpdateScheduleItem, onUpdateTask, weekSlot = null }) => {
    const [weekOffset, setWeekOffset] = useState(0);
    const [typeFilter, setTypeFilter] = useState('all');
    const [subjectFilter, setSubjectFilter] = useState('all');
    const [editingScheduleItem, setEditingScheduleItem] = useState(null);
    const [editingTask, setEditingTask] = useState(null);
    const [completingIds, setCompletingIds] = useState(() => new Set());
    const { getTimetableForDay } = useLearning();

    const weekDates = useMemo(() => {
        const start = getMonday(new Date());
        start.setDate(start.getDate() + weekOffset * 7);

        return Array.from({ length: 7 }, (_, index) => {
            const date = new Date(start);
            date.setDate(start.getDate() + index);
            return date;
        });
    }, [weekOffset]);

    const weekItems = useMemo(() => {
        return weekDates.flatMap((date) => {
            const dateKey = toLocalDateKey(date);
            const dayTasks = tasks
                .filter((task) => task.deadline && isTaskActive(task) && toLocalDateKey(task.deadline) === dateKey)
                .map((task) => ({
                    ...task,
                    type: 'task',
                    date,
                    dateKey,
                    displayTime: task.deadline,
                    duration: task.estimatedTime || task.estimated_time || 30,
                    label: task.subject || 'Other',
                }));

            const daySchedule = getScheduleItemsForDate(scheduleItems, date).map((item) => ({
                ...item,
                type: 'schedule',
                date,
                dateKey,
                displayTime: item.displayTime || item.startTime || item.start_time,
                duration: item.duration || 60,
                label: item.category || 'Schedule',
            }));

            const dayLearning = getTimetableForDay(date.getDay(), date).map((slot, index) => {
                const [startH = 9, startM = 0] = (slot.start || '09:00').split(':').map(Number);
                const [endH = startH + 1, endM = startM] = (slot.end || '10:00').split(':').map(Number);
                const startDate = new Date(date);
                startDate.setHours(startH, startM, 0, 0);
                const duration = Math.max(15, (endH * 60 + endM) - (startH * 60 + startM));

                return {
                    ...slot,
                    id: `learning-${slot.pathId}-${dateKey}-${slot.start || 'slot'}-${index}`,
                    type: 'learning',
                    title: slot.pathName,
                    date,
                    dateKey,
                    displayTime: startDate.toISOString(),
                    duration,
                    label: slot.pathName || 'Learning',
                    category: 'Learning',
                };
            });

            return [...dayTasks, ...daySchedule, ...dayLearning].sort((a, b) => (
                new Date(a.displayTime || 0) - new Date(b.displayTime || 0)
            ));
        });
    }, [getTimetableForDay, scheduleItems, tasks, weekDates]);

    const subjects = useMemo(() => {
        const labels = weekItems.map((item) => item.label).filter(Boolean);
        return [...new Set(labels)].sort();
    }, [weekItems]);

    const visibleItems = useMemo(() => (
        weekItems.filter((item) => (
            (typeFilter === 'all' || item.type === typeFilter) &&
            (subjectFilter === 'all' || item.label === subjectFilter)
        ))
    ), [subjectFilter, typeFilter, weekItems]);

    const itemsByDate = useMemo(() => {
        const grouped = Object.fromEntries(weekDates.map((date) => [toLocalDateKey(date), []]));
        visibleItems.forEach((item) => {
            if (!grouped[item.dateKey]) grouped[item.dateKey] = [];
            grouped[item.dateKey].push(item);
        });
        return grouped;
    }, [visibleItems, weekDates]);

    const now = new Date();
    const todayKey = toLocalDateKey(now);

    const handleItemClick = (item) => {
        if (item.type === 'task') {
            setEditingTask(item);
            return;
        }

        if (item.type === 'schedule') {
            setEditingScheduleItem(item);
        }
    };

    const handleSaveScheduleItem = (eventData) => (
        onUpdateScheduleItem?.(eventData.id, eventData)
    );

    const completeTask = (item) => {
        setCompletingIds((current) => new Set(current).add(item.id));
        window.setTimeout(() => onCompleteTask?.(item.id), 380);
    };

    return (
        <div className="plan-list">
            {weekSlot && createPortal(
                <WeekNav
                    label={formatWeekRange(weekDates)}
                    onMove={(amount) => setWeekOffset((current) => current + amount)}
                    onToday={weekOffset === 0 ? null : () => setWeekOffset(0)}
                />,
                weekSlot
            )}
            <div className="plan-list__filters">
                <label className="pill-select">
                    <span className="sr-only">Show</span>
                    <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                        <option value="all">Everything</option>
                        <option value="task">Tasks</option>
                        <option value="schedule">Events</option>
                        <option value="learning">Learning</option>
                    </select>
                    <ChevronDown size={14} strokeWidth={2.4} aria-hidden="true" />
                </label>
                {subjects.length > 1 && (
                    <label className="pill-select">
                        <span className="sr-only">Category</span>
                        <select value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)}>
                            <option value="all">All categories</option>
                            {subjects.map((subject) => (
                                <option key={subject} value={subject}>{subject}</option>
                            ))}
                        </select>
                        <ChevronDown size={14} strokeWidth={2.4} aria-hidden="true" />
                    </label>
                )}
            </div>

            <div className="plan-list__week">
                {[weekDates.slice(0, 4), weekDates.slice(4)].map((dates) => (
                    <ol key={toLocalDateKey(dates[0])} className="day-band on-band" role="list">
                        {dates.map((date) => {
                            const dateKey = toLocalDateKey(date);
                            const dayItems = itemsByDate[dateKey] || [];
                            const isToday = dateKey === todayKey;
                            const note = [isToday && 'today', !dayItems.length && 'free'].filter(Boolean).join(', ');
                            return (
                                <li key={dateKey} className="day-band__day">
                                    <DateLeaf date={date} />
                                    <div className="day-band__body">
                                        <h3 className="day-band__title">
                                            {date.toLocaleDateString([], { weekday: 'long' })}
                                            {note && <span className={isToday ? 'is-today' : undefined}>{note}</span>}
                                        </h3>
                                        {dayItems.map((item) => (
                                            <PlanEntry key={`${item.type}-${item.id}-${item.dateKey}`} item={item} now={now} done={completingIds.has(item.id)}
                                                onOpen={item.type === 'learning' ? null : handleItemClick} onComplete={completeTask} />
                                        ))}
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                ))}
            </div>

            <ScheduleEventModal
                isOpen={Boolean(editingScheduleItem)}
                onClose={() => setEditingScheduleItem(null)}
                onSave={handleSaveScheduleItem}
                onDelete={onDeleteScheduleItem}
                event={editingScheduleItem}
            />

            <TaskEditModal
                isOpen={Boolean(editingTask)}
                onClose={() => setEditingTask(null)}
                onDelete={onDeleteTask}
                onSave={onUpdateTask}
                task={editingTask}
            />
        </div>
    );
};

export default WeeklyPlan;
