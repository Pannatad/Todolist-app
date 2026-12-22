import { Check } from 'lucide-react';
import { DateLeaf, SegmentedControl } from '../../ui';
import { formatDueLine, getItemKind, getUrgency } from './formatters';
import { KindMeta, SectionHeading } from './SectionHeading';

const ActionPanel = ({ tasks, assessments, selectedView, onViewChange, onSelect, onComplete, isLoading, now }) => {
  const items = selectedView === 'tasks' ? tasks : assessments;
  return (
    <section className="uni-todo" aria-labelledby="uni-board-actions-title">
      <SectionHeading id="uni-board-actions-title" title="To do" count={items.length} />
      <SegmentedControl
        items={[
          { id: 'tasks', label: 'Tasks', controls: 'uni-board-action-list' },
          { id: 'assessments', label: 'Exams & Quizzes', controls: 'uni-board-action-list' },
        ]}
        value={selectedView}
        onChange={onViewChange}
        ariaLabel="University action view"
        className="band-segments"
      />
      {isLoading ? <div className="uni-board-skeleton-list" aria-label="Loading actions">{[1, 2, 3].map((row) => <span key={row} className="uni-board-skeleton-row" />)}</div> : items.length > 0 ? (
        <ul id="uni-board-action-list" className="uni-todo__list" role="list">
          {items.map((item) => (
            <li key={item.key} className={`uni-todo__row${item.completed ? ' is-complete' : ''}`}>
              {selectedView === 'tasks' ? (
                <button type="button" className="task-check" onClick={() => onComplete(item)} aria-pressed={Boolean(item.completed)} aria-label={item.completed ? `Reopen ${item.title}` : `Complete ${item.title}`}>
                  <span>{item.completed && <Check size={13} strokeWidth={3.2} aria-hidden="true" />}</span>
                </button>
              ) : <DateLeaf date={item.occursAt} />}
              <button type="button" className="uni-entry__open" onClick={() => onSelect(item)}>
                <span className="uni-copy">
                  <strong>{item.title}</strong>
                  <KindMeta kind={getItemKind(item)} detail={item.subject} />
                </span>
                <span className={`uni-entry__time is-${getUrgency(item.occursAt, now)}`}>{formatDueLine(item.occursAt, now).replace(' · ', ', ')}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p id="uni-board-action-list" className="uni-quiet">{selectedView === 'tasks' ? 'No open tasks.' : 'No exams or quizzes coming up.'}</p>}
    </section>
  );
};

export default ActionPanel;
