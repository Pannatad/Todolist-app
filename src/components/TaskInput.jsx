import { useRef, useState } from 'react';
import { Calendar, Plus, Tag, X } from 'lucide-react';
import { toLocalDateKey } from '../utils/scheduleOccurrences';
import DuePicker from './when/DuePicker';
import { defaultDueTime, formatDue } from '../utils/dueTime';

const dateKey = (offset = 0) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return toLocalDateKey(date);
};

const DATE_SHORTCUTS = [
    { id: 'today', label: 'Today', offset: 0 },
    { id: 'tomorrow', label: 'Tomorrow', offset: 1 },
];

/**
 * Quick add on a band of its own. While it is in use it offers Today, Tomorrow
 * and any other date, plus a category.
 */
const TaskInput = ({ onAdd, existingSubjects = [] }) => {
    const [title, setTitle] = useState('');
    const [subject, setSubject] = useState('');
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const [picking, setPicking] = useState(false);
    const [active, setActive] = useState(false);
    const formRef = useRef(null);
    const titleRef = useRef(null);

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const submit = async (event) => {
        event.preventDefault();
        if (saving || !title.trim()) return;
        const deadline = date ? `${date}T${time || defaultDueTime(date)}` : null;
        setSaving(true);
        setError('');
        try {
            const created = await onAdd({ title: title.trim(), deadline, subject: subject.trim() || null });
            if (!created) throw new Error();
        } catch {
            setError('Couldn’t save this task. Try again.');
            return;
        } finally {
            setSaving(false);
        }
        setPicking(false);
        setTitle('');
        setSubject('');
        setDate('');
        setTime('');
        requestAnimationFrame(() => titleRef.current?.focus());
    };

    const expanded = active || title || date || subject || picking;
    // Today and Tomorrow speak for themselves until they get a time of their own.
    const hasOwnDate = Boolean(date) && (Boolean(time) || !DATE_SHORTCUTS.some((shortcut) => dateKey(shortcut.offset) === date));

    return (
        <form
            ref={formRef}
            onSubmit={submit}
            className="task-quick-add"
            aria-label="Add a task"
            onFocus={() => setActive(true)}
            onBlur={(event) => {
                if (!formRef.current?.contains(event.relatedTarget)) setActive(false);
            }}
        >
            <fieldset disabled={saving}>
                <div className="task-quick-add__row">
                    <span className="task-quick-add__mark sun-raised" aria-hidden="true" onClick={() => titleRef.current?.focus()}><Plus size={15} strokeWidth={2.4} /></span>
                    <label className="task-quick-add__title">
                        <span className="sr-only">Task title</span>
                        <input ref={titleRef} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Add a task" autoComplete="off" enterKeyHint="done" />
                    </label>
                    {title.trim() && <button type="submit" className="task-quick-add__submit">{saving ? 'Saving…' : 'Add'}</button>}
                </div>
                {expanded && (
                    <div className="task-quick-add__options" onMouseDown={(event) => {
                        // Keep the title focused while a shortcut is pressed.
                        if (event.target.closest('.task-quick-add__chip')) event.preventDefault();
                    }}>
                        {DATE_SHORTCUTS.map((shortcut) => {
                            const key = dateKey(shortcut.offset);
                            const selected = date === key && !time;
                            return (
                                <button
                                    key={shortcut.id}
                                    type="button"
                                    className="task-quick-add__chip sun-raised"
                                    aria-pressed={selected}
                                    onClick={() => { setDate(selected ? '' : key); setTime(''); setPicking(false); }}
                                >
                                    Due {shortcut.label.toLowerCase()}
                                </button>
                            );
                        })}
                        <button type="button" className="task-quick-add__chip sun-raised" aria-pressed={hasOwnDate} aria-expanded={picking} onClick={() => setPicking(!picking)}>
                            <Calendar size={15} aria-hidden="true" />{hasOwnDate ? formatDue(date, time) : 'Pick a date'}
                        </button>
                        {hasOwnDate && (
                            <button type="button" className="task-quick-add__chip sun-raised is-icon" aria-label="Remove due date" onClick={() => { setDate(''); setTime(''); setPicking(false); }}>
                                <X size={15} aria-hidden="true" />
                            </button>
                        )}
                        <label className={`pill-field${subject ? ' is-set' : ''}`}>
                            <Tag size={15} aria-hidden="true" />
                            <span className="sr-only">Category</span>
                            <input value={subject} onChange={(event) => setSubject(event.target.value)} list="task-categories" placeholder="Category" />
                            <datalist id="task-categories">{existingSubjects.map((item) => <option key={item} value={item} />)}</datalist>
                        </label>
                    </div>
                )}
                {expanded && picking && (
                    <div className="task-quick-add__picker">
                        <DuePicker date={date} time={time || defaultDueTime(date)} dial={false} onChange={(due) => { setDate(due.date); setTime(due.time); }} />
                    </div>
                )}
            </fieldset>
            {error && <p role="alert">{error}</p>}
        </form>
    );
};

export default TaskInput;
