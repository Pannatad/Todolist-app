/*
 * The app's own icons for its pages. Each is a solid drawing in two weights of
 * one color, on a 24-unit grid, with a single piece that stands for the sun. On
 * the page you are on, that piece lights up. Styles are in nav-icons.css.
 */
import './nav-icons.css';

const NavIcon = ({ size = 22, className = '', children }) => (
  <svg className={`nav-icon ${className}`.trim()} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

/** The sun coming up over the horizon. */
export const TodayIcon = (props) => (
  <NavIcon {...props}>
    <path className="nav-icon__soft is-line" d="M12 3.6v1.5M4.9 6.6l1.1 1.1M19.1 6.6 18 7.7" />
    <path className="nav-icon__sun" d="M6.1 14.6a5.9 5.9 0 0 1 11.8 0 .9.9 0 0 1-.9.9H7a.9.9 0 0 1-.9-.9Z" />
    <path className="is-line" d="M3.6 19.1h16.8" />
  </NavIcon>
);

/** A calendar with one block of time in it. */
export const PlanIcon = (props) => (
  <NavIcon {...props}>
    <path className="nav-icon__soft" d="M3.25 9.4h17.5v6.85a4.5 4.5 0 0 1-4.5 4.5h-8.5a4.5 4.5 0 0 1-4.5-4.5V9.4Z" />
    <path d="M7.75 3.75h8.5a4.5 4.5 0 0 1 4.5 4.15H3.25a4.5 4.5 0 0 1 4.5-4.15Z" />
    <rect className="nav-icon__sun" x="11.9" y="12.1" width="5.6" height="5.4" rx="1.7" />
  </NavIcon>
);

/** A disc, ticked. */
export const TasksIcon = (props) => (
  <NavIcon {...props}>
    <circle className="nav-icon__sun rests-soft" cx="12" cy="12" r="9" />
    <path className="is-line is-bold" d="m7.9 12.4 2.8 2.8 5.5-6.1" />
  </NavIcon>
);

/** A mortarboard, with the sun on its tassel. */
export const UniversityIcon = (props) => (
  <NavIcon {...props}>
    <path className="nav-icon__soft" d="M5.9 12.5 12 15.6l6.1-3.1v3.9c0 1.7-2.7 3.1-6.1 3.1s-6.1-1.4-6.1-3.1v-3.9Z" />
    <path d="M10.9 4.35a2.4 2.4 0 0 1 2.2 0l7.7 3.95a1 1 0 0 1 0 1.8l-7.7 3.95a2.4 2.4 0 0 1-2.2 0L3.2 10.1a1 1 0 0 1 0-1.8l7.7-3.95Z" />
    <path className="is-line is-fine" d="M20.7 9.6v4.6" />
    <circle className="nav-icon__sun" cx="20.7" cy="16.4" r="1.9" />
  </NavIcon>
);

/** Once around the sun, every day. */
export const HabitsIcon = (props) => (
  <NavIcon {...props}>
    <path className="nav-icon__soft is-line is-bold" d="M4.62 14.69A7.85 7.85 0 0 0 18.8 15.9" />
    <path className="is-line is-bold" d="M4.4 9.98a7.85 7.85 0 0 1 14.2-2.3" />
    <path className="is-corner" d="m21.05 7.35-4 2.05 3.1 1.35.9-3.4Z" />
    <circle className="nav-icon__sun" cx="12" cy="12" r="3.1" />
  </NavIcon>
);

/** An open book, with its place kept. */
export const LearningIcon = (props) => (
  <NavIcon {...props}>
    <path d="M11.2 6.5C9.2 5.1 6.6 4.5 4 4.65A1.6 1.6 0 0 0 2.5 6.25v10.3a1.6 1.6 0 0 0 1.7 1.6c2.5-.14 5 .45 7 1.85V6.5Z" />
    <path className="nav-icon__soft" d="M12.8 6.5c2-1.4 4.6-2 7.2-1.85a1.6 1.6 0 0 1 1.5 1.6v10.3a1.6 1.6 0 0 1-1.7 1.6c-2.5-.14-5 .45-7 1.85V6.5Z" />
    <path className="nav-icon__sun" d="M15.6 5.15a13 13 0 0 1 3.4-.5v7.2a.6.6 0 0 1-.97.47l-.73-.57-.73.57a.6.6 0 0 1-.97-.47v-6.7Z" />
  </NavIcon>
);

/** A folder with work rising out of it. */
export const ProjectsIcon = (props) => (
  <NavIcon {...props}>
    <path className="nav-icon__soft" d="M2.75 6.5A3.25 3.25 0 0 1 6 3.25h2.6c.8 0 1.55.35 2.05.95l.7.85H18a3.25 3.25 0 0 1 3.25 3.25v3.2H2.75v-5Z" />
    <path className="nav-icon__sun" d="M6.6 9.5a2.1 2.1 0 0 1 2.1-2.1h6.6a2.1 2.1 0 0 1 2.1 2.1v2H6.6v-2Z" />
    <path d="M2.75 14.2c0-.8.65-1.45 1.45-1.45h15.6c.8 0 1.45.65 1.45 1.45v3.05A3.25 3.25 0 0 1 18 20.5H6a3.25 3.25 0 0 1-3.25-3.25V14.2Z" />
  </NavIcon>
);

/** The agent, about to answer. */
export const AgentIcon = (props) => (
  <NavIcon {...props}>
    <path className="nav-icon__soft" d="M12 3.5c5.1 0 9.1 3.55 9.1 8.1s-4 8.1-9.1 8.1c-.95 0-1.87-.12-2.73-.35l-3.6 1.6a.85.85 0 0 1-1.18-.95l.5-2.83A7.75 7.75 0 0 1 2.9 11.6c0-4.55 4-8.1 9.1-8.1Z" />
    <circle cx="8" cy="11.65" r="1.45" />
    <circle cx="12" cy="11.65" r="1.45" />
    <circle className="nav-icon__sun" cx="16" cy="11.65" r="1.45" />
  </NavIcon>
);

/** Everything else. */
export const MoreIcon = (props) => (
  <NavIcon {...props}>
    <rect x="3.5" y="3.5" width="7.4" height="7.4" rx="2.4" />
    <rect className="nav-icon__soft" x="13.1" y="3.5" width="7.4" height="7.4" rx="2.4" />
    <rect className="nav-icon__soft" x="3.5" y="13.1" width="7.4" height="7.4" rx="2.4" />
    <circle className="nav-icon__sun" cx="16.8" cy="16.8" r="3.7" />
  </NavIcon>
);
