"use client";
// Installs website analytics and captures the initial referral source before internal navigation.

import { useEffect } from "react";
import { Analytics } from "@vercel/analytics/react";
import { captureReferral, tagStoreLink } from "../lib/conversionAnalytics";

export default function WebsiteAnalytics() {
  useEffect(() => {
    captureReferral();
    document.querySelectorAll<HTMLAnchorElement>(
      'a[href^="https://play.google.com/"], a[href^="https://apps.apple.com/"]',
    ).forEach(tagStoreLink);
  }, []);

  return <Analytics />;
}
