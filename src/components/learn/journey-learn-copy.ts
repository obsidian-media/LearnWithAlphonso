import copy from "../../../tests/fixtures/journey-copy.json";
import { shortDay } from "@/lib/rehearsal-dates";

/** The Learn screen's journey wording. Every string comes from the shared copy fixture, never written here. */
type CopyKey = keyof typeof copy;

export function journeyText(key: CopyKey, vars: Record<string, string | number> = {}): string {
  return String(copy[key]).replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}

/** "Practise from Thu 3 Dec" or "No date yet". */
export function fromLine(from: string | null): string {
  return from
    ? journeyText("status_from", { date: shortDay(from) })
    : journeyText("status_no_date");
}
