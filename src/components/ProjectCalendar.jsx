import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ListFilter } from 'lucide-react';
import { useProject } from '../context/ProjectContext';
import { DateLeaf, MenuButton, PageHeader } from '../ui';
import { getProjectTone } from './projectBoardUtils';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const startOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1);

export const ProjectCalendar = ({ onBack }) => {
    const { projects } = useProject();
    const today = new Date();
    const [month, setMonth] = useState(() => startOfMonth(today));
    const [selectedDay, setSelectedDay] = useState(today.getDate());
    const [hiddenProjectIds, setHiddenProjectIds] = useState([]);

    const projectsWithPhases = useMemo(
        () => projects.filter((project) => project.phases && project.phases.length > 0),
        [projects]
    );

    const deadlinesByDay = useMemo(() => {
        const byDay = new Map();
        projectsWithPhases.forEach((project) => {
            if (hiddenProjectIds.includes(project.id)) return;
            project.phases.forEach((phase) => {
                if (!phase.deadline) return;
                const deadline = new Date(phase.deadline);
                if (deadline.getMonth() !== month.getMonth() || deadline.getFullYear() !== month.getFullYear()) return;
                const day = deadline.getDate();
                if (!byDay.has(day)) byDay.set(day, []);
                byDay.get(day).push({
                    id: `${project.id}-${phase.id || phase.name}`,
                    day,
                    phaseName: phase.name,
                    projectTitle: project.title,
                    tone: getProjectTone(project),
                });
            });
        });
        return byDay;
    }, [projectsWithPhases, hiddenProjectIds, month]);

    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const leadingBlanks = (month.getDay() + 6) % 7;
    const cells = [...Array(leadingBlanks).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
    const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, index) => cells.slice(index * 7, index * 7 + 7));
    const isCurrentMonth = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth();
    const monthLabel = month.toLocaleDateString([], { month: 'long', year: 'numeric' });

    const changeMonth = (offset) => {
        const next = new Date(month.getFullYear(), month.getMonth() + offset, 1);
        setMonth(next);
        const nextIsCurrent = next.getFullYear() === today.getFullYear() && next.getMonth() === today.getMonth();
        setSelectedDay(nextIsCurrent ? today.getDate() : null);
    };

    const toggleProject = (projectId) => {
        setHiddenProjectIds((current) => (
            current.includes(projectId)
                ? current.filter((id) => id !== projectId)
                : [...current, projectId]
        ));
    };

    const listedDeadlines = selectedDay
        ? deadlinesByDay.get(selectedDay) || []
        : [...deadlinesByDay.values()].flat().sort((a, b) => a.day - b.day);
    const listTitle = selectedDay
        ? new Date(month.getFullYear(), month.getMonth(), selectedDay).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })
        : 'This month';

    return (
        <div className="project-calendar push-enter">
            <PageHeader
                title="Calendar"
                onBack={onBack}
                backLabel="Projects"
                showAccount={false}
                actions={projectsWithPhases.length > 1 ? (
                    <MenuButton
                        icon={ListFilter}
                        label="Show projects"
                        sections={[{
                            title: 'Show',
                            items: projectsWithPhases.map((project) => ({
                                id: project.id,
                                label: project.title,
                                checked: !hiddenProjectIds.includes(project.id),
                                onSelect: () => toggleProject(project.id),
                            })),
                        }]}
                    />
                ) : null}
            />

            <section aria-labelledby="project-calendar-month">
                <header className="section-head">
                    <h2 id="project-calendar-month">{monthLabel}</h2>
                    <div className="project-calendar__nav">
                        <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month"><ChevronLeft size={20} /></button>
                        <button type="button" onClick={() => changeMonth(1)} aria-label="Next month"><ChevronRight size={20} /></button>
                    </div>
                </header>

                <div className="project-calendar__weekdays" aria-hidden="true">
                    {WEEKDAYS.map((weekday) => <span key={weekday}>{weekday}</span>)}
                </div>

                <div className="on-band">
                    {weeks.map((week, weekIndex) => (
                        <div key={weekIndex} className="project-calendar__week">
                            {week.map((day, index) => {
                                if (!day) return <span key={`blank-${index}`} />;
                                const deadlines = deadlinesByDay.get(day) || [];
                                const isToday = isCurrentMonth && day === today.getDate();
                                const isSelected = day === selectedDay;
                                return (
                                    <button
                                        key={day}
                                        type="button"
                                        className={`project-calendar__day${isToday ? ' is-today' : ''}${isSelected ? ' is-selected sun-raised' : ''}`}
                                        aria-pressed={isSelected}
                                        aria-label={`${day}${deadlines.length ? `, ${deadlines.length} deadline${deadlines.length !== 1 ? 's' : ''}` : ''}`}
                                        onClick={() => setSelectedDay(isSelected ? null : day)}
                                    >
                                        <span className="project-calendar__number">{day}</span>
                                        <span className="project-calendar__marks" aria-hidden="true">
                                            {deadlines.slice(0, 3).map((deadline) => <i key={deadline.id} data-tone={deadline.tone} />)}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </div>
            </section>

            <section className="project-calendar__list" aria-labelledby="project-calendar-list">
                <header className="section-head"><h2 id="project-calendar-list">{listTitle}</h2></header>
                {listedDeadlines.length > 0 ? (
                    <ul role="list">
                        {listedDeadlines.map((deadline) => (
                            <li key={deadline.id}>
                                <DateLeaf date={new Date(month.getFullYear(), month.getMonth(), deadline.day)} />
                                <span>
                                    <strong>{deadline.phaseName}</strong>
                                    <span><i className="tone-dot" data-tone={deadline.tone} aria-hidden="true" />{deadline.projectTitle}</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="projects-quiet">No deadlines.</p>
                )}
            </section>
        </div>
    );
};
