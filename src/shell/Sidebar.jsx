import { useMemo } from 'react';
import { MessageCircle, UserRound } from 'lucide-react';
import { useHabit } from '../context/HabitContext';
import { useTask } from '../context/TaskContext';
import { angleOfMinute, minuteOfDay, pointAt } from '../utils/dayDial';
import { toLocalDateKey } from '../utils/scheduleOccurrences';
import { navStatus } from './navStatus';
import { useMinute } from './sunlight';
import { TABS } from './tabs';
import './sidebar.css';

// The first three pages run the day; the rest are areas of life.
const DAILY_PAGES = 3;

/** The app's mark is a working sundial: the sun sits where it is in the day. */
const SunMark = ({ angle }) => {
  const sun = pointAt(11.5, angle, 16);
  return (
    <svg className="sun-mark" viewBox="0 0 32 32" aria-hidden="true">
      <mask id="sun-mark-gap">
        <rect width="32" height="32" fill="#fff" />
        <circle cx={sun.x} cy={sun.y} r="6.25" fill="#000" />
      </mask>
      <circle className="sun-mark__ring" cx="16" cy="16" r="11.5" mask="url(#sun-mark-gap)" />
      <circle className="sun-mark__sun" cx={sun.x} cy={sun.y} r="4" />
    </svg>
  );
};

const Status = ({ status }) => {
  if (!status) return null;
  return (
    <>
      <span className="sr-only">, {status.label}</span>
      {status.text
        ? <span className="sidebar__status" aria-hidden="true">{status.text}</span>
        : (
          <svg className={`sidebar__progress${status.progress === 1 ? ' is-full' : ''}`} viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="7.5" />
            {status.progress > 0 && <circle cx="10" cy="10" r="7.5" pathLength="1" strokeDasharray={`${status.progress} 1`} transform="rotate(-90 10 10)" />}
          </svg>
        )}
    </>
  );
};

/**
 * The sidebar on wide screens, in place of the tab bar. It is one object that
 * never changes with the page: a panel in the dial's material, with the current
 * page resting on a raised piece that glides from one to the next.
 */
const Sidebar = ({ selectedTab, onSelect, onAgent, onAccount, account }) => {
  const now = useMinute();
  const { tasks, scheduleItems } = useTask();
  const { getHabitsForDate, getHabitLog } = useHabit();
  const status = useMemo(() => navStatus({
    tasks,
    scheduleItems,
    now,
    habits: getHabitsForDate(now).map((habit) => ({ completed: getHabitLog(habit.id, toLocalDateKey(now))?.completed === true })),
  }), [tasks, scheduleItems, now, getHabitsForDate, getHabitLog]);
  const angle = angleOfMinute(minuteOfDay(now));
  const index = TABS.findIndex((tab) => tab.id === selectedTab);

  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <div className="sidebar__brand"><SunMark angle={angle} />Personal Agent</div>

      <button type="button" className="sidebar__ask" onClick={onAgent}>
        <MessageCircle size={17} strokeWidth={2} aria-hidden="true" />
        <span>Ask your agent</span>
      </button>

      <nav className="sidebar__nav" style={{ '--index': index, '--areas': index >= DAILY_PAGES ? 1 : 0 }}>
        <span className="sidebar__lens sun-raised" aria-hidden="true" />
        {TABS.map((tab, position) => {
          const Icon = tab.icon;
          const active = tab.id === selectedTab;
          return (
            <button
              key={tab.id}
              type="button"
              className={`sidebar__item${active ? ' is-active' : ''}${position === DAILY_PAGES ? ' starts-areas' : ''}`}
              aria-current={active ? 'page' : undefined}
              title={status[tab.id]?.label ? `${tab.label}: ${status[tab.id].label}` : undefined}
              onClick={() => onSelect(tab.id)}
            >
              <Icon size={19} strokeWidth={2} aria-hidden="true" />
              <span className="sidebar__label">{tab.label === 'Uni' ? 'University' : tab.label}</span>
              <Status status={status[tab.id]} />
            </button>
          );
        })}
      </nav>

      <button type="button" className="sidebar__account" onClick={onAccount}>
        <span className="sidebar__avatar sun-raised" aria-hidden="true">
          {account.initials || <UserRound size={16} strokeWidth={2.2} />}
        </span>
        <span className="sidebar__account-copy">
          <strong>{account.name}</strong>
          <span>{account.detail}</span>
        </span>
      </button>
    </aside>
  );
};

export default Sidebar;
