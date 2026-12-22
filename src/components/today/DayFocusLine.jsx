import { Check, PencilLine } from 'lucide-react';

/** The day's one or two things to hold onto, checked off once they were kept. */
const DayFocusLine = ({ focus, onChange, onEdit }) => {
  const items = focus.map((item, index) => ({ ...item, index })).filter(item => item.text.trim());
  if (!items.length) return (
    <div className="focus-line">
      <button type="button" className="today-link" onClick={onEdit}>Set a focus for today</button>
    </div>
  );
  return (
    <div className="focus-line" role="group" aria-label="Today’s focus">
      {items.map(({ text, kept, index }) => (
        <button key={index} type="button" className="focus-toggle" aria-pressed={kept} title={kept ? 'Kept' : 'Mark as kept'}
          onClick={() => onChange(index, { kept: !kept })}>
          <span className="focus-toggle__mark" aria-hidden="true"><Check size={11} strokeWidth={3.4} /></span>{text}
        </button>
      ))}
      <button type="button" className="today-icon" aria-label="Edit focus" title="Edit focus" onClick={onEdit}><PencilLine size={16} aria-hidden="true" /></button>
    </div>
  );
};

export default DayFocusLine;
