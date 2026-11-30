import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildShareView, type JourneyShareView, type ShareRow } from "./journey-share";
import { SITE_ORIGIN } from "./seo";
import { findJourneyTemplate } from "./journey-templates";
import { recordJourneyUsage } from "./journey-usage.server";

/**
 * Token handling for the journey share link. The token is 32 random bytes (base64url, 43 characters) and exists in
 * exactly one place: the `share_create` response. Only its SHA-256 (hex) is stored, so a database read never yields a
 * working link; this module never logs, records or throws a token.
 */
export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const hashShareToken = (token: string): string =>
  createHash("sha256").update(token, "utf8").digest("hex");

export function newShareToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashShareToken(token) };
}

/**
 * The public link: `<canonical web origin>/j/<token>`. The origin is the fixed one (SITE_ORIGIN), never one read from
 * the request: a `Host` or `X-Forwarded-Host` the caller controls (or a preview deployment's own host) must not decide
 * where a learner's private link points.
 */
export function shareUrl(token: string): string {
  return `${SITE_ORIGIN}/j/${token}`;
}

/**
 * The public read (the `/j/<token>` page calls this). null for EVERY case that is not a live link: a malformed token, an
 * unknown, expired or revoked one, an ended journey, a template that no longer exists. The same answer for all of them,
 * so the page cannot tell a guesser which case it hit. A database that cannot answer THROWS (the page says "try again",
 * which is not the same as "not available"). Counts a view (no id, no address, no token).
 */
export async function readSharedJourney(
  db: SupabaseClient,
  token: string,
): Promise<JourneyShareView | null> {
  if (typeof token !== "string" || !SHARE_TOKEN_PATTERN.test(token)) return null;
  const { data, error } = await db.rpc("read_journey_share", {
    _token_hash: hashShareToken(token),
  });
  if (error) throw new Error("share read failed");
  if (data === null || typeof data !== "object") return null;
  const row = data as ShareRow;
  const template =
    typeof row.template_id === "string" ? findJourneyTemplate(row.template_id) : null;
  if (!template) return null;
  await recordJourneyUsage("journey_share", { action: "viewed" });
  return buildShareView(row, template);
}
