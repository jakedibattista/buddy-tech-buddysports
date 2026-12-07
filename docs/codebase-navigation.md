# Finding your way around the Puck Buddy website

Start with [the README](../README.md) for setup, production routes and deploy commands. The [engineering map](https://github.com/jakedibattista/buddy-tech-app/blob/main/docs/ecosystem.md) owns cross-repository naming and boundaries. This repository owns public marketing/support content, not the app, analysis worker or coach dashboard.

The app repository's [local workspace guide](https://github.com/jakedibattista/buddy-tech-app/blob/main/docs/local-workspace.md) owns primary checkout labels and temporary-worktree naming, ownership and retirement. Use its lifecycle rules rather than creating extra website copies in this repository's parent folder.

| Work | Owner |
| --- | --- |
| Public pages and shared shell | src/app/page.tsx, route folders, layout.tsx |
| Public discovery | `lib/publicStructuredData.ts` supplies canonical company, website and application identities through the root layout. `public/robots.txt` permits user-requested ChatGPT visits while retaining existing training-crawler exclusions; `sitemap.ts` lists public pages. `buddyllc.app` is a hosted redirect to `buddysports.app`, not a separate company website. |
| Customer team logos | `src/app/components/CustomerTeamLogos.tsx` renders the homepage carousel from the approved assets in `public/images/team-logos/`. |
| Download routing and conversion tracking | components/SmartAppLink.tsx, hooks/useAppStoreUrl.ts, lib/constants.ts |
| Partner inquiries and private receipts | components/ContactForm.tsx, api/partner-inquiries/, lib/partnerSubmission.ts, lib/partnerReceipt.ts |
| Retained manual email draft encoder | lib/partnerInquiry.ts |
| Screenshot demo catalog and navigation | lib/interactiveDemoCatalog.ts, components/InteractiveDemo.tsx |
| Best-effort conversion telemetry | lib/conversionAnalytics.ts |
| Shared visual behavior | components/, globals.css |
| Live reduced-motion preference | hooks/useReducedMotionPreference.ts selects complete modern or legacy listener pairs, with static server/unsupported snapshots; shared by motion consumers. The animation dependency's separate browser requirements still apply. |
| Preview playback lifetime and autoplay failure | hooks/usePreviewPlayback.ts; HomeHeroVisual and HeroVideoCarousel keep their own content/selection state |
| Walkthrough catalog, local text and playback | lib/walkthroughSlides.ts owns configured slides and text recovery; hooks/useWalkthroughSlides.ts owns browser storage, notices and acknowledged saves; hooks/useWalkthroughPlayback.ts owns media/source attempts. v2-walkthrough/page.tsx composes editing, selection and keyboard/fullscreen controls. |
| Shared public navigation | components/Navigation.tsx owns desktop links, the named mobile region, Escape/focus restoration and live reduced-motion transitions. Download telemetry stays in SmartAppLink. |
| Artwork capture surfaces | src/app/(marketing-exports)/; publicly routable utility pages, separate from consumer navigation |
| Public-media reference audit | scripts/audit-public-assets.mjs and scripts/lib/public-asset-audit.mjs; see [tool instructions](../scripts/README.md) |
| Unit and browser behavior | test/ and root Vitest/Playwright configuration |

The [source index](source-index.md) maps each supported first-party source/test/tool/config file to its purpose introduction. PascalCase component filenames, use* hooks and existing script names stay established here. Next.js page/layout/metadata names are framework entrypoints; parent folders identify the feature. Do not rename URLs, asset inputs or store destinations for cosmetic consistency.

Use one Analytics component in the root layout. The [marketing claims record](marketing-claims.md) owns attribution and evidence rules. Public marketing values live in lib/constants.ts; HTTP contracts live in the model repository. Update the shared owner rather than copying data into every page. Legal text and dated store artwork have their own review/history; saving an asset is not submitting it to a store.

Follow the change-based verification policy in [AGENTS.md](../AGENTS.md). Documentation and copy-only edits need a diff and affected-link/wording review. Small source changes need the owning focused tests and relevant lint/type checks; add a build, HTTP probe or focused browser flow only when the changed behavior needs it. Full suites and full CI are not a default local completion requirement.

Run `python3 scripts/check-repository.py` when file inventory, indexed explanations or checked navigation references change. Refresh the index with `--write-index` when needed. Run `python3 -m unittest discover -s scripts -p test_repository_conventions.py` when changing the checker or its conventions. The checker validates navigation, not semantic truth; review explanations against source. Existing automatic CI and deployment/merge gates remain unchanged.

Generated Next.js types belong under .next and are rebuilt by Next. Local Python environments, node_modules, test output and captured build artifacts are not source. The formerly tracked venv tree was removed from the Git index while preserving local files; local environments are not committed source.

The home and Puck Buddy hero previews use the shared optimized scorecard video; the original asset is retained in Git history and the public address remains unchanged. The home heading uses ordinary wrapping to reduce font-swap layout movement.

Preview playback belongs to the currently rendered video. The shared hook pauses it and removes its end listener on replacement, reduced-motion changes or unmount. A late autoplay completion must not restart a detached element or stop a newer playback effect on the same element. Autoplay rejection leaves the poster visible. Component tests cover these transitions; the local Chrome suite also switches the homepage motion preference while the page stays open. These checks do not call app/backend services, redeem codes or submit real inquiries.

Public page composition is checked in `test/public-pages.test.tsx` with real inquiry,
download and navigation components behind mocked external boundaries. Inquiry
selection owns one pending scroll; tier/motion changes replace it and unmount
cancels it. The inquiry type is an accessible pressed choice, not an access grant.

`lib/constants.ts` owns the configured rating and analyzed-video display label for
pages and metadata. They are not live database reads. Dated audit receipts record
verification and unresolved evidence rather than presenting these strings as live
telemetry. API capability copy must agree with the model repository's
[API reference](https://github.com/jakedibattista/modelforpuckbuddy/blob/main/docs/API_REFERENCE.md).

Download links to Apple or Google keep `store_badge_click` tracking. Automatic
links to the on-site download chooser use `navigation_cta_click`. The annual
and monthly pricing cards use `subscription_plan_click` on every platform.
A caller-supplied
mobile destination uses `navigation_cta_click` with bounded `target` and `location`
properties. Its target means `new_tab` or `same_tab`, not a store or hostname;
raw URLs and labels are not sent by that handler. Historical custom-link events
remain in their old category; the source change does not rewrite analytics data.

Walkthrough text keeps the existing `puckbuddy_v2_slides_v3` browser key and full
legacy cache shape. Restoration admits valid title/description strings by catalog
position/ID, independently preserves valid companion text and keeps configured
media authoritative. Missing/invalid rows use defaults; malformed raw bytes are
not deleted on read. Only an explicit successful Save/Reset adopts edited slides.
Storage failure leaves the editor/draft open with a notice. The catalog guarantees
the page's fixed slide/media bounds; selection resets clip indices and repeated
end events cannot advance one clip twice. Shortcuts leave modified keys and
interactive/editable controls alone. Fullscreen failure is reported, not thrown.

Walkthrough videos use a separate element for each source. Source cleanup pauses
it; late play failures cannot change newer playback and late completion cannot
restart detached media. Pause/resume retains the playhead. The
[October 22 receipt](2026-10-22-walkthrough-navigation.md) records local unit,
browser and selected-fault acceptance. `test/fixtures/walkthrough-media.json`
contains a tiny generated black-video fixture, with provenance/hash, used only to
fulfill local browser requests. It is not a customer recording or a replacement
for acceptance with the actual walkthrough recordings.

Local coverage, fault controls and captures remain in ignored `quality-results/`.
Keep raw failure receipts separate from accepted checks. None of those outputs
belongs in the source index or TypeScript source inventory.

The motion-preference hook registers only when both registration and removal
methods are available, preferring the modern pair. The same captured query and
listener are released on cleanup. Without an observable query it keeps static
content. Its legacy API controls cover that hook boundary. The pinned Framer
Motion code separately calls modern `addEventListener`; a global legacy-only
browser fixture fails in that library. Framework-wide legacy browser acceptance
remains open. The browser regression isolates the hook's exact query while
framework queries retain native methods; it does not certify an older browser.

Build/development/browser processes share Next output within a checkout. Follow
the README's sequential validation commands, stop a running dev server first and
use separate checkouts for parallel runs. The browser fixture's dedicated port
isolates HTTP traffic, not `.next/`, generated route types or `next-env.d.ts`.

## Retired export tools

Standalone artwork and video generators, their private libraries and generator-only
tests were removed on October 23, 2026. The original captures, listing manifests,
walkthrough recordings, public routes and current website regression tests remain.
Puppeteer, direct Sharp tooling and the unused Pillow manifest are no longer
website development requirements; Next.js retains its own image dependencies.
Historical generator measurements remain scoped to their original revisions.

Six images used only by the retired generators were removed from `public/` after
byte-for-byte comparison with the retained originals in the local parent workspace
`cross-store-support/public/`. Their committed originals also remain in Git history.
The website asset audit now covers the retained consumer pages and export routes.

## Coach demo booking measurement

The Puck Buddy hero links to the separate 15-minute coach option through
`COACH_DEMO_BOOKING_URL`. It records `coach_demo_booking_click` with two bounded
properties: `location=puckbuddy_hero` and `booking=coach_15min`. It sends no email,
name, raw URL or calendar details. A click means interest in booking, not a
completed meeting, trial or sale. Confirm bookings from Calendar evidence.
Existing Calendly links and the original 30-minute booking option are preserved.
Custom events use the existing Pro analytics installation and normal event usage;
this change enables no paid add-on. Events blocked by privacy tools remain missing.

## Google Search conversion measurement

In Vercel Web Analytics, compare `google_search_referral_visit`,
`google_search_store_badge_click`, and `google_search_partner_lead_received`.
The website remembers a recognized Google referrer within the current tab and
excludes landings with known Google ad tags or an explicitly non-organic medium.
The referrer check covers Google’s main, Canadian, UK and Australian search
hosts. Visits without a visible referrer and traffic from other Google hosts may
be missed. Untagged Google referrals can include traffic outside organic Search.
Store clicks measure outbound interest. Partner lead events follow successful
inquiry receipt. Use Search Console separately for search queries and impressions.

## Customer logo assets

The owner confirmed public use of the four active customer marks on both
BuddyStats and Buddy Sports on November 23, 2026. The WebP files were prepared
from those organizations’ saved logo artwork in BuddyStats. The public pages
serve bundled images and keep team names available as text.
