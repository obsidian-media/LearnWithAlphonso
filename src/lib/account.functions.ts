import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { LEARNER_PROFILE_KEY } from "./learner-profile";
import { VOICE_PREFS_METADATA_KEY } from "./voice-catalog";
import { splitSupportLink } from "./support-links";

// Every table with a `user_id` column, exported via `.eq("user_id", ...)`.
// NOTE: "achievements" is the static catalogue (no user_id column at all --
// the user-owned table is "user_achievements", a bug this list previously
// had); "profiles" is handled separately below since its PK is `id`, not
// `user_id`. Keep this in sync with new user-scoped tables -- this list has
// silently drifted three times (language_progress/ai_rate_limits, then the
// whole gamification + push batch), each time producing incomplete GDPR
// exports with nothing failing. `account.functions.test.ts` now reads the
// migrations and fails the build instead of relying on remembering.
export const USER_ID_EXPORT_TABLES = [
  "activity_days",
  "buddy_pool",
  "buddy_age_confirmations",
  "buddy_pool_attempts",
  "display_name_migration_backup",
  "ai_rate_limits",
  "ai_usage",
  "challenge_completions",
  "device_tokens",
  "duel_queue",
  "friend_activity_events",
  "friendships",
  "language_progress",
  // Journeys (20261205100000): the learner's own journey and the first-step-free marker; own-row SELECT.
  "journeys",
  "journey_free_used",
  // Profile data (20261107120000); own-row SELECT.
  "learner_time_zones",
  "learning_days",
  "learning_goals",
  "lesson_completions",
  "mastered_words",
  // Notification preferences (20261204110000) and the phone's report of its planned notifications; own-row SELECT.
  "notification_local_plan",
  "notification_prefs",
  "podcast_play_events",
  "listen_progress",
  "podcast_playback",
  "podcast_quiz_awards",
  // Practice stars and each call's server-held tally (20261107032021); own-row SELECT.
  "practice_calls",
  "practice_stars",
  // Rehearsals (20261129100000): the learner's own plan, what each run taught the tutor, and the one-free-rehearsal marker.
  "rehearsals",
  "rehearsal_runs",
  "rehearsal_free_used",
  "review_items",
  "review_grade_attempts",
  "season_cohort_members",
  "season_placements",
  "signup_attribution",
  "skill_days",
  // Graded stories progress (20261121100000); own-row SELECT.
  "story_progress",
  "speech_days",
  "team_members",
  "team_mission_rewards",
  // What Alphonso remembers about a Pro learner (20261119100000): mistake topics and recap phrases; own-row SELECT.
  "tutor_memory",
  "user_achievements",
  "user_progress",
  "user_weekly_quest_claims",
  // Which Alphonso videos the learner watched (20261115100000); own-row SELECT.
  "video_watches",
  "weakness_events",
] as const;

// User-owned rows that are NOT keyed by `user_id`, so the scan above can't
// reach them -- both sides of a nudge and both sides of a duel are the
// account's own data for portability purposes.
export const OTHER_OWNED_EXPORT_TABLES = [
  { table: "nudges", columns: ["sender_id", "recipient_id"] },
  { table: "streak_freeze_gifts", columns: ["sender_id", "recipient_id"] },
  { table: "referrals", columns: ["referrer_id", "referee_id"] },
  { table: "duels", columns: ["challenger_id", "opponent_id"] },
  { table: "buddy_pairs", columns: ["user_a", "user_b"] },
  { table: "buddy_requests", columns: ["from_user", "to_user"] },
] as const;

