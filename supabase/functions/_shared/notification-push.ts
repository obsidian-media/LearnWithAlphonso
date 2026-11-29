// The one place a server push is gated. send-push (the nudge trigger, the support notifier, the outbox drain) and
// complete-lesson (overtake) both come through processPush, so a rule exists once.
//
// DARK BY DEFAULT. While the database switch (notification_gate_settings.enabled, 20261204120000) is off, or cannot be
// read, processPush does exactly what send-push did before this existed: it requires userId, title and body, sends them
// as given, and returns the send result. Only with the switch on does it check the type, ask notification_admit, build the
// words from copy keys in the learner's language, record what it sent and queue what must wait. Nothing here reads a
// secret; the sender and the database client are passed in.
import {
  copyFor,
  copyLanguage,
  friendKeys,
  productKeys,
  type CopyLanguage,
} from "./notification-copy.ts";

export const PUSH_TYPES = ["gift", "duel", "nudge", "overtake", "product"] as const;
export type PushType = (typeof PUSH_TYPES)[number];
const FRIEND_TYPES: readonly string[] = ["gift", "duel", "nudge", "overtake"];
/** How long a queued push may wait before it is not worth sending (hours). Overtake is never queued. */
const EXPIRY_HOURS: Record<string, number> = {
  gift: 36,
  duel: 24,
  nudge: 12,
  // A support reply that arrives in quiet hours waits for 08:00; a day is more than long enough.
  product: 24,
};

/**
 * A caller from before the type check (the shipped nudge trigger before this migration, the support notifier before it was
 * updated) sends no `type`, only `data.type`. During the deploy window exactly these three words map to the type they always
 * meant; anything else is refused when the gate is on.
 */
const LEGACY_DATA_TYPE: Record<string, PushType> = {
  nudge: "nudge",
  overtake: "overtake",
  support: "product",
};

export type PushRequest = {
  userId?: unknown;
  type?: unknown;
  title?: unknown;
  body?: unknown;
  data?: unknown;
  outboxId?: unknown;
};

export type SendResult = { sent: number; failed?: number; skipped?: string | null };
export type Outcome = { status: number; body: Record<string, unknown> };

export type OutboxRow = {
  id: number;
  user_id: string;
  type: string;
  title_key: string;
  body_key: string;
  data: Record<string, unknown> | null;
  sender_id: string | null;
  not_before: string;
  expires_at: string;
  deferred: boolean;
  done_at: string | null;
};

export type Admission = {
  decision: "send" | "defer" | "drop";
  notBefore: string | null;
  reason: string | null;
  /** The defer was caused by the daily cap (a gift or duel gets that allowance once), not by quiet hours. */
  capDefer?: boolean;
  /** The log row reserved for a 'send' (released when no device received the push). */
  logId?: number | null;
};

export type QueuedPush = {
  user_id: string;
  type: string;
  title_key: string;
  body_key: string;
  data: Record<string, unknown>;
  sender_id: string | null;
  not_before: string;
  expires_at: string;
  deferred: boolean;
};

export type OutboxPatch = {
  not_before?: string;
  deferred?: boolean;
  claimed_at?: null;
  attempts?: number;
  sent_at?: string;
  dropped_reason?: string;
  done_at?: string;
};

