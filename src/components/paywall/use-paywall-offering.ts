import { useCallback, useEffect, useState } from "react";
import { track } from "../../lib/analytics";
import { authHeaders } from "@/lib/auth-headers";
import type { PaywallSource } from "@/lib/paywall-copy";
import { orderPlans, type PaywallPlan } from "@/lib/paywall-plans";

export type PaywallOfferingState =
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "not-configured" }
  | { kind: "loaded"; plans: PaywallPlan[] };

/** Reads /api/pro-offering for this learner (RevenueCat Web Billing) and reports the paywall view. No price lives here. */
export function usePaywallOffering(source: PaywallSource) {
  const [state, setState] = useState<PaywallOfferingState>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const res = await fetch(`/api/pro-offering?source=${encodeURIComponent(source)}`, {
        headers: await authHeaders(),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { reason?: string };
        return setState({ kind: body.reason === "not-configured" ? "not-configured" : "failed" });
      }
      const body = (await res.json()) as { plans?: PaywallPlan[] };
      const plans = orderPlans(body.plans ?? []);
      setState(plans.length ? { kind: "loaded", plans } : { kind: "failed" });
    } catch {
      setState({ kind: "failed" });
    }
  }, [source]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void track("paywall_viewed", { source });
  }, [source]);

  return { state, load };
}
