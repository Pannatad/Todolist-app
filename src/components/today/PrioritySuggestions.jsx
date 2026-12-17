import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useDayPlans } from '../../context/DayPlanContext';
import { updateTopTask } from '../../utils/dayPlan';
import { useChatContext } from '../../context/ChatContext';
import { createGenerativeModel } from '../../services/generativeClient';
import { getAIProviderRequestOptions } from '../../services/aiProvider';
import { isTaskActive, getTaskChunkEstimate } from '../../utils/taskState';
import { toLocalDateKey } from '../../utils/scheduleOccurrences';
import prioritySuggestions from '../../../ios/Daybook/Planner/PrioritySuggestions.js';

const clock = date => date.toTimeString().slice(0, 5);

function candidates(day, tasks, entries, links, now) {
  const byId = new Map(tasks.map(task => [task.id, task]));
  const due = tasks.filter(task => isTaskActive(task) && toLocalDateKey(task.deadline) === day);
  return [
    ...due.map(task => ({
      title: task.title, task: true, due: true, taskId: task.id, category: task.subject,
      time: String(task.deadline).length > 10 ? clock(new Date(task.deadline)) : '',
      minutes: getTaskChunkEstimate(task) || task.estimatedTime,
    })),
    ...entries.map(({ item, start, end }) => {
      const task = byId.get(links.events[item.id]);
      return {
        title: task?.title || item.title, task: !!task, taskId: task?.id, category: item.category,
        time: clock(start), minutes: item.duration, ended: end <= now,
        completed: task ? !isTaskActive(task) : item.completed,
        must: Number(item.priority) === 3, optional: Number(item.priority) === 1,
        shell: (item.itemKind || item.item_kind) === 'flexible_shell',
      };
    }),
  ];
}

export default function PrioritySuggestions({ day, tasks, entries, links, now, slots }) {
  const { updatePlan } = useDayPlans();
  const { selectedAIProvider } = useChatContext();
  const onPick = item => updatePlan(day, current => {
    const index = current.topTasks.findIndex(slot => !slot.title.trim() && !slot.subtasks.length);
    if (index < 0 || current.topTasks.some(slot => slot.title.trim().toLowerCase() === item.title.toLowerCase())) return current;
    return updateTopTask(current, index, { title: item.title, taskId: item.taskId, minutes: item.minutes });
  });
  const items = candidates(day, tasks, entries, links, now);
  const { picks, prompt } = prioritySuggestions({ day, items });
  const [answer, setAnswer] = useState(null);
  useEffect(() => {
    if (!prompt) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const model = createGenerativeModel(getAIProviderRequestOptions(selectedAIProvider));
        const result = await model.generateContent(prompt);
        if (active) setAnswer({ prompt, provider: selectedAIProvider, reply: result.response.text() });
      } catch { /* Offline suggestions remain available. */ }
    }, 600);
    return () => { active = false; clearTimeout(timer); };
  }, [prompt, selectedAIProvider]);

  const result = answer && answer.prompt === prompt && answer.provider === selectedAIProvider
    ? prioritySuggestions({ day, items, reply: answer.reply }) : { picks };
  const open = slots.filter(slot => !slot.title.trim() && !slot.subtasks.length).length;
  const visible = result.picks.filter(({ title, index }) => !slots.some(slot =>
    slot.title.trim().toLowerCase() === title.toLowerCase()
    || (slot.taskId != null && slot.taskId === items[index].taskId)
  )).slice(0, open);
  if (!visible.length) return null;
  return (
    <div className="priority-suggestions">
      <h3>{result.ai ? 'AI suggestions' : 'Suggested for this day'}</h3>
      {visible.map(({ index, title, reason }) => (
        <button key={index} type="button" className="day-line" onClick={() => onPick(items[index])}
          aria-label={'Add priority ' + title}>
          <span className="day-name">{title}<small>{reason}</small></span>
          <Plus size={17} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