// Rows of this account that the caller's own token cannot read (no client SELECT by design: reports, codes,
// server-side counters). The export reads them with the service role, filtered to exactly one column that holds this
// account's id, so nothing about anyone else comes back: blocked_users is read by `blocker` only, never by `blocked`,
// so the export never reveals who has blocked this account.
export const SERVICE_SCOPED_EXPORT_TABLES = [
  { table: "blocked_users", column: "blocker" },
  { table: "content_reports", column: "reporter" },
  { table: "teams", column: "created_by" },
  { table: "team_kicks", column: "user_id" },
  { table: "friend_invite_codes", column: "user_id" },
  { table: "buddy_members", column: "user_id" },
  { table: "lesson_completion_hits", column: "user_id" },
  // Weekly XP sums kept for the leaderboard (20261105100800); no client read.
  { table: "weekly_xp_totals", column: "user_id" },
  // Hearts settled on the server (20261105101000): heart losses the app reported, each lesson's settlement, and the
  // cached Pro answer that gives unlimited hearts. No client read.
  { table: "heart_loss_reports", column: "user_id" },
  { table: "lesson_heart_settlements", column: "user_id" },
  // Which server pushes were sent on which local day (20261204110000): the type word and the day, never any text. No client read.
  { table: "notification_log", column: "user_id" },
  // Pushes waiting for a better time (20261204120000): copy KEYS and small ids only (no title, body or name), pushes meant for this learner. No client read.
  { table: "notification_outbox", column: "user_id" },
  // Each lesson session's stored result (20261125110000), kept so a repeated save returns the same answer.
  { table: "lesson_session_redemptions", column: "user_id" },
  { table: "hearts_pro_status", column: "user_id" },
  // Which Hector calls were already saved (20261128200000): the learner's id and a call id, nothing else. No client read.
  { table: "hector_call_ends", column: "user_id" },
  // The learner's own restrictions and gifted Pro periods (20261113100000). Never staff_notes or the action record.
  { table: "user_restrictions", column: "user_id" },
  { table: "pro_grants", column: "user_id" },
  // Whether rehearsals were switched off for this account, and why (20261130100000). No client read.
  { table: "rehearsals_off", column: "user_id" },
  // What each AI call cost (20261118200000): the learner's own usage by kind, vendor, model and day. No content.
  { table: "ai_cost_log", column: "user_id" },
  { table: "ai_cost_daily", column: "user_id" },
  // Server-side failure events that involved this learner (20261125140000): event name, source and ids/codes only.
  { table: "ops_events", column: "user_id" },
  // The Help chat (20261117100000): what the learner wrote and was answered, with explicit columns so staff internals
  // (assigned_to, ai_summary, handoff_reason, ai_facts, author_id) stay out. Never support_notes. Deleting the account
  // removes all of it by ON DELETE CASCADE.
  {
    table: "support_conversations",
    column: "user_id",
    columns: "id, status, channel, topic, created_at, updated_at, solved_at",
  },
  {
    table: "support_messages",
    column: "user_id",
    columns: "id, conversation_id, author_kind, body, created_at",
  },
  // The learner's journey share links (20261205110000): the label, what each includes and when it lapsed, with EXPLICIT
  // columns so token_hash (the only thing that opens a link) is never exported. No client read.
  {
    table: "journey_shares",
    column: "user_id",
    columns:
      "id, journey_id, label, include_stages, include_phrases, include_dates, created_at, expires_at, revoked_at",
  },
] as const;

// Tables with no user column of their own (rows belong to a buddy pair). They are read WHOLE as the caller; each one's
// own-pairs SELECT policy is what limits the export to this account's pairs.
export const RLS_SCOPED_EXPORT_TABLES = ["buddy_weeks", "buddy_messages"] as const;

// deleteMyAccount issues its DELETEs *as the caller*, so this is deliberately
// only the tables where `authenticated` has a DELETE *policy*, not merely a
// grant. With RLS on and no DELETE policy a delete matches zero rows and still
// "succeeds", so listing a table without one is dead code that reads as
// cleanup (activity_days, user_progress, ai_usage and ai_rate_limits were
// listed that way until 2026-10-06; their DELETE grants were revoked in
// 20261006130000, BACKLOG 0.0-ae). Everything else, including those four, is
// cleaned up by ON DELETE CASCADE from auth.users when deleteUser() runs
// below, so nothing is left behind. review_items, lesson_completions,
// user_achievements and language_progress were listed here until 20261125100000,
// which revoked the client DELETE grant on them (progress rows must not be
// removable from a client); the cascade removes them with the account.
// content_reports is the one exception: its
// reporter/reported become NULL and the report is kept for 90 days for moderation
// (20261105101100), with nothing from the profile.
export const USER_DELETE_TABLES = ["friendships"] as const;

const ACCOUNT_DELETION_RETRY_MESSAGE =
  "We couldn't finish deleting your account. Your account is still active; please try again. Contact support if the problem continues.";

