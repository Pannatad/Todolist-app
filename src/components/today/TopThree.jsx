import { Check } from 'lucide-react';
import { ESTIMATE_OPTIONS, formatEstimate, plannedMinutes, setTopTaskDone, updateTopTask } from '../../utils/dayPlan';
import AutoGrowField from './AutoGrowField';
import TaskSteps from './TaskSteps';

const PLACEHOLDERS = ['What would make today a win?', 'Second priority', 'Third priority'];

const Estimate = ({ minutes, index, onChange }) => (
    <label className={`estimate${minutes ? ' has-value' : ''}`}>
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

/** Write, time, and break down the day's three priorities. */
const TopThree = ({ plan, onEdit, onLinkedToggle }) => {
    const total = plannedMinutes(plan);
    const current = plan.topTasks.findIndex((task) => task.title.trim() && !task.done);

    const change = (index, changes) => onEdit((draft) => updateTopTask(draft, index, changes));
    // A custom label becomes a standalone priority. Leave the source task intact.
    const setTitle = (index, title) => change(index, { title, taskId: null });
    // Every done switch goes through here so steps follow (and undo restores them).
    const toggleDone = (index) => plan.topTasks[index].task ? onLinkedToggle(index) : onEdit((draft) => setTopTaskDone(draft, index, !draft.topTasks[index]?.done));

    return (
        <section className="plan-editor" aria-labelledby="top3-heading">
            <header className="today-head">
                <h2 id="top3-heading">Top 3</h2>
                {total > 0 && <span className="plan-editor__total">{formatEstimate(total)} planned</span>}
            </header>
            <ol className="priority-list" role="list">
                {plan.topTasks.map((task, index) => {
                    const hasTitle = Boolean(task.title.trim());
                    const done = task.done && hasTitle;
                    return (
                        <li key={task.id} className={`priority priority--edit${done ? ' is-done' : ''}`} aria-current={index === current ? 'step' : undefined}>
                            <button
                                type="button"
                                className="priority__rank"
                                onClick={() => toggleDone(index)}
                                disabled={!hasTitle}
                                aria-pressed={done}
                                aria-label={hasTitle ? `${done ? 'Reopen' : 'Complete'} ${task.title}` : `Priority ${index + 1} is empty`}
                            >
                                <span aria-hidden="true">{index + 1}</span><Check size={15} strokeWidth={2.8} aria-hidden="true" />
                            </button>
                            <div className="priority__fields">
                                <AutoGrowField
                                    className="plan-field priority__title"
                                    value={task.title}
                                    onChange={(title) => setTitle(index, title)}
                                    placeholder={PLACEHOLDERS[index]}
                                    aria-label={`Priority ${index + 1}`}
                                />
                                {hasTitle && !task.task && <TaskSteps task={task} index={index} onEdit={onEdit} />}
                            </div>
                            {(hasTitle || task.minutes > 0) && <Estimate minutes={task.minutes} index={index} onChange={(minutes) => change(index, { minutes })} />}
                        </li>
                    );
                })}
            </ol>
            {plan.topTasks.some((slot) => slot.task) && (
                <p className="today-quiet">Renaming a linked priority separates it from its task.</p>
            )}
        </section>
    );
};

export default TopThree;
