// Run with `deno test gate.test.ts` inside the function directory (CI does). Drives processPush, the one place a server push
// is gated, with fake dependencies: no network, no database, no secrets.
import { assert, assertEquals, assertFalse } from "jsr:@std/assert@1";
import {
  deviceData,
  type Admission,
  type OutboxPatch,
  type OutboxRow,
  type PushDeps,
  type PushRequest,
  type QueuedPush,
  processPush,
} from "../_shared/notification-push.ts";
import { FRIEND_COPY } from "../_shared/notification-copy.ts";

const NOW = new Date("2026-12-02T13:00:00Z");
const USER = "00000000-0000-4000-8000-000000000001";
const SENDER = "00000000-0000-4000-8000-000000000002";

type Calls = {
  sends: { userId: string; title: string; body: string; data: Record<string, unknown> }[];
  admits: { type: string; alreadyDeferred: boolean; senderId: string | null }[];
  released: number[];
  queued: QueuedPush[];
  patches: { id: number; patch: OutboxPatch }[];
  ops: { event: string; detail: Record<string, unknown> }[];
};

function setup(
  opts: {
    gate?: boolean | "throws";
    admission?: Admission | "throws";
    language?: "en" | "fr" | "es";
    row?: OutboxRow | null;
    sendResult?: { sent: number; failed?: number; skipped?: string | null };
  } = {},
) {
  const calls: Calls = { sends: [], admits: [], released: [], queued: [], patches: [], ops: [] };
  const deps: PushDeps = {
    gateEnabled: () =>
      opts.gate === "throws"
        ? Promise.reject(new Error("db down"))
        : Promise.resolve(opts.gate ?? false),
    admit: (a) => {
      calls.admits.push({ type: a.type, alreadyDeferred: a.alreadyDeferred, senderId: a.senderId });
      if (opts.admission === "throws") return Promise.reject(new Error("rpc failed"));
      return Promise.resolve(
        opts.admission ?? { decision: "send", notBefore: null, reason: null, logId: 42 },
      );
    },
    language: () => Promise.resolve(opts.language ?? "en"),
    deliver: (userId, title, body, data) => {
      calls.sends.push({ userId, title, body, data });
      return Promise.resolve(opts.sendResult ?? { sent: 1, failed: 0, skipped: null });
    },
    release: (logId) => {
      calls.released.push(logId);
      return Promise.resolve();
    },
    loadOutbox: () => Promise.resolve(opts.row ?? null),
    enqueue: (row) => {
      calls.queued.push(row);
      return Promise.resolve();
    },
    updateOutbox: (id, patch) => {
      calls.patches.push({ id, patch });
      return Promise.resolve();
    },
    recordOps: (event, detail) => {
      calls.ops.push({ event, detail });
      return Promise.resolve();
    },
    now: () => NOW,
  };
  return { deps, calls };
}

const nudge: PushRequest = {
  userId: USER,
  title: "You've been nudged!",
  body: "A friend nudged you to keep your streak going.",
  data: { type: "nudge", senderId: SENDER },
};

const outboxRow = (over: Partial<OutboxRow> = {}): OutboxRow => ({
  id: 7,
  user_id: USER,
  type: "gift",
  title_key: "friends.gift.title",
  body_key: "friends.gift.body",
  data: { type: "friends", kind: "gift" },
  sender_id: SENDER,
  not_before: "2026-12-02T12:00:00Z",
  expires_at: "2026-12-03T12:00:00Z",
  deferred: false,
  done_at: null,
  ...over,
});

// ---- the switch is off: exactly the old behaviour ----

Deno.test(
  "switch off: a legacy request (no type) is sent exactly as given, the gate is never asked",
  async () => {
    const { deps, calls } = setup({ gate: false });
    const out = await processPush(deps, nudge);
    assertEquals(out.status, 200);
    assertEquals(calls.sends, [
      {
        userId: USER,
        title: nudge.title as string,
        body: nudge.body as string,
        data: nudge.data as Record<string, unknown>,
      },
    ]);
    assertEquals(calls.admits.length, 0);
    assertEquals(calls.released.length, 0);
    assertEquals(calls.queued.length, 0);
  },
);

Deno.test(
  "switch off: a request with an unknown type is still sent (the type check only applies once the gate is on)",
  async () => {
    const { deps, calls } = setup({ gate: false });
    const out = await processPush(deps, { ...nudge, type: "whatever" });
    assertEquals(out.status, 200);
    assertEquals(calls.sends.length, 1);
  },
);