// user_progress carries account-wide state (streak/hearts) plus five
// columns frozen since the 2026-09-08 multi-course migration -- xp,
// cefr_level, league_tier and both placement_* trios all moved to
// language_progress (per course), and nothing writes the user_progress
// copies anymore (the dead mergeGuestProgress endpoint was the one exception;
// it was removed 2026-10-06 because it let any signed-in user insert up to 500
// fake lesson completions, which team missions would have turned into XP).
// Exporting them via select("*") showed a GDPR download two disagreeing
// values for the same concept (e.g. xp) with no way to tell which was
// real -- §2.2's "related, smaller finding not fixed".
const USER_PROGRESS_EXPORT_COLUMNS =
  "user_id,streak,longest_streak,last_active_date,last_review_bonus_date,hearts,hearts_refill_at,streak_freezes,updated_at";

const EXPORT_PAGE_SIZE = 500;

type ExportPage = {
  data: unknown[] | null;
  error: { message: string } | null;
  count: number | null;
};

/** Never interpret one capped PostgREST response as the whole table. */
async function readAllExportPages(
  table: string,
  page: (first: number, last: number) => PromiseLike<ExportPage>,
): Promise<unknown[]> {
  const rows: unknown[] = [];
  let expectedCount: number | null = null;
  for (let first = 0; ; first += EXPORT_PAGE_SIZE) {
    const result = await page(first, first + EXPORT_PAGE_SIZE - 1);
    if (result.error || !Array.isArray(result.data)) {
      throw new Error(`exportMyData: could not read ${table}; the export would be incomplete`);
    }
    if (result.count !== null && result.count !== undefined) {
      expectedCount ??= result.count;
    }
    rows.push(...result.data);
    if (result.data.length < EXPORT_PAGE_SIZE) break;
  }
  if (expectedCount !== null && rows.length !== expectedCount) {
    throw new Error(`exportMyData: ${table} changed during pagination; retry the export`);
  }
  // Pages are read without a shared sort key (the tables have different keys), so a row can move between
  // pages mid-read. With the count unchanged, every skipped row shows up as another row read twice, and no
  // exported table can hold two identical rows, so a duplicate means the export is missing something.
  if (
    rows.length > EXPORT_PAGE_SIZE &&
    new Set(rows.map((r) => JSON.stringify(r))).size < rows.length
  ) {
    throw new Error(`exportMyData: ${table} changed during pagination; retry the export`);
  }
  return rows;
}

