import test from 'node:test';
import assert from 'node:assert/strict';
import rank from '../ios/Daybook/Planner/PrioritySuggestions.js';

const day = '2026-12-18';
const items = [
  { title: 'Lunch', time: '12:00' },
  { title: 'Write report', task: true, due: true, time: '18:00' },
  { title: 'Team review', time: '15:00', minutes: 30 },
  { title: 'Exam', must: true, time: '10:00' },
  { title: 'Write report', time: '16:00' },
];
test('local suggestions prefer musts and deadlines, consolidate duplicates and skip routine blocks', () => {
  const { picks, prompt } = rank({ day, items });
  assert.deepEqual(picks.map(p => p.index), [3, 1, 2]);
  assert.equal(picks[1].reason, 'Due 18:00');
  assert.doesNotMatch(prompt, /Lunch/);
});
test('no request or filler priorities for an empty or fully ineligible day', () => {
  const excluded = ['ended','completed','optional','shell'].map(flag => ({ title: 'Example', [flag]: true }));
  assert.deepEqual(rank({ day, items: excluded }), { picks: [] });
  assert.deepEqual(rank({ day, items: [] }), { picks: [] });
});
test('AI ranking only uses eligible, distinct source items and may choose fewer', () => {
  const { picks, ai } = rank({ day, items, reply: '[2,2,0,55,1]' });
  assert.ok(ai);
  assert.deepEqual(picks.map(p => p.title), ['Team review','Write report']);
  assert.deepEqual(rank({ day, items, reply: '[]' }).picks, []);
  for (const reply of ['no response', '[999]', '[{"title":"invented"}]']) {
    assert.deepEqual(rank({ day, items, reply }).picks, rank({ day, items }).picks);
  }
});
