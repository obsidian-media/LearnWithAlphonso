import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { journeyText } from "@/components/journey/journey-text";
import type { ActiveRehearsal, RehearsalState, RehearsalSummary } from "@/lib/rehearsal-api";
import { PRO_LAPSE_BANNER, addRowAtCap, goingCounter } from "@/lib/rehearsal-copy";
import { daysToGoText, localToday, shortDay } from "@/lib/rehearsal-dates";
import { EVENT_KIND_LABELS, STAGES, STAGE_LABELS, type StageProgress } from "@/lib/rehearsal-rules";

/** How many finished rehearsals the Past section shows before "Show all". */
const PAST_SHOWN = 3;

const doneCount = (p: StageProgress | null) =>
  p ? STAGES.filter((s) => p[s] === "done").length : 0;

/** "Tue 1 Dec · 5 days to go", or "No date yet". The server's order is shown as given; nothing here sorts. */
function whenText(a: ActiveRehearsal, today: string): string {
  const d = a.rehearsal.eventDate;
  return d ? `${shortDay(d)} · ${daysToGoText(d, today)}` : "No date yet";
}

const OUTCOME_CHIP: Record<string, string> = {
  well: "Went well",
  ok: "OK",
  hard: "It was hard",
};

function pastChip(h: RehearsalSummary): string {
  const choice = (h.outcome as { choice?: unknown } | null)?.choice;
  if (typeof choice === "string" && OUTCOME_CHIP[choice]) return OUTCOME_CHIP[choice];
  return h.status === "cancelled" ? "Closed" : "Done";
}

/**
 * The Rehearse home (1A): one card per active rehearsal in the server's order (nearest first), an Add row that is
 * never hidden, and the Past section. A whole card is one button into that rehearsal's plan. Pro sees a counter
 * ("2 of 3 rehearsals going"); a lapsed Pro sees the banner and every card still working.
 */
