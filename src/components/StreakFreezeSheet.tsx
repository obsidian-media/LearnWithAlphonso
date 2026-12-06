import { useId, useState } from "react";
import { DsButton } from "./ds/Blocks";
import { Icon3D } from "./Icon3D";
import { Modal } from "./Modal";
import { ZeroFreezesLine } from "./FreezeSavedCard";
import {
  FREEZE_FACTS,
  FREEZE_SHEET_DONE,
  FREEZE_SHEET_SUBTITLE,
  FREEZE_SHEET_TITLE,
  freezeCountText,
} from "../lib/streak-freeze-copy";

/**
 * The streak-freeze explainer: the count and the four facts, as a bottom sheet on a phone and a centred card from sm up
 * (the dialog is modal: focus is trapped, Escape and "Got it" close it, focus goes back to the shield).
 */
export function StreakFreezeSheet({ freezes, onDone }: { freezes: number; onDone: () => void }) {
  const titleId = useId();
  return (
    <Modal
      labelledBy={titleId}
      onEscape={onDone}
      onBackdrop={onDone}
      className="relative grid max-h-[92dvh] w-full max-w-[430px] gap-3 overflow-y-auto rounded-t-[28px] bg-ds-card px-[18px] pb-5 pt-3 shadow-[var(--ds-shadow-sheet)] outline-none sm:rounded-[28px]"
    >
      <div className="mx-auto h-[5px] w-10 rounded-full bg-ds-line" aria-hidden="true" />
      <div className="flex items-center gap-2.5 rounded-2xl bg-ds-choice-tint px-3 py-2.5">
        <Icon3D emoji="🛡️" size={36} />
        <div>
          <p className="ds-type-title font-extrabold text-ds-ink" data-freeze-count="">
            {freezeCountText(freezes)}
          </p>
          <p className="ds-type-footnote text-ds-ink-soft">{FREEZE_SHEET_SUBTITLE}</p>
        </div>
      </div>
      {/* With no freeze in hand, say when the next one comes (it was a line on Learn; now it is here). */}
      <ZeroFreezesLine />
      <h2 id={titleId} className="ds-type-title font-extrabold text-ds-ink">
        {FREEZE_SHEET_TITLE}
      </h2>
      <ul className="grid gap-2.5">
        {FREEZE_FACTS.map((f) => (
          <li key={f.title} className="flex items-start gap-2.5 ds-type-body text-ds-ink">
            <span
              aria-hidden="true"
              className="grid size-7 flex-none place-items-center rounded-full bg-ds-choice-tint text-sm"
            >
              {f.icon}
            </span>
            <p>
              <b className="font-extrabold">{f.title}</b> {f.body}
            </p>
          </li>
        ))}
      </ul>
      <DsButton full onClick={onDone}>
        {FREEZE_SHEET_DONE}
      </DsButton>
    </Modal>
  );
}

/**
 * The shield and its count, as a button: it opens the explainer. One component for the phone's top bar and the desktop
 * panel card, so the two never differ.
 */
export function FreezeShieldPill({ freezes }: { freezes: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-freeze-shield=""
        aria-haspopup="dialog"
        aria-label={`${freezeCountText(freezes)}. What are streak freezes?`}
        onClick={() => setOpen(true)}
        className="relative flex items-center gap-1 rounded-full bg-ds-sunk py-0.5 pl-1.5 pr-2.5 before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-choice"
      >
        <span className="text-ds-choice">
          <Icon3D emoji="🛡️" size={20} />
        </span>
        <span className="tnum ds-type-footnote font-extrabold text-ds-ink">{freezes}</span>
      </button>
      {open ? <StreakFreezeSheet freezes={freezes} onDone={() => setOpen(false)} /> : null}
    </>
  );
}
