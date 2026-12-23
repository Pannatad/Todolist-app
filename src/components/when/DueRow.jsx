import { useEffect, useRef, useState } from 'react';
import DuePicker from './DuePicker';
import FoldRow from './FoldRow';
import { formatDue } from '../../utils/dueTime';

/**
 * A task's due date and time as one settings row. With `settle`, changes show at
 * once but reach `onChange` only after that many quiet milliseconds, so a form
 * that saves itself is not saved on every step of a drag.
 */
const DueRow = ({ date, time, onChange, settle = 0 }) => {
    const [draft, setDraft] = useState(null);
    const waiting = useRef(null);
    const timer = useRef(null);
    const report = useRef(onChange);
    useEffect(() => { report.current = onChange; });

    const flush = () => {
        window.clearTimeout(timer.current);
        const next = waiting.current;
        if (!next) return;
        waiting.current = null;
        setDraft(null);
        report.current(next);
    };
    const flushRef = useRef(flush);
    // Closing the form keeps the last change instead of dropping it.
    useEffect(() => () => flushRef.current(), []);

    const change = (next) => {
        if (!settle) {
            onChange(next);
            return;
        }
        waiting.current = next;
        setDraft(next);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(flush, settle);
    };

    const due = draft || { date, time };
    return (
        <FoldRow label="Due" isSet={Boolean(due.date)} value={due.date ? formatDue(due.date, due.time) : 'No date'}>
            {(close) => (
                <>
                    <DuePicker date={due.date} time={due.time} onChange={change} />
                    {due.date && (
                        <button type="button" className="date-row__clear" onClick={() => { change({ date: '', time: '09:00' }); close(); }}>Remove due date</button>
                    )}
                </>
            )}
        </FoldRow>
    );
};

export default DueRow;