Deno.test("switch off: userId, title and body are still required (400), as before", async () => {
  for (const missing of ["userId", "title", "body"] as const) {
    const { deps, calls } = setup({ gate: false });
    const req = { ...nudge, [missing]: undefined };
    assertEquals((await processPush(deps, req)).status, 400);
    assertEquals(calls.sends.length, 0);
  }
});

Deno.test("an unreadable switch means off: the old behaviour, not a failure", async () => {
  const { deps, calls } = setup({ gate: "throws" });
  const out = await processPush(deps, nudge);
  assertEquals(out.status, 200);
  assertEquals(calls.sends.length, 1);
  assertEquals(calls.admits.length, 0);
});

// ---- the type check ----

Deno.test(
  "switch on: a request with no type and no legacy data.type is refused (400) and sends nothing",
  async () => {
    const { deps, calls } = setup({ gate: true });
    const out = await processPush(deps, {
      userId: USER,
      title: "t",
      body: "b",
      data: { type: "mystery" },
    });
    assertEquals(out.status, 400);
    assertEquals(calls.sends.length, 0);
    assertEquals(calls.admits.length, 0);
  },
);

Deno.test("switch on: a request with no data at all and no type is refused", async () => {
  const { deps, calls } = setup({ gate: true });
  assertEquals((await processPush(deps, { userId: USER, title: "t", body: "b" })).status, 400);
  assertEquals(calls.sends.length, 0);
});

Deno.test("switch on: a request with an unknown type is refused", async () => {
  const { deps, calls } = setup({ gate: true });
  assertEquals((await processPush(deps, { ...nudge, type: "promo" })).status, 400);
  assertEquals(calls.sends.length, 0);
});

Deno.test(
  "switch on: the legacy mapping reads data.type for exactly nudge, overtake and support",
  async () => {
    const expected: [string, string][] = [
      ["nudge", "nudge"],
      ["overtake", "overtake"],
      ["support", "product"],
    ];
    for (const [dataType, gateType] of expected) {
      const { deps, calls } = setup({ gate: true });
      const out = await processPush(deps, {
        userId: USER,
        title: "Support team",
        body: "A reply",
        data: { type: dataType },
      });
      assertEquals(out.status, 200, dataType);
      assertEquals(calls.admits[0].type, gateType);
    }
    // and a word that merely looks like one is not mapped
    for (const lookalike of ["Nudge", "gift", "duel", "product", "friends"]) {
      const { deps } = setup({ gate: true });
      assertEquals(
        (
          await processPush(deps, {
            userId: USER,
            title: "t",
            body: "b",
            data: { type: lookalike },
          })
        ).status,
        400,
        lookalike,
      );
    }
  },
);

Deno.test(
  "switch on: the shipped nudge trigger's request (type nudge, old title, sender in data) goes through the gate",
  async () => {
    const { deps, calls } = setup({ gate: true });
    const out = await processPush(deps, { ...nudge, type: "nudge" });
    assertEquals(out.status, 200);
    assertEquals(calls.admits, [{ type: "nudge", alreadyDeferred: false, senderId: SENDER }]);
  },
);

// ---- the words come from keys, never from the caller ----

Deno.test(
  "switch on: a nudge says 'A friend is cheering you on' whatever title and body the caller sent",
  async () => {
    const { deps, calls } = setup({ gate: true });
    await processPush(deps, {
      ...nudge,
      type: "nudge",
      title: "Alex nudged you!",
      body: "Alex says hi",
    });
    assertEquals(calls.sends[0].title, "A friend is cheering you on");
    assertEquals(calls.sends[0].body, "A short lesson today would make their day.");
  },
);

Deno.test(
  "switch on: the words follow the learner's language and fall back to English",
  async () => {
    for (const [language, expectTitle] of [
      ["fr", "Un ami t'encourage"],
      ["es", "Un amigo te anima"],
      ["en", "A friend is cheering you on"],
    ] as const) {
      const { deps, calls } = setup({ gate: true, language });
      await processPush(deps, { ...nudge, type: "nudge" });
      assertEquals(calls.sends[0].title, expectTitle);
    }
  },
);

