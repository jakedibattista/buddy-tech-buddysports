"use client";
// Builds platform-aware links and tracks pricing, store and chooser clicks separately.

import type { ComponentPropsWithoutRef, MouseEvent, ReactNode } from "react";
import { prepareStoreLink, tagStoreLink, trackConversion } from "../lib/conversionAnalytics";
import {
  appStoreAriaLabel,
  appStoreLinkProps,
  useAppStoreDestination,
} from "../hooks/useAppStoreUrl";

type SmartAppLinkProps = Omit<ComponentPropsWithoutRef<"a">, "href"> & {
  children: ReactNode;
  /** Passed to aria-label helper and analytics, e.g. "Monthly subscription". */
  context?: string;
  plan?: "annual" | "monthly";
};

export default function SmartAppLink({
  children,
  context = "download",
  plan,
  "aria-label": ariaLabelProp,
  onClick,
  ...rest
}: SmartAppLinkProps) {
  const destination = useAppStoreDestination();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (destination.external) tagStoreLink(event.currentTarget);
    if (plan) {
      trackConversion("subscription_plan_click", { plan, location: "puckbuddy_pricing" });
    } else if (destination.platform === "chooser") {
      trackConversion("navigation_cta_click", { target: "same_tab", location: context });
    } else {
      trackConversion("store_badge_click", { store: destination.platform, location: context });
    }
    onClick?.(event);
  }

  return (
    <a
      href={destination.href}
      ref={destination.external ? prepareStoreLink : undefined}
      aria-label={ariaLabelProp ?? appStoreAriaLabel(destination, context)}
      onClick={handleClick}
      {...appStoreLinkProps(destination)}
      {...rest}
    >
      {children}
    </a>
  );
}
