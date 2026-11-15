import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * A one-line-at-heart text field that wraps and grows with its text, so long
 * titles stay readable in narrow tiles. Enter finishes editing.
 */
const AutoGrowField = ({ value, onChange, className = '', maxLength = 200, ...props }) => {
    const ref = useRef(null);
    const fit = () => {
        const field = ref.current;
        if (!field) return;
        field.style.height = 'auto';
        field.style.height = `${field.scrollHeight}px`;
    };
    useLayoutEffect(fit, [value]);
    // Line breaks move when the window (and so the tile) changes width.
    useEffect(() => {
        window.addEventListener('resize', fit);
        return () => window.removeEventListener('resize', fit);
    }, []);

    return (
        <textarea
            ref={ref}
            className={className}
            value={value}
            onChange={(event) => onChange(event.target.value.replace(/\n/g, ' '))}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}
            rows={1}
            maxLength={maxLength}
            spellCheck="false"
            enterKeyHint="done"
            {...props}
        />
    );
};

export default AutoGrowField;
