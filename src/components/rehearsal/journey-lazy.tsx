import { Suspense, lazy, type ComponentProps } from "react";

/**
 * The journey-only parts of the rehearsal screens, loaded on demand: a journey step's banner, its date and delete
 * notes, the Rehearse list's journey section and the journey paywall. They are only ever rendered for a journey row (or
 * a journey 402), so a learner with journeys off never downloads them, nor the journey copy they carry.
 */
const parts = () => import("../journey/JourneyRehearsalParts");
const BannerImpl = lazy(() => parts().then((m) => ({ default: m.JourneyBanner })));
const FooterImpl = lazy(() => parts().then((m) => ({ default: m.JourneyFooterNote })));
const DateFromImpl = lazy(() => parts().then((m) => ({ default: m.JourneyDateFrom })));
const ChangeDateImpl = lazy(() => parts().then((m) => ({ default: m.JourneyChangeDateLink })));
const DeleteNoteImpl = lazy(() => parts().then((m) => ({ default: m.JourneyDeleteNote })));
const SectionImpl = lazy(() => parts().then((m) => ({ default: m.JourneyListSection })));
const PaywallImpl = lazy(() =>
  import("../journey/JourneyPaywallSheet").then((m) => ({ default: m.JourneyPaywallSheet })),
);

export const LazyJourneyBanner = (p: ComponentProps<typeof BannerImpl>) => (
  <Suspense fallback={null}>
    <BannerImpl {...p} />
  </Suspense>
);
export const LazyJourneyFooterNote = () => (
  <Suspense fallback={null}>
    <FooterImpl />
  </Suspense>
);
export const LazyJourneyDateFrom = () => (
  <Suspense fallback={null}>
    <DateFromImpl />
  </Suspense>
);
export const LazyJourneyChangeDateLink = (p: ComponentProps<typeof ChangeDateImpl>) => (
  <Suspense fallback={null}>
    <ChangeDateImpl {...p} />
  </Suspense>
);
export const LazyJourneyDeleteNote = () => (
  <Suspense fallback={null}>
    <DeleteNoteImpl />
  </Suspense>
);
export const LazyJourneyListSection = (p: ComponentProps<typeof SectionImpl>) => (
  <Suspense fallback={null}>
    <SectionImpl {...p} />
  </Suspense>
);
export const LazyJourneyPaywallSheet = (p: ComponentProps<typeof PaywallImpl>) => (
  <Suspense fallback={null}>
    <PaywallImpl {...p} />
  </Suspense>
);
