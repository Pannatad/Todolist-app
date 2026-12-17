import React, { useEffect, useRef, useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { Check, ChevronDown, Flag, GripVertical, MessageCircle, MoreHorizontal, Play, Trash2, X } from 'lucide-react';
import DeadlineCountdown from './DeadlineCountdown';
import { deadlineCountdown } from '../utils/todayQueue';
import { RowMenu } from '../ui';
import { getColorForSubject } from '../constants/subjects';
import { getTaskChunkEstimate, normalizeTaskSubtasks } from '../utils/taskState';
import { formatTaskDueAbsolute, formatTaskDueRelative, getTaskDueState } from './taskDueFormat';

const formatEstimate = (minutes) => {
    if (!minutes) return 'No estimate';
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

const formatDueTime = (value) => {
    const due = value ? new Date(value) : null;
    if (!due || Number.isNaN(due.getTime())) return null;
    return due.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

/**
 * One task as a Reminders-style row. `dueMode` picks how the deadline reads:
 * "date" (Nov 8 / Today, 2:00 PM), "relative" (2d left) or "time" (2:00 PM,
 * for rows already sitting under a day heading).
 */
const TaskListRow = ({ task, now, pinned, onPin, isCompleted = false, isSelected = false, dueMode = 'date', onComplete, onDelete, onRequestAIHelp, onRestore, onSelect, onStartFocus }) => {
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef(null);
    const color = getColorForSubject(task.subject);
    const countdown = isCompleted ? null : deadlineCountdown(task.deadline, now);
    const dueState = getTaskDueState(task.deadline, isCompleted, now);
    const dueLabel = dueMode === 'time'
        ? formatDueTime(task.deadline)
        : dueMode === 'relative'
            ? countdown?.overdue ? formatTaskDueRelative(task.deadline, now) : null
            : formatTaskDueAbsolute(task.deadline, isCompleted || countdown?.overdue, now);
    const subtasks = normalizeTaskSubtasks(task.subtasks);
    const doneSubtasks = subtasks.filter((subtask) => subtask.completed).length;
    const estimate = getTaskChunkEstimate(task);
    const checked = isCompleted;

    useEffect(() => {
        if (!menuOpen) return undefined;
        const closeOnOutsidePress = (event) => {
            if (!menuRef.current?.contains(event.target)) setMenuOpen(false);
        };
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') setMenuOpen(false);
        };
        document.addEventListener('pointerdown', closeOnOutsidePress);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('pointerdown', closeOnOutsidePress);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [menuOpen]);

    return <div className={`task-list-row ${isSelected ? 'is-selected' : ''} ${isCompleted ? 'is-completed' : ''} ${dueState.isOverdue ? 'is-overdue' : ''}`}>
        <button type="button" className="task-check" onClick={() => isCompleted ? onRestore(task.id) : onComplete(task.id)} aria-label={isCompleted ? `Restore ${task.title}` : `Complete ${task.title}`} aria-pressed={checked}>
            <span>{checked && <Check size={13} strokeWidth={3.2} aria-hidden="true" />}</span>
        </button>
        <button type="button" disabled={isCompleted} className="task-row-content" onClick={() => !isCompleted && onSelect(task.id)}>
            <span className="task-row-title">{task.title || 'Untitled task'}</span>
            <span className="task-row-meta">
                {task.deadline && dueLabel && (
                    <span className={`task-row-due${dueState.isOverdue ? ' is-overdue' : ''}${dueState.isDueToday && !dueState.isOverdue ? ' is-today' : ''}`}>{dueLabel}</span>
                )}
                {task.subject && <span className="task-row-category"><i style={{ backgroundColor: color.color }} aria-hidden="true" />{task.subject}</span>}
                {subtasks.length > 0 && <span>{doneSubtasks}/{subtasks.length} done</span>}
                {estimate > 0 && <span>{formatEstimate(estimate)}</span>}
            </span>
        </button>
        <DeadlineCountdown countdown={countdown} deadline={task.deadline} />
        {!isCompleted && onPin && (
            <button type="button" className="task-pin" disabled={pinned} onClick={() => onPin(task)}
                title={pinned ? 'In today’s Top 3' : 'Add to today’s Top 3'}
                aria-label={pinned ? `${task.title} is in today’s Top 3` : `Prioritize ${task.title} today`}>
                <Flag size={16} fill={pinned ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
        )}
        <div className="task-overflow" ref={menuRef}>
            <button type="button" className="task-overflow-trigger" onClick={() => setMenuOpen((open) => !open)} aria-label={`Actions for ${task.title}`} aria-haspopup="menu" aria-expanded={menuOpen}><MoreHorizontal size={19} aria-hidden="true" /></button>
            {menuOpen && <div className="ios-menu task-overflow-menu" role="menu" aria-label={`Actions for ${task.title}`}>
                {!isCompleted && <button type="button" role="menuitem" onClick={() => { onSelect(task.id); setMenuOpen(false); }}>Edit task</button>}
                {!isCompleted && <button type="button" role="menuitem" onClick={() => { onStartFocus(task); setMenuOpen(false); }}>Focus <Play size={17} aria-hidden="true" /></button>}
                {!isCompleted && <button type="button" role="menuitem" onClick={() => { onRequestAIHelp(task); setMenuOpen(false); }}>Ask Agent <MessageCircle size={17} aria-hidden="true" /></button>}
                <button type="button" role="menuitem" className="danger" onClick={() => { setMenuOpen(false); onDelete(task.id); }}>Delete <Trash2 size={17} aria-hidden="true" /></button>
            </div>}
        </div>
    </div>;
};

export { ChunkReorderItem, TaskListRow };
