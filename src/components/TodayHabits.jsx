/* eslint-disable react-hooks/exhaustive-deps */
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import { BarButton, PlusGlyph, ProgressDial, WeekBand } from '../ui';
import HabitCard from './HabitCard';
import HabitModal from './HabitModal';
import HabitNotesModal from './HabitNotesModal';
import SeedProgressList from './SeedProgressList';
import { getCurrentTimeValue } from './habitValueUtils';
import { useHabit } from '../context/HabitContext';
import { toLocalDateKey } from '../utils/scheduleOccurrences';
import { confirmAction } from '../utils/confirm';
const TIME_SECTIONS = [
    { key: 'morning', label: 'Morning' },
    { key: 'afternoon', label: 'Afternoon' },
    { key: 'evening', label: 'Evening' },
    { key: 'night', label: 'Night' },
    { key: 'anytime', label: 'Anytime' },
];
// The day's light hours on one side, its quiet ones on the other.
const COLUMNS = [['morning', 'afternoon'], ['evening', 'night', 'anytime']];
const REFLECTION_TAGS = {
    completed: ['easy', 'proud', 'focused', 'tired'],
    missed: ['forgot', 'busy', 'low energy', 'too hard'],
};
const TodayHabits = ({ actionsSlot = null }) => {
    const [showModal, setShowModal] = useState(false);
    const [editingHabit, setEditingHabit] = useState(null);
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [historyHabit, setHistoryHabit] = useState(null);
    const [pendingReflection, setPendingReflection] = useState(null);
    const {
        habits,
        addHabit,
        updateHabit,
        deleteHabit,
        logHabit,
        getHabitLog,
        canLogHabitDate,
        getHabitsForDate,
        getHabitStreak,
        getHabitNoteHistory,
        getSeedInsight,
    } = useHabit();
    const selectedDateStr = toLocalDateKey(selectedDate);
    const today = new Date();
    const todayStr = toLocalDateKey(today);
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const yesterdayStr = toLocalDateKey(yesterday);
    const canEditSelectedDate = canLogHabitDate(selectedDateStr);
    const lockedReason = 'Only today and yesterday can be edited.';
    const todayHabits = getHabitsForDate(selectedDate);
    const [dismissedBackfillIds, setDismissedBackfillIds] = useState([]);
    const reviewStorageKey = `habit-yesterday-review-dismissed-${todayStr}`;
    useEffect(() => {
        try {
            setDismissedBackfillIds(JSON.parse(localStorage.getItem(reviewStorageKey) || '[]'));
        } catch {
            setDismissedBackfillIds([]);
        }
    }, [reviewStorageKey]);
    const weekDates = useMemo(() => {
        const start = new Date(today);
        start.setDate(today.getDate() - ((today.getDay() + 6) % 7));
        return Array.from({ length: 7 }, (_, index) => {
            const date = new Date(start);
            date.setDate(start.getDate() + index);
            return date;
        });
    }, []);
    const seedEntries = useMemo(() => (
        habits
            .filter((habit) => habit.is_seed)
            .map((habit) => ({ habit, insight: getSeedInsight(habit.id) }))
            .filter((entry) => entry.insight)
    ), [habits, getSeedInsight]);
    const seedInsightByHabitId = useMemo(() => {
        const map = {};
        seedEntries.forEach(({ habit, insight }) => {
            map[habit.id] = insight;
        });
        return map;
    }, [seedEntries]);
    const yesterdayReviewHabits = useMemo(() => (
        getHabitsForDate(yesterday)
            .filter((habit) => !habit.created_at || toLocalDateKey(new Date(habit.created_at)) <= yesterdayStr)
            .filter((habit) => !getHabitLog(habit.id, yesterdayStr)?.completed)
            .filter((habit) => !dismissedBackfillIds.includes(habit.id))
    ), [dismissedBackfillIds, getHabitLog, getHabitsForDate, yesterday, yesterdayStr]);
    const groupedHabits = useMemo(() => {
        const groups = {};
        todayHabits.forEach((habit) => {
            const key = habit.time_of_day || 'anytime';
            if (!groups[key]) groups[key] = [];
            groups[key].push(habit);
        });
        return groups;
    }, [todayHabits]);
    const columns = COLUMNS
        .map((keys) => TIME_SECTIONS.filter((section) => keys.includes(section.key) && groupedHabits[section.key]?.length))
        .filter((sections) => sections.length > 0);
    const dismissYesterdayReview = (habitId) => {
        setDismissedBackfillIds((prev) => {
            const next = Array.from(new Set([...prev, habitId]));
            localStorage.setItem(reviewStorageKey, JSON.stringify(next));
            return next;
        });
    };
    const getCompletionValue = (habit) => (
        habit.type === 'time'
            ? getCurrentTimeValue()
            : habit.type === 'score'
                ? 3
            : habit.type === 'count' || habit.type === 'duration'
                ? (habit.target || 1)
                : 1
    );
    const handleBackfillDone = async (habit) => {
        await logHabit(habit.id, yesterdayStr, getCompletionValue(habit), true);
        dismissYesterdayReview(habit.id);
    };
    const handleLog = async (habitId, value, completed) => {
        if (!canEditSelectedDate) return;
        const savedLog = await logHabit(habitId, selectedDateStr, value, completed);
        const habit = habits.find((item) => item.id === habitId);
        if (habit && (completed || Number(value || 0) <= 0)) {
            setPendingReflection({
                habitId,
                habitName: habit.name,
                date: selectedDateStr,
                completed,
                value,
                notes: savedLog?.notes || '',
            });
        }
    };
    const handleSaveNote = (habitId, notes) => {
        if (!canEditSelectedDate) return;
        const existingLog = getHabitLog(habitId, selectedDateStr);
        logHabit(
            habitId,
            selectedDateStr,
            existingLog?.value || 0,
            existingLog?.completed || false,
            { notes }
        );
    };
    const handleSave = (habitData) => {
        if (habitData.id) updateHabit(habitData.id, habitData);
        else addHabit(habitData);
        setShowModal(false);
        setEditingHabit(null);
    };
    const handleDelete = (habitId) => {
        if (confirmAction('Are you sure you want to delete this habit?')) {
            deleteHabit(habitId);
        }
    };
    const handleReflection = async (tag) => {
        if (!pendingReflection) return;
        const existingLog = getHabitLog(pendingReflection.habitId, pendingReflection.date);
        const currentNotes = existingLog?.notes || pendingReflection.notes || '';
        const reflectionLine = `Reflection: ${tag}`;
        const nextNotes = currentNotes ? `${currentNotes}\n${reflectionLine}` : reflectionLine;
        await logHabit(
            pendingReflection.habitId,
            pendingReflection.date,
            existingLog?.value ?? pendingReflection.value,
            existingLog?.completed ?? pendingReflection.completed,
            { notes: nextNotes }
        );
        setPendingReflection(null);
    };
    return (
        <div className="habit-today">
            {actionsSlot && createPortal(
                <BarButton
                    icon={PlusGlyph}
                    tone="primary"
                    label="New habit"
                    text="New habit"
                    onClick={() => {
                        setEditingHabit(null);
                        setShowModal(true);
                    }}
                />,
                actionsSlot,
            )}
            <WeekBand
                label="Day"
                selected={weekDates.findIndex((date) => toLocalDateKey(date) === selectedDateStr)}
                onSelect={(index) => setSelectedDate(new Date(weekDates[index]))}
                days={weekDates.map((date) => {
                    const key = toLocalDateKey(date);
                    const due = getHabitsForDate(date);
                    const done = due.filter((habit) => getHabitLog(habit.id, key)?.completed).length;
                    const future = key > todayStr;
                    return {
                        key,
                        future,
                        today: key === todayStr,
                        weekday: date.toLocaleDateString([], { weekday: 'short' }),
                        label: `${date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}${future ? '' : `, ${done} of ${due.length} done`}`,
                        content: <ProgressDial value={due.length && !future ? done / due.length : 0} tone="emerald">{date.getDate()}</ProgressDial>,
                    };
                })}
            />
            {seedEntries.length > 0 && (
                <SeedProgressList
                    seeds={seedEntries}
                    selectedDateStr={selectedDateStr}
                    canCheckSelectedDate={canEditSelectedDate}
                    onQuickCheck={(habit) => handleLog(habit.id, getCompletionValue(habit), true)}
                    onQuickMiss={(habit) => handleLog(habit.id, 0, false)}
                />
            )}
            <AnimatePresence>
                {yesterdayReviewHabits.length > 0 && (
                    <Motion.section
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        className="habit-panel"
                    >
                        <header className="section-head">
                            <h2>Log yesterday?</h2>
                            <button type="button" onClick={() => setSelectedDate(new Date(yesterday))} className="habit-link">View the day</button>
                        </header>
                        {yesterdayReviewHabits.slice(0, 4).map((habit) => (
                            <div key={habit.id} className="habit-review">
                                <span>{habit.name}</span>
                                <button type="button" onClick={() => dismissYesterdayReview(habit.id)}>Missed</button>
                                <button type="button" className="is-primary" onClick={() => handleBackfillDone(habit)}>Done</button>
                            </div>
                        ))}
                        {yesterdayReviewHabits.length > 4 && <p className="habit-panel__more">{yesterdayReviewHabits.length - 4} more</p>}
                    </Motion.section>
                )}
            </AnimatePresence>
            {!canEditSelectedDate && (
                <p className="habit-readonly">
                    {selectedDateStr > todayStr ? 'This day is still ahead.' : 'Past days are read-only.'}{' '}
                    <button type="button" className="habit-link" onClick={() => setSelectedDate(new Date())}>Back to today</button>
                </p>
            )}
            <AnimatePresence>
                {pendingReflection && (
                    <Motion.section
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        className="habit-panel habit-reflection"
                    >
                        <p>How did {pendingReflection.habitName} feel?</p>
                        <div>
                            {(pendingReflection.completed ? REFLECTION_TAGS.completed : REFLECTION_TAGS.missed).map((tag) => (
                                <button key={tag} type="button" className="sun-raised" onClick={() => handleReflection(tag)}>{tag}</button>
                            ))}
                            <button type="button" className="habit-link" onClick={() => setPendingReflection(null)}>Skip</button>
                        </div>
                    </Motion.section>
                )}
            </AnimatePresence>
            {todayHabits.length === 0 ? (
                <section className="habit-empty">
                    <ProgressDial><Plus strokeWidth={2} /></ProgressDial>
                    <h2>{habits.length ? 'Nothing planned for this day' : 'No habits yet'}</h2>
                    <button
                        type="button"
                        onClick={() => {
                            setEditingHabit(null);
                            setShowModal(true);
                        }}
                        className="ui-button ui-button--accent"
                    >
                        New Habit
                    </button>
                </section>
            ) : (
                <div className="habit-columns">
                    {columns.map((sections) => (
                        <div key={sections[0].key} className="habit-column">
                            {sections.map((section) => (
                                <section key={section.key} aria-labelledby={`habits-${section.key}`}>
                                    <header className="section-head">
                                        <h2 id={`habits-${section.key}`}>{section.label}</h2>
                                    </header>
                                    <div className="habit-group">
                                        {groupedHabits[section.key].map((habit) => {
                                            const seedInsight = seedInsightByHabitId[habit.id] || null;
                                            const seedEnded = Boolean(seedInsight?.ended);
                                            return (
                                                <HabitCard
                                                    key={habit.id}
                                                    habit={habit}
                                                    log={getHabitLog(habit.id, selectedDateStr)}
                                                    onLog={handleLog}
                                                    onSaveNote={handleSaveNote}
                                                    noteCount={getHabitNoteHistory(habit.id).length}
                                                    onViewNotes={() => setHistoryHabit(habit)}
                                                    onEdit={(selectedHabit) => {
                                                        setEditingHabit(selectedHabit);
                                                        setShowModal(true);
                                                    }}
                                                    onDelete={handleDelete}
                                                    streak={getHabitStreak(habit.id)}
                                                    seedInsight={seedInsight}
                                                    disabled={!canEditSelectedDate || seedEnded}
                                                    disabledReason={seedEnded ? 'This seed ended after 4 missed days. Replant a new seed to restart.' : lockedReason}
                                                />
                                            );
                                        })}
                                    </div>
                                </section>
                            ))}
                        </div>
                    ))}
                </div>
            )}
            <HabitModal
                isOpen={showModal}
                onClose={() => {
                    setShowModal(false);
                    setEditingHabit(null);
                }}
                onSave={handleSave}
                habit={editingHabit}
            />
            <HabitNotesModal
                isOpen={Boolean(historyHabit)}
                onClose={() => setHistoryHabit(null)}
                habit={historyHabit}
                entries={historyHabit ? getHabitNoteHistory(historyHabit.id) : []}
            />
        </div>
    );
};
export default TodayHabits;
