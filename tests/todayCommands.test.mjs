import test from 'node:test';
import assert from 'node:assert/strict';
import todayCommand from '../ios/Daybook/Planner/TodayCommands.js';

const items = [
  { id: 1, title: 'Gym', kind: 'event', time: '10:00', minutes: 60 },
  { id: 2, title: 'Reading', kind: 'task' },
];
const run = (input, extra) => todayCommand({ input, today: '2026-12-31', day: '2026-12-31', items, ...extra });

test('drafts tasks with natural titles and local calendar dates', () => {
  assert.deepEqual(run('I wanna add task name Study for math tomorrow at 4pm category School'), {
    action: 'add', view: 'tasks', kind: 'task', title: 'Study for math', day: '2027-01-01', time: '16:00', category: 'School',
  });
  assert.equal(run('add a task called Read chapter 2').title, 'Read chapter 2');
  assert.equal(run('rename task Reading to Review').title, 'Review');
  assert.equal(run('edit task Reading').id, 2);
});

test('resolves the requested snapshot before looking up events', () => {
  assert.equal(run('check my schedule tomorrow', { dateOnly: true }).day, '2027-01-01');
  assert.equal(run('What do I have today?').view, 'schedule');
  assert.equal(run('show my schedule on Friday').view, 'schedule');
  assert.equal(run('show my schedule on Friday').day, '2027-01-01');
  assert.equal(run('move Gym to tomorrow at 3pm').day, '2026-12-31');
  assert.equal(run('move Gym to tomorrow at 3pm').date, '2027-01-01');
  assert.equal(run('move Gym to 3pm').time, '15:00');
  assert.equal(run('add event Gym at 9am for 45 minutes').minutes, 45);
  assert.equal(run('delete Gym').id, 1);
});

test('matches priority rank and keeps the selected day', () => {
  assert.equal(run('set priority 2 to Final project').rank, 2);
  assert.equal(run('make Reading my top priority').title, 'Reading');
  assert.equal(run('set my priority to Rest', { day: '2027-01-02' }).day, '2027-01-02');
});

test('free time combines overlapping events and excludes elapsed time', () => {
  const result = run('When am I free today?', { now: '09:15', items: [...items,
    { kind: 'event', time: '10:30', minutes: 45 }] });
  assert.match(result.message, /09:15–10:00, 11:15–21:00/);
});

test('unknown and ambiguous edits never select an arbitrary record', () => {
  assert.equal(run('delete event Missing').action, undefined);
  assert.equal(run('delete event Gym', { items: [...items, { ...items[0], id: 3 }] }).action, undefined);
});

test('AI can propose only reviewed changes to records in the snapshot', () => {
  const input = 'What should I work on?';
  assert.match(run(input).prompt, /Reading/);
  const reply = JSON.stringify({ action: 'edit', kind: 'task', target: 'Reading', title: 'Read', id: 42, minutes: -5 });
  assert.equal(run(input, { reply }).id, 2);
  assert.equal(run(input, { reply }).minutes, undefined);
  assert.equal(run(input, { reply: '{"action":"delete","kind":"event","id":1}' }).action, undefined);
});

test('chat replies support conversation without forcing a schedule card', () => {
  assert.equal(run('Hello').view, undefined);
  const previous = [{ role: 'user', text: 'I need time for the lab' }];
  const request = run('What would you recommend?', { previous });
  assert.match(request.prompt, /I need time for the lab/);
  assert.deepEqual(run('What would you recommend?', {
    reply: '{"action":"show","kind":"chat","message":"How long do you need?"}',
  }), { day: '2026-12-31', message: 'How long do you need?' });
});

test('date follow-ups reuse read context and never repeat a mutation', () => {
  const follow = (view, text) => run('What about tomorrow?', { previous: [{ role: 'assistant', text, view }] });
  assert.equal(follow('priorities', 'Your priorities').view, 'priorities');
  assert.match(follow('schedule', 'Open between 09:00 and 21:00').message, /Open between/);
  assert.deepEqual(follow('schedule', 'Deleted Gym.'), { day: '2027-01-01', view: 'schedule', message: '' });
});