Deno.test("no friends push, in any language, contains a placeholder or a name slot", () => {
  for (const [key, copy] of Object.entries(FRIEND_COPY)) {
    for (const [lang, text] of Object.entries(copy)) {
      assertFalse(/[{}]/.test(text), `${key} ${lang} has a parameter slot`);
      assertFalse(/!/.test(text), `${key} ${lang} has an exclamation mark`);
    }
  }
});

Deno.test(
  "what the phone receives names no friend: the sender id is stripped, only type, kind and a duel id remain",
  async () => {
    const { deps, calls } = setup({ gate: true });
    await processPush(deps, {
      ...nudge,
      type: "nudge",
      data: { type: "nudge", senderId: SENDER, name: "Alex", id: "d-1" },
    });
    assertEquals(calls.sends[0].data, { type: "nudge", kind: "nudge", id: "d-1" });
    assertFalse(JSON.stringify(calls.sends[0]).includes(SENDER));
    assertFalse(JSON.stringify(calls.sends[0]).includes("Alex"));
  },
);

Deno.test(
  "deviceData: nudge and overtake keep the type word shipped builds route; gift and duel travel as friends + kind",
  () => {
    assertEquals(deviceData("nudge", {}), { type: "nudge", kind: "nudge" });
    assertEquals(deviceData("overtake", {}), { type: "overtake", kind: "overtake" });
    assertEquals(deviceData("gift", {}), { type: "friends", kind: "gift" });
    assertEquals(deviceData("duel", { id: "d-9", senderId: SENDER }), {
      type: "friends",
      kind: "duel",
      id: "d-9",
    });
    // a support reply's data is passed through untouched
    assertEquals(deviceData("product", { type: "support" }), { type: "support" });
  },
);

// ---- the decisions ----

Deno.test(
  "send: a delivered push keeps its reserved log row (one per push, not per device)",
  async () => {
    const { deps, calls } = setup({
      gate: true,
      sendResult: { sent: 3, failed: 0, skipped: null },
    });
    const out = await processPush(deps, { ...nudge, type: "nudge" });
    assertEquals(out.body.decision, "send");
    assertEquals(calls.released, []);
  },
);

Deno.test(
  "send: a push that reached no device gives its log row back (it must not use up the day's cap)",
  async () => {
    for (const sendResult of [
      { sent: 0, failed: 0, skipped: null },
      { sent: 0, failed: 0, skipped: "not_configured" },
      { sent: 0, failed: 2, skipped: null },
    ]) {
      const { deps, calls } = setup({ gate: true, sendResult });
      await processPush(deps, { ...nudge, type: "nudge" });
      assertEquals(calls.released, [42]);
    }
  },
);

Deno.test("drop: nothing is sent, nothing is logged, and the reason is returned", async () => {
  const { deps, calls } = setup({
    gate: true,
    admission: { decision: "drop", notBefore: null, reason: "toggle-off" },
  });
  const out = await processPush(deps, { ...nudge, type: "nudge" });
  assertEquals(out.status, 200);
  assertEquals(out.body, { decision: "drop", reason: "toggle-off" });
  assertEquals(calls.sends.length, 0);
  assertEquals(calls.released.length, 0);
  assertEquals(calls.queued.length, 0);
});

Deno.test(
  "defer: a nudge in quiet hours is queued with its time and a 12 hour expiry, and nothing is sent",
  async () => {
    const { deps, calls } = setup({
      gate: true,
      admission: { decision: "defer", notBefore: "2026-12-03T07:00:00Z", reason: null },
    });
    const out = await processPush(deps, { ...nudge, type: "nudge" });
    assertEquals(out.body, { decision: "defer", notBefore: "2026-12-03T07:00:00Z" });
    assertEquals(calls.sends.length, 0);
    assertEquals(calls.queued.length, 1);
    const q = calls.queued[0];
    assertEquals(q.type, "nudge");
    assertEquals(q.title_key, "friends.nudge.title");
    assertEquals(q.body_key, "friends.nudge.body");
    assertEquals(q.not_before, "2026-12-03T07:00:00Z");
    assertEquals(q.expires_at, new Date(NOW.getTime() + 12 * 3_600_000).toISOString());
    assertEquals(q.deferred, false);
    // keys and routing words only: no title, no body, no sender id in the payload
    assertEquals(q.data, { type: "nudge", kind: "nudge" });
    assertFalse("title" in q || "body" in q);
  },
);

