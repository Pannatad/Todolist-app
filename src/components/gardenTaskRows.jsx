import { useEffect, useRef, useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { Check, ChevronDown, Flag, GripVertical, MessageCircle, Pencil, Play, Trash2, X } from 'lucide-react';
import { CheckRing, RowMenu } from '../ui';
import { getColorForSubject } from '../constants/subjects';
import { getTaskChunkEstimate, normalizeTaskSubtasks } from '../utils/taskState';
import { describeDue } from './taskDueFormat';

const formatEstimate = (minutes) => {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return hours ? `${hours}h${rest ? ` ${rest}m` : ''}` : `${rest}m`;
};

const ChunkReorderItem = ({ chunk, expandedChunkIds, newNestedDraft, onAddNested, onDelete, onDeleteNested, onDragEnd, onToggleExpanded, onUpdate, onUpdateNested, onUpdateNestedDraft }) => {
    const dragControls = useDragControls();
    const nested = normalizeTaskSubtasks(chunk.subtasks);
    const expanded = expandedChunkIds.has(chunk.id);
    const draft = newNestedDraft || { title: '', estimatedTime: '' };
    const estimate = nested.length ? nested.reduce((sum, item) => sum + item.estimatedTime, 0) : chunk.estimatedTime;
    return (
        <Reorder.Item value={chunk} dragListener={false} dragControls={dragControls} onDragEnd={onDragEnd} className="subtask-row">
            <div className="subtask-main">
                <button type="button" className="subtask-grip" onPointerDown={(event) => dragControls.start(event)} aria-label="Reorder subtask"><GripVertical size={15} /></button>
                <button type="button" className="task-check subtask-check" aria-pressed={chunk.completed} onClick={() => onUpdate(chunk.id, { completed: !chunk.completed })} aria-label={chunk.completed ? `Mark ${chunk.title} not done` : `Complete ${chunk.title}`}>
                    <span>{chunk.completed && <Check size={12} strokeWidth={3.2} />}</span>
                </button>
                <input className={`subtask-title${chunk.completed ? ' is-done' : ''}`} value={chunk.title} onChange={(event) => onUpdate(chunk.id, { title: event.target.value })} aria-label="Subtask title" />
                <label className="subtask-estimate">
                    <input type="number" min="0" readOnly={nested.length > 0} value={estimate || ''} onChange={(event) => onUpdate(chunk.id, { estimatedTime: Number(event.target.value) || 0 })} aria-label="Subtask estimate in minutes" placeholder="–" />
                    <span aria-hidden="true">m</span>
                </label>
                <RowMenu
                    label={`Actions for ${chunk.title}`}
                    items={[
                        { label: expanded ? 'Hide Steps' : nested.length ? 'Show Steps' : 'Add Steps', icon: ChevronDown, onSelect: () => onToggleExpanded(chunk.id) },
                        { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => onDelete(chunk.id) },
                    ]}
                />
            </div>
            {nested.length > 0 && !expanded && (
                <button type="button" className="nested-toggle" onClick={() => onToggleExpanded(chunk.id)}>{nested.length} {nested.length === 1 ? 'step' : 'steps'}</button>
            )}
            {expanded && <div className="nested-list">
                {nested.map((item) => <div key={item.id} className="nested-row">
                    <button type="button" className="task-check subtask-check" aria-pressed={item.completed} onClick={() => onUpdateNested(chunk.id, item.id, { completed: !item.completed })} aria-label={item.completed ? `Mark ${item.title} not done` : `Complete ${item.title}`}>
                        <span>{item.completed && <Check size={11} strokeWidth={3.2} />}</span>
                    </button>
                    <input className={`subtask-title${item.completed ? ' is-done' : ''}`} value={item.title} onChange={(event) => onUpdateNested(chunk.id, item.id, { title: event.target.value })} aria-label="Nested subtask title" />
                    <label className="subtask-estimate">
                        <input type="number" min="0" value={item.estimatedTime || ''} onChange={(event) => onUpdateNested(chunk.id, item.id, { estimatedTime: Number(event.target.value) || 0 })} aria-label="Nested estimate in minutes" placeholder="–" />
                        <span aria-hidden="true">m</span>
                    </label>
                    <button type="button" className="form-remove" onClick={() => onDeleteNested(chunk.id, item.id)} aria-label="Delete nested subtask"><X size={13} strokeWidth={2.6} /></button>
                </div>)}
                <div className="nested-row nested-new">
                    <input value={draft.title} onChange={(event) => onUpdateNestedDraft(chunk.id, { title: event.target.value })} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); onAddNested(chunk.id); } }} placeholder="Add step" aria-label="New nested task" />
                    <label className="subtask-estimate">
                        <input type="number" min="1" value={draft.estimatedTime} onChange={(event) => onUpdateNestedDraft(chunk.id, { estimatedTime: event.target.value })} placeholder="–" aria-label="New nested estimate" />
                        <span aria-hidden="true">m</span>
                    </label>
                    {draft.title.trim() && <button type="button" className="ui-text-button" onClick={() => onAddNested(chunk.id)}>Add</button>}
                </div>
            </div>}
        </Reorder.Item>
    );
};

