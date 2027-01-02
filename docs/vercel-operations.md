# Vercel operations

BuddySports is a public marketing and inquiry site. Keep Firebase athlete data and
mobile entitlement provisioning outside this project.

Use the [shared platform guide](https://github.com/jakedibattista/puck-buddy/blob/main/docs/vercel-platform.md)
for both websites and the account review. The [October 20 release receipt](2026-10-20-vercel-release.md)
records tested commits, deployment and live verification separately from this contract.

## Partner receipt and notification contract

`POST /api/partner-inquiries` accepts same-origin JSON with a version-4 UUID,
`api`, `custom` or `partner` tier, name, email, organization and message. Required
fields and lengths are checked on both sides. The server caps the entire body at
16 KiB. A Vercel Firewall rule limits this exact POST path to five requests per IP
per 60 seconds. It does not rate-limit browsing or the authenticated retry route.

The private store `buddy-sports-partner-inquiries` in `iad1` is connected only to
production. `BLOB_STORE_ID` and Vercel OIDC provide short-lived server credentials;
no private-store credential or record URL is returned to the browser. Production
uses `partner-inquiries/receipts/{uuid}.json`, `pending/{uuid}.json` and
`notified/{uuid}.json`. Use the Vercel storage console to inspect receipts.
There is no public receipt-list or receipt-read API.

A successful response means a receipt and notification outbox item were stored.
It does not mean inbox delivery. Notification starts after the response and uses
the existing owner-approved SMTP sender with fixed recipient `jake@buddyllc.app`.
The validated inquiry email is Reply-To; the message is plain text. The server
requires TLS. Credentials are sensitive production-only Vercel variables:
`PARTNER_SMTP_HOST`, `PARTNER_SMTP_PORT`, `PARTNER_SMTP_USER` and
`PARTNER_SMTP_PASSWORD`. Replacing the sender requires owner authorization.

An hourly Vercel cron (`17 * * * *`, UTC) calls `/api/partner-inquiries/retry`.
Its bearer credential must exactly match the sensitive production `CRON_SECRET`.
Each run retries at most ten pending records. A private
`partner-inquiries/retry-cursor.json` checkpoint advances the scan before email
delivery, so failures on one page do not keep later receipts waiting. The scan
wraps after the last page and restarts if a stored cursor cannot be listed.
Successful SMTP acceptance is recorded before removing the outbox item. The queue is at-least-once: if SMTP
accepts mail but writing its marker fails, a later retry can send a duplicate.
Use the UUID reference to identify duplicates. Failed attempts retain the receipt
and outbox; logs contain only an operational label and UUID, never contact fields,
messages or mail-provider errors. SMTP acceptance does not prove final inbox placement.

No production credentials or production store are connected to preview. Local
browser tests mock the receipt endpoint and never send mail. Missing storage
configuration returns 503 and leaves the form details available for retry or email.

## Domains and search

`buddysports.app` is the primary origin. `buddyllc.app` has a Vercel-managed 308
redirect, which preserves paths and queries, including action-link parameters.
Public page layouts declare their own canonical routes. Artwork export routes
remain reachable but use `noindex,nofollow` and do not inherit the home canonical.

In Web Analytics, compare `chatgpt_referral_visit` with
`chatgpt_store_badge_click` and `chatgpt_partner_lead_received`. The site uses
the `utm_source=chatgpt.com` tag or the exact `chatgpt.com` referrer and keeps a
flag in the current tab so it survives navigation. The original conversion events
continue to report sitewide totals. Store clicks measure intent to download.
The annual and monthly pricing cards report `subscription_plan_click` and, when
attributed, `chatgpt_subscription_plan_click`, `google_search_subscription_plan_click`
or `social_subscription_plan_click`. Break them down by `plan` (`annual` or
`monthly`). A plan click is interest in a pricing option. Use store values
`app_store`/`ios` and `play_store`/`android` for store reporting, and exclude
historical chooser or plan-labeled rows from store totals.
Lead events measure successful receipt storage. These events add no raw referral
URL or inquiry details to their custom properties.

For organic social links, use `https://buddysports.app/puckbuddy?utm_source=instagram`
for downloads or `https://buddysports.app/partner?utm_source=instagram#contact`
for inquiries. Substitute `facebook`, `tiktok` or `youtube` for the matching
channel. Instagram’s automatic `utm_source=ig` also reports as `instagram`.
A recognized tag takes precedence over a stored source. The website
reports `social_referral_visit`, `social_store_badge_click` and
`social_partner_lead_received` in standard Web Analytics. Drill into `source`
for a channel breakdown. Store clicks also carry `store`. Arrival events count
a recognized source entering or replacing the source in the current tab, and
are not unique visitors. The partner event requires a successful receipt.

## Release checks

The Vercel project requires the GitHub Actions `quality` check on the deployed
commit before production alias assignment. The workflow includes repository
conventions, lint, type checking, coverage budgets, asset auditing, build and
local browser behavior. A ready build is not proof of promotion. Do not force
promotion past a failed, missing, queued or timed-out check. Check the deployment
commit and production alias after promotion; manual administrator overrides remain
possible in Vercel.

## GitHub Quality scope

Verified Markdown-only changes run repository conventions and the CI scope tests.
Runtime, asset and configuration changes run the existing hosted build, coverage
and browser checks. Vercel continues to use the same GitHub check.

The fast path covers additions and edits to `README.md`, `CONTRIBUTING.md` and
Markdown under `docs/`. A change that also touches source, assets or configuration
runs the full workflow. Use **Run workflow** in GitHub Actions to run the full
Quality checks manually.

## Campaign handoff

Use one dedicated link per post when possible. For example,
`/puckbuddy?utm_source=youtube&utm_medium=organic_social&utm_campaign=pb261226a`.
The campaign format is pb followed by YYMMDD and one lowercase variant letter.
Use bio for a shared profile link. Avoid inferring a post from a shared link.
Sources include instagram, facebook, tiktok, youtube, linkedin and chatgpt.
The conversion helper drops unknown labels. Use the allowlist in `src/app/lib/conversionAnalytics.ts`.
Standard custom events campaign_visit,
campaign_store_click and campaign_partner_lead_received use a source.campaign label.
These overlap with existing channel events. Never sum them together.

Google Play receives bounded referrer fields on store activation. For Apple set
NEXT_PUBLIC_APPLE_PROVIDER_TOKEN from an App Store Connect campaign link before the
website build. Without it, the Apple destination remains unchanged. Apple campaign
reporting is aggregate. Check the store URLs on devices before announcing live coverage.

Campaign store clicks use `play_store` and `app_store` across badges and
platform-aware links. Existing channel events keep their original store values.
The analytics queue initializes before the first referral is recorded. Store links receive approved tags after hydration so copied links and middle clicks
carry the same campaign as a normal click. Preparing a URL does not emit an event.
The click counters cover primary activation. Pricing clicks remain separate. A new campaign with no recognized source clears
the previous attribution. Count a partner receipt only after server acknowledgement.

### Apple campaign names

Keep the original campaign in inbound links, Vercel events and Google Play referrers.
Apple's 30-character limit includes the source and underscore. Only when the combined
name exceeds 30 characters, the website shortens `holiday26_` to `h26_` for Apple.
For example, `instagram_h26_weight_transfer` maps to `instagram.holiday26_weight_transfer`
in Vercel. Check new names against all sources in the conversion analytics test.

### Verifying downloads after a release

1. Record the live version in both stores and start with a distinct public campaign
   per test. Record Vercel counts before testing. Open the original tagged page,
   activate each badge once, and confirm the correct Puck Buddy listings open.
   Expect one campaign visit and one click per store under the original label.
   Exclude these test events from marketing results.
2. For Apple, check the outbound `pt`, `ct` and `mt=8` before the listing loads.
   The browser can remove the query later. In [App Store Connect](https://appstoreconnect.apple.com/apps/6752230304/analytics/acquisition/campaigns),
   look up the Apple token. [Apple campaign reporting](https://developer.apple.com/help/app-store-connect-analytics/acquisition/campaign-links/)
   requires at least 24 hours and five distinct first-time downloaders. A first
   download must occur within 24 hours of the click. Missing rows are inconclusive.
3. For Play, decode `referrer` and verify the original source, campaign and
   `utm_medium=buddy_web`. Check Ads and referrals by UTM campaign. Record the
   exact metric. Unique user install clicks measure intent. Look separately for
   [store listing acquisitions](https://support.google.com/googleplay/android-developer/answer/9859173?hl=en)
   in Statistics or exports. If no acquisition row identifies the campaign,
   leave attribution unverified. Never assign overall installs to a campaign.
4. Neither website events nor aggregate reports identify an individual subscriber.
   For a future Android first-open measurement, validate [Play Install Referrer](https://developer.android.com/google/play/installreferrer/library)
   on a real Play install, allowlist values, and check deduplication on relaunch.
   Review privacy and consent before linking events to accounts.

### January 1, 2027 verification

[PR 47](https://github.com/jakedibattista/buddy-tech-buddysports/pull/47) shipped
as `f7bbbbe`. Vercel production had the Apple token. Desktop checks for
`youtube.pb270101z` and `instagram.holiday26_weight_transfer` each produced one
visit and one click per store. The second check used the shortened Apple token.
No device install, account creation or purchase was part of these tests.

At the store check, 2.2.2 was public. Apple 2.3.1 (159) was waiting for review
and Android 2.3.1 (90) was in review. Apple had insufficient campaign data.
Play showed three referral install clicks with no UTM campaign over 28 days.
Both builds came from app commit `ea47f754`. Android 90 included the Expo
referrer API, but the app did not call it. No new build is required to view
store reports. A first-open integration would require app work and device testing.
