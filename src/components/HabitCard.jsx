import React, { useState } from 'react';
import { Check, Clock, Edit2, FileText, History, Lock, Minus, Plus, Trash2 } from 'lucide-react';
import { ProgressDial, RowMenu } from '../ui';
import { formatShortTimeValue, getCurrentTimeValue, timeInputToValue, timeValueToInput } from './habitValueUtils';
import { DAYS, SCORE_MAX } from './habitModalUtils';

const formatReminder = (time) => {
    const [hours, minutes] = time.split(':').map(Number);
    return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`;
};

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

/**
 * One habit as a small dial: the ring fills toward the day's target, and
 * pressing the face logs it. Lengths and scores are set beneath the name.
 */
const HabitCard = ({
    habit,
    log,
    onLog,
    onSaveNote,
    noteCount = 0,
    onViewNotes,
    onEdit,
    onDelete,
    streak,
    seedInsight,
    disabled = false,
    disabledReason = '',
}) => {
    const [localDuration, setLocalDuration] = useState(null);
    // The note being written, or null when nobody is writing one.
    const [noteDraft, setNoteDraft] = useState(null);
    const { id, name, type, target } = habit;
    const loggedValue = log?.value ?? 0;
    const value = localDuration ?? loggedValue;
    const done = log?.completed || false;
    const note = log?.notes || '';
    // Avoid habits work like a checkbox: done means a clean day.
    const isCheck = type === 'check' || type === 'avoid';
    const progress = done ? 1 : isCheck || type === 'time' ? 0 : value / (type === 'score' ? SCORE_MAX : target);
    const streakDays = streak?.current || 0;

    const press = () => {
        if (disabled) return;
        if (isCheck) onLog(id, done ? 0 : 1, !done);
        // A finished count or a noted time stays put; the menu and the field below change those.
        else if (done) return;
        else if (type === 'time') onLog(id, getCurrentTimeValue(), true);
        else onLog(id, value + 1, value + 1 >= target);
    };

    const commitDuration = () => {
        if (disabled || localDuration === null) return;
        onLog(id, localDuration, localDuration >= target);
        setLocalDuration(null);
    };

    const pickScore = (score) => {
        const clearing = done && score === value;
        onLog(id, clearing ? 0 : score, !clearing);
    };

    const changeTime = (event) => {
        const time = timeInputToValue(event.target.value);
        if (time !== null) onLog(id, time, true);
    };

    const saveNote = () => {
        onSaveNote?.(id, noteDraft.trim());
        setNoteDraft(null);
    };

    const face = type === 'time' ? (done ? <span className="is-time">{formatShortTimeValue(value)}</span> : <Clock className="is-hint" strokeWidth={2.2} />)
        : type === 'score' ? (value || <span className="is-hint">–</span>)
            : done ? <Check strokeWidth={2.8} />
                : isCheck ? <Check className="is-hint" strokeWidth={2.6} />
                    : type === 'count' ? <Plus strokeWidth={2.2} />
                        : (value || <Clock className="is-hint" strokeWidth={2.2} />);
    const dial = <ProgressDial value={progress} tone={habit.color || 'slate'}>{face}</ProgressDial>;

    const pressLabel = isCheck
        ? (done ? `Undo ${name}` : type === 'avoid' ? `Mark ${name} as a clean day` : `Complete ${name}`)
        : type === 'time' ? (done ? `${name}, logged` : `Log ${name} now`)
            : done ? `${name}, done` : `Add one to ${name}`;

    const meta = [
        type === 'count' && `${value} of ${target}`,
        type === 'duration' && `${value} of ${target} min`,
        type === 'avoid' && 'Avoid',
        habit.frequency !== 'daily' && habit.schedule_days?.length > 0
            && habit.schedule_days.map((day) => DAYS[day].full.slice(0, 3)).join(', '),
        habit.reminder_time && formatReminder(habit.reminder_time),
        streakDays > 0 && (type === 'avoid' ? plural(streakDays, 'clean day') : `${streakDays}-day streak`),
    ].filter(Boolean);

    return (
        <article className={`habit-row${done ? ' is-done' : ''}${disabled ? ' is-locked' : ''}`} data-tone={habit.color || 'slate'}>
            {type === 'duration' || type === 'score' ? <span className="habit-row__mark">{dial}</span> : (
                <button type="button" className="habit-row__mark" onClick={press} disabled={disabled}
                    aria-pressed={isCheck ? done : undefined} aria-label={pressLabel} title={disabled ? disabledReason : undefined}>
                    {dial}
                </button>
            )}

            <div className="habit-row__body">
                <h3>{name}</h3>
                {(meta.length > 0 || disabled) && (
                    <p className="habit-row__meta">
                        {meta.map((item) => <span key={item}>{item}</span>)}
                        {disabled && <span title={disabledReason}><Lock size={11} aria-hidden="true" /> {seedInsight?.ended ? 'Seed ended' : 'Read-only'}</span>}
                    </p>
                )}

                {type === 'duration' && (
                    <input type="range" className="habit-slider" min="0" max={target} value={value}
                        style={{ '--fill': `${Math.min(1, value / target) * 100}%` }}
                        onChange={(event) => setLocalDuration(Number(event.target.value))}
                        onPointerUp={commitDuration} onKeyUp={commitDuration} onBlur={commitDuration}
                        disabled={disabled} aria-label={`${name}, minutes`} />
                )}

                {type === 'score' && (
                    <div className="habit-score" role="group" aria-label={`Rate ${name} from 1 to ${SCORE_MAX}`}>
                        {Array.from({ length: SCORE_MAX }, (_, index) => index + 1).map((score) => (
                            <button key={score} type="button" onClick={() => pickScore(score)} disabled={disabled}
                                aria-label={`Score ${score} out of ${SCORE_MAX}`} aria-pressed={value === score}
                                className={value === score ? 'sun-raised' : undefined}>
                                {score}
                            </button>
                        ))}
                    </div>
                )}

                {type === 'time' && done && (
                    <div className="habit-time">
                        <input type="time" value={timeValueToInput(value)} onChange={changeTime} disabled={disabled} aria-label={`${name} time`} />
                        <button type="button" onClick={() => onLog(id, 0, false)} disabled={disabled}>Clear</button>
                    </div>
                )}

                {noteDraft !== null ? (
                    <div className="habit-note">
                        <textarea value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} rows={2} autoFocus
                            aria-label={`Note for ${name}`} placeholder="How did it go?" />
                        <div>
                            <button type="button" onClick={() => setNoteDraft(null)}>Cancel</button>
                            <button type="button" className="is-primary" onClick={saveNote}>Save</button>
                        </div>
                    </div>
                ) : note && <p className="habit-row__note">{note}</p>}
            </div>

            <RowMenu
                label={`Actions for ${name}`}
                items={[
                    ...(!disabled && type === 'count' && value > 0 ? [{ label: 'Take one back', icon: Minus, onSelect: () => onLog(id, value - 1, false) }] : []),
                    ...(!disabled ? [{ label: note ? 'Edit Note' : 'Add Note', icon: FileText, onSelect: () => setNoteDraft(note) }] : []),
                    ...(onViewNotes && noteCount > 0 ? [{ label: `Note History (${noteCount})`, icon: History, onSelect: onViewNotes }] : []),
                    { label: 'Edit Habit', icon: Edit2, onSelect: () => onEdit?.(habit) },
                    { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => onDelete?.(id) },
                ]}
            />
        </article>
    );
};

export default HabitCard;
