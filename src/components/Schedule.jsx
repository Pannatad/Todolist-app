import { useMemo, useState } from 'react';
import { PageHeader, SegmentedControl } from '../ui';
import WeeklyPlan from './WeeklyPlan';
import MagicSchedule from './magic/MagicSchedule';
import { getMonday } from './weeklyPlanUtils';
import { getScheduleItemsForDate } from '../utils/scheduleOccurrences';
import { energyLoad } from '../utils/scheduleEnergy';
import { spellMinutes } from '../utils/dayDial';

const plannedMinutes = (events, date) => energyLoad(getScheduleItemsForDate(events, date))
    .reduce((sum, { minutes }) => sum + minutes, 0);

const summarize = (events) => {
    const today = new Date();
    const monday = getMonday(today);
    const week = Array.from({ length: 7 }, (_, index) => {
        const date = new Date(monday);
        date.setDate(monday.getDate() + index);
        return plannedMinutes(events, date);
    }).reduce((sum, minutes) => sum + minutes, 0);
    if (!week) return 'Nothing planned this week';
    const now = plannedMinutes(events, today);
    return `${spellMinutes(week)} planned this week, ${now ? `${spellMinutes(now)} of it today` : 'nothing today'}`;
};

const Schedule = ({
    events = [],
    tasks = [],
    onAddEvent,
    onUpdateEvent,
    onDeleteEvent,
    onCompleteTask,
    onDeleteTask,
    onUpdateTask
}) => {
    const [viewMode, setViewMode] = useState('magic');
    // The day view renders its add/undo buttons into the navigation bar.
    const [actionsSlot, setActionsSlot] = useState(null);
    // Both views name their week beside the switch between them.
    const [weekSlot, setWeekSlot] = useState(null);
    const summary = useMemo(() => summarize(events), [events]);

    return (
        <div className="plan-page">
            <PageHeader
                title="Plan"
                subtitle={summary}
                actions={viewMode === 'magic' ? <span ref={setActionsSlot} className="nav-bar__slot" /> : null}
            />

            <div className="page-bar">
                <SegmentedControl
                    items={[
                        // The calendar shows one day on phones and the whole week on wider
                        // screens, so name the views by what they are, not their span.
                        { id: 'magic', label: 'Calendar' },
                        { id: 'week', label: 'List' }
                    ]}
                    value={viewMode}
                    onChange={setViewMode}
                    ariaLabel="Plan view"
                    className="page-segments"
                />
                <span ref={setWeekSlot} className="page-bar__slot" />
            </div>

            {viewMode === 'week' ? (
                <WeeklyPlan
                    weekSlot={weekSlot}
                    tasks={tasks}
                    scheduleItems={events}
                    onCompleteTask={onCompleteTask}
                    onDeleteScheduleItem={onDeleteEvent}
                    onDeleteTask={onDeleteTask}
                    onUpdateScheduleItem={onUpdateEvent}
                    onUpdateTask={onUpdateTask}
                />
            ) : (
                <MagicSchedule
                    events={events}
                    tasks={tasks}
                    onAddEvent={onAddEvent}
                    onUpdateEvent={onUpdateEvent}
                    onDeleteEvent={onDeleteEvent}
                    actionsSlot={actionsSlot}
                    weekSlot={weekSlot}
                />
            )}
        </div>
    );
};

export default Schedule;
