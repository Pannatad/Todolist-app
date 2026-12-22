import { Plus } from 'lucide-react';
import { usePrioritySuggestions } from './usePrioritySuggestions';

export default function PrioritySuggestions(props) {
  const { suggestions, pick, fromAI } = usePrioritySuggestions(props);
  if (!suggestions.length) return null;
  return (
    <div className="priority-suggestions">
      <h3>{fromAI ? 'AI suggestions' : 'Suggested for this day'}</h3>
      {suggestions.map(suggestion => (
        <button key={suggestion.index} type="button" className="day-line" onClick={() => pick(suggestion)}
          aria-label={'Add priority ' + suggestion.title}>
          <span className="day-name">{suggestion.title}<small>{suggestion.reason}</small></span>
          <Plus size={17} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
