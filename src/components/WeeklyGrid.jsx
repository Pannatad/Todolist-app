import React, { useState } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useHabit } from '../context/HabitContext';
import { toLocalDateKey } from '../utils/scheduleOccurrences';
import { formatShortTimeValue, getCurrentTimeValue } from './habitValueUtils';
import { SCORE_MAX } from './habitModalUtils';

const getWeekDates = (offset) => {
    const monday = new Date();
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + (offset * 7));
    return Array.from({ length: 7 }, (_, index) => {
        const date = new Date(monday);
        date.setDate(monday.getDate() + index);
        return date;
    });
};

const isScheduledOn = (habit, date) => habit.frequency === 'daily' || Boolean(habit.schedule_days?.includes(date.getDay()));

/** What pressing a day does: check it, log the time, step the score, or meet the target. */
const nextLog = (habit, log) => {
    if (habit.type === 'score') {
        const score = Number(log?.value) || 0;
        return score >= SCORE_MAX ? [0, false] : [score + 1, true];
    }
    if (log?.completed) return [0, false];
    if (habit.type === 'time') return [getCurrentTimeValue(), true];
    return [habit.type === 'check' || habit.type === 'avoid' ? 1 : habit.target, true];
};

const describe = (habit, log) => {
    if (!log?.completed) return 'not done';
    if (habit.type === 'time') return `logged at ${formatShortTimeValue(log.value)}`;
    if (habit.type === 'score') return `score ${log.value} of ${SCORE_MAX}`;
    return 'done';
};

const WeeklyGrid = () => {
    const [weekOffset, setWeekOffset] = useState(0);
    const { habits, logHabit, getHabitLog, canLogHabitDate } = useHabit();
    const weekDates = getWeekDates(weekOffset);
    const todayKey = toLocalDateKey(new Date());
    const short = (date) => date.toLocaleDateString([], { month: 'short', day: 'numeric' });

    if (habits.length === 0) return <p className="habit-readonly">No habits yet.</p>;

    return (
        <section className="habit-week" aria-labelledby="habit-week-heading">
            <header className="section-head">
                <h2 id="habit-week-heading">{weekOffset === 0 ? 'This week' : `${short(weekDates[0])} to ${short(weekDates[6])}`}</h2>
                <div className="habit-week__nav">
                    {weekOffset !== 0 && <button type="button" className="habit-link" onClick={() => setWeekOffset(0)}>This week</button>}
                    <button type="button" onClick={() => setWeekOffset((week) => week - 1)} aria-label="Previous week"><ChevronLeft size={20} /></button>
                    <button type="button" onClick={() => setWeekOffset((week) => week + 1)} disabled={weekOffset >= 0} aria-label="Next week"><ChevronRight size={20} /></button>
                </div>
            </header>

            <div className="habit-week__days" aria-hidden="true">
                {weekDates.map((date) => (
                    <span key={date.toISOString()} className={toLocalDateKey(date) === todayKey ? 'is-today' : undefined}>
                        {date.toLocaleDateString([], { weekday: 'short' })}
                        <strong>{date.getDate()}</strong>
                    </span>
                ))}
            </div>

            {habits.map((habit) => {
                const days = weekDates.map((date) => ({ date, log: getHabitLog(habit.id, date), scheduled: isScheduledOn(habit, date) }));
                const scheduled = days.filter((day) => day.scheduled);
                return (
                    <div key={habit.id} className="habit-week__row" data-tone={habit.color || 'slate'}>
                        <div className="habit-week__name">
                            <h3>{habit.name}</h3>
                            <span>{scheduled.filter((day) => day.log?.completed).length} of {scheduled.length}</span>
                        </div>
                        <div className="habit-week__run">
                            {days.map(({ date, log, scheduled: planned }, index) => {
                                const kept = Boolean(log?.completed);
                                const editable = planned && canLogHabitDate(date);
                                const day = date.toLocaleDateString([], { weekday: 'long' });
                                const key = toLocalDateKey(date);
                                const className = `habit-cell${kept ? ' is-kept' : ''}${kept && days[index - 1]?.log?.completed ? ' joins-before' : ''}${kept && days[index + 1]?.log?.completed ? ' joins-after' : ''}${!planned ? ' is-off' : ''}`;
                                const mark = !kept ? null
                                    : habit.type === 'time' ? formatShortTimeValue(log.value)
                                        : habit.type === 'score' ? log.value : <Check size={16} strokeWidth={2.8} />;
                                return (
                                    <button key={key} type="button" className={className} disabled={!editable}
                                        aria-label={`${habit.name}, ${day}: ${planned ? describe(habit, log) : 'not scheduled'}`}
                                        title={!planned ? 'Not scheduled' : editable ? undefined : key > todayKey ? undefined : 'Only today and yesterday can be edited.'}
                                        onClick={() => logHabit(habit.id, key, ...nextLog(habit, log))}>
                                        <span>{mark}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                );
            })}
        </section>
    );
};

export default WeeklyGrid;
