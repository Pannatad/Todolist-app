/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { createDayPlansRepo, createLocalDayPlansRepo, isMissingDayPlansTable } from '../data/dayPlansRepo';
import { emptyDayPlan, isDayPlanEmpty, normalizeDayPlan } from '../utils/dayPlan';
import { toLocalDateKey } from '../utils/scheduleOccurrences';
import { toast } from '../ui';

const DayPlanContext = createContext();
const SAVE_DELAY_MS = 600;
const HISTORY_DAYS = 60;

export const useDayPlans = () => {
    const context = useContext(DayPlanContext);
    if (!context) throw new Error('useDayPlans must be used within DayPlanProvider');
    return context;
};

const sinceKey = () => {
    const date = new Date();
    date.setDate(date.getDate() - HISTORY_DAYS);
    return toLocalDateKey(date);
};

/**
 * Day plans (Top 3 + Focus). Edits show at once; each day's latest version is
 * written after a short pause so typing doesn't send a request per key.
 */
export const DayPlanProvider = ({ children }) => {
    const { user } = useAuth();
    const userId = user?.id || null;
    const [plans, setPlans] = useState(() => new Map());
    // Set to the user id when their database has no day_plans table yet.
    const [missingTableFor, setMissingTableFor] = useState(null);
    const useLocal = !userId || missingTableFor === userId;
    const repo = useMemo(
        () => (useLocal ? createLocalDayPlansRepo(userId) : createDayPlansRepo(userId)),
        [useLocal, userId],
    );
    const plansRef = useRef(plans);
    const repoRef = useRef(repo);
    const pending = useRef(new Map());
    const timers = useRef(new Map());
    const saving = useRef(0);

    useEffect(() => { plansRef.current = plans; }, [plans]);
    useEffect(() => { repoRef.current = repo; }, [repo]);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const rows = await repo.list({ since: sinceKey() });
                // Plans kept in this browser while the table was missing go up now.
                if (!useLocal) {
                    const local = createLocalDayPlansRepo(userId);
                    const stranded = (await local.list()).map(normalizeDayPlan)
                        .filter((plan) => plan.day && !isDayPlanEmpty(plan) && !rows.some((row) => row.day === plan.day));
                    for (const plan of stranded) rows.push(await repo.save(plan));
                    local.clear();
                }
                if (!cancelled) setPlans(new Map(rows.map(normalizeDayPlan).map((plan) => [plan.day, plan])));
            } catch (error) {
                if (!useLocal && isMissingDayPlansTable(error)) {
                    console.warn('day_plans table missing; keeping day plans in this browser until the migration runs.');
                    if (!cancelled) setMissingTableFor(userId);
                    return;
                }
                console.error('Failed to load day plans:', error);
            }
        };
        load();
        return () => { cancelled = true; };
    }, [repo, useLocal, userId]);

    const flush = useCallback(async (day) => {
        window.clearTimeout(timers.current.get(day));
        timers.current.delete(day);
        const plan = pending.current.get(day);
        if (!plan) return;
        pending.current.delete(day);
        saving.current += 1;
        try {
            await repoRef.current.save(plan);
        } catch (error) {
            if (userId && isMissingDayPlansTable(error)) {
                await createLocalDayPlansRepo(userId).save(plan);
                setMissingTableFor(userId);
                return;
            }
            console.error('Failed to save day plan:', error);
            toast('Could not save your plan. Check your connection.', { tone: 'error' });
        } finally {
            saving.current -= 1;
        }
    }, [userId]);

    // Reconcile check-offs from Daybook without replacing edits in progress.
    useEffect(() => {
        if (useLocal) return undefined;
        let cancelled = false;
        let loading = false;
        const refresh = async () => {
            if (document.hidden || loading || pending.current.size || saving.current) return;
            const before = plansRef.current;
            loading = true;
            try {
                const rows = await repo.list({ since: sinceKey() });
                if (cancelled || plansRef.current !== before || pending.current.size || saving.current) return;
                const next = new Map(rows.map(normalizeDayPlan).map(plan => [plan.day, plan]));
                if (next.size === before.size && [...next].every(([day, plan]) =>
                    JSON.stringify(plan) === JSON.stringify(before.get(day)))) return;
                plansRef.current = next;
                setPlans(next);
            } catch (error) {
                console.warn('Could not refresh day plans.', error);
            } finally {
                loading = false;
            }
        };
        const timer = window.setInterval(refresh, 30000);
        window.addEventListener('focus', refresh);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
            window.removeEventListener('focus', refresh);
        };
    }, [repo, useLocal]);

    // Write anything still waiting when the tab hides or the app unmounts.
    useEffect(() => {
        const flushAll = () => { [...pending.current.keys()].forEach((day) => { flush(day); }); };
        const onHide = () => { if (document.hidden) flushAll(); };
        document.addEventListener('visibilitychange', onHide);
        window.addEventListener('pagehide', flushAll);
        return () => {
            document.removeEventListener('visibilitychange', onHide);
            window.removeEventListener('pagehide', flushAll);
            flushAll();
        };
    }, [flush]);

    const getPlan = useCallback((day) => plans.get(day) || emptyDayPlan(day), [plans]);

    const updatePlan = useCallback((day, update) => {
        const previous = pending.current.get(day) || plansRef.current.get(day) || emptyDayPlan(day);
        const next = normalizeDayPlan({ ...update(previous), day, id: previous.id });
        pending.current.set(day, next);
        plansRef.current = new Map(plansRef.current).set(day, next);
        setPlans(plansRef.current);
        window.clearTimeout(timers.current.get(day));
        timers.current.set(day, window.setTimeout(() => flush(day), SAVE_DELAY_MS));
    }, [flush]);

    const value = useMemo(() => ({ getPlan, updatePlan, flush }), [getPlan, updatePlan, flush]);

    return <DayPlanContext.Provider value={value}>{children}</DayPlanContext.Provider>;
};

export default DayPlanContext;
