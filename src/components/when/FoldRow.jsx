import { useEffect, useRef, useState } from 'react';

const UNFOLD = 380;

/** A settings row that opens its editor in place. The editor joins the page once asked for. */
const FoldRow = ({ label, value, isSet = false, children }) => {
    const [open, setOpen] = useState(false);
    const [used, setUsed] = useState(false);
    const rowRef = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        // Bring the whole editor into view if it unfolded past the edge.
        const timer = window.setTimeout(() => rowRef.current?.scrollIntoView({
            block: 'nearest',
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        }), UNFOLD);
        return () => window.clearTimeout(timer);
    }, [open]);

    return (
        <div ref={rowRef} className="date-row">
            <button type="button" className="form-field date-row__toggle" aria-expanded={open}
                onClick={() => { setUsed(true); setOpen((current) => !current); }}>
                <span className="form-field__label">{label}</span>
                <span className={isSet ? 'is-set' : undefined}>{value}</span>
            </button>
            <div className={`date-row__fold${open ? ' is-open' : ''}`} inert={!open}>
                <div>{used && children(() => setOpen(false))}</div>
            </div>
        </div>
    );
};

export default FoldRow;
