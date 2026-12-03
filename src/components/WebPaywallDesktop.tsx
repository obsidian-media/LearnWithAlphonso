import { PAYWALL_COPY, type PaywallSource } from "@/lib/paywall-copy";
import { useProgress } from "@/lib/progress";
import { useCardName } from "@/lib/use-card-name";
import { MobileFrame } from "./AppShell";
import {
  CloseButton,
  ExampleCall,
  PaywallHeadline,
  PaywallFacts,
  PaywallRoomDesktop,
} from "./paywall/PaywallParts";
import { PaywallBuying, type PaywallOffering } from "./WebPaywall";
import { usePaywallOffering } from "./paywall/use-paywall-offering";

/**
 * The paywall in the sidebar app (owner-approved mock, "1. approve 2.A 3. OK"): from 1024 up the story (Hector in his
 * library, the headline, the example call, three facts) takes the main column and the buying half takes the shell's
 * right panel, so the button is always in view and the rail stays. The room picture stays the light cream library
 * in Royal night (option A); everything around it follows the theme. Under 1024 the caller uses [WebPaywall], one
 * column like the phone. Loading, retry, coming soon and the plans are the same states, in the panel.
 */
export function WebPaywallDesktop({
  source,
  onClose,
}: {
  source: PaywallSource;
  onClose?: () => void;
}) {
  const offering = usePaywallOffering(source);
  return <WebPaywallDesktopView source={source} onClose={onClose} offering={offering} />;
}

/** The two-pane layout over an offering the caller owns, so crossing 1024 does not refetch it or report the view twice. */
export function WebPaywallDesktopView({
  source,
  onClose,
  offering: { state, load },
}: {
  source: PaywallSource;
  onClose?: () => void;
  offering: PaywallOffering;
}) {
  const name = useCardName();
  const course = useProgress((s) => s.course);
  const panel = (
    <div
      className="grid content-start gap-2.5 font-[family-name:var(--ds-font-body)]"
      data-paywall-plans=""
      data-paywall-panel=""
    >
      <PaywallBuying state={state} load={load} source={source} name={name} />
    </div>
  );
  return (
    <MobileFrame panel={panel}>
      <section
        aria-label={PAYWALL_COPY.fallbackTitle}
        className="relative font-[family-name:var(--ds-font-body)] text-ds-ink"
        data-paywall=""
        data-paywall-desktop=""
      >
        <PaywallRoomDesktop name={name} close={onClose && <CloseButton onClose={onClose} />} />
        <div className="relative z-[2] -mt-1.5 flex flex-col gap-3.5 px-6 pb-8 xl:px-8">
          <PaywallHeadline />
          <ExampleCall course={course} />
          <PaywallFacts />
        </div>
      </section>
    </MobileFrame>
  );
}