export type PushDeps = {
  /** The database switch. A failed read must answer false (legacy behaviour), so an outage never changes what is sent. */
  gateEnabled: () => Promise<boolean>;
  /** notification_admit. Throws when the gate itself cannot answer. */
  admit: (a: {
    userId: string;
    type: string;
    nowIso: string;
    alreadyDeferred: boolean;
    senderId: string | null;
  }) => Promise<Admission>;
  language: (userId: string) => Promise<CopyLanguage>;
  deliver: (
    userId: string,
    title: string,
    body: string,
    data: Record<string, unknown>,
  ) => Promise<SendResult>;
  /** Gives back the log row reserved by admit when the push reached no device (it must not use up the day's cap). */
  release: (logId: number) => Promise<void>;
  loadOutbox: (id: number) => Promise<OutboxRow | null>;
  enqueue: (row: QueuedPush) => Promise<void>;
  updateOutbox: (id: number, patch: OutboxPatch) => Promise<void>;
  /** Counts and words only. Never throws. */
  recordOps: (
    event: string,
    detail: Record<string, string | number | boolean | null>,
    userId: string | null,
  ) => Promise<void>;
  now: () => Date;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const bad = (error: string): Outcome => ({ status: 400, body: { error } });
const ok = (body: Record<string, unknown>): Outcome => ({ status: 200, body });

/** What the phone receives as `data` for a friends push: the routing words and an optional duel id, nothing about a friend. */
export function deviceData(type: string, raw: Record<string, unknown>): Record<string, unknown> {
  if (!FRIEND_TYPES.includes(type)) return raw;
  // nudge and overtake keep the type word the shipped builds already route; the new kinds travel as `friends` + `kind`.
  const out: Record<string, unknown> = {
    type: type === "nudge" || type === "overtake" ? type : "friends",
    kind: type,
  };
  if (typeof raw.id === "string" || typeof raw.id === "number") out.id = raw.id;
  return out;
}

export async function processPush(deps: PushDeps, req: PushRequest): Promise<Outcome> {
  let gateOn = false;
  try {
    gateOn = await deps.gateEnabled();
  } catch {
    gateOn = false;
  }

  // ---- the legacy path: byte for byte what send-push did before the gate ----
  if (!gateOn) {
    if (!req.userId || !req.title || !req.body) return bad("userId, title, and body are required");
    const result = await deps.deliver(
      String(req.userId),
      String(req.title),
      String(req.body),
      isObject(req.data) ? req.data : {},
    );
    return ok({ ...result });
  }

  const now = deps.now();
  const nowIso = now.toISOString();

  // ---- who and what: from the outbox row when the drain sent only an id, else from the request ----
  let row: OutboxRow | null = null;
  let userId: string;
  let type: string;
  let rawData: Record<string, unknown>;
  let senderId: string | null;
  let alreadyDeferred = false;

  if (req.outboxId !== undefined) {
    const id = Number(req.outboxId);
    if (!Number.isSafeInteger(id) || id < 1) return bad("outboxId must be a positive whole number");
    row = await deps.loadOutbox(id);
    if (!row || row.done_at) return ok({ decision: "skip", reason: "no-such-row" });
    userId = row.user_id;
    type = row.type;
    rawData = isObject(row.data) ? row.data : {};
    senderId = row.sender_id;
    alreadyDeferred = row.deferred;
    if (Date.parse(row.expires_at) <= now.getTime()) {
      await deps.updateOutbox(row.id, { dropped_reason: "expired", done_at: nowIso });
      return ok({ decision: "drop", reason: "expired" });
    }
  } else {
    if (typeof req.userId !== "string" || !req.userId) return bad("userId is required");
    userId = req.userId;
    rawData = isObject(req.data) ? req.data : {};
    const given = typeof req.type === "string" ? req.type : null;
    const legacy = typeof rawData.type === "string" ? LEGACY_DATA_TYPE[rawData.type] : undefined;
    const resolved = given ?? legacy ?? null;
    if (resolved === null || !(PUSH_TYPES as readonly string[]).includes(resolved)) {
      return bad("a known push type is required");
    }
    type = resolved;
    senderId =
      typeof rawData.senderId === "string" && UUID.test(rawData.senderId) ? rawData.senderId : null;
  }

  if (
    type === "product" &&
    !row &&
    (typeof req.title !== "string" || !req.title || typeof req.body !== "string" || !req.body)
  ) {
    return bad("userId, title, and body are required");
  }

  // ---- the gate. Fail CLOSED for everything but product: a broken gate must not become an open tap. ----
  let admission: Admission;
  try {
    admission = await deps.admit({ userId, type, nowIso, alreadyDeferred, senderId });
  } catch {
    await deps.recordOps("notification_gate_error", { type }, userId);
    if (type !== "product") {
      if (row) await deps.updateOutbox(row.id, { dropped_reason: "gate-error", done_at: nowIso });
      return ok({ decision: "drop", reason: "gate-error" });
    }
    admission = { decision: "send", notBefore: null, reason: null };
  }

  if (admission.decision === "drop") {
    if (row)
      await deps.updateOutbox(row.id, {
        dropped_reason: admission.reason ?? "dropped",
        done_at: nowIso,
      });
    return ok({ decision: "drop", reason: admission.reason });
  }

  const keys = row
    ? { titleKey: row.title_key, bodyKey: row.body_key }
    : type === "product"
      ? productKeys()
      : friendKeys(type);

  if (admission.decision === "defer") {
    const notBefore = admission.notBefore;
    if (!notBefore) return ok({ decision: "drop", reason: "no-time" });
    if (row) {
      await deps.updateOutbox(row.id, {
        not_before: notBefore,
        // Only a cap-defer spends the gift/duel "defer once" allowance; a quiet-hours defer does not.
        deferred: alreadyDeferred || admission.capDefer === true,
        claimed_at: null,
        attempts: 0,
      });
    } else if (EXPIRY_HOURS[type] !== undefined) {
      await deps.enqueue({
        user_id: userId,
        type,
        title_key: keys.titleKey,
        body_key: keys.bodyKey,
        // A support reply keeps only its tap type: keys, never the words it arrived with.
        data: type === "product" ? { type: "support" } : deviceData(type, rawData),
        sender_id: senderId,
        not_before: notBefore,
        expires_at: new Date(now.getTime() + EXPIRY_HOURS[type] * 3_600_000).toISOString(),
        deferred: admission.capDefer === true,
      });
    } else {
      return ok({ decision: "drop", reason: "not-queueable" });
    }
    return ok({ decision: "defer", notBefore });
  }

  // ---- send ----
  let title: string;
  let message: string;
  let data: Record<string, unknown>;
  if (type === "product" && !row) {
    title = String(req.title);
    message = String(req.body);
    data = rawData;
  } else if (type === "product") {
    // A queued support reply: fixed, name-free copy from keys, and the tap type the phone already routes.
    const language = copyLanguage(await deps.language(userId).catch(() => "en"));
    const t = copyFor(keys.titleKey, language);
    const b = copyFor(keys.bodyKey, language);
    if (t === null || b === null) {
      await deps.updateOutbox(row!.id, { dropped_reason: "no-copy", done_at: nowIso });
      return ok({ decision: "drop", reason: "no-copy" });
    }
    title = t;
    message = b;
    data = { type: "support" };
  } else {
    // Friends pushes are built ONLY from keys: whatever title or body the caller sent is ignored, so a name can never reach a
    // lock screen through this path.
    const language = copyLanguage(await deps.language(userId).catch(() => "en"));
    const t = copyFor(keys.titleKey, language);
    const b = copyFor(keys.bodyKey, language);
    if (t === null || b === null) {
      if (row) await deps.updateOutbox(row.id, { dropped_reason: "no-copy", done_at: nowIso });
      return ok({ decision: "drop", reason: "no-copy" });
    }
    title = t;
    message = b;
    data = deviceData(type, rawData);
  }

  let result: SendResult;
  try {
    result = await deps.deliver(userId, title, message, data);
  } catch (e) {
    if (admission.logId) await deps.release(admission.logId).catch(() => undefined);
    throw e;
  }
  if (result.sent <= 0 && admission.logId) {
    // Nothing reached a device: the log row reserved at admission must not use up the day's cap.
    await deps.release(admission.logId).catch(() => undefined);
  }
  if (result.sent > 0) {
    if (row) await deps.updateOutbox(row.id, { sent_at: nowIso, done_at: nowIso });
  } else if (row && (result.failed ?? 0) === 0) {
    // Nowhere to send (no device, or push not configured): finished, not retried.
    await deps.updateOutbox(row.id, {
      dropped_reason: result.skipped ? "not-configured" : "no-device",
      done_at: nowIso,
    });
  }
  // A send that failed on every device leaves an outbox row for the drain to try again (3 attempts, then it is closed).
  return ok({ decision: "send", ...result });
}

// ---------------------------------------------------------------------------------------------------------------------
// The real dependencies, over a service-role client (structural types: the Deno test job cannot resolve supabase-js)
// ---------------------------------------------------------------------------------------------------------------------

// deno-lint-ignore no-explicit-any
type AdminLike = any;

export function makeDeps(admin: AdminLike, deliver: PushDeps["deliver"]): PushDeps {
  const fail = (what: string, error: { message: string } | null) => {
    if (error) throw new Error(`${what}: ${error.message}`);
  };
  return {
    gateEnabled: async () => {
      const { data, error } = await admin
        .from("notification_gate_settings")
        .select("enabled")
        .eq("singleton", true)
        .maybeSingle();
      if (error) return false;
      return data?.enabled === true;
    },
    admit: async (a) => {
      // notification_reserve = admit + log under a per-learner lock, so two simultaneous pushes cannot both pass the cap.
      const { data, error } = await admin.rpc("notification_reserve", {
        _user: a.userId,
        _type: a.type,
        _now: a.nowIso,
        _already_deferred: a.alreadyDeferred,
        _sender: a.senderId,
      });
      fail("notification_reserve", error);
      const first = Array.isArray(data) ? data[0] : data;
      if (!first || !["send", "defer", "drop"].includes(first.decision))
        throw new Error("notification_reserve: no decision");
      return {
        decision: first.decision,
        notBefore: first.not_before ?? null,
        reason: first.reason ?? null,
        capDefer: first.cap_defer === true,
        logId: first.log_id === null || first.log_id === undefined ? null : Number(first.log_id),
      };
    },
    language: async (userId) => {
      try {
        const { data } = await admin.auth.admin.getUserById(userId);
        const profile = data?.user?.user_metadata?.learner_profile;
        return copyLanguage(isObject(profile) ? profile.nativeLanguage : undefined);
      } catch {
        return "en";
      }
    },
    deliver,
    release: async (logId) => {
      const { error } = await admin.rpc("notification_release", { _log_id: logId });
      fail("notification_release", error);
    },
    loadOutbox: async (id) => {
      const { data, error } = await admin
        .from("notification_outbox")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      fail("load outbox", error);
      return (data as OutboxRow | null) ?? null;
    },
    enqueue: async (row) => {
      const { error } = await admin.from("notification_outbox").insert(row);
      fail("queue push", error);
    },
    updateOutbox: async (id, patch) => {
      const { error } = await admin.from("notification_outbox").update(patch).eq("id", id);
      fail("update outbox", error);
    },
    recordOps: async (event, detail, userId) => {
      try {
        await admin
          .from("ops_events")
          .insert({ event, source: "send-push", user_id: userId, detail });
      } catch {
        // counts only, and never worth failing a push over
      }
    },
    now: () => new Date(),
  };
}

/**
 * complete-lesson's overtake push for ONE overtaken friend. Same gate as every other push; with the switch off it is the old
 * call, unchanged (the sender is used directly: no ops event, no log).
 */
export async function overtakePush(
  admin: AdminLike,
  send: PushDeps["deliver"],
  userId: string,
): Promise<void> {
  await processPush(makeDeps(admin, send), {
    userId,
    type: "overtake",
    title: "Leaderboard update",
    body: "Someone passed you on the leaderboard!",
    data: { type: "overtake" },
  });
}
