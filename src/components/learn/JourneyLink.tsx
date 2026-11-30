import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

/**
 * The one place Learn links into the journey screen. `step` pins the step by its key (never "the next one"). The path
 * is typed loosely so this file does not depend on the journey route's generated types.
 */
export function JourneyLink({
  step,
  className,
  children,
  ...rest
}: {
  step?: string;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
  "data-testid"?: string;
}) {
  const LooseLink = Link as unknown as (p: Record<string, unknown>) => ReactNode;
  return (
    <LooseLink to="/journey" search={step ? { step } : undefined} className={className} {...rest}>
      {children}
    </LooseLink>
  );
}
