import {
  HabitsIcon,
  LearningIcon,
  PlanIcon,
  ProjectsIcon,
  TasksIcon,
  TodayIcon,
  UniversityIcon,
} from './navIcons.jsx';

export const TABS = [
  { id: 'today', label: 'Today', icon: TodayIcon },
  { id: 'plan', label: 'Plan', icon: PlanIcon },
  { id: 'tasks', label: 'Tasks', icon: TasksIcon },
  { id: 'uni-board', label: 'Uni', icon: UniversityIcon },
  { id: 'habits', label: 'Habits', icon: HabitsIcon, tint: '#34c759' },
  { id: 'learning', label: 'Learning', icon: LearningIcon, tint: '#ff9500' },
  { id: 'projects', label: 'Projects', icon: ProjectsIcon, tint: '#007aff' },
];

export const PRIMARY_TAB_IDS = ['today', 'plan', 'tasks', 'uni-board'];
export const MORE_TAB_IDS = ['habits', 'learning', 'projects'];
export const TAB_IDS = TABS.map((tab) => tab.id);

export const TAB_ALIASES = {
  overview: 'today',
  schedule: 'plan',
  garden: 'tasks',
  focus: 'tasks',
  ideas: 'projects',
  vision: 'today',
  sleep: 'habits',
  uni: 'uni-board',
  university: 'uni-board',
  uniboard: 'uni-board',
};

export const resolveTab = (tabId) => {
  const next = TAB_ALIASES[tabId] || tabId;
  return TAB_IDS.includes(next) ? next : null;
};