Deno.test(
  "defer: an overtake is never queued (the gate drops it; if it ever deferred, it is dropped here)",
  async () => {
    const { deps, calls } = setup({
      gate: true,
      admission: { decision: "defer", notBefore: "2026-12-03T07:00:00Z", reason: null },
    });
    const out = await processPush(deps, {
      userId: USER,
      type: "overtake",
      title: "t",
      body: "b",
      data: { type: "overtake" },
    });
    assertEquals(out.body, { decision: "drop", reason: "not-queueable" });
    assertEquals(calls.queued.length, 0);
    assertEquals(calls.sends.length, 0);
  },
);

Deno.test(
  "product: a quiet-hours defer is QUEUED under fixed name-free keys: no title, no body, only the support tap type",
  async () => {
    const { deps, calls } = setup({
      gate: true,
      admission: { decision: "defer", notBefore: "2026-12-03T07:00:00Z", reason: null },
    });
    const out = await processPush(deps, {
      userId: USER,
      type: "product",
      title: "Support team",
      body: "You have a reply in Help",
      data: { type: "support", note: "a name could be here" },
    });
    assertEquals(out.body, { decision: "defer", notBefore: "2026-12-03T07:00:00Z" });
    assertEquals(calls.sends.length, 0);
    assertEquals(calls.queued.length, 1);
    const q = calls.queued[0];
    assertEquals(q.type, "product");
    assertEquals(q.title_key, "product.support.title");
    assertEquals(q.body_key, "product.support.body");
    assertEquals(q.data, { type: "support" });
    assertEquals(q.deferred, false);
    assertEquals(q.expires_at, new Date(NOW.getTime() + 24 * 3_600_000).toISOString());
    assertFalse("title" in q || "body" in q);
    assertFalse(JSON.stringify(q).includes("Support team"));
  },
);

Deno.test(
  "product: a queued support reply is sent from its keys, in the learner's language, with the support tap type",
  async () => {
    const { deps, calls } = setup({
      gate: true,
      language: "fr",
      row: outboxRow({
        type: "product",
        title_key: "product.support.title",
        body_key: "product.support.body",
        data: { type: "support" },
        sender_id: null,
      }),
    });
    const out = await processPush(deps, { outboxId: 7 });
    assertEquals(out.body.decision, "send");
    assertEquals(calls.sends[0].title, "Équipe d'assistance");
    assertEquals(calls.sends[0].data, { type: "support" });
    assertEquals(calls.patches[0].patch.sent_at, NOW.toISOString());
  },
);

Deno.test(
  "product: sent in the daytime it is not queued and keeps the caller's own words",
  async () => {
    const { deps, calls } = setup({ gate: true });
    await processPush(deps, {
      userId: USER,
      type: "product",
      title: "Support team",
      body: "You have a reply in Help",
      data: { type: "support" },
    });
    assertEquals(calls.queued.length, 0);
    assertEquals(calls.sends[0].title, "Support team");
  },
);

Deno.test(
  "defer flag: a CAP defer spends the gift's one deferral; a quiet-hours defer does not",
  async () => {
    const cap = setup({
      gate: true,
      admission: {
        decision: "defer",
        notBefore: "2026-12-03T07:00:00Z",
        reason: null,
        capDefer: true,
      },
    });
    await processPush(cap.deps, { userId: USER, type: "gift", title: "t", body: "b" });
    assertEquals(cap.calls.queued[0].deferred, true);

    const quiet = setup({
      gate: true,
      admission: {
        decision: "defer",
        notBefore: "2026-12-03T07:00:00Z",
        reason: null,
        capDefer: false,
      },
    });
    await processPush(quiet.deps, { userId: USER, type: "gift", title: "t", body: "b" });
    assertEquals(quiet.calls.queued[0].deferred, false);
  },
);

Deno.test(
  "defer flag on an outbox row: cap defer sets it, quiet defer leaves it, and an earlier cap defer is never cleared",
  async () => {
    const run = async (deferred: boolean, capDefer: boolean) => {
      const { deps, calls } = setup({
        gate: true,
        row: outboxRow({ deferred }),
        admission: { decision: "defer", notBefore: "2026-12-03T07:00:00Z", reason: null, capDefer },
      });
      await processPush(deps, { outboxId: 7 });
      return calls.patches[0].patch.deferred;
    };
    assertEquals(await run(false, true), true);
    assertEquals(await run(false, false), false);
    assertEquals(await run(true, false), true);
  },
);

