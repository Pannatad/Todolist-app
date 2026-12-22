import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ListFilter } from 'lucide-react';
import { useLearning } from '../context/LearningContext';
import { MenuButton, WeekBand } from '../ui';
import { formatStudyTime } from './learningTrackerUtils';

// Weekday numbers from Monday, as the timetable stores them.
const DAYS = [1, 2, 3, 4, 5, 6, 0];

const toMinutes = (time) => {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
};

// Monday of the week containing the given date.
const getMonday = (value) => {
    const date = new Date(value);
    const day = date.getDay();
    date.setDate(date.getDate() - day + (day === 0 ? -6 : 1));
    date.setHours(0, 0, 0, 0);
    return date;
};

const TimetableSummary = () => {
    const { getAllTimetableEntries, getTimetableForDay } = useLearning();
    const [hiddenPaths, setHiddenPaths] = useState(() => new Set());
    const [weekOffset, setWeekOffset] = useState(0);
    const [selectedIndex, setSelectedIndex] = useState(null);

    const allEntries = useMemo(() => getAllTimetableEntries(), [getAllTimetableEntries]);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const weekDates = useMemo(() => {
        const monday = getMonday(new Date());
        monday.setDate(monday.getDate() + weekOffset * 7);
        return DAYS.map((_, index) => {
            const date = new Date(monday);
            date.setDate(monday.getDate() + index);
            return date;
        });
    }, [weekOffset]);

    const pathsWithSlots = useMemo(() => {
        const byId = new Map();
        allEntries.forEach((entry) => {
            if (!byId.has(entry.pathId)) byId.set(entry.pathId, { id: entry.pathId, name: entry.pathName });
        });
        return [...byId.values()];
    }, [allEntries]);

    const daySlots = useMemo(() => DAYS.map((day, index) => (
        getTimetableForDay(day, weekDates[index])
            .filter((entry) => !hiddenPaths.has(entry.pathId))
            .sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
    )), [getTimetableForDay, weekDates, hiddenPaths]);

    if (allEntries.length === 0) {
        return null;
    }

    const todayIndex = weekDates.findIndex((date) => date.getTime() === today.getTime());
    const firstBusyIndex = daySlots.findIndex((slots) => slots.length > 0);
    const activeIndex = selectedIndex ?? (todayIndex >= 0 ? todayIndex : Math.max(firstBusyIndex, 0));
    const activeSlots = daySlots[activeIndex] || [];
    const weekMinutes = daySlots.flat().reduce((sum, slot) => sum + toMinutes(slot.end) - toMinutes(slot.start), 0);
    const weekLabel = weekOffset === 0
        ? 'This week'
        : `${weekDates[0].toLocaleDateString([], { month: 'short', day: 'numeric' })} to ${weekDates[6].toLocaleDateString([], { month: 'short', day: 'numeric' })}`;

    const changeWeek = (offset) => {
        setWeekOffset((value) => value + offset);
        setSelectedIndex(null);
    };

    const togglePath = (pathId) => {
        setHiddenPaths((current) => {
            const next = new Set(current);
            if (next.has(pathId)) next.delete(pathId);
            else next.add(pathId);
            return next;
        });
    };

    return (
        <section aria-labelledby="study-week-heading">
            <header className="section-head">
                <h2 id="study-week-heading">Study schedule</h2>
                <div className="study-week__nav">
                    <span>{weekLabel}{weekMinutes > 0 ? `, ${formatStudyTime(weekMinutes)}` : ''}</span>
                    {weekOffset !== 0 && <button type="button" className="is-text" onClick={() => changeWeek(-weekOffset)}>Today</button>}
                    <button type="button" onClick={() => changeWeek(-1)} aria-label="Previous week"><ChevronLeft size={20} /></button>
                    <button type="button" onClick={() => changeWeek(1)} aria-label="Next week"><ChevronRight size={20} /></button>
                    {pathsWithSlots.length > 1 && (
                        <MenuButton
                            icon={ListFilter}
                            label="Show paths"
                            sections={[{
                                title: 'Show',
                                items: pathsWithSlots.map((path) => ({
                                    id: path.id,
                                    label: path.name,
                                    checked: !hiddenPaths.has(path.id),
                                    onSelect: () => togglePath(path.id),
                                })),
                            }]}
                        />
                    )}
                </div>
            </header>

            <WeekBand
                label="Study day"
                selected={activeIndex}
                onSelect={setSelectedIndex}
                days={weekDates.map((date, index) => {
                    const slots = daySlots[index];
                    return {
                        key: date.toISOString(),
                        today: index === todayIndex,
                        weekday: date.toLocaleDateString([], { weekday: 'short' }),
                        label: `${date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}, ${slots.length} study ${slots.length === 1 ? 'slot' : 'slots'}`,
                        content: (
                            <>
                                <span className="week-band__date">{date.getDate()}</span>
                                <span className="study-week__load" aria-hidden="true">
                                    {slots.map((slot, slotIndex) => (
                                        <i key={`${slot.pathId}-${slotIndex}`} data-tone={slot.pathColor || 'purple'}
                                            style={{ flexGrow: toMinutes(slot.end) - toMinutes(slot.start) }} />
                                    ))}
                                </span>
                            </>
                        ),
                    };
                })}
            />

            {activeSlots.length === 0 ? <p className="learning-quiet study-week__empty">No study time on {weekDates[activeIndex].toLocaleDateString([], { weekday: 'long' })}.</p> : (
                <ul className="study-week__slots" role="list">
                    {activeSlots.map((slot, index) => {
                        const minutes = toMinutes(slot.end) - toMinutes(slot.start);
                        return (
                            <li key={`${slot.pathId}-${slot.start}-${index}`} data-tone={slot.pathColor || 'purple'} style={{ flexGrow: Math.max(minutes, 45) }}>
                                <strong>{slot.pathName}</strong>
                                <span>{slot.start} to {slot.end}, {formatStudyTime(minutes)}</span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
};

export default TimetableSummary;
