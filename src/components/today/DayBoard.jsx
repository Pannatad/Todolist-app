import { useState } from 'react';
import DayAgenda from './DayAgenda';
import DayDial from './DayDial';
import DayFocusLine from './DayFocusLine';
import DayTasks from './DayTasks';
import { isTaskCompleted } from '../../utils/taskState';
import { entryFor, entryKey } from '../../utils/dayDial';

/**
 * The dial with the day's schedule and commitments around it. Pointing at an
 * entry in any of the three lights it up in all of them.
 */
const DayBoard = ({ entries, now, current, next, plan, tasks, links, changeFocus, onOpenEvent, onCreateEvent, onToggle, ...side }) => {
  const [peek, setPeek] = useState(null);
  const [editing, setEditing] = useState(false);
  const slots = plan.topTasks.map(slot => {
    const task = tasks.find(item => item.id === slot.taskId);
    return task ? { ...slot, title: task.title, done: isTaskCompleted(task), task } : slot;
  });
  // Which schedule entries carry a priority, so the schedule can number them.
  const ranks = new Map(slots.filter(slot => slot.title.trim()).map((slot, rank) => {
    const entry = entryFor(slot, entries, links.events, now);
    return [entry && entryKey(entry), rank + 1];
  }));

  return (
    <div className="day-board">
      <div className="day-grid">
        <section className="day-now" aria-label="Your day">
          <DayDial entries={entries} now={now} current={current} next={next} peek={peek} onPeek={setPeek}
            onOpen={onOpenEvent} onCreate={onCreateEvent} />
          <DayFocusLine focus={plan.focus} onChange={changeFocus} onEdit={() => setEditing(true)} />
        </section>
        <DayAgenda entries={entries} now={now} current={current} next={next} tasks={tasks} eventLinks={links.events} ranks={ranks} peek={peek} onPeek={setPeek}
          onOpen={onOpenEvent} onCreate={onCreateEvent} onToggle={onToggle} />
        <DayTasks {...side} plan={plan} slots={slots} peek={peek} onPeek={setPeek} tasks={tasks} links={links} entries={entries} now={now} changeFocus={changeFocus}
          onToggle={onToggle} editing={editing} onEditing={setEditing} />
      </div>
    </div>
  );
};

export default DayBoard;
