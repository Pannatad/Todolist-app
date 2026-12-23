import { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { clockLabel } from '../../utils/clockTime';

const STEP = 5;
const HOLD_DELAY = 380;
const HOLD_EVERY = 75;

// A button that steps once when pressed and keeps going while held.
const StepButton = ({ by, onStep, label, children }) => {
    const timer = useRef(null);
    const repeated = useRef(false);
    const step = useRef(onStep);
    useEffect(() => { step.current = onStep; });

    const stop = () => window.clearTimeout(timer.current);
    useEffect(() => stop, []);

    const start = (event) => {
        if (event.button !== 0) return;
        stop();
        repeated.current = false;
        const repeat = () => {
            repeated.current = true;
            step.current(by);
            timer.current = window.setTimeout(repeat, HOLD_EVERY);
        };
        timer.current = window.setTimeout(repeat, HOLD_DELAY);
    };

    return (
        <button type="button" className="time-field__step" aria-label={label}
            onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
            onContextMenu={(event) => event.preventDefault()}
            onClick={() => {
                if (!repeated.current) step.current(by);
                repeated.current = false;
            }}>
            {children}
        </button>
    );
};

/** A time you can type any way you like, with small steps either side. */
const TimeField = ({ label, note = '', minute, parse, onCommit, onStep }) => {
    const [draft, setDraft] = useState(null);

    const commit = () => {
        if (draft === null) return;
        const next = parse(draft);
        setDraft(null);
        if (next !== null) onCommit(next);
    };

    const onKeyDown = (event) => {
        if (event.key === 'Enter') {
            // Enter confirms the time; it does not save the whole event.
            event.preventDefault();
            commit();
            event.currentTarget.select();
        } else if (event.key === 'Escape' && draft !== null) {
            event.preventDefault();
            event.stopPropagation();
            setDraft(null);
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            setDraft(null);
            onStep(event.key === 'ArrowUp' ? STEP : -STEP);
        }
    };

    return (
        <div className="time-field" role="group" aria-label={label}>
            <span className="time-field__label">{label}{note && <small>{note}</small>}</span>
            <StepButton by={-STEP} onStep={onStep} label={`${label} ${STEP} minutes earlier`}><Minus size={16} strokeWidth={2.4} aria-hidden="true" /></StepButton>
            <input type="text" className="time-field__input" value={draft ?? clockLabel(minute)} aria-label={`${label} at`}
                autoComplete="off" autoCorrect="off" spellCheck="false" enterKeyHint="done"
                onFocus={(event) => event.currentTarget.select()} onChange={(event) => setDraft(event.target.value)}
                onBlur={commit} onKeyDown={onKeyDown} />
            <StepButton by={STEP} onStep={onStep} label={`${label} ${STEP} minutes later`}><Plus size={16} strokeWidth={2.4} aria-hidden="true" /></StepButton>
        </div>
    );
};

export default TimeField;
