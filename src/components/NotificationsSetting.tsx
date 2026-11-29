import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { DsButton, DsCard, DsSwitch } from "@/components/ds/Blocks";
import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_PREFS_ROW,
  NOTIFICATION_SWITCHES,
  fetchNotificationPrefs,
  saveNotificationPrefs,
  studyMinuteOptions,
  type NotificationPrefsPatch,
  type NotificationPrefsRow,
  type NotificationSwitch,
  type PrefsRpcClient,
} from "@/lib/notification-prefs";

const SWITCH_LABELS: Record<NotificationSwitch, string> = {
  streak: "Streak reminder",
  practice: "Practice ready",
  rehearsal: "Rehearsal reminders",
  hearts: "Hearts are back",
  recap: "Weekly recap",
  friends: "Friends",
};

const NOTIFICATIONS_COPY = {
  heading: "Notifications",
  loading: "Loading your notification settings.",
  loadFailed: "Couldn't load your notification settings.",
  retry: "Try again",
  saveFailed: "Couldn't save that. Your setting was put back. Try again.",
  studyTime: "Study reminder time",
  quiet: "Quiet hours: 9:30 pm to 8 am. No reminders then.",
  support: "Replies from support are always sent.",
  friendsNote: "Gift, duel, nudge and leaderboard messages from friends.",
  permission: "Your phone's own notification permission for the app also has to be on.",
  where: "Reminders arrive on the iPhone and Android app. The website does not send reminders.",
} as const;

/** "6:00 pm" for 1080. */
function studyTimeLabel(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = String(minute % 60).padStart(2, "0");
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? "am" : "pm"}`;
}

/**
 * The Settings "Notifications" section: one switch per notification type, the study-time picker, and the quiet hours.
 * Reads and writes through the notification-preference RPCs. A change shows at once and is put back, with a message,
 * if the save fails.
 */
export function NotificationsSetting({ client }: { client?: PrefsRpcClient } = {}) {
  const rpc = client ?? (supabase as unknown as PrefsRpcClient);
  const [prefs, setPrefs] = useState<NotificationPrefsRow | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const inFlight = useRef(new Set<string>());
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setLoadFailed(false);
    setError(null);
    try {
      const row = await fetchNotificationPrefs(rpc);
      if (alive.current) {
        setPrefs(row);
        setError(null);
      }
    } catch {
      if (alive.current) setLoadFailed(true);
    }
  }, [rpc]);

  useEffect(() => {
    void load();
  }, [load]);

  async function change(patch: NotificationPrefsPatch) {
    if (!prefs) return;
    const keys = Object.keys(patch) as (keyof NotificationPrefsPatch)[];
    // One save per control at a time; the control is disabled meanwhile, and this guards a double event.
    if (keys.some((k) => inFlight.current.has(k))) return;
    const before = Object.fromEntries(keys.map((k) => [k, prefs[k]]));
    keys.forEach((k) => inFlight.current.add(k));
    setPending(new Set(inFlight.current));
    setError(null);
    setPrefs((p) => (p ? { ...p, ...patch } : p));
    try {
      const row = await saveNotificationPrefs(rpc, patch);
      if (!alive.current) return;
      // The server's answer is the truth for the keys this change touched.
      const truth = Object.fromEntries(keys.map((k) => [k, row[k]]));
      setPrefs((p) => (p ? { ...p, ...truth } : p));
    } catch {
      if (!alive.current) return;
      // Put back only the keys this change touched, so a change to another control is not undone.
      setPrefs((p) => (p ? { ...p, ...before } : p));
      setError(NOTIFICATIONS_COPY.saveFailed);
    } finally {
      keys.forEach((k) => inFlight.current.delete(k));
      if (alive.current) setPending(new Set(inFlight.current));
    }
  }

  const shown = prefs ?? DEFAULT_PREFS_ROW;
  return (
    <section aria-labelledby="notifications-heading">
      <DsCard>
        <h2 id="notifications-heading" className="ds-type-headline text-ds-ink">
          {NOTIFICATIONS_COPY.heading}
        </h2>
        {loadFailed ? (
          <div role="status" className="grid gap-2">
            <p className="ds-type-footnote text-ds-ink-soft">{NOTIFICATIONS_COPY.loadFailed}</p>
            <div>
              <DsButton small variant="secondary" onClick={() => void load()}>
                {NOTIFICATIONS_COPY.retry}
              </DsButton>
            </div>
          </div>
        ) : !prefs ? (
          <p role="status" className="ds-type-footnote text-ds-ink-soft">
            {NOTIFICATIONS_COPY.loading}
          </p>
        ) : (
          <div className="grid gap-3">
            {NOTIFICATION_SWITCHES.map((key) => (
              <Fragment key={key}>
                <div className="flex min-h-11 items-center gap-2.5">
                  <span className="ds-type-body min-w-0 flex-1 text-ds-ink" aria-hidden="true">
                    {SWITCH_LABELS[key]}
                  </span>
                  <DsSwitch
                    on={shown[key]}
                    label={SWITCH_LABELS[key]}
                    disabled={pending.has(key)}
                    onChange={(next) => void change({ [key]: next })}
                  />
                </div>
                {key === "friends" && (
                  <p className="-mt-2 ds-type-footnote text-ds-ink-soft">
                    {NOTIFICATIONS_COPY.friendsNote}
                  </p>
                )}
              </Fragment>
            ))}
            <div className="flex min-h-11 items-center gap-2.5">
              <label htmlFor="notif-study-time" className="ds-type-body min-w-0 flex-1 text-ds-ink">
                {NOTIFICATIONS_COPY.studyTime}
              </label>
              <select
                id="notif-study-time"
                value={shown.study_minute}
                aria-disabled={pending.has("study_minute") || undefined}
                onChange={(e) => {
                  // Dimmed (aria-disabled) and ignored while the last change is saving, never a silent snap back.
                  if (pending.has("study_minute")) return;
                  void change({ study_minute: Number(e.target.value) });
                }}
                className="min-h-11 rounded-[var(--ds-radius-key)] border-2 border-ds-line bg-ds-surface px-3 ds-type-body text-ds-ink aria-disabled:opacity-60"
              >
                {studyMinuteOptions().map((m) => (
                  <option key={m} value={m}>
                    {studyTimeLabel(m)}
                  </option>
                ))}
              </select>
            </div>
            <p className="ds-type-footnote text-ds-ink-soft">{NOTIFICATIONS_COPY.quiet}</p>
            <p className="ds-type-footnote text-ds-ink-soft">{NOTIFICATIONS_COPY.support}</p>
          </div>
        )}
        <p className="ds-type-footnote text-ds-ink-soft">{NOTIFICATIONS_COPY.where}</p>
        <p className="ds-type-footnote text-ds-ink-soft">{NOTIFICATIONS_COPY.permission}</p>
        {error && (
          <p role="alert" className="ds-type-caption text-ds-wrong-ink">
            {error}
          </p>
        )}
      </DsCard>
    </section>
  );
}