/** Export every row this account owns (GDPR data portability). */
export const exportMyData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId, claims } = context;
    await (await import("./live-session.server")).requireLiveSession(context.accessToken, userId);
    // Tables are parallel; pages within a table are sequential so no capped
    // PostgREST response silently truncates a large account.
    const [userIdRows, otherOwnedRows, profileResult, rlsScopedRows] = await Promise.all([
      Promise.all(
        USER_ID_EXPORT_TABLES.map((table) =>
          readAllExportPages(table, (first, last) =>
            supabase
              // podcast_quiz_awards, speech_days and the practice tables are not in the generated types until they are
              // regenerated against a database that has their migrations (regenerate-supabase-types.yml, after
              // deploy). Every table here has a user_id.
              .from(
                table as Exclude<
                  typeof table,
                  | "podcast_quiz_awards"
                  | "speech_days"
                  | "practice_calls"
                  | "practice_stars"
                  | "rehearsals"
                  | "rehearsal_runs"
                  | "rehearsal_free_used"
                  | "tutor_memory"
                  | "learner_time_zones"
                  | "notification_local_plan"
                  | "notification_prefs"
                  | "learning_days"
                  | "mastered_words"
                  | "skill_days"
                  | "video_watches"
                  | "story_progress"
                >,
              )
              .select(table === "user_progress" ? USER_PROGRESS_EXPORT_COLUMNS : "*", {
                count: "exact",
              })
              .eq("user_id", userId)
              .range(first, last),
          ),
        ),
      ),
      Promise.all(
        OTHER_OWNED_EXPORT_TABLES.map(({ table, columns }) =>
          readAllExportPages(table, (first, last) =>
            supabase
              .from(table)
              .select("*", { count: "exact" })
              .or(columns.map((c) => `${c}.eq.${userId}`).join(","))
              .range(first, last),
          ),
        ),
      ),
      supabase.from("profiles").select("*").eq("id", userId),
      Promise.all(
        RLS_SCOPED_EXPORT_TABLES.map((table) =>
          readAllExportPages(table, (first, last) =>
            supabase.from(table).select("*", { count: "exact" }).range(first, last),
          ),
        ),
      ),
    ]);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const serviceScopedRows = await Promise.all(
      SERVICE_SCOPED_EXPORT_TABLES.map((entry) =>
        readAllExportPages(entry.table, (first, last) =>
          supabaseAdmin
            // Not every one of these tables is in the generated types' client-facing set; each has the column named.
            .from(entry.table as "teams")
            // An entry may name explicit columns (the Help chat leaves out staff internals); the rest read everything.
            .select(("columns" in entry ? entry.columns : "*") as "*", { count: "exact" })
            .eq(entry.column as "created_by", userId)
            .range(first, last),
        ),
      ),
    );
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (authError || !authData?.user) {
      throw new Error(
        "exportMyData: could not read the account record; the export would be incomplete",
      );
    }
    // A read that errors (revoked privilege, outage) used to become an empty array, so a GDPR export
    // could look complete while omitting a table. Fail instead and name the tables.
    const failed = profileResult.error ? ["profiles"] : [];
    if (failed.length > 0) {
      throw new Error(
        `exportMyData: could not read ${failed.join(", ")}; the export would be incomplete`,
      );
    }
    const tables: Record<string, unknown[]> = {};
    USER_ID_EXPORT_TABLES.forEach((table, i) => {
      tables[table] = userIdRows[i];
    });
    OTHER_OWNED_EXPORT_TABLES.forEach(({ table }, i) => {
      tables[table] = otherOwnedRows[i];
    });
    tables.profiles = profileResult.data ?? [];
    RLS_SCOPED_EXPORT_TABLES.forEach((table, i) => {
      tables[table] = rlsScopedRows[i];
    });
    SERVICE_SCOPED_EXPORT_TABLES.forEach(({ table }, i) => {
      tables[table] = serviceScopedRows[i];
    });
    // An AI answer stores its app link as a trailing [[link:id]] marker; the export gives the text and the link apart.
    tables.support_messages = (tables.support_messages ?? []).map((row) => {
      const r = row as { author_kind?: string; body?: unknown };
      if (r.author_kind !== "ai" || typeof r.body !== "string") return row;
      const { text, link } = splitSupportLink(r.body);
      return { ...r, body: text, link };
    });
    const exported: Record<string, unknown> = { ...tables };
    // How the account signs in and when it was created: the auth record, without any token or secret.
    exported.account = {
      created_at: authData.user.created_at ?? null,
      last_sign_in_at: authData.user.last_sign_in_at ?? null,
      sign_in_methods: [...new Set((authData.user.identities ?? []).map((i) => i.provider))],
    };
    // Choices kept on the account record rather than in a table: the first-run answers (name, native language,
    // country, goal, level, daily time, age range, interests, how they heard about us) and the voice choices.
    const meta = (authData.user.user_metadata ?? {}) as Record<string, unknown>;
    exported.preferences = {
      learner_profile: meta[LEARNER_PROFILE_KEY] ?? null,
      voices: meta[VOICE_PREFS_METADATA_KEY] ?? null,
    };
    return {
      exported_at: new Date().toISOString(),
      user_id: userId,
      // The account's own email lives on auth.users, not any table this
      // handler is scoped to query as the caller -- profiles has no email
      // column (confirmed against the live schema). It's already right
      // here in the verified JWT claims from requireSupabaseAuth, so no
      // extra round trip is needed. Without this, a GDPR "download my
      // data" export silently omitted the one field the privacy policy's
      // own "What we collect" section lists first.
      email: (claims as { email?: string }).email ?? null,
      tables: JSON.stringify(exported),
    };
  });

/** Permanently delete the account and all associated data (GDPR erasure). */
/**
 * "revoked": Apple confirmed the grant is gone.
 * "not_applicable": nothing to revoke. This learner has no Apple identity
 * and no stored grant. Expected and common; not logged.
 * "not_configured": the Apple secrets are missing, and this learner did
 * sign in with Apple (or the lookup failed, so we cannot tell). A live
 * grant may remain, which App Review treats as a deletion defect. Logged
 * with console.error so it shows in Vercel logs.
 * "failed": a grant may still be live. When Apple's call failed with a
 * stored grant in hand, a retry is queued (apple_revocation_pending). Either Apple's revoke call did not
 * succeed, or the stored grant could not be read, or the learner has an
 * Apple identity (or one could not be ruled out) but no stored grant.
 * See the call sites.
 */