Deno.test("a send that throws gives the reserved log row back and still throws", async () => {
  const { deps, calls } = setup({ gate: true });
  deps.deliver = () => Promise.reject(new Error("apns down"));
  let threw = false;
  try {
    await processPush(deps, { ...nudge, type: "nudge" });
  } catch {
    threw = true;
  }
  assert(threw);
  assertEquals(calls.released, [42]);
});

Deno.test("product: its own title and body are sent as given", async () => {
  const { deps, calls } = setup({ gate: true });
  await processPush(deps, {
    userId: USER,
    title: "Support team",
    body: "You have a reply in Help",
    data: { type: "support" },
  });
  assertEquals(calls.sends[0].title, "Support team");
  assertEquals(calls.sends[0].data, { type: "support" });
});

// ---- the gate failing ----

Deno.test(
  "gate error: FAILS CLOSED for a friends push (nothing sent) and records one ops event with the type only",
  async () => {
    const { deps, calls } = setup({ gate: true, admission: "throws" });
    const out = await processPush(deps, { ...nudge, type: "nudge" });
    assertEquals(out.body, { decision: "drop", reason: "gate-error" });
    assertEquals(calls.sends.length, 0);
    assertEquals(calls.ops, [{ event: "notification_gate_error", detail: { type: "nudge" } }]);
  },
);

Deno.test("gate error: FAILS OPEN for product (a support reply must still arrive)", async () => {
  const { deps, calls } = setup({ gate: true, admission: "throws" });
  const out = await processPush(deps, {
    userId: USER,
    title: "Support team",
    body: "A reply",
    data: { type: "support" },
  });
  assertEquals(out.body.decision, "send");
  assertEquals(calls.sends.length, 1);
  assertEquals(calls.ops[0].event, "notification_gate_error");
});

// ---- the outbox path (the drain sends only an id) ----

Deno.test(
  "outbox: a due gift is gated again (as deferred=false), sent from its keys, then marked sent",
  async () => {
    const { deps, calls } = setup({ gate: true, row: outboxRow() });
    const out = await processPush(deps, { outboxId: 7 });
    assertEquals(out.body.decision, "send");
    assertEquals(calls.admits, [{ type: "gift", alreadyDeferred: false, senderId: SENDER }]);
    assertEquals(calls.sends[0].title, "Streak freeze");
    assertEquals(calls.sends[0].body, "A friend sent you a streak freeze.");
    assertEquals(calls.sends[0].data, { type: "friends", kind: "gift" });
    assertEquals(calls.patches.length, 1);
    assertEquals(calls.patches[0].id, 7);
    assertEquals(calls.patches[0].patch.sent_at, NOW.toISOString());
    assertEquals(calls.patches[0].patch.done_at, NOW.toISOString());
    assertEquals(calls.released, []);
  },
);

Deno.test(
  "outbox: a row the request body also names a different user for is read from the ROW (the body cannot redirect it)",
  async () => {
    const { deps, calls } = setup({ gate: true, row: outboxRow() });
    await processPush(deps, {
      outboxId: 7,
      userId: "00000000-0000-4000-8000-0000000000ff",
      type: "overtake",
    });
    assertEquals(calls.sends[0].userId, USER);
    assertEquals(calls.admits[0].type, "gift");
  },
);

Deno.test("outbox: a row already done, or missing, sends nothing", async () => {
  for (const row of [null, outboxRow({ done_at: "2026-12-02T12:30:00Z" })]) {
    const { deps, calls } = setup({ gate: true, row });
    const out = await processPush(deps, { outboxId: 7 });
    assertEquals(out.body.decision, "skip");
    assertEquals(calls.sends.length, 0);
    assertEquals(calls.patches.length, 0);
  }
});

Deno.test("outbox: a row past its expiry is closed as expired and sends nothing", async () => {
  const { deps, calls } = setup({
    gate: true,
    row: outboxRow({ expires_at: "2026-12-02T12:59:59Z" }),
  });
  const out = await processPush(deps, { outboxId: 7 });
  assertEquals(out.body, { decision: "drop", reason: "expired" });
  assertEquals(calls.sends.length, 0);
  assertEquals(calls.admits.length, 0);
  assertEquals(calls.patches[0].patch.dropped_reason, "expired");
});

