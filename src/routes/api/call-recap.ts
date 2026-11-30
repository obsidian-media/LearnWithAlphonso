import { noStoreJson } from "@/lib/api-json";
import { createFileRoute } from "@tanstack/react-router";
import { isCourse, type Course } from "@/data/courses";
import { filterModelOutputs, makeBlockedTermCheck } from "@/lib/ai-safety";
import { boundTranscript } from "@/lib/chat-transcript-limits";
import { resolveLlmApiKey, resolveLlmChatModel } from "@/lib/llm-chat-model.server";
import {
  RECAP_MIN_LEARNER_TURNS,
  learnerTurnCount,
  recapStrings,
  topicLabel,
} from "@/lib/call-recap";
import { REHEARSAL_FINISH_MIN_REPLIES, isCallId } from "@/lib/practice-calls.server";
import { isRehearsalId, isStage, type Stage } from "@/lib/rehearsal-rules";
import { buildRunMemory, hasNumber } from "@/lib/rehearsal-run-memory";
import {
  buildSpeaking,
  countKeyPhrases,
  countSlowReplies,
  parseReplyLatencies,
  type RehearsalSpeaking,
} from "@/lib/rehearsal-speaking";
import { timedRoute } from "@/lib/stage-timer.server";

/**
 * POST /api/call-recap { callId, messages, cefrLevel?, scene?, replyLatenciesMs? }: the after-call recap (free). Up to three corrections
 * and one new phrase, written once per finished call by one short AI call. Every refusal is a plain 200 with
 * `recap: null`: the result screen never waits for this and never shows an error for it (a short call, a call that is
 * not this learner's or not finished, a recap already written, a model reply that did not check out). Only the gates
 * every AI route has (consent 403, quota 429, AI switched off 503, no session 401) answer with their usual status; the
 * clients hide the recap on any non-200.
 *
 * A failed attempt never consumes the call: the claim is an expiring lease (practice_calls.recap_claimed_at, 2 minutes),
 * the completed marker (recap_at) is set only by finish_call_recap together with the memory write, and a model or write
 * failure releases the claim and answers `{ recap: null, retry: true }` so the client can offer "Try again".
 *
 * replyLatenciesMs (a rehearsal run only, optional): one integer per learner reply, 0..60000 ms, at most 60 and never
 * more than the call's own reply count, from the end of the partner's voice to the learner starting to speak. Only two
 * counts are kept (how many were timed, how many took 4 s or more); the timings themselves are never stored. A wrong
 * shape is ignored as if it were not sent, and never fails the recap.
 *
 * The call's course and ownership come from the server's own practice_calls row, never from the request. The recap is
 * saved to the learner's memory (tutor_memory) for every learner (free for everyone, owner decision 2026-11-26),
 * behind the same consent, switch and quota gates as the recap itself. Hector's memory stays a Pro feature
 * (hector-call-end.ts, hector-respond.ts).
 */
const NONE = () => noStoreJson({ recap: null });
/** The attempt failed in a way a second try may fix (model, memory write, a database hiccup): the client offers "Try again". */
const RETRY = () => noStoreJson({ recap: null, retry: true });

/** A brief's key phrases as text: a plain string, or an object with a `text`. Anything else is skipped. */
function keyPhraseTexts(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((p) => {
    if (typeof p === "string") return [p];
    const t = (p as { text?: unknown } | null)?.text;
    return typeof t === "string" ? [t] : [];
  });
}

/**
 * The notes of "How you spoke" for the run just written: this run's counts against the learner's PREVIOUS finished run
 * of the SAME stage of the SAME rehearsal. A failed read of the previous run means no comparison, never no notes.
 */