// Long enough to see the ring fill, short enough not to wait for.
const TICK_TIME = 620;

/**
 * One task: its check, title and details, and when it is due. The rim of
 * its ring fills with its steps, in the color of its category. See describeDue
 * for what `dueMode` changes.
 */
const TaskListRow = ({ task, now, pinned, onPin, isCompleted = false, dueMode = 'date', onComplete, onDelete, onRequestAIHelp, onRestore, onSelect, onStartFocus }) => {
    const due = describeDue(task.deadline, { now, mode: dueMode, completed: isCompleted });
    const steps = normalizeTaskSubtasks(task.subtasks);
    const doneSteps = steps.filter((step) => step.completed).length;
    const estimate = getTaskChunkEstimate(task);
    const hasMeta = Boolean(task.subject) || steps.length > 0 || estimate > 0;
    const showSteps = steps.length > 0 && !isCompleted;

    // Ticking plays out before the task leaves the list. Leaving the page in the
    // middle still finishes it.
    const [ticked, setTicked] = useState(false);
    const finish = useRef(null);
    const timer = useRef(null);
    useEffect(() => () => {
        window.clearTimeout(timer.current);
        finish.current?.();
    }, []);
    const tick = () => {
        if (finish.current) {
            // A second press takes it back.
            window.clearTimeout(timer.current);
            finish.current = null;
            setTicked(false);
            return;
        }
        setTicked(true);
        finish.current = () => {
            finish.current = null;
            // If saving fails the task is still here, so it goes back to open.
            Promise.resolve(onComplete(task.id)).finally(() => setTicked(false));
        };
        timer.current = window.setTimeout(() => finish.current?.(), TICK_TIME);
    };

    return (
        <div className={`task-item${due?.isLate ? ' is-late' : ''}${isCompleted || ticked ? ' is-done' : ''}`}
            data-tone={getColorForSubject(task.subject).tone}>
            <button type="button" className="task-check" aria-pressed={isCompleted || ticked}
                aria-label={`${isCompleted ? 'Restore' : 'Complete'} ${task.title}`}
                onClick={() => isCompleted ? onRestore(task.id) : tick()}>
                <CheckRing steps={showSteps ? doneSteps / steps.length : null} />
            </button>
            <button type="button" className="task-item__open" disabled={isCompleted} onClick={() => onSelect(task.id)}>
                <span className="task-item__title">{task.title || 'Untitled task'}</span>
                {(due || hasMeta) && (
                    <span className="task-item__sub">
                        {due && <span className="task-item__due"><strong>{due.lead}</strong>{due.note && <small>{due.note}</small>}</span>}
                        {hasMeta && (
                            <span className="task-item__meta">
                                {task.subject && <span><i className="tone-dot" aria-hidden="true" />{task.subject}</span>}
                                {steps.length > 0 && <span>{doneSteps} of {steps.length} steps</span>}
                                {estimate > 0 && <span>{formatEstimate(estimate)}</span>}
                            </span>
                        )}
                    </span>
                )}
            </button>
            {!isCompleted && (
                <button type="button" className="task-item__pin" disabled={pinned} onClick={() => onPin(task)}
                    title={pinned ? 'In today’s Top 3' : 'Add to today’s Top 3'}
                    aria-label={pinned ? `${task.title} is in today’s Top 3` : `Add ${task.title} to today’s Top 3`}>
                    <Flag size={16} fill={pinned ? 'currentColor' : 'none'} aria-hidden="true" />
                </button>
            )}
            <RowMenu
                label={`Actions for ${task.title}`}
                items={[
                    ...(isCompleted ? [] : [
                        ...(pinned ? [] : [{ label: 'Add to Top 3', icon: Flag, onSelect: () => onPin(task) }]),
                        { label: 'Edit Task', icon: Pencil, onSelect: () => onSelect(task.id) },
                        { label: 'Focus', icon: Play, onSelect: () => onStartFocus(task) },
                        { label: 'Ask Agent', icon: MessageCircle, onSelect: () => onRequestAIHelp(task) },
                    ]),
                    { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => onDelete(task.id) },
                ]}
            />
        </div>
    );
};

export { ChunkReorderItem, TaskListRow };
