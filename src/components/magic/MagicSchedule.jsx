import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    Bot,
    CalendarDays,
    Flag,
    Clock3,
    LayoutTemplate,
    Mic,
    Plus,
    Redo2,
    Repeat2,
    Trash2,
    Upload,
    X
} from 'lucide-react';
import ScheduleEventModal from '../ScheduleEventModal';
import MagicTemplateEditor, { TimelinePreview } from './MagicTemplateEditor';
import MagicDayCraftEditor from './MagicDayCraftEditor';
import MagicConflictSheet from './MagicConflictSheet';
import { useScheduleTemplates } from '../../context/ScheduleTemplateContext';
import { useChatContext } from '../../context/ChatContext';
import { sendChatMessage } from '../../services/ConversationService';
import { parseScheduleCommand, parseScheduleImage } from '../../services/aiClient';
import {
    autoFitTemplateItems,
    buildClearDaySteps,
    buildDayPlanSchedulePayloads,
    buildFutureTemplateUpdateSteps,
    buildTemplateSchedulePayloads,
    createScheduleId,
    detectScheduleConflicts,
    getScheduleOverlapLayout,
    occurrencesToMagicTemplateBlocks,
    removeConflictingProposals,
    SCHEDULE_ITEM_KINDS,
    timeFromMinutes
} from '../../services/magicSchedule';
import {
    buildScheduleAssistantMutationPlan,
    isScheduleAssistantWriteAction,
    normalizeScheduleAssistantActions,
    resolveTemplate
} from '../../services/agentScheduleActions';
import { getScheduleItemsForDate, toLocalDateKey } from '../../utils/scheduleOccurrences';
import { normalizeSchedulePriority, schedulePriorityClass, schedulePriorityLabel } from '../../utils/schedulePriority';
import { hasExceededDragThreshold } from '../../utils/pointerGestures';
import { useScheduleTransactions } from '../../hooks/useScheduleTransactions';
import { toast } from '../../ui/Toast';
import { formatWeekRange } from '../../utils/weekRange';
import { spellMinutes } from '../../utils/dayDial';
import { BarButton, PlusGlyph, RowMenu, SegmentedControl, Sheet, UndoGlyph, WeekBand, WeekNav, useMediaQuery } from '../../ui';
import { confirmAction } from '../../utils/confirm';
import './magic-schedule.css';
import './calendar.css';
import { DEFAULT_ENERGY_COLOR, energyLoad, scheduleEnergyColor, scheduleEnergyLabel, scheduleEnergyOf } from '../../utils/scheduleEnergy';
import { AssistantPanel, BlockDetails } from './MagicInspector';
import { itemDuration, itemEnd, itemKind, itemStart, parentId, rangeLabel, recurrenceType, timeLabel } from './scheduleItem';

// Keep the planning surface aligned with the full calendar day. The viewport
// remains compact; the timeline itself is intentionally scrollable.
const START_HOUR = 0;
const END_HOUR = 24;
const HOUR_HEIGHT = 64;
const DAY_MINUTES = (END_HOUR - START_HOUR) * 60;
const timelineTimeLabel = (minutes) => new Date(2000, 0, 1, Math.floor(minutes / 60) % 24).toLocaleTimeString([], { hour: 'numeric' });
const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const mondayFor = (input) => {
    const date = new Date(input);
    date.setHours(12, 0, 0, 0);
    const day = date.getDay();
    date.setDate(date.getDate() - (day === 0 ? 6 : day - 1));
    return date;
};

const formatDayLabel = (dateKey) => new Date(`${dateKey}T12:00:00`).toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
});

const useMobileTimeline = () => useMediaQuery('(max-width: 760px)');
const occurrenceKeyOf = (item, fallback) => item._occurrenceDate || item._dateKey || fallback;

