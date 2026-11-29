import { useCallback, useEffect, useRef, useState } from "react";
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
  support: "Replies from support always arrive.",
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
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      const row = await fetchNotificationPrefs(rpc);
      if (alive.current) setPrefs(row);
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
    const before = Object.fromEntries(keys.map((k) => [k, prefs[k]]));
    setError(null);
    setPrefs((p) => (p ? { ...p, ...patch } : p));
    try {
      await saveNotificationPrefs(rpc, patch);
    } catch {
      if (!alive.current) return;
      // Put back only the keys this change touched, so a different change still in flight is not undone.
      setPrefs((p) => (p ? { ...p, ...before } : p));
      setError(NOTIFICATIONS_COPY.saveFailed);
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
          <div role="alert" className="grid gap-2">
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
              <div key={key} className="flex min-h-11 items-center gap-2.5">
                <span className="ds-type-body min-w-0 flex-1 text-ds-ink" aria-hidden="true">
                  {SWITCH_LABELS[key]}
                </span>
                <DsSwitch
                  on={shown[key]}
                  label={SWITCH_LABELS[key]}
                  onChange={(next) => void change({ [key]: next })}
                />
              </div>
            ))}
            <div className="flex min-h-11 items-center gap-2.5">
              <label htmlFor="notif-study-time" className="ds-type-body min-w-0 flex-1 text-ds-ink">
                {NOTIFICATIONS_COPY.studyTime}
              </label>
              <select
                id="notif-study-time"
                value={shown.study_minute}
                onChange={(e) => void change({ study_minute: Number(e.target.value) })}
                className="min-h-11 rounded-[var(--ds-radius-key)] border-2 border-ds-line bg-ds-surface px-3 ds-type-body text-ds-ink"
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
        {error && (
          <p role="alert" className="ds-type-caption text-ds-wrong-ink">
            {error}
          </p>
        )}
      </DsCard>
    </section>
  );
}
