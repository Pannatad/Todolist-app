import { Check, Clock3 } from 'lucide-react';
import { ESTIMATE_OPTIONS, formatEstimate, plannedMinutes, setTopTaskDone, updateTopTask } from '../../utils/dayPlan';
import AutoGrowField from './AutoGrowField';
import HeaderChecks from './HeaderChecks';
import TaskSteps from './TaskSteps';

const SLOTS = [
    { color: '#5856d6', placeholder: (day) => `What would make ${day} a win?` },
    { color: '#ff9500', placeholder: () => 'Second priority' },
    { color: '#30b0c7', placeholder: () => 'Third priority' },
];

const EstimateChip = ({ minutes, index, onChange }) => (
    <label className={`plan-chip${minutes ? ' has-value' : ''}`}>
        <Clock3 size={14} strokeWidth={2.4} aria-hidden="true" />
        <span>{minutes ? formatEstimate(minutes) : 'Add time'}</span>
        <select
            value={minutes || ''}
            onChange={(event) => onChange(Number(event.target.value) || 0)}
            aria-label={`Time for priority ${index + 1}`}
        >
            <option value="">No estimate</option>
            {ESTIMATE_OPTIONS.map((value) => <option key={value} value={value}>{formatEstimate(value)}</option>)}
        </select>
    </label>
);

/**
 * The day's three priorities. The first is the one that decides the day, so
 * it gets the big card; the other two sit side by side beneath it.
 */
const TopThree = ({ plan, isTomorrow = false, onEdit }) => {
    const day = isTomorrow ? 'tomorrow' : 'today';
    const total = plannedMinutes(plan);

    const onChangeTask = (index, changes) => onEdit((current) => updateTopTask(current, index, changes));
    const setTitle = (index, title) => onChangeTask(index, { title });
    // Every done switch goes through here so steps follow (and undo restores them).
    const toggleDone = (index) => onEdit((current) => setTopTaskDone(current, index, !current.topTasks[index]?.done));
    const [hero, ...rest] = plan.topTasks;
    const heroHasTitle = Boolean(hero.title.trim());
    const heroDone = hero.done && heroHasTitle;

    return (
        <section className="plan-section" aria-labelledby="top3-heading">
            <header className="plan-head">
                <h2 id="top3-heading">Top 3</h2>
                <span className="plan-head__end">
                    {total > 0 && <span>{formatEstimate(total)} planned</span>}
                    <HeaderChecks
                        label="Priorities done"
                        items={plan.topTasks.map((task, index) => {
                            const hasTitle = Boolean(task.title.trim());
                            return {
                                key: task.id,
                                color: SLOTS[index].color,
                                checked: hasTitle && task.done,
                                disabled: !hasTitle,
                                label: hasTitle ? `${task.done ? 'Uncheck' : 'Check off'} ${task.title}` : `Priority ${index + 1} is empty`,
                                onToggle: () => toggleDone(index),
                            };
                        })}
                    />
                </span>
            </header>

            <div className={`top3-hero${heroDone ? ' is-done' : ''}`}>
                <span className="top3-hero__eyebrow">
                    <span className="top3-num" aria-hidden="true">1</span>
                    Most important
                </span>
                <AutoGrowField
                    className="top3-field top3-hero__field"
                    value={hero.title}
                    onChange={(title) => setTitle(0, title)}
                    placeholder={SLOTS[0].placeholder(day)}
                    aria-label="Priority 1"
                />
                {heroHasTitle && <TaskSteps task={hero} index={0} onEdit={onEdit} />}
                <div className="top3-hero__foot">
                    <EstimateChip minutes={hero.minutes} index={0} onChange={(minutes) => onChangeTask(0, { minutes })} />
                    {heroHasTitle && (
                        <button
                            type="button"
                            className="top3-done"
                            onClick={() => toggleDone(0)}
                            aria-pressed={heroDone}
                        >
                            <span className="top3-done__mark" aria-hidden="true"><Check size={13} strokeWidth={3.2} /></span>
                            {heroDone ? 'Done' : 'Mark done'}
                        </button>
                    )}
                </div>
            </div>

            <div className="top3-tiles">
                {rest.map((task, offset) => {
                    const index = offset + 1;
                    const hasTitle = Boolean(task.title.trim());
                    const done = task.done && hasTitle;
                    return (
                        <div key={task.id} className={`top3-tile${done ? ' is-done' : ''}`} style={{ '--slot': SLOTS[index].color }}>
                            <span className="top3-num" aria-hidden="true">{index + 1}</span>
                            <AutoGrowField
                                className="top3-field top3-tile__field"
                                value={task.title}
                                onChange={(title) => setTitle(index, title)}
                                placeholder={SLOTS[index].placeholder(day)}
                                aria-label={`Priority ${index + 1}`}
                            />
                            {hasTitle && <TaskSteps task={task} index={index} onEdit={onEdit} />}
                            <div className="top3-tile__foot">
                                <EstimateChip minutes={task.minutes} index={index} onChange={(minutes) => onChangeTask(index, { minutes })} />
                                {hasTitle && (
                                    <button
                                        type="button"
                                        className="top3-check"
                                        onClick={() => toggleDone(index)}
                                        aria-pressed={done}
                                        aria-label={`${done ? 'Uncheck' : 'Check off'} ${task.title}`}
                                    >
                                        {done && <Check size={14} strokeWidth={3.2} aria-hidden="true" />}
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </section>
    );
};

export default TopThree;
