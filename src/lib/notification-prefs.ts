/**
 * The web side of the notification preferences (slice N1): the row's types, a validator that mirrors the database's
 * rules, and thin callers for the three RPCs. Nothing renders these yet; the Settings section arrives in slice N2.
 *
 * The contract is tests/fixtures/notification-prefs.json (run against the real SQL by notification-prefs-migration.test.ts
 * and against this file by notification-prefs.test.ts), so the validator here and the function in the database cannot
 * drift apart. The database is the authority: this validator exists to refuse a bad patch before a round trip.
 */
import { DEFAULT_PREFS, POLICY, type NotificationPrefs } from "./notification-policy";

export type { NotificationPrefs } from "./notification-policy";

/** The row as the RPCs return it. `updated_at` is null for a learner who has never changed anything. */
export type NotificationPrefsRow = NotificationPrefs & { updated_at: string | null };

/** Only the keys to change. */
export type NotificationPrefsPatch = Partial<NotificationPrefs>;

export const NOTIFICATION_SWITCHES = [
  "streak",
  "practice",
  "rehearsal",
  "hearts",
  "recap",
  "friends",
] as const;
export type NotificationSwitch = (typeof NOTIFICATION_SWITCHES)[number];

/** The study-time picker: minutes after local midnight, 08:00 to 21:00 in quarter hours. */
export const STUDY_MINUTE = { min: POLICY.STUDY_MIN, max: POLICY.STUDY_MAX, step: 15 } as const;

export const isValidStudyMinute = (v: unknown): v is number =>
  typeof v === "number" &&
  Number.isInteger(v) &&
  v >= STUDY_MINUTE.min &&
  v <= STUDY_MINUTE.max &&
  v % STUDY_MINUTE.step === 0;

/** Every allowed picker value, in order. */
export const studyMinuteOptions = (): number[] => {
  const out: number[] = [];
  for (let m = STUDY_MINUTE.min; m <= STUDY_MINUTE.max; m += STUDY_MINUTE.step) out.push(m);
  return out;
};

/** "18:00" for 1080. */
export const formatStudyMinute = (minute: number): string =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

export type PatchCheck = { ok: true; patch: NotificationPrefsPatch } | { ok: false; error: string };

/** The same rules as set_my_notification_prefs: an object, known keys only, booleans for switches, a valid time. */
export function checkPrefsPatch(patch: unknown): PatchCheck {
  if (patch === null || typeof patch !== "object" || Array.isArray(patch)) {
    return { ok: false, error: "the patch must be a JSON object" };
  }
  const clean: Record<string, boolean | number> = {};
  for (const [key, value] of Object.entries(patch)) {
    if ((NOTIFICATION_SWITCHES as readonly string[]).includes(key)) {
      if (typeof value !== "boolean") return { ok: false, error: `${key} must be true or false` };
      clean[key] = value;
    } else if (key === "study_minute") {
      if (typeof value !== "number") return { ok: false, error: "study_minute must be a number" };
      if (!isValidStudyMinute(value)) {
        return { ok: false, error: "study_minute must be 480..1260 in steps of 15" };
      }
      clean[key] = value;
    } else {
      return { ok: false, error: `unknown key ${key}` };
    }
  }
  return { ok: true, patch: clean as NotificationPrefsPatch };
}

/** One row from an RPC response (PostgREST returns a one-row array for a set-returning function), or null if malformed. */
export function parsePrefsRow(data: unknown): NotificationPrefsRow | null {
  const row = Array.isArray(data) ? data[0] : data;
  if (row === null || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  for (const key of NOTIFICATION_SWITCHES) if (typeof r[key] !== "boolean") return null;
  if (!isValidStudyMinute(r.study_minute)) return null;
  const updated = r.updated_at;
  if (updated !== null && updated !== undefined && typeof updated !== "string") return null;
  return {
    streak: r.streak as boolean,
    practice: r.practice as boolean,
    rehearsal: r.rehearsal as boolean,
    hearts: r.hearts as boolean,
    recap: r.recap as boolean,
    friends: r.friends as boolean,
    study_minute: r.study_minute as number,
    updated_at: (updated as string | null | undefined) ?? null,
  };
}

/** The defaults as a full row (what a learner with no row has). */
export const DEFAULT_PREFS_ROW: NotificationPrefsRow = { ...DEFAULT_PREFS, updated_at: null };

type RpcResult = { data: unknown; error: { message: string; code?: string } | null };
/** The one method of the Supabase client these callers need; declared as a method so the real client is assignable. */
export interface PrefsRpcClient {
  rpc(fn: "get_my_notification_prefs"): PromiseLike<RpcResult>;
  rpc(
    fn: "set_my_notification_prefs",
    args: { _patch: NotificationPrefsPatch },
  ): PromiseLike<RpcResult>;
  rpc(fn: "report_local_plan", args: { _days: LocalPlanDay[] }): PromiseLike<RpcResult>;
}

export class NotificationPrefsError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "NotificationPrefsError";
  }
}

/** The caller's preferences (the defaults when the learner has never saved any). Throws NotificationPrefsError. */
export async function fetchNotificationPrefs(
  client: PrefsRpcClient,
): Promise<NotificationPrefsRow> {
  const { data, error } = await client.rpc("get_my_notification_prefs");
  if (error) throw new NotificationPrefsError(error.message, error.code);
  const row = parsePrefsRow(data);
  if (!row)
    throw new NotificationPrefsError("get_my_notification_prefs returned an unexpected shape");
  return row;
}

/** Save a patch and return the full row. A bad patch throws before any request is made. */
export async function saveNotificationPrefs(
  client: PrefsRpcClient,
  patch: NotificationPrefsPatch,
): Promise<NotificationPrefsRow> {
  const checked = checkPrefsPatch(patch);
  if (!checked.ok) throw new NotificationPrefsError(checked.error, "22023");
  const { data, error } = await client.rpc("set_my_notification_prefs", { _patch: checked.patch });
  if (error) throw new NotificationPrefsError(error.message, error.code);
  const row = parsePrefsRow(data);
  if (!row)
    throw new NotificationPrefsError("set_my_notification_prefs returned an unexpected shape");
  return row;
}

export type LocalPlanDay = { day: string; planned: 0 | 1 | 2 };

/** The phone's report of how many local notifications it has planned for today and tomorrow (best effort). */
export async function reportLocalPlan(
  client: PrefsRpcClient,
  days: LocalPlanDay[],
): Promise<number> {
  const { data, error } = await client.rpc("report_local_plan", { _days: days });
  if (error) throw new NotificationPrefsError(error.message, error.code);
  return typeof data === "number" ? data : 0;
}
