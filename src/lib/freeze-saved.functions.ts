import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * The learner's local day a streak freeze last saved their streak (user_progress.freeze_saved_on, set by the trigger in
 * 20261206100000_streak_freeze_saved.sql), or null: never, or the read failed (the card then simply does not show).
 * The caller's own row (RLS).
 */
export const getFreezeSavedOn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ savedOn: string | null }> => {
    const { data, error } = await context.supabase
      .from("user_progress")
      .select("freeze_saved_on")
      .eq("user_id", context.userId)
      .maybeSingle();
    return { savedOn: error ? null : (data?.freeze_saved_on ?? null) };
  });