const MagicSchedule = ({
    events = [],
    tasks = [],
    onAddEvent,
    onUpdateEvent,
    onDeleteEvent,
    actionsSlot = null,
    // Where the week's name and arrows go: undefined keeps them above the calendar.
    weekSlot
}) => {
    const mobile = useMobileTimeline();
    const { templates, saveTemplate, deleteTemplate } = useScheduleTemplates();
    const { selectedAIProvider, localThinkingEnabled } = useChatContext();
    const [anchorDate, setAnchorDate] = useState(() => new Date());
    const [selectedDate, setSelectedDate] = useState(() => new Date());
    const [selectedItem, setSelectedItem] = useState(null);
    const [modal, setModal] = useState(null);
    const [templateEditor, setTemplateEditor] = useState(null);
    const [craftEditor, setCraftEditor] = useState(null);
    const [selectedTemplateId, setSelectedTemplateId] = useState(null);
    const [applyMode, setApplyMode] = useState('once');
    const [repeatDays, setRepeatDays] = useState([]);
    const [repeatEndDate, setRepeatEndDate] = useState('');
    const [review, setReview] = useState(null);
    const [futureUpdateReview, setFutureUpdateReview] = useState(null);
    const [showTemplates, setShowTemplates] = useState(false);
    const [showApplyOptions, setShowApplyOptions] = useState(false);
    const [showAddMenu, setShowAddMenu] = useState(false);
    const [deletingTemplateId, setDeletingTemplateId] = useState(null);
    const [assistantOpen, setAssistantOpen] = useState(false);
    const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
    // When the selected block goes away (deleted, updated, deselected), close the
    // inspector instead of leaving an empty panel or sheet behind.
    const [previousSelectedItem, setPreviousSelectedItem] = useState(null);
    if (previousSelectedItem !== selectedItem) {
        setPreviousSelectedItem(selectedItem);
        if (previousSelectedItem && !selectedItem && !assistantOpen) setMobileInspectorOpen(false);
    }
    const [assistantInput, setAssistantInput] = useState('');
    const [assistantIntent, setAssistantIntent] = useState(null);
    const [assistantMessages, setAssistantMessages] = useState([]);
    const [assistantBusy, setAssistantBusy] = useState(false);
    const [pendingAssistantActions, setPendingAssistantActions] = useState(null);
    const [drag, setDrag] = useState(null);
    const [isListening, setIsListening] = useState(false);
    const [now, setNow] = useState(() => new Date());
    const recognitionRef = useRef(null);
    const fileInputRef = useRef(null);
    const addMenuRef = useRef(null);
    const canvasRef = useRef(null);
    const canvasScrollRef = useRef(null);
    const autoScrolledViewRef = useRef(null);
    const touchStartXRef = useRef(null);

    const transactions = useScheduleTransactions({
        addScheduleItem: onAddEvent,
        updateScheduleItem: onUpdateEvent,
        deleteScheduleItem: onDeleteEvent,
        restoreScheduleItem: onAddEvent
    });

    const weekDates = useMemo(() => {
        const monday = mondayFor(anchorDate);
        return Array.from({ length: 7 }, (_, index) => {
            const date = new Date(monday);
            date.setDate(monday.getDate() + index);
            return date;
        });
    }, [anchorDate]);

    const visibleDates = mobile ? [selectedDate] : weekDates;
    const selectedDateKey = toLocalDateKey(selectedDate);
    const todayKey = toLocalDateKey(now);
    const currentTimeMinutes = now.getHours() * 60 + now.getMinutes();
    const currentTimeTop = ((currentTimeMinutes - START_HOUR * 60) / 60) * HOUR_HEIGHT;
    const showNowInAxis = visibleDates.some((date) => toLocalDateKey(date) === todayKey)
        && currentTimeMinutes >= START_HOUR * 60
        && currentTimeMinutes <= END_HOUR * 60;
    const selectedTemplate = templates.find((template) => String(template.id) === String(selectedTemplateId)) || null;

    const removeTemplate = async (template) => {
        if (!confirmAction(`Delete template “${template.name}”? This cannot be undone.`)) return;
        setDeletingTemplateId(template.id);
        try {
            await deleteTemplate(template.id);
            if (String(selectedTemplateId) === String(template.id)) {
                setSelectedTemplateId(null);
                setShowApplyOptions(false);
            }
            toast(`Deleted template “${template.name}”.`);
        } catch (error) {
            toast(error?.message || 'Could not delete this template.', { tone: 'error' });
        } finally {
            setDeletingTemplateId(null);
        }
    };

    useEffect(() => {
        if (!selectedTemplateId && templates[0]) setSelectedTemplateId(templates[0].id);
    }, [selectedTemplateId, templates]);

    useEffect(() => {
        const updateNow = () => setNow(new Date());
        const interval = window.setInterval(updateNow, 60_000);
        return () => window.clearInterval(interval);
    }, []);

    // New day columns slide in from the side you moved toward (next week from the right).
    const firstVisibleKey = toLocalDateKey(visibleDates[0]);
    const previousFirstKeyRef = useRef(firstVisibleKey);
    useLayoutEffect(() => {
        const canvas = canvasRef.current;
        const previous = previousFirstKeyRef.current;
        previousFirstKeyRef.current = firstVisibleKey;
        if (!canvas || previous === firstVisibleKey) return;
        canvas.dataset.nav = firstVisibleKey > previous ? 'next' : 'prev';
    }, [firstVisibleKey]);

    useLayoutEffect(() => {
        const visibleDateKeys = mobile
            ? [selectedDateKey]
            : weekDates.map((date) => toLocalDateKey(date));
        if (
            !visibleDateKeys.includes(todayKey)
            || currentTimeMinutes < START_HOUR * 60
            || currentTimeMinutes > END_HOUR * 60
        ) {
            autoScrolledViewRef.current = null;
            return undefined;
        }
        const viewKey = `${mobile ? 'day' : 'week'}:${visibleDateKeys.join(',')}:${todayKey}`;
        const initialScrollContainer = canvasScrollRef.current;
        if (autoScrolledViewRef.current === viewKey && initialScrollContainer) return undefined;
        let nestedFrame;
        let retryTimeout;
        const scrollToCurrentTime = () => {
            const scrollContainer = canvasScrollRef.current;
            if (!scrollContainer) return;
            // Marked only once it has scrolled: a rerun before this cancels the frame.
            autoScrolledViewRef.current = viewKey;
            scrollContainer.scrollTop = Math.max(0, currentTimeTop - scrollContainer.clientHeight * 0.3);
        };
        const frame = window.requestAnimationFrame(() => {
            nestedFrame = window.requestAnimationFrame(() => {
                scrollToCurrentTime();
                retryTimeout = window.setTimeout(scrollToCurrentTime, 250);
            });
        });
        return () => {
            window.cancelAnimationFrame(frame);
            if (nestedFrame) window.cancelAnimationFrame(nestedFrame);
            if (retryTimeout) window.clearTimeout(retryTimeout);
        };
    }, [
        currentTimeMinutes,
        currentTimeTop,
        events.length,
        mobile,
        selectedDateKey,
        templates.length,
        todayKey,
        weekDates
    ]);

    const daySchedule = useMemo(() => getScheduleItemsForDate(events, selectedDate), [events, selectedDate]);
    const currentDayBlocks = useMemo(() => occurrencesToMagicTemplateBlocks(daySchedule), [daySchedule]);

    const itemsForDate = useCallback((date) => {
        const dateKey = toLocalDateKey(date);
        return getScheduleItemsForDate(events, date).map((item) => ({
            ...item,
            _type: 'schedule',
            _dateKey: dateKey
        }));
    }, [events]);

    const selectedChildren = useMemo(() => {
        if (!selectedItem || itemKind(selectedItem) !== SCHEDULE_ITEM_KINDS.FLEXIBLE_SHELL) return [];
        return daySchedule.filter((item) => String(parentId(item)) === String(selectedItem.id));
    }, [daySchedule, selectedItem]);

    // The inspector holds a snapshot of the tapped block, so look the block up
    // again to reflect changes made since (a quick priority change, for example).
    const liveSelectedItem = useMemo(() => {
        if (!selectedItem) return null;
        const dateKey = occurrenceKeyOf(selectedItem, selectedDateKey);
        const live = getScheduleItemsForDate(events, new Date(`${dateKey}T12:00:00`))
            .find((item) => String(item.id) === String(selectedItem.id));
        return live ? { ...live, _type: selectedItem._type, _dateKey: selectedItem._dateKey } : selectedItem;
    }, [events, selectedItem, selectedDateKey]);
    const selectedPriority = liveSelectedItem ? normalizeSchedulePriority(liveSelectedItem.priority) : null;

    // Quick change from the inspector applies to the whole block, including every
    // repeat. A per-day value on this occurrence is dropped so the new one shows.
    const setSelectedField = (field, value, description) => {
        const base = selectedItem && events.find((item) => String(item.id) === String(selectedItem.id));
        if (!base) return;
        const updates = { [field]: value };
        if (recurrenceType(base) !== 'none') {
            const dateKey = occurrenceKeyOf(selectedItem, selectedDateKey);
            const overrides = { ...(base.recurrenceOverrides || base.recurrence_overrides || {}) };
            const keys = [dateKey, `weekday-${new Date(`${dateKey}T12:00:00`).getDay()}`];
            let changed = false;
            keys.forEach((key) => {
                if (overrides[key]?.[field] === undefined) return;
                const rest = { ...overrides[key] };
                delete rest[field];
                if (Object.keys(rest).length) overrides[key] = rest;
                else delete overrides[key];
                changed = true;
            });
            if (changed) updates.recurrenceOverrides = overrides;
        }
        // A failed save rolls back and the schedule context already shows a toast.
        transactions.runBatch([{ type: 'update', id: base.id, updates, before: base }],
            `Set ${base.title} to ${description}`).catch(() => {});
    };

    const setSelectedPriority = (priority) => {
        if (priority === selectedPriority) return;
        setSelectedField('priority', priority, schedulePriorityLabel(priority));
    };

    const setSelectedEnergy = (color) => {
        if (color === liveSelectedItem?.color) return;
        setSelectedField('color', color, scheduleEnergyLabel(color));
    };

    const navigateWeek = (amount) => {
        const next = new Date(anchorDate);
        next.setDate(next.getDate() + amount * 7);
        setAnchorDate(next);
        setSelectedDate(mondayFor(next));
    };

    const focusDate = (value) => {
        const date = value instanceof Date ? new Date(value) : new Date(`${value}T12:00:00`);
        if (Number.isNaN(date.getTime())) return;
        setAnchorDate(date);
        setSelectedDate(date);
    };

    const shiftMobileDay = (amount) => {
        const index = weekDates.findIndex((date) => toLocalDateKey(date) === selectedDateKey);
        const nextIndex = index + amount;
        if (nextIndex >= 0 && nextIndex < weekDates.length) {
            setSelectedDate(weekDates[nextIndex]);
            return;
        }
        const nextAnchor = new Date(anchorDate);
        nextAnchor.setDate(nextAnchor.getDate() + (amount > 0 ? 7 : -7));
        const nextWeek = mondayFor(nextAnchor);
        const nextDate = new Date(nextWeek);
        if (amount < 0) nextDate.setDate(nextWeek.getDate() + 6);
        setAnchorDate(nextAnchor);
        setSelectedDate(nextDate);
    };

    const openQuickAdd = (date, startMinutes, duration = 60, options = {}) => {
        setSelectedDate(date);
        setModal({
            event: null,
            selectedDate: date,
            defaults: {
                startTime: timeFromMinutes(startMinutes),
                duration,
                ...options.defaults
            },
            itemKind: options.itemKind || SCHEDULE_ITEM_KINDS.EVENT,
            parentItemId: options.parentItemId || null,
            parent: options.parent || null
        });
    };

    const saveModal = async (payload) => {
        if (payload.id) {
            const before = events.find((item) => item.id === payload.id);
            return transactions.runBatch([{
                type: 'update',
                id: payload.id,
                updates: payload,
                before
            }], `Edited ${payload.title || before?.title || 'event'}`);
        }
        const parent = modal?.parent;
        const inherited = parent ? {
            recurrenceType: recurrenceType(parent),
            recurrenceInterval: parent.recurrenceInterval || parent.recurrence_interval || 1,
            recurrenceDaysOfWeek: parent.recurrenceDaysOfWeek || parent.recurrence_days_of_week || [],
            recurrenceEndDate: parent.recurrenceEndDate || parent.recurrence_end_date || null
        } : {};
        return transactions.runBatch([{
            type: 'create',
            payload: { ...payload, ...inherited }
        }], `Added ${payload.title}`);
    };

    const deleteSelected = async (mode = 'event', occurrenceOnly = false) => {
        if (!selectedItem) return;
        const occurrenceDate = selectedItem._occurrenceDate || selectedItem._dateKey || selectedDateKey;
        const deletionOptions = (item) => occurrenceOnly && recurrenceType(item) !== 'none'
            ? { occurrenceDate }
            : undefined;
        if (!confirmAction(occurrenceOnly
            ? `Delete only ${formatDayLabel(occurrenceDate)}${mode === 'delete_children' ? ' and its nested activities' : ''}?`
            : recurrenceType(selectedItem) !== 'none' ? 'Delete the entire recurring event?' : 'Delete this event?')) return;
        const steps = [];
        if (itemKind(selectedItem) === SCHEDULE_ITEM_KINDS.FLEXIBLE_SHELL) {
            if (mode === 'delete_children') {
                selectedChildren.forEach((child) => steps.push({ type: 'delete', item: child, options: deletionOptions(child) }));
            } else if (mode === 'detach_children') {
                selectedChildren.forEach((child) => steps.push({
                    type: 'update',
                    id: child.id,
                    updates: { parentItemId: null },
                    before: child
                }));
            }
        }
        steps.push({ type: 'delete', item: selectedItem, options: deletionOptions(selectedItem) });
        try {
            await transactions.runBatch(steps, `Deleted ${occurrenceOnly ? 'occurrence of ' : ''}${selectedItem.title}`);
            setSelectedItem(null);
        } catch (error) {
            toast(error?.message || 'Could not delete this schedule event.', { tone: 'error' });
        }
    };

    const clearSelectedDay = async () => {
        const dayLabel = formatDayLabel(selectedDateKey);
        if (!daySchedule.length) {
            toast(`Nothing is scheduled on ${dayLabel}.`);
            return;
        }
        const count = daySchedule.length;
        const hasRepeats = daySchedule.some((item) => recurrenceType(item) !== 'none');
        if (!confirmAction(`Remove all ${count} block${count === 1 ? '' : 's'} on ${dayLabel}?${hasRepeats ? ' Repeating blocks are removed from this day only.' : ''}`)) return;
        try {
            await transactions.runBatch(buildClearDaySteps(daySchedule, selectedDateKey), `Cleared ${dayLabel}`);
            setSelectedItem(null);
            toast(`Cleared ${dayLabel}.`, { tone: 'success' });
        } catch (error) {
            toast(error?.message || 'Could not clear this day.', { tone: 'error' });
        }
    };

    const beginApplyTemplate = (template = selectedTemplate, options = {}) => {
        if (!template) return;
        const mode = options.mode || applyMode;
        const applicationDateKey = options.date || selectedDateKey;
        const activeRepeatDays = mode === 'repeat' ? repeatDays : [];
        const requestedRepeatDays = mode === 'repeat' && Array.isArray(options.repeatDays)
            ? options.repeatDays
            : activeRepeatDays;
        const activeEndDate = options.endDate !== undefined ? options.endDate : repeatEndDate;
        const proposals = buildTemplateSchedulePayloads(template, {
            date: applicationDateKey,
            repeatDays: requestedRepeatDays,
            endDate: mode === 'repeat' ? (activeEndDate || null) : null
        });
        const reviewEndDate = mode === 'repeat' && requestedRepeatDays.length
            ? (activeEndDate || undefined)
            : applicationDateKey;
        const conflicts = detectScheduleConflicts({
            proposedItems: proposals,
            scheduleItems: events,
            startDate: applicationDateKey,
            endDate: reviewEndDate
        });
        const autoFitProposals = autoFitTemplateItems(proposals, conflicts, 15, {
            scheduleItems: events,
            startDate: applicationDateKey,
            endDate: reviewEndDate
        });
        const autoFitConflicts = detectScheduleConflicts({
            proposedItems: autoFitProposals,
            scheduleItems: events,
            startDate: applicationDateKey,
            endDate: reviewEndDate
        });
        setReview({
            template,
            proposals,
            conflicts,
            autoFitProposals,
            autoFitConflicts
        });
    };

    const beginCraftDayReview = ({ dateKey, blocks }) => {
        const proposals = buildDayPlanSchedulePayloads({ date: dateKey, blocks });
        if (!proposals.length) {
            toast('Add at least one complete schedule block before reviewing.', { tone: 'error' });
            return;
        }
        const conflicts = detectScheduleConflicts({
            proposedItems: proposals,
            scheduleItems: events,
            startDate: dateKey,
            endDate: dateKey
        });
        const autoFitProposals = autoFitTemplateItems(proposals, conflicts, 15, {
            scheduleItems: events,
            startDate: dateKey,
            endDate: dateKey
        });
        const autoFitConflicts = detectScheduleConflicts({
            proposedItems: autoFitProposals,
            scheduleItems: events,
            startDate: dateKey,
            endDate: dateKey
        });
        setReview({
            variant: 'day',
            planLabel: formatDayLabel(dateKey),
            dateKey,
            draftBlocks: blocks,
            proposals,
            conflicts,
            autoFitProposals,
            autoFitConflicts
        });
        setCraftEditor(null);
    };

    const applyReviewedPlan = async (resolution) => {
        if (!review) return;
        let proposals = review.proposals;
        const steps = [];
        if (resolution === 'skip') {
            proposals = removeConflictingProposals(proposals, review.conflicts);
        }
        if (resolution === 'auto_fit') {
            proposals = review.autoFitProposals || autoFitTemplateItems(proposals, review.conflicts);
        }
        if (resolution === 'replace') {
            const seen = new Set();
            review.conflicts.forEach((conflict) => {
                if (conflict.existing.source !== 'schedule') return;
                const existing = conflict.existing.item;
                const key = recurrenceType(existing) !== 'none'
                    ? `${existing.id}-${conflict.dateKey}`
                    : String(existing.id);
                if (seen.has(key)) return;
                seen.add(key);
                steps.push({
                    type: 'delete',
                    item: events.find((item) => item.id === existing.id) || existing,
                    options: recurrenceType(existing) !== 'none' ? { occurrenceDate: conflict.dateKey } : undefined
                });
            });
        }
        proposals.forEach((payload) => steps.push({ type: 'create', payload }));
        const isDayPlan = review.variant === 'day';
        const planLabel = review.planLabel || review.template?.name || 'schedule plan';
        try {
            if (!steps.length) {
                throw new Error('No schedule blocks remain after resolving the conflicts.');
            }
            await transactions.runBatch(steps, isDayPlan ? `Crafted ${planLabel}` : `Applied ${planLabel}`);
            toast(isDayPlan ? `Crafted ${planLabel}.` : `Applied “${planLabel}”.`, { tone: 'success' });
            setReview(null);
            setShowApplyOptions(false);
            setCraftEditor(null);
            if (isDayPlan) focusDate(review.dateKey);
        } catch (error) {
            toast(error.message || `Could not apply this ${isDayPlan ? 'day plan' : 'template'}. No partial changes were kept.`, { tone: 'error' });
        }
    };

    const handleImageImport = async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        setAssistantBusy(true);
        try {
            const parsed = await parseScheduleImage(file);
            const template = {
                id: 'image-import',
                name: 'Imported schedule',
                version: 1,
                blocks: (parsed || []).map((item) => ({
                    id: createScheduleId('imported'),
                    kind: SCHEDULE_ITEM_KINDS.EVENT,
                    title: item.activity,
                    startTime: item.startTime || '09:00',
                    duration: item.duration || 60,
                    category: item.category || 'Other',
                    color: scheduleEnergyOf(item.color)?.color || DEFAULT_ENERGY_COLOR,
                    children: []
                }))
            };
            if (!template.blocks.length) throw new Error('No schedule blocks were found in that image.');
            beginApplyTemplate(template, { mode: 'once' });
        } catch (error) {
            toast(error.message || 'Could not read that schedule image.', { tone: 'error' });
        } finally {
            setAssistantBusy(false);
            event.target.value = '';
        }
    };

    const handleVoice = () => {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            toast('Voice recognition is not supported in this browser.', { tone: 'error' });
            return;
        }
        if (isListening) {
            recognitionRef.current?.stop();
            return;
        }
        const recognition = new SpeechRecognition();
        recognition.lang = 'en-US';
        recognition.interimResults = false;
        recognition.onstart = () => setIsListening(true);
        recognition.onend = () => setIsListening(false);
        recognition.onresult = async (result) => {
            setAssistantBusy(true);
            try {
                const parsed = await parseScheduleCommand(result.results[0][0].transcript);
                if (!parsed) throw new Error('I could not understand that schedule request.');
                setPendingAssistantActions([{
                    type: 'add_schedule',
                    params: parsed,
                    explanation: `Add ${parsed.title}`
                }]);
                setAssistantMessages((messages) => [...messages, {
                    role: 'assistant',
                    content: `I understood: add “${parsed.title}” at ${timeLabel(parsed.startTime)}. Review and confirm below.`
                }]);
                setAssistantOpen(true);
            } catch (error) {
                toast(error.message, { tone: 'error' });
            } finally {
                setAssistantBusy(false);
            }
        };
        recognitionRef.current = recognition;
        recognition.start();
    };

    const sendAssistantMessage = async () => {
        const prompt = assistantInput.trim();
        if (!prompt || assistantBusy) return;
        const userMessage = { id: createScheduleId('message'), role: 'user', content: prompt };
        const nextMessages = [...assistantMessages, userMessage];
        setAssistantMessages(nextMessages);
        setAssistantInput('');
        setAssistantBusy(true);
        try {
            const response = await sendChatMessage(prompt, nextMessages, {
                tasks,
                allScheduleItems: events,
                recentSchedule: events,
                scheduleTemplates: templates,
                pendingActions: pendingAssistantActions,
                scheduleIntent: assistantIntent,
                scheduleScope: 'Read tasks, habits, projects, deadlines and preferences. Only write schedule items or schedule templates.'
            }, selectedAIProvider, {
                enableThinking: selectedAIProvider === 'local' && localThinkingEnabled
            });
            const actions = normalizeScheduleAssistantActions(
                Array.isArray(response.actions) ? response.actions : [],
                prompt
            );
            const rejected = actions.filter((action) => !isScheduleAssistantWriteAction(action.type)
                && !['info_response', 'clarify', 'analyze', 'navigate'].includes(action.type));
            const allowed = actions.filter((action) => isScheduleAssistantWriteAction(action.type));
            const info = actions.find((action) => ['info_response', 'clarify', 'analyze'].includes(action.type));
            const intentRequiresWrite = ['add', 'delete', 'modify'].includes(assistantIntent);
            const content = rejected.length
                ? `I can read that context, but this assistant only changes schedules and templates. ${response.summary || ''}`.trim()
                : allowed.length
                    ? `I prepared ${allowed.length} schedule change${allowed.length === 1 ? '' : 's'}. Review the preview below; nothing has changed yet.`
                    : intentRequiresWrite
                        ? 'I could not identify a safe schedule change from that message. Include the block name and time, then try again.'
                    : info?.params?.message || info?.params?.question || response.summary || 'Here is the schedule change I suggest.';
            setAssistantMessages((messages) => [...messages, { role: 'assistant', content }]);
            setPendingAssistantActions(allowed.length ? allowed : null);
        } catch (error) {
            setAssistantMessages((messages) => [...messages, { role: 'assistant', content: error.message || 'The schedule assistant is unavailable right now.' }]);
        } finally {
            setAssistantBusy(false);
        }
    };

    const confirmAssistantActions = async () => {
        if (!pendingAssistantActions?.length) return;
        const templateActions = [];
        for (const action of pendingAssistantActions) {
            const params = action.params || {};
            if (action.type === 'save_template' || action.type === 'delete_template') templateActions.push(action);
            if (action.type === 'apply_template') {
                const template = resolveTemplate(templates, params);
                if (template) {
                    setSelectedTemplateId(template.id);
                    const applicationDate = params.date || selectedDateKey;
                    const requestedRepeatDays = Array.isArray(params.repeatDays) ? params.repeatDays : [];
                    setSelectedDate(new Date(`${applicationDate}T12:00:00`));
                    setPendingAssistantActions(null);
                    beginApplyTemplate(template, {
                        date: applicationDate,
                        mode: requestedRepeatDays.length ? 'repeat' : 'once',
                        repeatDays: requestedRepeatDays,
                        endDate: params.endDate || null
                    });
                    return;
                }
            }
        }
        const { steps, unresolved } = buildScheduleAssistantMutationPlan(
            pendingAssistantActions,
            events
        );
        if (unresolved.length) {
            const reason = unresolved[0].reason;
            setPendingAssistantActions(null);
            setAssistantMessages((messages) => [...messages, {
                role: 'assistant',
                content: `I couldn't safely apply that change: ${reason} Please name the existing block and date, then try again.`
            }]);
            toast(reason, { tone: 'error' });
            return;
        }
        try {
            let appliedChanges = 0;
            if (steps.length) await transactions.runBatch(steps, 'Schedule assistant changes');
            appliedChanges += steps.length;
            for (const action of templateActions) {
                if (action.type === 'save_template') {
                    await saveTemplate(action.params);
                    appliedChanges += 1;
                }
                if (action.type === 'delete_template') {
                    const template = resolveTemplate(templates, action.params);
                    if (template) {
                        await deleteTemplate(template.id);
                        appliedChanges += 1;
                    }
                }
            }
            if (!appliedChanges) {
                throw new Error('No matching schedule or template change was found.');
            }
            setPendingAssistantActions(null);
            setAssistantMessages((messages) => [...messages, {
                role: 'assistant',
                content: `Done — applied ${appliedChanges} change${appliedChanges === 1 ? '' : 's'}. You can undo the schedule batch from the top bar.`
            }]);
        } catch (error) {
            toast(error.message || 'The schedule change failed and was rolled back.', { tone: 'error' });
        }
    };

    const closeInspector = () => {
        setAssistantOpen(false);
        setMobileInspectorOpen(false);
        setSelectedItem(null);
    };

    // Opening the panel narrows the week; bring the chosen day back into view.
    useEffect(() => {
        const scroller = canvasScrollRef.current;
        const block = scroller?.querySelector('.magic-event.is-selected');
        if (!block || mobile) return;
        const day = block.parentElement.getBoundingClientRect();
        const view = scroller.getBoundingClientRect();
        const gutter = 80;
        if (day.right > view.right) scroller.scrollLeft += day.right - view.right + 8;
        else if (day.left < view.left + gutter) scroller.scrollLeft -= view.left + gutter - day.left;
    }, [mobile, selectedItem]);

    useEffect(() => () => recognitionRef.current?.stop?.(), []);

    useEffect(() => {
        if (!showAddMenu) return undefined;
        const closeOnOutsidePress = (event) => {
            if (!addMenuRef.current?.contains(event.target)) setShowAddMenu(false);
        };
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') setShowAddMenu(false);
        };
        document.addEventListener('pointerdown', closeOnOutsidePress);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('pointerdown', closeOnOutsidePress);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [showAddMenu]);

    useEffect(() => {
        if (!drag) return undefined;
        const handlePointerMove = (event) => {
            if (!drag.moved && !hasExceededDragThreshold(
                drag.originX,
                drag.originY,
                event.clientX,
                event.clientY
            )) return;
            const dateColumn = document.elementFromPoint(event.clientX, event.clientY)?.closest?.('[data-magic-date]');
            if (!dateColumn) return;
            const rect = dateColumn.getBoundingClientRect();
            const rawMinutes = START_HOUR * 60 + ((event.clientY - rect.top) / HOUR_HEIGHT) * 60;
            const snapped = Math.max(START_HOUR * 60, Math.min(END_HOUR * 60 - 15, Math.round(rawMinutes / 15) * 15));
            const date = new Date(`${dateColumn.dataset.magicDate}T12:00:00`);
            setDrag((current) => current ? { ...current, currentMinutes: snapped, currentDate: date, moved: true } : current);
        };
        // Only empty-space drags (to sketch a new block) are tracked here. Existing
        // blocks never move or resize by touch: stray taps kept rearranging the day,
        // so changes to a block go through "Edit details" instead.
        const handlePointerUp = () => {
            const current = drag;
            setDrag(null);
            if (!current?.moved) {
                openQuickAdd(current.currentDate, current.currentMinutes);
                return;
            }
            const start = Math.min(current.startMinutes, current.currentMinutes);
            const duration = Math.max(15, Math.abs(current.currentMinutes - current.startMinutes));
            openQuickAdd(current.currentDate, start, duration);
        };
        window.addEventListener('pointermove', handlePointerMove);
        window.addEventListener('pointerup', handlePointerUp, { once: true });
        return () => {
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handlePointerUp);
        };
    }, [drag]);

    const renderBlock = (item, date, overlapLayout) => {
        const start = itemStart(item);
        const minutes = start.getHours() * 60 + start.getMinutes();
        let top = ((minutes - START_HOUR * 60) / 60) * HOUR_HEIGHT;
        let height = Math.max(16, (itemDuration(item) / 60) * HOUR_HEIGHT);
        const shell = itemKind(item) === SCHEDULE_ITEM_KINDS.FLEXIBLE_SHELL;
        const nested = Boolean(parentId(item));
        const lane = overlapLayout[String(item.id)] || { laneIndex: 0, laneCount: 1 };
        if (nested) {
            const parent = itemsForDate(date).find((candidate) => String(candidate.id) === String(parentId(item)));
            if (parent) {
                const parentStart = itemStart(parent);
                const parentMinutes = parentStart.getHours() * 60 + parentStart.getMinutes();
                if (parentMinutes === minutes) {
                    top += 26;
                    height = Math.max(24, height - 26);
                }
            }
        }
        if (minutes + itemDuration(item) < START_HOUR * 60 || minutes > END_HOUR * 60) return null;
        const priority = normalizeSchedulePriority(item.priority);
        // One day of a repeating block is selected, not all of them.
        const isSelected = selectedItem?.id === item.id && (!selectedItem._dateKey || selectedItem._dateKey === item._dateKey);
        const hasTime = height >= 48 && !shell;
        const flag = priority === 3 && <Flag className="magic-event__priority" size={11} fill="currentColor" aria-hidden="true" />;
        const classes = [
            'magic-event',
            schedulePriorityClass(priority),
            height < 48 && 'is-short',
            shell && 'is-shell',
            nested && 'is-nested',
            lane.laneCount > 1 && 'is-narrow',
            itemEnd(item) <= now && 'is-past',
            isSelected && 'is-selected',
        ].filter(Boolean).join(' ');
        return (
            <button
                key={`${item._type}-${item.id}-${item._dateKey}`}
                type="button"
                title={`${item.title}, ${rangeLabel(item)}, ${schedulePriorityLabel(priority)}`}
                className={classes}
                style={{
                    // A 1px inset on each end leaves a hairline gap between back-to-back blocks.
                    top: top + 1,
                    height: height - 2,
                    '--event-lane-left': `${(lane.laneIndex / lane.laneCount) * 100}%`,
                    '--event-lane-width': `${100 / lane.laneCount}%`,
                    // As many title lines as fit above the time.
                    '--lines': shell ? 1 : Math.max(1, Math.floor((height - 28) / 17)),
                    '--energy': scheduleEnergyColor(item.color)
                }}
                onClick={(event) => {
                    event.stopPropagation();
                    setSelectedDate(date);
                    setSelectedItem(item);
                    setAssistantOpen(false);
                    setMobileInspectorOpen(true);
                }}
                aria-label={`${shell ? 'Flexible shell' : nested ? 'Nested event' : 'Event'} ${item.title}, ${rangeLabel(item)}${priority === 2 ? '' : `, ${schedulePriorityLabel(priority)}`}`}
            >
                <span className="magic-event__header">
                    <span className="magic-event__title">{item.title}</span>
                    {!hasTime && flag}
                </span>
                {hasTime && (
                    <span className="magic-event__time">
                        <span className="magic-event__range">{rangeLabel(item)}</span>
                        <span className="magic-event__start">{timeLabel(start)}</span>
                        {flag}
                    </span>
                )}
            </button>
        );
    };

    const linkedTemplate = selectedItem?.sourceTemplateId
        ? templates.find((template) => String(template.id) === String(selectedItem.sourceTemplateId))
        : null;
    const linkedTemplateIsNewer = Boolean(
        linkedTemplate
        && Number(linkedTemplate.version || 1) > Number(selectedItem?.sourceTemplateVersion || 1)
    );

    const prepareFutureTemplateUpdate = () => {
        if (!selectedItem || !linkedTemplate) return;
        const applicationId = selectedItem.templateApplicationId || selectedItem.template_application_id;
        const linkedItems = events.filter((item) => (
            applicationId
                ? String(item.templateApplicationId || item.template_application_id) === String(applicationId)
                : String(item.sourceTemplateId || item.source_template_id) === String(linkedTemplate.id)
        ));
        const steps = buildFutureTemplateUpdateSteps({
            template: linkedTemplate,
            applicationItems: linkedItems,
            cutoffDate: selectedDateKey
        });
        if (!steps.length) {
            toast('There are no linked future repeats to update.', { tone: 'error' });
            return;
        }
        setFutureUpdateReview({
            template: linkedTemplate,
            linkedItems,
            steps,
            cutoffDate: selectedDateKey
        });
    };

    const closeReview = () => {
        if (review?.variant === 'day') {
            setCraftEditor({
                initialDate: review.dateKey,
                initialBlocks: review.draftBlocks || []
            });
        }
        setReview(null);
    };

    const handleCustomMerge = (request) => {
        if (!review) return;
        const conflictDetails = (review.conflicts || []).map((conflict) => (
            `${conflict.dateKey}: ${conflict.proposed.item.title} overlaps ${conflict.existing.item.title}`
        )).join('; ');
        if (review.variant === 'day') {
            setReview(null);
            setCraftEditor({
                initialDate: review.dateKey,
                initialBlocks: review.draftBlocks || [],
                initialAssistantPrompt: `Resolve these schedule conflicts for ${review.dateKey}: ${conflictDetails}. Keep the plan one-time and use this rule: ${request}`
            });
            return;
        }
        const templateName = review.template?.name || 'the selected template';
        setReview(null);
        setAssistantOpen(true);
        setAssistantInput(`Apply “${templateName}” on ${selectedDateKey}. Conflicts: ${conflictDetails}. Resolve them with this rule: ${request}`);
    };

    const showToday = () => {
        setAnchorDate(new Date());
        setSelectedDate(new Date());
    };
    const weekHasToday = weekDates.some((date) => toLocalDateKey(date) === todayKey);
    const weekNav = (
        <WeekNav
            label={formatWeekRange(weekDates, now)}
            onMove={navigateWeek}
            onToday={weekHasToday && selectedDateKey === todayKey ? null : showToday}
        />
    );
    const weekBand = (
        <WeekBand
            label="Day"
            selected={weekDates.findIndex((date) => toLocalDateKey(date) === selectedDateKey)}
            onSelect={(index) => setSelectedDate(weekDates[index])}
            days={weekDates.map((date) => {
                const load = energyLoad(itemsForDate(date));
                const planned = load.reduce((sum, { minutes }) => sum + minutes, 0);
                return {
                    key: toLocalDateKey(date),
                    today: toLocalDateKey(date) === todayKey,
                    weekday: date.toLocaleDateString([], { weekday: 'short' }),
                    label: `${date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}, ${planned ? `${spellMinutes(planned)} planned` : 'free'}`,
                    content: (
                        <>
                            <span className="week-band__date">{date.getDate()}</span>
                            <span className="week-band__load" aria-hidden="true">
                                {load.map(({ id, minutes }) => <i key={id} style={{ flexGrow: minutes, background: `var(--energy-${id})` }} />)}
                            </span>
                        </>
                    )
                };
            })}
        />
    );

    const closeAddMenuThen = (action) => () => {
        setShowAddMenu(false);
        action();
    };

    const scheduleActions = (
        <>
            {transactions.canUndo && (
                <BarButton
                    icon={UndoGlyph}
                    className="is-arriving"
                    text="Undo"
                    label={transactions.undoLabel || 'Undo'}
                    disabled={transactions.isRunning}
                    onClick={async () => {
                        await transactions.undo();
                        toast('Undone.', { tone: 'success' });
                    }}
                />
            )}
            <RowMenu
                variant="plain"
                label="Day options"
                disabled={transactions.isRunning}
                items={[
                    templates.length > 0 && {
                        label: showTemplates ? 'Hide Templates' : 'Show Templates',
                        icon: LayoutTemplate,
                        onSelect: () => {
                            setShowTemplates((visible) => !visible);
                            setShowApplyOptions(false);
                        }
                    },
                    {
                        label: `Clear ${selectedDate.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}`,
                        icon: Trash2,
                        destructive: true,
                        onSelect: clearSelectedDay
                    }
                ].filter(Boolean)}
            />
            <div className="magic-add-menu-wrap" ref={addMenuRef}>
                <BarButton
                    icon={PlusGlyph}
                    tone="primary"
                    label="Add to schedule"
                    text="Add"
                    aria-haspopup="menu"
                    aria-expanded={showAddMenu}
                    onClick={() => setShowAddMenu((value) => !value)}
                />
                {showAddMenu && (
                    <div className="ios-menu magic-add-menu" role="menu">
                        <button type="button" role="menuitem" onClick={closeAddMenuThen(() => openQuickAdd(selectedDate, 9 * 60))}>New Event <Clock3 size={18} /></button>
                        <button type="button" role="menuitem" onClick={closeAddMenuThen(() => setCraftEditor({ initialDate: selectedDate }))}>Craft a Day <CalendarDays size={18} /></button>
                        <button type="button" role="menuitem" onClick={closeAddMenuThen(() => openQuickAdd(selectedDate, 9 * 60, 180, { itemKind: SCHEDULE_ITEM_KINDS.FLEXIBLE_SHELL }))}>Flexible Shell <LayoutTemplate size={18} /></button>
                        <button type="button" role="menuitem" onClick={closeAddMenuThen(() => setTemplateEditor({}))}>New Template <Plus size={18} /></button>
                        <span className="ios-menu__divider" aria-hidden="true" />
                        <button type="button" role="menuitem" onClick={closeAddMenuThen(() => fileInputRef.current?.click())}>Import from Photo <Upload size={18} /></button>
                        <button type="button" role="menuitem" onClick={closeAddMenuThen(handleVoice)}>{isListening ? 'Listening…' : 'Dictate'} <Mic size={18} /></button>
                        <button type="button" role="menuitem" onClick={closeAddMenuThen(() => { setAssistantOpen(true); setMobileInspectorOpen(true); })}>Schedule Assistant <Bot size={18} /></button>
                    </div>
                )}
            </div>
        </>
    );

    return (
        <div className="magic-schedule">
            {actionsSlot ? createPortal(scheduleActions, actionsSlot) : (
                <div className="magic-inline-actions">{scheduleActions}</div>
            )}
            <input ref={fileInputRef} type="file" accept="image/*" capture="environment" onChange={handleImageImport} hidden />

            {showTemplates && templates.length > 0 && (
                <section className="magic-templates" aria-label="Schedule templates">
                    <div className="section-head"><h2>Templates</h2></div>
                    <div className="magic-template-gallery">
                        {templates.map((template) => {
                            const isSelected = showApplyOptions && String(selectedTemplateId) === String(template.id);
                            return (
                                <button
                                    key={template.id}
                                    type="button"
                                    className="magic-template-card sun-raised"
                                    aria-pressed={isSelected}
                                    onClick={() => {
                                        if (isSelected) {
                                            setShowApplyOptions(false);
                                            return;
                                        }
                                        setSelectedTemplateId(template.id);
                                        setApplyMode('once');
                                        setRepeatDays([]);
                                        setRepeatEndDate('');
                                        setShowApplyOptions(true);
                                    }}
                                >
                                    <strong className="magic-template-card__name">{template.name}</strong>
                                    <TimelinePreview blocks={template.blocks} />
                                    <span className="magic-template-card__meta">{template.blocks.length} block{template.blocks.length === 1 ? '' : 's'}</span>
                                </button>
                            );
                        })}
                    </div>
                </section>
            )}

            {showApplyOptions && selectedTemplate && (
                <section className="magic-apply-bar" aria-label={`Apply ${selectedTemplate.name}`}>
                    <div className="magic-apply-bar__title">
                        <strong>Apply {selectedTemplate.name}</strong>
                        <span>{applyMode === 'once' ? 'On' : 'From'} {selectedDate.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</span>
                    </div>
                    <SegmentedControl
                        items={[{ id: 'once', label: 'This day' }, { id: 'repeat', label: 'Repeat' }]}
                        value={applyMode}
                        onChange={(mode) => {
                            setApplyMode(mode);
                            if (mode === 'repeat') setRepeatDays((days) => days.length ? days : [selectedDate.getDay()]);
                            else {
                                setRepeatDays([]);
                                setRepeatEndDate('');
                            }
                        }}
                        ariaLabel="How to apply the template"
                        className="band-segments"
                    />
                    {applyMode === 'repeat' && (
                        <>
                            <div className="magic-repeat-days" role="group" aria-label="Repeat weekdays">
                                {DAYS.map((day, index) => (
                                    <button
                                        type="button"
                                        key={`${day}-${index}`}
                                        aria-pressed={repeatDays.includes(index)}
                                        onClick={() => setRepeatDays((days) => days.includes(index) ? days.filter((value) => value !== index) : [...days, index].sort())}
                                        aria-label={`Repeat on ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][index]}`}
                                    >
                                        {day}
                                    </button>
                                ))}
                            </div>
                            <label className="pill-field">
                                Until
                                <input type="date" value={repeatEndDate} disabled={!repeatDays.length} onChange={(event) => setRepeatEndDate(event.target.value)} />
                            </label>
                        </>
                    )}
                    <div className="magic-apply-bar__actions">
                        <button type="button" className="ui-text-button is-destructive" disabled={deletingTemplateId === selectedTemplate.id} onClick={() => removeTemplate(selectedTemplate)}>Delete</button>
                        <button type="button" className="ui-text-button" onClick={() => setTemplateEditor(selectedTemplate)}>Edit</button>
                        <button type="button" className="is-main" onClick={() => beginApplyTemplate()}>Preview</button>
                    </div>
                </section>
            )}

            <div className={`magic-workspace${selectedItem || assistantOpen || mobileInspectorOpen ? ' has-inspector' : ''}`}>
                <section
                    className="magic-canvas-card"
                    onTouchStart={(event) => {
                        touchStartXRef.current = event.touches[0]?.clientX ?? null;
                    }}
                    onTouchEnd={(event) => {
                        const startX = touchStartXRef.current;
                        const endX = event.changedTouches[0]?.clientX;
                        touchStartXRef.current = null;
                        if (startX == null || endX == null || Math.abs(endX - startX) < 55) return;
                        shiftMobileDay(endX < startX ? 1 : -1);
                    }}
                >
                    {weekSlot === undefined ? weekNav : weekSlot && createPortal(weekNav, weekSlot)}
                    {mobile && weekBand}
                    <div className="magic-canvas-scroll" ref={canvasScrollRef}>
                        <div className="magic-canvas" ref={canvasRef} style={{ '--day-count': visibleDates.length, '--hour-height': `${HOUR_HEIGHT}px` }}>
                            {!mobile && <div className="magic-canvas__head">{weekBand}</div>}
                            <div className="magic-time-axis">
                                {Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, index) => (
                                    <span
                                        key={index}
                                        className={showNowInAxis && Math.abs((START_HOUR + index) * 60 - currentTimeMinutes) < 16 ? 'is-covered' : undefined}
                                        style={{ top: index * HOUR_HEIGHT }}
                                    >
                                        {timelineTimeLabel((START_HOUR + index) * 60)}
                                    </span>
                                ))}
                                {showNowInAxis && (
                                    <span className="magic-time-axis__now" style={{ top: currentTimeTop }} aria-hidden="true">
                                        {timeLabel(now)}
                                    </span>
                                )}
                            </div>
                            {visibleDates.map((date, dayIndex) => {
                                const dateKey = toLocalDateKey(date);
                                const dayItems = itemsForDate(date);
                                const overlapLayout = getScheduleOverlapLayout(dayItems);
                                return (
                                    <div
                                        key={dateKey}
                                        className="magic-day-column"
                                        style={{ '--day-index': dayIndex }}
                                        data-magic-date={dateKey}
                                        onPointerDown={(event) => {
                                            if (event.target !== event.currentTarget) return;
                                            const rect = event.currentTarget.getBoundingClientRect();
                                            const raw = START_HOUR * 60 + ((event.clientY - rect.top) / HOUR_HEIGHT) * 60;
                                            const minutes = Math.max(START_HOUR * 60, Math.min(END_HOUR * 60 - 15, Math.round(raw / 15) * 15));
                                            setSelectedDate(date);
                                            setDrag({
                                                mode: 'create',
                                                startMinutes: minutes,
                                                currentMinutes: minutes,
                                                currentDate: date,
                                                originX: event.clientX,
                                                originY: event.clientY,
                                                moved: false
                                            });
                                        }}
                                    >
                                        {Array.from({ length: END_HOUR - START_HOUR }, (_, index) => (
                                            <span key={index} className="magic-hour-line" style={{ top: index * HOUR_HEIGHT }} />
                                        ))}
                                        {/* Now: a solid line on today, a faint guide across the rest of the week. */}
                                        {showNowInAxis && (
                                            <div
                                                className={`magic-current-time${dateKey === todayKey ? '' : ' is-ghost'}`}
                                                style={{ top: currentTimeTop }}
                                                aria-hidden="true"
                                            />
                                        )}
                                        {dayItems.map((item) => renderBlock(item, date, overlapLayout))}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </section>

                {mobile && mobileInspectorOpen && <div className="magic-inspector-scrim" onClick={closeInspector} aria-hidden="true" />}
                <aside className={`magic-inspector${assistantOpen || mobileInspectorOpen ? ' is-open' : ''}`} aria-label="Schedule panel">
                    <div className="magic-inspector__bar">
                        <SegmentedControl
                            items={[{ id: 'block', label: 'Block' }, { id: 'assistant', label: 'Assistant' }]}
                            value={assistantOpen ? 'assistant' : 'block'}
                            onChange={(tab) => {
                                setAssistantOpen(tab === 'assistant');
                                setMobileInspectorOpen(true);
                            }}
                            ariaLabel="Schedule panel"
                            className="band-segments"
                        />
                        <button type="button" className="ui-round-button" onClick={closeInspector} aria-label="Close schedule panel"><X size={18} aria-hidden="true" /></button>
                    </div>
                    {assistantOpen ? (
                        <AssistantPanel
                            messages={assistantMessages}
                            busy={assistantBusy}
                            proposed={pendingAssistantActions}
                            intent={assistantIntent}
                            input={assistantInput}
                            onIntent={setAssistantIntent}
                            onInput={setAssistantInput}
                            onSend={sendAssistantMessage}
                            onConfirm={confirmAssistantActions}
                            onDismiss={() => setPendingAssistantActions(null)}
                        />
                    ) : selectedItem ? (
                        <BlockDetails
                            item={selectedItem}
                            live={liveSelectedItem}
                            nested={selectedChildren}
                            template={linkedTemplateIsNewer ? linkedTemplate : null}
                            onPriority={setSelectedPriority}
                            onEnergy={setSelectedEnergy}
                            onEdit={() => setModal({ event: liveSelectedItem, selectedDate, defaults: {} })}
                            onAddNested={() => {
                                const start = itemStart(selectedItem);
                                openQuickAdd(selectedDate, start.getHours() * 60 + start.getMinutes(), 60, {
                                    parentItemId: selectedItem.id,
                                    parent: selectedItem
                                });
                            }}
                            onDetach={() => transactions.runBatch([{
                                type: 'update',
                                id: selectedItem.id,
                                updates: { parentItemId: null },
                                before: selectedItem
                            }], `Detached ${selectedItem.title}`)}
                            onSelect={setSelectedItem}
                            onDelete={deleteSelected}
                            onUpdateFromTemplate={prepareFutureTemplateUpdate}
                        />
                    ) : <p className="magic-inspector__empty">Choose a block to see its details.</p>}
                </aside>
            </div>

            <ScheduleEventModal
                isOpen={Boolean(modal)}
                onClose={() => setModal(null)}
                onSave={saveModal}
                onDelete={async (_id, options) => {
                    if (!modal?.event) return;
                    await transactions.runBatch([{
                        type: 'delete',
                        item: modal.event,
                        options
                    }], `Deleted ${options?.occurrenceDate ? 'occurrence of ' : ''}${modal.event.title}`);
                    setModal(null);
                    setSelectedItem(null);
                }}
                event={modal?.event || null}
                selectedDate={modal?.selectedDate || selectedDate}
                defaults={modal?.defaults}
                itemKind={modal?.itemKind}
                parentItemId={modal?.parentItemId}
            />

            <MagicDayCraftEditor
                open={Boolean(craftEditor)}
                onClose={() => setCraftEditor(null)}
                onPreview={beginCraftDayReview}
                initialDate={craftEditor?.initialDate || selectedDate}
                initialBlocks={craftEditor?.initialBlocks}
                initialAssistantPrompt={craftEditor?.initialAssistantPrompt || ''}
                events={events}
                tasks={tasks}
                templates={templates}
            />

            <MagicTemplateEditor
                open={Boolean(templateEditor)}
                onClose={() => setTemplateEditor(null)}
                onSave={saveTemplate}
                template={templateEditor?.id ? templateEditor : null}
                currentDayBlocks={currentDayBlocks}
                onAskAI={() => {
                    setTemplateEditor(null);
                    setAssistantOpen(true);
                    setAssistantInput('Suggest a one-day schedule template for me based on my tasks, habits, projects, and preferences.');
                }}
            />

            <MagicConflictSheet
                open={Boolean(review)}
                onClose={closeReview}
                template={review?.template}
                planLabel={review?.planLabel}
                variant={review?.variant || 'template'}
                proposals={review?.proposals}
                conflicts={review?.conflicts}
                autoFitProposals={review?.autoFitProposals}
                autoFitConflicts={review?.autoFitConflicts}
                busy={transactions.isRunning}
                onConfirm={applyReviewedPlan}
                onCustomMerge={handleCustomMerge}
            />

            <Sheet
                open={Boolean(futureUpdateReview)}
                onClose={() => setFutureUpdateReview(null)}
                title="Review future template update"
                description={`Past occurrences stay unchanged. The new version begins ${futureUpdateReview?.cutoffDate || ''}.`}
                className="magic-future-update-sheet"
            >
                <div className="magic-future-update-review">
                    <div className="magic-review__summary">
                        <span><LayoutTemplate size={16} /> {futureUpdateReview?.template?.name} v{futureUpdateReview?.template?.version}</span>
                        <span><Redo2 size={16} /> One undoable batch</span>
                    </div>
                    <div className="magic-future-update-review__stats">
                        <div><strong>{futureUpdateReview?.steps.filter((step) => step.type === 'update').length || 0}</strong><span>series split at cutoff</span></div>
                        <div><strong>{futureUpdateReview?.steps.filter((step) => step.type === 'create').length || 0}</strong><span>new linked blocks</span></div>
                        <div><strong>{futureUpdateReview?.linkedItems.filter((item) => Object.keys(item.recurrenceOverrides || item.recurrence_overrides || {}).length).length || 0}</strong><span>customized series preserved</span></div>
                    </div>
                    <p>Detached child events are left untouched. Date and weekday customizations are copied onto the updated future series.</p>
                    <div className="magic-review__footer">
                        <button type="button" className="magic-secondary-button" onClick={() => setFutureUpdateReview(null)}>Cancel</button>
                        <button
                            type="button"
                            className="magic-primary-button"
                            disabled={transactions.isRunning}
                            onClick={async () => {
                                await transactions.runBatch(
                                    futureUpdateReview.steps,
                                    `Updated future repeats from ${futureUpdateReview.template.name}`
                                );
                                toast('Future linked repeats updated.', { tone: 'success' });
                                setFutureUpdateReview(null);
                                setSelectedItem(null);
                            }}
                        >
                            {transactions.isRunning ? 'Updating…' : 'Confirm future update'}
                        </button>
                    </div>
                </div>
            </Sheet>
        </div>
    );
};

export default MagicSchedule;
