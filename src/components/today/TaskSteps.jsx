import { useEffect, useRef } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { MAX_SUBTASKS, addSubtask, removeSubtask, renameSubtask, toggleSubtask } from '../../utils/dayPlan';
import AutoGrowField from './AutoGrowField';

const newStepId = () => `step-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * The steps inside one priority, like a short Reminders list: Return adds the
 * next step, Backspace on an empty step removes it, blank steps tidy away
 * when you leave them. Checking every step finishes the priority.
 */
const TaskSteps = ({ task, index, onEdit, compact = false }) => {
    const listRef = useRef(null);
    const focusNext = useRef(null);

    // Focus a step created or chosen on the previous render.
    useEffect(() => {
        const target = focusNext.current;
        if (!target) return;
        const field = listRef.current?.querySelector(`[data-step-id="${target}"]`);
        if (!field) return;
        focusNext.current = null;
        field.focus();
        field.setSelectionRange(field.value.length, field.value.length);
    });

    const add = (after = null) => {
        const id = newStepId();
        focusNext.current = id;
        onEdit((plan) => addSubtask(plan, index, { id, after }));
    };
    const remove = (id) => onEdit((plan) => removeSubtask(plan, index, id));
    const canAdd = task.subtasks.length < MAX_SUBTASKS;
    const showIconOnly = compact && task.subtasks.length === 0;
    const addLabel = showIconOnly ? `Add step to ${task.title}` : undefined;

    return (
        <div className={`steps${showIconOnly ? ' steps--compact' : ''}`} ref={listRef}>
            {task.subtasks.length > 0 && (
                <ul className="steps__list" aria-label={`Steps for ${task.title}`}>
                    {task.subtasks.map((step, position) => {
                        const hasTitle = Boolean(step.title.trim());
                        return (
                            <li key={step.id} className={`step${step.done && hasTitle ? ' is-done' : ''}`}>
                                <button
                                    type="button"
                                    className="step__check"
                                    onClick={() => onEdit((plan) => toggleSubtask(plan, index, step.id))}
                                    disabled={!hasTitle}
                                    aria-pressed={step.done}
                                    aria-label={hasTitle ? `${step.done ? 'Uncheck' : 'Check off'} ${step.title}` : 'Empty step'}
                                >
                                    {step.done && hasTitle && <Check size={11} strokeWidth={3.6} aria-hidden="true" />}
                                </button>
                                <AutoGrowField
                                    className="top3-field step__field"
                                    data-step-id={step.id}
                                    value={step.title}
                                    onChange={(title) => onEdit((plan) => renameSubtask(plan, index, step.id, title))}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Enter') {
                                            event.preventDefault();
                                            if (hasTitle && canAdd) add(step.id);
                                            else event.currentTarget.blur();
                                        } else if (event.key === 'Backspace' && !step.title) {
                                            event.preventDefault();
                                            focusNext.current = task.subtasks[position - 1]?.id || null;
                                            remove(step.id);
                                        } else if (event.key === 'Escape') {
                                            event.currentTarget.blur();
                                        }
                                    }}
                                    onBlur={() => { if (!hasTitle) remove(step.id); }}
                                    placeholder="Step"
                                    maxLength={160}
                                    aria-label={`Step ${position + 1}`}
                                />
                                <button
                                    type="button"
                                    className="step__remove"
                                    onClick={() => remove(step.id)}
                                    aria-label={`Remove ${step.title || 'step'}`}
                                >
                                    <X size={13} strokeWidth={2.6} aria-hidden="true" />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
            {canAdd && (
                <button type="button" className="step-add" onClick={() => add()} aria-label={addLabel} title={addLabel}>
                    <Plus size={14} strokeWidth={2.6} aria-hidden="true" />
                    {!showIconOnly && (task.subtasks.length ? 'Add step' : 'Break into steps')}
                </button>
            )}
        </div>
    );
};

export default TaskSteps;
