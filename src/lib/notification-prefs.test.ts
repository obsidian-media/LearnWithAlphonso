import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  checkPrefsPatch,
  DEFAULT_PREFS_ROW,
  fetchNotificationPrefs,
  formatStudyMinute,
  isValidStudyMinute,
  NotificationPrefsError,
  parsePrefsRow,
  reportLocalPlan,
  saveNotificationPrefs,
  studyMinuteOptions,
  type PrefsRpcClient,
} from "./notification-prefs";

const fixture = JSON.parse(
  readFileSync(new URL("../../tests/fixtures/notification-prefs.json", import.meta.url), "utf8"),
);

/** [name, case] pairs for it.each, typed loosely: the fixture is JSON. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FixtureCase = { name: string; [key: string]: any };
const named = (list: FixtureCase[]) => list.map((c) => [c.name, c] as [string, FixtureCase]);

/** A client whose rpc returns what it is told and remembers the calls. */
function fakeClient(result: { data?: unknown; error?: { message: string; code?: string } | null }) {
  const rpc = vi.fn(async () => ({ data: result.data ?? null, error: result.error ?? null }));
  return { client: { rpc } as unknown as PrefsRpcClient, rpc };
}

describe("checkPrefsPatch against the shared fixture", () => {
  it.each(named(fixture.validPatches))("accepts: %s", (_n, c) => {
    expect(checkPrefsPatch(c.patch)).toEqual({ ok: true, patch: c.patch });
  });
  it.each(named(fixture.invalidPatches))("refuses: %s", (_n, c) => {
    const r = checkPrefsPatch(c.patch);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(c.messageContains);
  });
});

describe("the defaults and the picker", () => {
  it("the default row is the fixture's", () => {
    const { updated_at, ...prefs } = DEFAULT_PREFS_ROW;
    expect(updated_at).toBeNull();
    expect(prefs).toEqual(fixture.defaults);
    expect(prefs.study_minute).toBe(1080);
  });
  it("the picker offers 08:00 to 21:00 in quarter hours and every option is valid", () => {
    const options = studyMinuteOptions();
    expect(options[0]).toBe(480);
    expect(options.at(-1)).toBe(1260);
    expect(options).toHaveLength((1260 - 480) / 15 + 1);
    expect(options.every(isValidStudyMinute)).toBe(true);
    expect(formatStudyMinute(1080)).toBe("18:00");
    expect(formatStudyMinute(1155)).toBe("19:15");
  });
});

describe("parsePrefsRow", () => {
  const row = { ...fixture.defaults, updated_at: "2026-12-02T10:00:00+00:00" };
  it("reads a one-row array (what PostgREST returns) and a bare row", () => {
    expect(parsePrefsRow([row])).toEqual(row);
    expect(parsePrefsRow(row)).toEqual(row);
  });
  it("a missing updated_at is null", () => {
    const { updated_at: _u, ...rest } = row;
    expect(parsePrefsRow([rest])).toEqual({ ...rest, updated_at: null });
  });
  it("refuses anything malformed rather than guessing", () => {
    expect(parsePrefsRow(null)).toBeNull();
    expect(parsePrefsRow([])).toBeNull();
    expect(parsePrefsRow([{ ...row, streak: "yes" }])).toBeNull();
    expect(parsePrefsRow([{ ...row, study_minute: 1275 }])).toBeNull();
    expect(parsePrefsRow([{ ...row, hearts: undefined }])).toBeNull();
  });
});

describe("the RPC callers", () => {
  const row = { ...fixture.defaults, updated_at: null };
  it("fetch calls get_my_notification_prefs and returns the row", async () => {
    const { client, rpc } = fakeClient({ data: [row] });
    expect(await fetchNotificationPrefs(client)).toEqual(row);
    expect(rpc).toHaveBeenCalledWith("get_my_notification_prefs");
  });
  it("save sends only the patch and returns the full row", async () => {
    const saved = { ...row, rehearsal: true, updated_at: "2026-12-02T10:00:00+00:00" };
    const { client, rpc } = fakeClient({ data: [saved] });
    expect(await saveNotificationPrefs(client, { rehearsal: true })).toEqual(saved);
    expect(rpc).toHaveBeenCalledWith("set_my_notification_prefs", { _patch: { rehearsal: true } });
  });
  it("save refuses a bad patch before any request is made", async () => {
    const { client, rpc } = fakeClient({ data: [row] });
    await expect(saveNotificationPrefs(client, { study_minute: 500 })).rejects.toMatchObject({
      name: "NotificationPrefsError",
      code: "22023",
    });
    await expect(saveNotificationPrefs(client, { nope: true } as never)).rejects.toBeInstanceOf(
      NotificationPrefsError,
    );
    expect(rpc).not.toHaveBeenCalled();
  });
  it("a server error is thrown with its code, and a malformed answer is an error not a guess", async () => {
    await expect(
      fetchNotificationPrefs(fakeClient({ error: { message: "boom", code: "42501" } }).client),
    ).rejects.toMatchObject({ message: "boom", code: "42501" });
    await expect(
      fetchNotificationPrefs(fakeClient({ data: [{ streak: 1 }] }).client),
    ).rejects.toThrow(/unexpected shape/);
  });
  it("reportLocalPlan sends the days and returns how many were written", async () => {
    const { client, rpc } = fakeClient({ data: 2 });
    const days = [
      { day: "2026-12-02", planned: 1 as const },
      { day: "2026-12-03", planned: 0 as const },
    ];
    expect(await reportLocalPlan(client, days)).toBe(2);
    expect(rpc).toHaveBeenCalledWith("report_local_plan", { _days: days });
  });
});
