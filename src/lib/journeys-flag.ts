import { rehearsalsEnabledFor } from "./rehearsals-flag";

/**
 * Journeys have two switches on top of Rehearsals (a journey step is a rehearsal, so rehearsals must be on for the
 * account). JOURNEYS_ENABLED is the global switch: a server env var, on only when it is exactly "true".
 * JOURNEYS_PREVIEW_USER_IDS is a comma list of account ids that see journeys (and draft templates) before everyone.
 *
 * Draft templates are shown to a preview account only (see servedTemplates), so JOURNEYS_ENABLED alone shows a learner
 * nothing until a template is approved.
 */
export const JOURNEYS_FLAG = "JOURNEYS_ENABLED";
export const JOURNEYS_PREVIEW_FLAG = "JOURNEYS_PREVIEW_USER_IDS";

export const journeysFlagOn = (): boolean => process.env[JOURNEYS_FLAG] === "true";

/** Is this account on the preview list? An empty or unset list is nobody. */
export function journeyPreviewFor(userId: string): boolean {
  if (!userId) return false;
  return (process.env[JOURNEYS_PREVIEW_FLAG] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "")
    .includes(userId);
}

/**
 * Whether journeys are on for THIS account: rehearsals are on for it AND (the global flag OR the account is a preview
 * account). A failed read of the rehearsals account switch answers "off" (fail closed), as rehearsalsEnabledFor does.
 */
export async function journeysEnabledFor(db: unknown, userId: string): Promise<boolean> {
  try {
    if (!(journeysFlagOn() || journeyPreviewFor(userId))) return false;
    return await rehearsalsEnabledFor(db, userId);
  } catch {
    return false;
  }
}