Deno.test(
  "outbox: a gate drop at send time (a block since the row was queued) closes the row with the reason",
  async () => {
    const { deps, calls } = setup({
      gate: true,
      row: outboxRow(),
      admission: { decision: "drop", notBefore: null, reason: "blocked" },
    });
    await processPush(deps, { outboxId: 7 });
    assertEquals(calls.sends.length, 0);
    assertEquals(calls.patches[0].patch.dropped_reason, "blocked");
    assert(calls.patches[0].patch.done_at);
  },
);

Deno.test(
  "outbox: a quiet-hours defer at send time moves the row (deferred stays false, attempts reset) instead of adding a second row",
  async () => {
    const { deps, calls } = setup({
      gate: true,
      row: outboxRow({
        type: "duel",
        title_key: "friends.duel.title",
        body_key: "friends.duel.body",
      }),
      admission: { decision: "defer", notBefore: "2026-12-03T07:00:00Z", reason: null },
    });
    await processPush(deps, { outboxId: 7 });
    assertEquals(calls.queued.length, 0);
    assertEquals(calls.patches, [
      {
        id: 7,
        patch: {
          not_before: "2026-12-03T07:00:00Z",
          deferred: false,
          claimed_at: null,
          attempts: 0,
        },
      },
    ]);
  },
);

Deno.test(
  "outbox: a row that was already deferred once is gated with alreadyDeferred=true (so the cap drops it the second time)",
  async () => {
    const { deps, calls } = setup({ gate: true, row: outboxRow({ deferred: true }) });
    await processPush(deps, { outboxId: 7 });
    assertEquals(calls.admits[0].alreadyDeferred, true);
  },
);

Deno.test(
  "outbox: no device (or push not configured) closes the row; a send that FAILED everywhere leaves it for the next try",
  async () => {
    const none = setup({
      gate: true,
      row: outboxRow(),
      sendResult: { sent: 0, failed: 0, skipped: null },
    });
    await processPush(none.deps, { outboxId: 7 });
    assertEquals(none.calls.patches[0].patch.dropped_reason, "no-device");

    const unconfigured = setup({
      gate: true,
      row: outboxRow(),
      sendResult: { sent: 0, failed: 0, skipped: "not_configured" },
    });
    await processPush(unconfigured.deps, { outboxId: 7 });
    assertEquals(unconfigured.calls.patches[0].patch.dropped_reason, "not-configured");

    const failed = setup({
      gate: true,
      row: outboxRow(),
      sendResult: { sent: 0, failed: 2, skipped: null },
    });
    await processPush(failed.deps, { outboxId: 7 });
    assertEquals(failed.calls.patches.length, 0);
  },
);

Deno.test("outbox: an id that is not a positive whole number is refused", async () => {
  for (const outboxId of ["abc", 0, -1, 1.5, null]) {
    const { deps } = setup({ gate: true });
    assertEquals((await processPush(deps, { outboxId })).status, 400, String(outboxId));
  }
});

Deno.test("outbox: a row whose keys have no copy is dropped, not sent as a blank", async () => {
  const { deps, calls } = setup({
    gate: true,
    row: outboxRow({ title_key: "friends.unknown.title" }),
  });
  const out = await processPush(deps, { outboxId: 7 });
  assertEquals(out.body, { decision: "drop", reason: "no-copy" });
  assertEquals(calls.sends.length, 0);
});

// ---- overtake from complete-lesson ----

Deno.test(
  "overtake with the switch on is gated as overtake and says 'A friend moved ahead of you on the leaderboard.'",
  async () => {
    const { deps, calls } = setup({ gate: true });
    await processPush(deps, {
      userId: USER,
      type: "overtake",
      title: "Leaderboard update",
      body: "Someone passed you on the leaderboard!",
      data: { type: "overtake" },
    });
    assertEquals(calls.admits[0].type, "overtake");
    assertEquals(calls.sends[0].title, "Leaderboard");
    assertEquals(calls.sends[0].body, "A friend moved ahead of you on the leaderboard.");
  },
);

Deno.test("overtake with the switch off is the old call, old words", async () => {
  const { deps, calls } = setup({ gate: false });
  await processPush(deps, {
    userId: USER,
    type: "overtake",
    title: "Leaderboard update",
    body: "Someone passed you on the leaderboard!",
    data: { type: "overtake" },
  });
  assertEquals(calls.sends[0].title, "Leaderboard update");
  assertEquals(calls.sends[0].body, "Someone passed you on the leaderboard!");
  assertEquals(calls.admits.length, 0);
});