async function speakingFor(
  admin: import("@supabase/supabase-js").SupabaseClient,
  userId: string,
  callId: string,
  run: { rehearsalId: string; stage: Stage },
  row: { replies?: number; short_replies?: number; english_replies?: number },
  key: { used: number; total: number },
  pauses: { slow: number; measured: number } | null,
): Promise<RehearsalSpeaking | undefined> {
  let prev: Parameters<typeof buildSpeaking>[1] = null;
  try {
    const { data } = await admin
      .from("rehearsal_runs")
      .select("practice_call_id,speaking_full,speaking_english,key_phrases_used,reply_latency_slow")
      .eq("user_id", userId)
      .eq("rehearsal_id", run.rehearsalId)
      .eq("stage", run.stage)
      .order("finished_at", { ascending: false })
      .limit(3);
    const rows = (data ?? []) as {
      practice_call_id: string | null;
      speaking_full: number | null;
      speaking_english: number | null;
      key_phrases_used: number | null;
      reply_latency_slow: number | null;
    }[];
    // No row for THIS call means no run was written (the learner deleted the rehearsal mid-call): no card.
    if (!rows.some((r) => r.practice_call_id === callId)) return undefined;
    const earlier = rows.find((r) => r.practice_call_id !== callId);
    if (earlier)
      prev = {
        full_replies: earlier.speaking_full,
        english_fallback: earlier.speaking_english,
        key_phrases: earlier.key_phrases_used,
        pauses: earlier.reply_latency_slow,
      };
  } catch {
    // The run cannot be confirmed, so nothing is shown.
    return undefined;
  }
  const replies = row.replies ?? 0;
  return buildSpeaking(
    {
      replies,
      full: Math.max(0, replies - (row.short_replies ?? 0)),
      english: row.english_replies ?? 0,
      keyUsed: key.used,
      keyTotal: key.total,
      ...(pauses ? pauses : {}),
    },
    prev,
  );
}