export function RehearsalList({
  state,
  isPro,
  lapsed,
  today = localToday(),
  onOpen,
  onAdd,
}: {
  state: RehearsalState;
  /** True Pro (the counter shows). Free learners see no counter. */
  isPro: boolean;
  /** Not Pro, yet a rehearsal made under Pro is still going (4A). */
  lapsed: boolean;
  today?: string;
  onOpen: (id: string) => void;
  onAdd: () => void;
}) {
  const [allPast, setAllPast] = useState(false);
  const { actives, maxActivePro, history } = state;
  // A journey step is never a plain rehearsal: it sits in its own section below, is outside the cap, and only ordinary
  // rehearsals count toward "n of 3". (They are in `actives` only when the page asked for journey rows.)
  const ordinary = actives.filter((a) => !a.rehearsal.journey);
  // At most two: the step in hand and the one after it, in journey order (never the server's date order).
  const journeyRows = actives
    .filter((a) => a.rehearsal.journey)
    .sort((a, b) => a.rehearsal.journey!.position - b.rehearsal.journey!.position)
    .slice(0, 2);
  const going = ordinary.length;
  const atCap = isPro && going >= maxActivePro;
  const past = allPast ? history : history.slice(0, PAST_SHOWN);

  const card = (a: ActiveRehearsal, tag: string | null) => {
    const r = a.rehearsal;
    const done = doneCount(a.progress);
    const when = whenText(a, today);
    const overdue = r.eventDate !== null && today > r.eventDate;
    return (
      <li key={r.id} className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => onOpen(r.id)}
          aria-label={`${EVENT_KIND_LABELS[r.eventKind]}, ${when}, ${done} of ${STAGES.length} stages done`}
          className="flex min-h-11 flex-col gap-1 rounded-2xl border border-ds-line bg-ds-card p-4 text-left"
        >
          <span className="flex items-center justify-between gap-3">
            <span className="ds-type-headline font-semibold text-ds-ink">
              {EVENT_KIND_LABELS[r.eventKind]}
            </span>
            <span aria-hidden="true" className="flex shrink-0 gap-1">
              {STAGES.map((s) => (
                <span
                  key={s}
                  className={`size-2.5 rounded-full ${
                    a.progress?.[s] === "done" ? "bg-ds-right" : "bg-ds-line"
                  }`}
                />
              ))}
            </span>
          </span>
          {tag ? <span className="ds-type-caption font-semibold text-ds-choice">{tag}</span> : null}
          <span className="ds-type-caption text-ds-ink-soft">{when}</span>
          <span className="ds-type-caption text-ds-ink-soft">
            {overdue ? "Waiting for you" : `Next: ${STAGE_LABELS[a.nextStage]}`}
          </span>
          <span className="ds-type-caption text-ds-ink-soft">Partner: an AI tutor</span>
        </button>
        {overdue && (
          <button
            type="button"
            onClick={() => onOpen(r.id)}
            aria-label={`How did it go? ${EVENT_KIND_LABELS[r.eventKind]}`}
            className="min-h-11 self-start rounded-full bg-ds-brand px-5 font-semibold text-ds-card"
          >
            How did it go?
          </button>
        )}
      </li>
    );
  };

  return (
    <section className="flex flex-col gap-4 px-5 py-6" aria-label="Your rehearsals">
      <div>
        <h1 className="font-display ds-type-title font-semibold text-ds-ink">Your rehearsals</h1>
        <p className="ds-type-footnote text-ds-ink-soft">Real events coming up. Nearest first.</p>
        {isPro && (
          <p className="mt-1 ds-type-caption font-semibold text-ds-ink-soft">
            {goingCounter(going, maxActivePro)}
          </p>
        )}
      </div>

      {lapsed && (
        <p
          role="status"
          className="rounded-2xl bg-ds-choice-tint px-4 py-3 ds-type-footnote text-ds-ink"
        >
          {PRO_LAPSE_BANNER}
        </p>
      )}

      <ul className="flex flex-col gap-3">{ordinary.map((a) => card(a, null))}</ul>

      <button
        type="button"
        onClick={onAdd}
        aria-label={atCap ? `Add a rehearsal, ${addRowAtCap(going, maxActivePro)}` : undefined}
        className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-dashed border-ds-line px-4 py-3 text-left font-semibold text-ds-ink"
      >
        <span>+ Add a rehearsal</span>
        {atCap && (
          <span className="ds-type-caption font-normal text-ds-ink-soft">
            {addRowAtCap(going, maxActivePro)}
          </span>
        )}
      </button>

      {journeyRows.length > 0 && (
        <section
          aria-label={journeyText("rehearse_section")}
          data-journey-section=""
          className="flex flex-col gap-2"
        >
          <h2 className="ds-type-headline font-semibold text-ds-ink">
            {journeyText("rehearse_section")}
          </h2>
          <ul className="flex flex-col gap-3">
            {journeyRows.map((a) => {
              const j = a.rehearsal.journey!;
              return card(
                a,
                journeyText("rehearse_tag", { title: j.title, n: j.position, total: j.total }),
              );
            })}
          </ul>
          <Link
            to="/journey"
            className="inline-flex min-h-11 items-center self-start ds-type-footnote font-semibold text-ds-brand underline"
          >
            {journeyText("rehearse_see_all")}
          </Link>
        </section>
      )}

      {history.length > 0 && (
        <section aria-label="Past rehearsals" className="flex flex-col gap-2">
          <h2 className="ds-type-headline font-semibold text-ds-ink">Past</h2>
          <ul className="flex flex-col gap-2">
            {past.map((h) => (
              <li
                key={h.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-ds-line bg-ds-card p-4"
              >
                <span className="min-w-0">
                  <span className="block ds-type-headline font-semibold text-ds-ink">
                    {EVENT_KIND_LABELS[h.eventKind]}
                  </span>
                  <span className="block ds-type-caption text-ds-ink-soft">
                    {h.eventDate ? `${shortDay(h.eventDate)} · ` : ""}
                    {h.stagesDone} of {STAGES.length} stages · {h.runs}{" "}
                    {h.runs === 1 ? "run" : "runs"}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-ds-sunk px-2.5 py-0.5 ds-type-caption font-semibold text-ds-ink">
                  {pastChip(h)}
                </span>
              </li>
            ))}
          </ul>
          {history.length > PAST_SHOWN && !allPast && (
            <button
              type="button"
              onClick={() => setAllPast(true)}
              className="self-start ds-type-footnote font-semibold text-ds-brand underline"
            >
              Show all {history.length}
            </button>
          )}
          <p className="ds-type-caption text-ds-ink-soft">
            Past rehearsals stay readable. They never use up a slot.
          </p>
        </section>
      )}
    </section>
  );
}
