import { supabase } from '../services/supabase';

// Signed-in users whose database doesn't have the day_plans table yet keep
// their plans in this browser (per user) until the migration runs; the
// provider then uploads them.
export const localDayPlansKey = (userId) => (userId ? `day-plans-${userId}` : 'day-plans-guest');

const toRow = (plan) => ({
    day: plan.day,
    top_tasks: plan.topTasks || [],
    focus: plan.focus || [],
});

export const createLocalDayPlansRepo = (userId) => {
    const key = localDayPlansKey(userId);
    const read = () => {
        try {
            const parsed = JSON.parse(localStorage.getItem(key) || '[]');
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    };
    const write = (rows) => {
        try { localStorage.setItem(key, JSON.stringify(rows)); }
        catch (error) { console.error('Failed to save day plans locally:', error); }
    };
    return {
        list: async () => read(),
        save: async (plan) => {
            const row = { ...toRow(plan), id: plan.id || plan.day, updated_at: new Date().toISOString() };
            write([...read().filter((item) => item.day !== plan.day), row]);
            return row;
        },
        clear: () => {
            try { localStorage.removeItem(key); } catch { /* storage blocked */ }
        },
    };
};

const createSupabaseDayPlansRepo = (userId, client) => ({
    list: async ({ since } = {}) => {
        let query = client.from('day_plans').select('*').eq('user_id', userId);
        if (since) query = query.gte('day', since);
        const { data, error } = await query.order('day', { ascending: true });
        if (error) throw error;
        return data || [];
    },
    save: async (plan) => {
        const { data, error } = await client.from('day_plans')
            .upsert({ ...toRow(plan), user_id: userId }, { onConflict: 'user_id,day' })
            .select().single();
        if (error) throw error;
        return data;
    },
});

export const isMissingDayPlansTable = (error) => (
    error?.code === '42P01' || error?.code === 'PGRST205' || /day_plans/i.test(error?.message || '')
);

export const createDayPlansRepo = (userId, client = supabase) => (
    userId && client ? createSupabaseDayPlansRepo(userId, client) : createLocalDayPlansRepo(null)
);
