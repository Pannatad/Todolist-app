import { useState } from 'react';
import { DateLeaf, WeekBand } from '../ui';
import { toLocalDateKey } from '../utils/scheduleOccurrences';
import { dueDistance } from '../utils/dayDial';
import { getColorForSubject } from '../constants/subjects';

const MARKS = 4;
const dayFor = (key) => new Date(`${key}T12:00:00`);

const relativeDay = (key, todayKey) => {
    const distance = dueDistance(key, todayKey);
    return distance.replace(/^Due /, '');
};

/** The week on one band, and what is due hanging from its days below. */
const TaskWeek = ({ weekDays, tasksByDay, overdueTasks, unscheduledTasks, today, renderRows }) => {
    // Choosing a day narrows the list to it; choosing it again brings the week back.
    const [chosen, setChosen] = useState(null);
    const todayKey = toLocalDateKey(today);
    const keys = weekDays.map(toLocalDateKey);
    const selected = keys.indexOf(chosen);
    const chosenDay = selected >= 0 ? weekDays[selected] : null;

    const late = new Map();
    overdueTasks.forEach((task) => {
        const key = toLocalDateKey(task.deadline);
        late.set(key, [...(late.get(key) || []), task]);
    });
    const days = (chosenDay ? [chosen] : [...late.keys(), ...keys.filter((key) => !late.has(key))])
        .map((key) => ({ key, tasks: [...(late.get(key) || []), ...(tasksByDay[key] || [])] }))
        .filter((day) => day.tasks.length > 0);
    const loose = chosenDay ? [] : unscheduledTasks;

    return (
        <div className="task-week">
            <WeekBand
                label="Day"
                selected={selected}
                onSelect={(index) => setChosen(index === selected ? null : keys[index])}
                days={weekDays.map((day, index) => {
                    const key = keys[index];
                    const due = [...(late.get(key) || []), ...(tasksByDay[key] || [])];
                    return {
                        key,
                        today: key === todayKey,
                        weekday: day.toLocaleDateString([], { weekday: 'short' }),
                        label: `${day.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}, ${due.length} due`,
                        content: (
                            <>
                                <span className="week-band__date">{day.getDate()}</span>
                                <span className="week-band__marks" aria-hidden="true">
                                    {due.slice(0, MARKS).map((task) => <i key={task.id} className="tone-dot" data-tone={getColorForSubject(task.subject).tone} />)}
                                </span>
                            </>
                        ),
                    };
                })}
            />
            {days.length + loose.length > 0 ? (
                <ol className="day-band on-band" role="list">
                    {days.map(({ key, tasks }) => (
                        <li key={key} className="day-band__day">
                            <DateLeaf date={dayFor(key)} late={key < todayKey} />
                            <div className="day-band__body">
                                <h3 className="day-band__title">
                                    {dayFor(key).toLocaleDateString([], { weekday: 'long' })}
                                    <span className={key < todayKey ? 'is-late' : key === todayKey ? 'is-today' : undefined}>{relativeDay(key, todayKey)}</span>
                                </h3>
                                {renderRows(tasks, 'time')}
                            </div>
                        </li>
                    ))}
                    {loose.length > 0 && (
                        <li className="day-band__day">
                            <DateLeaf />
                            <div className="day-band__body">
                                <h3 className="day-band__title">No date</h3>
                                {renderRows(loose, 'date')}
                            </div>
                        </li>
                    )}
                </ol>
            ) : (
                <p className="task-week__quiet">
                    {chosenDay ? `Nothing due ${chosenDay.toLocaleDateString([], { weekday: 'long' })}.` : 'Nothing due this week.'}
                </p>
            )}
            {chosenDay && <button type="button" className="ui-text-button task-week__all" onClick={() => setChosen(null)}>Show the whole week</button>}
        </div>
    );
};

export default TaskWeek;
