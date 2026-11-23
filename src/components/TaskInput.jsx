import React, { useRef, useState } from 'react';
import { Calendar, Clock, Plus, Tag } from 'lucide-react';

const dateKey = (offset = 0) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
};

const DATE_SHORTCUTS = [
    { id: 'today', label: 'Today', offset: 0 },
    { id: 'tomorrow', label: 'Tomorrow', offset: 1 },
];

/**
 * Reminders-style quick add: one row that reads "New Task". While the row is
 * in use it shows Today / Tomorrow shortcuts plus date, time and category.
 */
const TaskInput = ({ onAdd, existingSubjects = [] }) => {
    const [title, setTitle] = useState('');
    const [subject, setSubject] = useState('');
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const [active, setActive] = useState(false);
    const formRef = useRef(null);
    const titleRef = useRef(null);

    const submit = (event) => {
        event.preventDefault();
        if (!title.trim()) return;
        const deadline = date ? `${date}T${time || '09:00'}` : null;
        onAdd({ title: title.trim(), deadline, subject: subject.trim() || null });
        setTitle('');
        setSubject('');
        setDate('');
        setTime('');
        titleRef.current?.focus();
    };

    const expanded = active || title || date || subject;

    return (
        <form
            ref={formRef}
            onSubmit={submit}
            className={`task-quick-add${expanded ? ' is-expanded' : ''}`}
            aria-label="Add a task"
            onFocus={() => setActive(true)}
            onBlur={(event) => {
                if (!formRef.current?.contains(event.relatedTarget)) setActive(false);
            }}
        >
            <div className="task-quick-add__row">
                <button type="submit" className="task-quick-add__plus" disabled={!title.trim()} aria-label="Add task">
                    <Plus size={18} strokeWidth={2.6} aria-hidden="true" />
                </button>
                <label className="task-quick-add__title">
                    <span className="sr-only">Task title</span>
                    <input ref={titleRef} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="New Task" enterKeyHint="done" />
                </label>
            </div>
            {expanded && (
                <div className="task-quick-add__options">
                    {DATE_SHORTCUTS.map((shortcut) => {
                        const key = dateKey(shortcut.offset);
                        const selected = date === key;
                        return (
                            <button
                                key={shortcut.id}
                                type="button"
                                className={`task-quick-add__chip${selected ? ' is-selected' : ''}`}
                                aria-pressed={selected}
                                onClick={() => setDate(selected ? '' : key)}
                            >
                                {shortcut.label}
                            </button>
                        );
                    })}
                    <label className={`pill-field${date ? ' is-set' : ''}`}>
                        <Calendar size={15} aria-hidden="true" />
                        <span className="sr-only">Due date</span>
                        <input type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Due date" />
                    </label>
                    {date && (
                        <label className={`pill-field${time ? ' is-set' : ''}`}>
                            <Clock size={15} aria-hidden="true" />
                            <span className="sr-only">Time</span>
                            <input type="time" value={time} onChange={(event) => setTime(event.target.value)} aria-label="Due time" />
                        </label>
                    )}
                    <label className={`pill-field${subject ? ' is-set' : ''}`}>
                        <Tag size={15} aria-hidden="true" />
                        <span className="sr-only">Category</span>
                        <input value={subject} onChange={(event) => setSubject(event.target.value)} list="task-categories" placeholder="Category" />
                        <datalist id="task-categories">{existingSubjects.map((item) => <option key={item} value={item} />)}</datalist>
                    </label>
                </div>
            )}
        </form>
    );
};

export default TaskInput;
