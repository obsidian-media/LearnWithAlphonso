import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  verify: vi.fn(),
  off: false,
  offReadError: false,
  offReads: 0,
}));

vi.mock("@/lib/ai-quota.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai-quota.server")>()),
  verifyAuth: h.verify,
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (table: string) => ({
      select: () => ({
        eq: (_c: string, userId: string) => ({
          maybeSingle: async () => {
            if (table === "rehearsals_off") h.offReads += 1;
            return {
              data:
                table === "rehearsals_off" && h.off && userId === "u-off"
                  ? { user_id: userId }
                  : null,
              error: h.offReadError ? { message: "down" } : null,
            };
          },
        }),
      }),
    }),
  },
}));

const { Route } = await import("./app-config");
const { DAILY_LIMITS } = await import("@/lib/ai-quota.server");
const handler = (
  Route.options.server!.handlers as unknown as {
    GET: (o: { request: Request }) => Promise<Response>;
  }
).GET;
const GET = (headers: Record<string, string> = {}) =>
  handler({ request: new Request("https://x/api/app-config", { headers }) });

beforeEach(() => {
  vi.clearAllMocks();
  h.off = false;
  h.offReadError = false;
  h.offReads = 0;
});

describe("GET /api/app-config", () => {
  it("tells the clients the Hector daily limit the server enforces, not a copy of it", async () => {
    const body = (await (await GET()).json()) as { limits: { hectorDaily: number } };
    expect(body.limits.hectorDaily).toBe(DAILY_LIMITS.hector);
  });
  it("still carries the update gate", async () => {
    const body = (await (await GET()).json()) as { ios: unknown; android: unknown };
    expect(body.ios).toBeDefined();
    expect(body.android).toBeDefined();
  });
  describe("features.rehearsals (native reads the server flag here)", () => {
    afterEach(() => vi.unstubAllEnvs());
    const read = async (headers: Record<string, string> = {}) =>
      ((await (await GET(headers)).json()) as { features: { rehearsals: boolean } }).features
        .rehearsals;
    it("is false unless REHEARSALS_ENABLED is exactly 'true'", async () => {
      expect(await read()).toBe(false);
      vi.stubEnv("REHEARSALS_ENABLED", "1");
      expect(await read()).toBe(false);
    });
    it("is true when the flag is on", async () => {
      vi.stubEnv("REHEARSALS_ENABLED", "true");
      expect(await read()).toBe(true);
    });

    describe("per account, when the caller sends its token", () => {
      const AUTH = { Authorization: "Bearer t" };
      beforeEach(() => vi.stubEnv("REHEARSALS_ENABLED", "true"));

      it("is true for an account that has not been switched off", async () => {
        h.verify.mockResolvedValue({ ok: true, userId: "u-on", supabase: {} });
        h.off = true; // somebody else is off
        expect(await read(AUTH)).toBe(true);
      });

      it("is false for an account switched off, while everyone else still gets true", async () => {
        h.off = true;
        h.verify.mockResolvedValue({ ok: true, userId: "u-off", supabase: {} });
        expect(await read(AUTH)).toBe(false);
        h.verify.mockResolvedValue({ ok: true, userId: "u-on", supabase: {} });
        expect(await read(AUTH)).toBe(true);
        expect(await read()).toBe(true);
      });

      it("fails closed when the switch cannot be read", async () => {
        h.verify.mockResolvedValue({ ok: true, userId: "u-on", supabase: {} });
        h.offReadError = true;
        expect(await read(AUTH)).toBe(false);
      });

      it("an unverifiable token gets the anonymous (global) answer", async () => {
        h.verify.mockResolvedValue({ ok: false, status: 401, message: "no" });
        expect(await read(AUTH)).toBe(true);
        h.verify.mockRejectedValue(new Error("down"));
        expect(await read(AUTH)).toBe(true);
      });

      it("never reads the account switch while the global flag is off, or for an anonymous caller", async () => {
        expect(await read()).toBe(true);
        vi.stubEnv("REHEARSALS_ENABLED", "false");
        h.verify.mockResolvedValue({ ok: true, userId: "u-on", supabase: {} });
        expect(await read(AUTH)).toBe(false);
        expect(h.offReads).toBe(0);
      });

      it("a per-account answer is never cached or shared; the anonymous one still is", async () => {
        h.verify.mockResolvedValue({ ok: true, userId: "u-off", supabase: {} });
        const personal = await GET(AUTH);
        expect(personal.headers.get("Cache-Control")).toBe("private, no-store");
        const anon = await GET();
        expect(anon.headers.get("Cache-Control")).toBe("public, max-age=300");
        expect(personal.headers.get("Vary")).toBe("Authorization");
        expect(anon.headers.get("Vary")).toBe("Authorization");
      });
    });
  });

  describe("features.journeys (true only for a signed-in account journeys are on for)", () => {
    afterEach(() => vi.unstubAllEnvs());
    const AUTH = { Authorization: "Bearer t" };
    const read = async (headers: Record<string, string> = {}) =>
      (
        (await (await GET(headers)).json()) as {
          features: { rehearsals: boolean; journeys: boolean };
        }
      ).features;
    beforeEach(() => {
      vi.stubEnv("REHEARSALS_ENABLED", "true");
      h.verify.mockResolvedValue({ ok: true, userId: "u-on", supabase: {} });
    });

    it("is false for a signed-in account while JOURNEYS_ENABLED is unset or not exactly 'true'", async () => {
      expect((await read(AUTH)).journeys).toBe(false);
      vi.stubEnv("JOURNEYS_ENABLED", "1");
      expect((await read(AUTH)).journeys).toBe(false);
    });

    it("is true for a signed-in account when the flag is on, and an anonymous caller never gets true", async () => {
      vi.stubEnv("JOURNEYS_ENABLED", "true");
      expect((await read(AUTH)).journeys).toBe(true);
      expect((await read()).journeys).toBe(false);
    });

    it("is true for a preview account while the flag is off, and false for any other", async () => {
      vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "u-on");
      expect((await read(AUTH)).journeys).toBe(true);
      h.verify.mockResolvedValue({ ok: true, userId: "u-other", supabase: {} });
      expect((await read(AUTH)).journeys).toBe(false);
    });

    it("is false where rehearsals are off for the account, even on the preview list, and fails closed", async () => {
      vi.stubEnv("JOURNEYS_ENABLED", "true");
      h.off = true;
      h.verify.mockResolvedValue({ ok: true, userId: "u-off", supabase: {} });
      expect(await read(AUTH)).toEqual({ rehearsals: false, journeys: false });
      h.off = false;
      h.verify.mockResolvedValue({ ok: true, userId: "u-on", supabase: {} });
      h.offReadError = true;
      expect((await read(AUTH)).journeys).toBe(false);
    });

    it("leaves features.rehearsals exactly as it was", async () => {
      vi.stubEnv("JOURNEYS_ENABLED", "true");
      expect((await read(AUTH)).rehearsals).toBe(true);
      vi.stubEnv("REHEARSALS_ENABLED", "false");
      expect(await read(AUTH)).toEqual({ rehearsals: false, journeys: false });
    });
  });
});
