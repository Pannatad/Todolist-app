-- Day plans: one row per user per day, written that day or the evening before.
-- top_tasks is a JSON array of three { "id", "title", "minutes", "done" };
-- focus is a JSON array of two { "text", "kept" } ("Social detox", kept that day).
CREATE TABLE IF NOT EXISTS public.day_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    day DATE NOT NULL,
    top_tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
    focus JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (user_id, day)
);

ALTER TABLE public.day_plans ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.update_day_plans_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc', now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS update_day_plans_updated_at ON public.day_plans;
CREATE TRIGGER update_day_plans_updated_at
    BEFORE UPDATE ON public.day_plans
    FOR EACH ROW
    EXECUTE FUNCTION public.update_day_plans_updated_at();

DROP POLICY IF EXISTS "Users can view their own day plans" ON public.day_plans;
CREATE POLICY "Users can view their own day plans"
    ON public.day_plans FOR SELECT
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert their own day plans" ON public.day_plans;
CREATE POLICY "Users can insert their own day plans"
    ON public.day_plans FOR INSERT
    WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update their own day plans" ON public.day_plans;
CREATE POLICY "Users can update their own day plans"
    ON public.day_plans FOR UPDATE
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete their own day plans" ON public.day_plans;
CREATE POLICY "Users can delete their own day plans"
    ON public.day_plans FOR DELETE
    USING ((select auth.uid()) = user_id);

GRANT ALL ON public.day_plans TO authenticated;
GRANT ALL ON public.day_plans TO service_role;