export type AppleRevocationStatus = "revoked" | "not_applicable" | "not_configured" | "failed";

/** true / false from the auth record; "unknown" when the lookup itself failed. Never throws. */
async function appleIdentityOf(
  supabaseAdmin: SupabaseClient<Database>,
  userId: string,
): Promise<boolean | "unknown"> {
  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (error || !data?.user) return "unknown";
    const providers = Array.isArray(data.user.app_metadata?.providers)
      ? (data.user.app_metadata.providers as unknown[])
      : [];
    return (
      providers.includes("apple") ||
      (data.user.identities ?? []).some((i) => i.provider === "apple")
    );
  } catch {
    return "unknown";
  }
}

/**
 * Revokes the user's Apple grant if there is one, reporting what
 * happened. Never throws -- see the call site in deleteMyAccount.
 *
 * Was a bare boolean that collapsed "nothing to revoke" and "revocation
 * genuinely failed" into the same `false`, and neither call site (here
 * nor adminDeleteReportedUser) read the result at all -- found in a
 * 2026-09-28 audit to be silent end-to-end: a real revocation failure
 * produced no log, no alert, nothing. Both call sites now log the
 * "failed" case specifically, which is the one that needs a human to
 * notice and re-run revocation by hand.
 *
 * Exported so admin.functions.ts's adminDeleteReportedUser can reuse the
 * exact same revoke-then-delete step for an admin-initiated deletion --
 * Apple's requirement to revoke on account deletion applies regardless of
 * who deletes the account, and this is the only place that talks to
 * apple_auth_tokens + the revoke API.
 */
export async function revokeAppleGrantForUser(
  supabaseAdmin: SupabaseClient<Database>,
  userId: string,
): Promise<AppleRevocationStatus> {
  try {
    const { appleConfigFromEnv, revokeAppleGrant } = await import("@/lib/apple-revocation");
    const config = appleConfigFromEnv();
    if (!config) {
      const apple = await appleIdentityOf(supabaseAdmin, userId);
      if (apple === false) return "not_applicable";
      console.error(
        apple === true
          ? `[apple-revocation] NOT CONFIGURED: a deleted account signed in with Apple, but APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY or APPLE_CLIENT_ID is missing, so the Apple grant was not revoked.`
          : `[apple-revocation] NOT CONFIGURED: the Apple secrets are missing and the identity lookup for a deleted account failed, so an Apple grant may not have been revoked.`,
      );
      return "not_configured";
    }

    const { data, error } = await supabaseAdmin
      .from("apple_auth_tokens")
      .select("refresh_token")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return "failed";
    const refreshToken = data?.refresh_token;
    if (!refreshToken) {
      // No stored credential does not prove a linked Apple grant is absent:
      // authorization-code exchange can fail after sign-in succeeds.
      return (await appleIdentityOf(supabaseAdmin, userId)) === false ? "not_applicable" : "failed";
    }

    // Stored sealed when APPLE_TOKEN_ENCRYPTION_KEY is set (token-sealing.server.ts); parked below in the same form.
    const { openToken } = await import("./token-sealing.server");
    const revoked = await revokeAppleGrant(config, openToken(refreshToken));
    if (revoked) return "revoked";
    // The stored grant is deleted with the account (ON DELETE CASCADE), which used to make this failure
    // permanent. Park the credential, with nothing that links it to the account, so the scheduled pass
    // (maintenance.server.ts) can keep trying for a bounded time.
    const { error: parkError } = await supabaseAdmin
      .from("apple_revocation_pending")
      .insert({ refresh_token: refreshToken });
    if (parkError) {
      console.error(`[apple-revocation] could not queue a retry: ${parkError.message}`);
    }
    return "failed";
  } catch {
    return "failed";
  }
}

/**
 * After the account is gone: erase its subscriber record at RevenueCat. Best-effort and never throws, because
 * the deletion has already happened and must be reported as done. A failed erase is queued in
 * revenuecat_erasure_pending and retried by the scheduled pass (maintenance.server.ts), so nothing depends on
 * someone reading a log, and no account id is written to the logs.
 * Exported for adminDeleteReportedUser, which deletes accounts too.
 */
