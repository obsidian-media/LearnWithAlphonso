import type { SupabaseClient } from "@supabase/supabase-js";
import { recordJourneyUsage } from "./journey-usage.server";
import { STAGES } from "./rehearsal-rules";
import { journeyFieldFor, loadJourneyTemplateIds } from "./rehearsals.server";

/**
 * Counts a journey step as finished. Called by call-recap once a rehearsal RUN was written (a retry of the same call
 * writes nothing and never gets here) and only for a journey step's rehearsal. It counts only the run that completed
 * the step: a non-hard-mode run, the first non-hard run of its stage, which makes every stage done. A hard-mode run, a
 * repeated stage and an already complete step count nothing. The row carries the position 1 to 8 only (no id, no step
 * key). Never throws: a failed read is no count, never the recap's problem.
 */ export async function recordJourneyStepFinishedIfLast(
  db: SupabaseClient,
  userId: string,
  rehearsalId: string,
  callId: string,
  /** The journey label of the rehearsal row (call-recap already read it); the caller checks journey_id is set. */
  label: { journey_id: string; journey_step: string | null },
): Promise<void> {
  try {
    const r = label;
    const { data: runs, error } = await db
      .from("rehearsal_runs")
      .select("stage,hard_mode,practice_call_id")
      .eq("rehearsal_id", rehearsalId)
      .eq("user_id", userId);
    if (error) return;
    const all = (runs ?? []) as { stage: string; hard_mode: boolean; practice_call_id: string }[];
    const mine = all.find((x) => x.practice_call_id === callId);
    if (!mine || mine.hard_mode) return;
    const stages = all.filter((x) => !x.hard_mode);
    if (stages.filter((x) => x.stage === mine.stage).length !== 1) return;
    if (new Set(stages.map((x) => x.stage)).size < STAGES.length) return;
    const templates = await loadJourneyTemplateIds(db, userId, [r]);
    const field = journeyFieldFor(r, templates.get(r.journey_id) ?? null);
    if (!field || field.position < 1 || field.position > 8) return;
    await recordJourneyUsage("journey_step_finished", {
      position: String(field.position) as "1",
    });
  } catch {
    // Never the recap's problem.
  }
}