export const Route = createFileRoute("/api/call-recap")({
  server: {
    handlers: {
      POST: ({ request }) =>
        timedRoute("call-recap", async (timer) => {
          const key = resolveLlmApiKey();
          if (!key) return NONE();
          let body: {
            callId?: unknown;
            messages?: unknown;
            cefrLevel?: unknown;
            scene?: unknown;
            replyLatenciesMs?: unknown;
          };
          try {
            body = await request.json();
          } catch {
            return noStoreJson({ error: "Invalid JSON" }, { status: 400 });
          }
          const turns = boundTranscript(body.messages);
          // Short calls cost nothing: no AI call and no quota spent.
          if (!isCallId(body.callId) || learnerTurnCount(turns) < RECAP_MIN_LEARNER_TURNS)
            return NONE();
          const callId = body.callId;

          const { authorizeAiRequest } = await import("@/lib/ai-consent.server");
          const access = await timer.time("auth", () =>
            authorizeAiRequest(request, "recap", { route: "call-recap" }),
          );
          if (!access.ok) return access.response;
          const { userId } = access;

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const admin = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
          const { data: call } = await timer.time("call", async () =>
            admin
              .from("practice_calls")
              .select(
                "course,finished_at,recap_at,kind,item_key,replies,short_replies,english_replies",
              )
              .eq("id", callId)
              .eq("user_id", userId)
              .maybeSingle(),
          );
          const row = call as {
            course: string;
            finished_at: string | null;
            recap_at: string | null;
            kind?: string;
            item_key?: string;
            replies?: number;
            short_replies?: number;
            english_replies?: number;
          } | null;
          if (!row || !row.finished_at || row.recap_at || !isCourse(row.course)) return NONE();
          const course: Course = row.course;

          // A rehearsal call is a run only with the rehearsal finish rule's replies: fewer is no run (no AI call, no
          // memory, no stage done). A run also names its rehearsal, so the recap can say which hard moments came up.
          let runOf: {
            rehearsalId: string;
            stage: Stage;
            labels: string[];
            keyPhrases: string[];
            journeyId: string | null;
            journeyStep: string | null;
          } | null = null;
          if (row.kind === "rehearsal") {
            if ((row.replies ?? 0) < REHEARSAL_FINISH_MIN_REPLIES) return NONE();
            const [rehearsalId, stage] = (row.item_key ?? "").split(":");
            if (isRehearsalId(rehearsalId) && isStage(stage)) {
              const { data: found } = await timer.time("rehearsal", async () =>
                admin
                  .from("rehearsals")
                  .select("brief,journey_id,journey_step")
                  .eq("id", rehearsalId)
                  .eq("user_id", userId)
                  .maybeSingle(),
              );
              const briefOf = (
                found as {
                  brief?: { hardMoments?: { label?: unknown }[]; keyPhrases?: unknown };
                  journey_id?: string | null;
                  journey_step?: string | null;
                } | null
              )?.brief;
              const moments = briefOf?.hardMoments;
              if (found)
                runOf = {
                  rehearsalId,
                  stage,
                  labels: (moments ?? []).flatMap((m) =>
                    typeof m.label === "string" ? [m.label] : [],
                  ),
                  keyPhrases: keyPhraseTexts(briefOf?.keyPhrases),
                  journeyId: (found as { journey_id?: string | null }).journey_id ?? null,
                  journeyStep: (found as { journey_step?: string | null }).journey_step ?? null,
                };
            }
          }

          // One attempt at a time: an expiring claim before the AI call, so a second device or a reopened result cannot
          // bill twice while one is running. It is released on failure and only recap_at (set by finish_call_recap) ends it.
          const claim = await timer.time("claim", async () =>
            admin.rpc("claim_call_recap", { _user_id: userId, _call_id: callId }),
          );
          if (claim.error) return RETRY();
          if (claim.data !== true) return NONE();
          const release = async () => {
            try {
              await admin.rpc("release_call_recap", { _user_id: userId, _call_id: callId });
            } catch {
              // The lease expires by itself.
            }
          };
          const attempt = async () => {
            const { generateCallRecap, issueRecapToken } = await import("@/lib/call-recap.server");
            const cefr =
              typeof body.cefrLevel === "string" ? body.cefrLevel.slice(0, 4) : undefined;
            const scene = typeof body.scene === "string" ? body.scene.slice(0, 120) : undefined;
            const recap = await timer.time("llm", () =>
              generateCallRecap({
                apiKey: key,
                model: resolveLlmChatModel(),
                userId,
                course,
                cefrLevel: cefr,
                scene,
                turns,
                ...(runOf ? { rehearsalLabels: runOf.labels } : {}),
                signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
              }),
            );
            if (!recap) {
              await release();
              return RETRY();
            }

            // The same blocked-term check every model-written line passes; a blocked item is dropped, not shown.
            const verdicts = await filterModelOutputs(recapStrings(recap), {
              check: makeBlockedTermCheck(supabaseAdmin),
              course,
              route: "call-recap",
            });
            const kept = {
              corrections: recap.corrections.filter((_, i) => !verdicts[i]),
              phrase: recap.phrase && !verdicts[recap.corrections.length] ? recap.phrase : null,
            };
            const nothingToShow = kept.corrections.length === 0 && !kept.phrase;

            // Topic labels become weakness events (what native recorded through analyze-weaknesses); memory lines are kept too.
            const topics = [...new Set(kept.corrections.map((c) => c.topic))];
            const finishArgs = {
              _user_id: userId,
              _course: course,
              _call_id: callId,
              _topics: nothingToShow ? [] : topics,
              // A rehearsal is full of real details (a salary, a date): its corrected forms with a number never reach
              // everyday memory. Other call kinds are unchanged.
              _mistakes: (nothingToShow
                ? []
                : runOf
                  ? kept.corrections.filter((c) => !hasNumber(c.fixed))
                  : kept.corrections
              ).map((c) => ({
                topic: c.topic,
                // Only the corrected form is kept: never the learner's own words (they can hold names or details).
                text: c.fixed,
              })),
              _save: true,
            };
            // A rehearsal run: the same finish also writes the run's memory (moment labels and corrected forms only),
            // in one transaction, once per call.
            const run = runOf
              ? buildRunMemory({
                  corrections: kept.corrections,
                  moments: recap.moments ?? null,
                  labels: runOf.labels,
                })
              : null;
            const keyCount = runOf
              ? countKeyPhrases(
                  runOf.keyPhrases,
                  turns.filter((t) => t.role === "user").map((t) => t.content),
                )
              : { used: 0, total: 0 };
            // Reply timings (a rehearsal run only): a wrong shape, or more timings than the call had replies, is no signal.
            const latencies = runOf ? parseReplyLatencies(body.replyLatenciesMs) : null;
            const pauses =
              latencies && latencies.length <= (row.replies ?? 0)
                ? { slow: countSlowReplies(latencies), measured: latencies.length }
                : null;
            const memo = await timer.time("memory", async () =>
              run
                ? admin.rpc("finish_rehearsal_recap", {
                    ...finishArgs,
                    _moments: run.momentsShown,
                    _went_well: run.wentWell,
                    _corrections: run.corrections,
                    // The floor is passed, not repeated in SQL: the same number the check above used.
                    _min_replies: REHEARSAL_FINISH_MIN_REPLIES,
                    // Counts only: how many of the brief's key phrases the learner said, never the phrases.
                    ...(keyCount.total > 0
                      ? { _key_phrases_used: keyCount.used, _key_phrases_total: keyCount.total }
                      : {}),
                    // Counts only: how many replies were timed and how many were slow, never a timing.
                    ...(pauses
                      ? { _latency_total: pauses.measured, _latency_slow: pauses.slow }
                      : {}),
                  })
                : admin.rpc("finish_call_recap", finishArgs),
            );
            if (memo.error) {
              console.error("[call-recap] memory write failed");
              await release();
              return RETRY();
            }
            // The database's own finish rule refused the run: nothing was written, so nothing shows and the claim goes.
            if (run && memo.data === -2) {
              await release();
              return NONE();
            }
            // A run was written (a negative answer is "nothing to complete"): one count, the stage and nothing else.
            if (run && runOf && typeof memo.data === "number" && memo.data >= 0) {
              const { recordRehearsalUsage } = await import("@/lib/rehearsal-usage.server");
              await recordRehearsalUsage("rehearsal_stage_finished", { stage: runOf.stage });
              // The run that completes a journey step's last stage: one more count (position only). An ordinary
              // rehearsal counts nothing here.
              if (runOf.journeyId) {
                const { recordJourneyStepFinishedIfLast } =
                  await import("@/lib/journey-step-usage.server");
                await recordJourneyStepFinishedIfLast(admin, userId, runOf.rehearsalId, callId, {
                  journey_id: runOf.journeyId,
                  journey_step: runOf.journeyStep,
                });
              }
            }
            // "How you spoke": only for a run that was written. Absent for every other call.
            const speaking: RehearsalSpeaking | undefined =
              run && runOf && typeof memo.data === "number" && memo.data >= 0
                ? await speakingFor(admin, userId, callId, runOf, row, keyCount, pauses)
                : undefined;
            const speakingField = speaking ? { rehearsalSpeaking: speaking } : {};
            // Everything it had to say was filtered out: the call is completed with nothing written, and nothing shows.
            if (nothingToShow) return noStoreJson({ recap: null, ...speakingField });

            let token: string | null = null;
            try {
              token = issueRecapToken(userId, callId, course, kept);
            } catch {
              // No signing secret: the recap still shows, "Review these" does not.
            }
            return noStoreJson({
              recap: {
                corrections: kept.corrections.map((c) => ({
                  said: c.said,
                  fixed: c.fixed,
                  why: c.why,
                  topic: c.topic,
                  label: topicLabel(course, c.topic),
                })),
                phrase: kept.phrase
                  ? { text: kept.phrase.text, meaning: kept.phrase.meaning }
                  : null,
                reviewToken: token,
                saved: !memo.error,
                reviewCount: kept.corrections.length + (kept.phrase ? 1 : 0),
              },
              ...speakingField,
            });
          };
          try {
            return await attempt();
          } catch {
            await release();
            return RETRY();
          }
        }),
    },
  },
});
