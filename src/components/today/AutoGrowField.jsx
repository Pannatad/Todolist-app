import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * A one-line-at-heart text field that wraps and grows with its text, so long
 * titles stay readable in narrow tiles. Enter finishes editing.
 */
const AutoGrowField = ({ value, onChange, className = '', maxLength = 200, ...props }) => {
    const ref = useRef(null);
    const fit = () => {
        const field = ref.current;
        // A closed dialog has no layout yet. Keep the native row until it opens.
        if (!field?.clientWidth) return;
        field.style.height = 'auto';
        field.style.height = `${field.scrollHeight}px`;
    };
    useLayoutEffect(fit, [value]);
    // Line breaks move when the window (and so the tile) changes width.
    useEffect(() => {
        if (typeof ResizeObserver !== 'undefined') {
            let width = 0;
            let frame;
            const observer = new ResizeObserver(([entry]) => {
                if (width === entry.contentRect.width) return;
                width = entry.contentRect.width;
                cancelAnimationFrame(frame);
                frame = requestAnimationFrame(fit);
            });
            observer.observe(ref.current);
            return () => { observer.disconnect(); cancelAnimationFrame(frame); };
        }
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
