import React, { useState } from 'react';
import TodayHabits from './TodayHabits';
import WeeklyGrid from './WeeklyGrid';
import { PageHeader, SegmentedControl } from '../ui';
import { useHabit } from '../context/HabitContext';
import './habits.css';

const HabitTracker = () => {
    const [activeView, setActiveView] = useState('today');
    // Today's list renders its add button into the navigation bar.
    const [actionsSlot, setActionsSlot] = useState(null);
    const { habits, getHabitsForDate, getHabitLog, getHabitStreak } = useHabit();

    const today = new Date();
    const due = getHabitsForDate(today);
    const done = due.filter((habit) => getHabitLog(habit.id, today)?.completed).length;
    const streak = habits.reduce((best, habit) => Math.max(best, getHabitStreak(habit.id).current), 0);
    const summary = [
        due.length > 0 && (done === due.length ? 'All done today' : `${done} of ${due.length} done today`),
        streak > 1 && `best streak ${streak} days`,
    ].filter(Boolean).join(', ');

    return (
        <div className="habit-screen">
            <PageHeader
                title="Habits"
                subtitle={summary}
                actions={activeView === 'today' ? <span ref={setActionsSlot} className="nav-bar__slot" /> : null}
            />

            <SegmentedControl
                items={[
                    { id: 'today', label: 'Today' },
                    { id: 'weekly', label: 'Week' },
                ]}
                value={activeView}
                onChange={setActiveView}
                ariaLabel="Habit view"
                className="page-segments"
            />

            {activeView === 'today' ? <TodayHabits actionsSlot={actionsSlot} /> : <WeeklyGrid />}
        </div>
    );
};

export default HabitTracker;