export async function eraseSubscriberRecord(userId: string): Promise<void> {
  try {
    const { revenueCatConfigFromEnv, deleteAccountSubscribers, cancelAccountWebSubscriptions } =
      await import("@/lib/revenuecat-entitlement");
    const config = revenueCatConfigFromEnv();
    // Both ids the account's purchases can be under (its subscription identifier and its account id).
    // Web billing is cancelled before the record is erased: erasing first would leave a card being charged with no
    // account left to manage it from. A failed cancel queues the id and erases nothing; the scheduled retry cancels
    // and then erases.
    const cancelled = config ? await cancelAccountWebSubscriptions(config, userId) : "failed";
    const outcome =
      config && cancelled !== "failed" ? await deleteAccountSubscribers(config, userId) : "failed";
    if (outcome === "erased") return;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("revenuecat_erasure_pending")
      .upsert({ app_user_id: userId }, { onConflict: "app_user_id", ignoreDuplicates: true });
    console.error(
      error
        ? `[account-deletion] a RevenueCat subscriber record was NOT erased and could not be queued for a retry: ${error.message}`
        : `[account-deletion] a RevenueCat subscriber record was not erased${config ? "" : " (RevenueCat is not configured)"}; queued for a retry.`,
    );
  } catch (e) {
    console.error(
      `[account-deletion] erasing a RevenueCat subscriber record threw: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
}

export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ confirm: z.literal("DELETE") }).parse(d))
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await (await import("./live-session.server")).requireLiveSession(context.accessToken, userId);

    // Remove owned rows first, as the caller, so RLS stays the source of
    // truth. "profiles" is deliberately not deleted here -- its FK to
    // auth.users is ON DELETE CASCADE, and "authenticated" holds no DELETE
    // grant on it (only SELECT and a column-level UPDATE), so a client-side
    // delete would just fail; the deleteUser() call below cleans it up.
    const deleteResults = await Promise.all(
      USER_DELETE_TABLES.map(async (table) => ({
        table,
        result: await supabase.from(table).delete().eq("user_id", userId),
      })),
    );
    const failedDeletes = deleteResults
      .filter(({ result }) => result.error)
      .map(({ table, result }) => `${table}: ${result.error?.message ?? "unknown error"}`);
    if (failedDeletes.length > 0) {
      // Keep the account active so the caller can retry. Detailed table errors
      // belong in server logs; never serialize schema or backend details to clients.
      console.error("[account-deletion] Owned-row cleanup incomplete", failedDeletes);
      throw new Error(ACCOUNT_DELETION_RETRY_MESSAGE);
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Apple requires an app offering Sign in with Apple to revoke the
    // user's grant when they delete their account. Done BEFORE deleteUser,
    // because the row is FK'd to auth.users ON DELETE CASCADE and would be
    // gone afterwards.
    //
    // Deliberately never throws. A user's right to delete their account
    // cannot depend on Apple being reachable, or on these secrets being
    // configured -- so the outcome is reported, and deletion proceeds
    // either way. "failed" means a grant is still live and is a
    // compliance problem to chase; refusing the deletion would be a
    // worse one.
    const appleRevocationStatus = await revokeAppleGrantForUser(supabaseAdmin, userId);
    // Was computed and returned to the caller but never actually looked
    // at anywhere -- neither this server log nor the iOS client read it
    // (found in a 2026-09-28 audit). The retry itself is queued inside
    // revokeAppleGrantForUser; this line keeps the failure visible in the logs.
    if (appleRevocationStatus === "failed") {
      console.error(
        `[apple-revocation] FAILED to revoke an Apple grant during account deletion -- a live grant may still exist.`,
      );
    }

    // Friend rows pointing at this user are not owned by them.
    const { error: friendshipCleanupError } = await supabaseAdmin
      .from("friendships")
      .delete()
      .eq("friend_id", userId);
    if (friendshipCleanupError) {
      console.error("[account-deletion] Incoming friendship cleanup failed", {
        code: friendshipCleanupError.code,
      });
      throw new Error(ACCOUNT_DELETION_RETRY_MESSAGE);
    }
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) {
      console.error("[account-deletion] Auth user deletion failed", { code: error.code });
      throw new Error(ACCOUNT_DELETION_RETRY_MESSAGE);
    }
    await eraseSubscriberRecord(userId);

    return { deleted: true, appleRevocationStatus };
  });
