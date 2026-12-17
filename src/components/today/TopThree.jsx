import { Check, Clock3, Flag } from 'lucide-react';
import { ESTIMATE_OPTIONS, formatEstimate, plannedMinutes, setTopTaskDone, updateTopTask } from '../../utils/dayPlan';
import AutoGrowField from './AutoGrowField';
import HeaderChecks from './HeaderChecks';
import TaskSteps from './TaskSteps';

const SECONDARY_PLACEHOLDERS = ['Second priority', 'Third priority'];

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
 * The day's leading priority and two supporting priorities.
 */
const TopThree = ({ plan, isTomorrow = false, onEdit, onLinkedToggle }) => {
    const day = isTomorrow ? 'tomorrow' : 'today';
    const total = plannedMinutes(plan);

    const onChangeTask = (index, changes) => onEdit((current) => updateTopTask(current, index, changes));
    // A custom label becomes a standalone priority. Leave the source task intact.
    const setTitle = (index, title) => onChangeTask(index, { title, taskId: null });
    // Every done switch goes through here so steps follow (and undo restores them).
    const toggleDone = (index) => plan.topTasks[index].task ? onLinkedToggle(index) : onEdit((current) => setTopTaskDone(current, index, !current.topTasks[index]?.done));
    const [hero, ...rest] = plan.topTasks;
    const heroHasTitle = Boolean(hero.title.trim());
    const heroDone = hero.done && heroHasTitle;

    return (
        <section className="day-priorities" aria-labelledby="top3-heading">
            <header className="plan-head">
                <h2 id="top3-heading">Top 3 priorities</h2>
                <HeaderChecks
                    label="Priorities done"
                    items={plan.topTasks.map((task, index) => {
                        const hasTitle = Boolean(task.title.trim());
                        return {
                            key: task.id,
                            checked: hasTitle && task.done,
                            disabled: !hasTitle,
                            label: hasTitle ? `${task.done ? 'Uncheck' : 'Check off'} ${task.title}` : `Priority ${index + 1} is empty`,
                            onToggle: () => toggleDone(index),
                        };
                    })}
                />
            </header>

            {plan.topTasks.some(slot => slot.task) && (
                <p className="form-section-label">Renaming a linked priority separates it from its task.</p>
            )}
            <div className={`top3-hero${heroDone ? ' is-done' : ''}`}>
                <span className="top3-hero__eyebrow">
                    <span className="top3-hero__icon"><Flag size={16} aria-hidden="true" /></span>
                    Most important
                </span>
                <AutoGrowField
                    className="top3-field top3-hero__field"
                    value={hero.title}
                    onChange={(title) => setTitle(0, title)}
                    placeholder={`What would make ${day} a win?`}
                    aria-label="Priority 1"
                />
                {heroHasTitle && !hero.task && <TaskSteps task={hero} index={0} onEdit={onEdit} />}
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

            <ol className="top3-list" start={2} role="list">
                {rest.map((task, offset) => {
                    const index = offset + 1;
                    const hasTitle = Boolean(task.title.trim());
                    const done = task.done && hasTitle;
                    return (
                        <li key={task.id} className={`top3-row${done ? ' is-done' : ''}`}>
                            <span className="top3-num" aria-hidden="true">{index + 1}</span>
                            <AutoGrowField
                                className="top3-field top3-row__field"
                                value={task.title}
                                onChange={(title) => setTitle(index, title)}
                                placeholder={SECONDARY_PLACEHOLDERS[offset]}
                                aria-label={`Priority ${index + 1}`}
                            />
                            <div className="top3-row__actions">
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
                            {hasTitle && !task.task && <TaskSteps task={task} index={index} onEdit={onEdit} compact />}
                        </li>
                    );
                })}
            </ol>
            {total > 0 && <p className="top3-total"><Clock3 size={14} aria-hidden="true" />{formatEstimate(total)} planned</p>}
        </section>
    );
};

export default TopThree;
