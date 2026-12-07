// Records conversion telemetry without letting an SDK failure interrupt the user's action.
// Carries an allowlisted referral source within the current tab for conversion reporting.
import { track } from '@vercel/analytics';

const referralKey = 'buddy-referral-source';
const legacyChatGPTKey = 'buddy-chatgpt-referral';
const socialSources = ['instagram', 'facebook', 'tiktok', 'youtube'] as const;
const googleSearchHosts = /^(?:www\.)?google\.(?:com|ca|co\.uk|com\.au)$/;
const googleAdTags = ['gclid', 'gbraid', 'wbraid', 'dclid', 'gad_source', 'gad_campaignid'];
type ReferralSource = 'chatgpt' | 'google_search' | (typeof socialSources)[number];
let tabSource: ReferralSource | undefined;
let checkedReferrer = false;

function readSource(value: string | null): ReferralSource | undefined {
  if (value === 'chatgpt' || value === 'google_search') return value;
  if (value === 'ig') return 'instagram';
  return socialSources.find(source => source === value);
}

export function captureReferral(): ReferralSource | undefined {
  if (typeof window === 'undefined') return undefined;

  const params = new URLSearchParams(window.location.search);
  const utm = params.get('utm_source');
  const taggedSource = utm === 'google_search' ? undefined : readSource(utm === 'chatgpt.com' ? 'chatgpt' : utm);
  const medium = params.get('utm_medium')?.toLowerCase();
  const hasAdTag = googleAdTags.some(tag => params.has(tag));
  // The document referrer stays the same during client-side navigation.
  const referrer = checkedReferrer || taggedSource ? '' : document.referrer;
  checkedReferrer = true;
  const referrerHost = referrer ? new URL(referrer).hostname : '';
  const isGoogleSearch = !hasAdTag && (!medium || medium === 'organic') &&
    (!utm || utm.toLowerCase() === 'google') && googleSearchHosts.test(referrerHost);
  const incoming = taggedSource ??
    (referrerHost === 'chatgpt.com' ? 'chatgpt' : undefined) ??
    (isGoogleSearch ? 'google_search' : undefined);

  try {
    tabSource ??= readSource(window.sessionStorage.getItem(referralKey));
    if (!tabSource && window.sessionStorage.getItem(legacyChatGPTKey) === '1') tabSource = 'chatgpt';
  } catch {
    // The in-memory source works when browser storage is unavailable.
  }

  if (tabSource === 'google_search' && (hasAdTag || (medium && medium !== 'organic'))) {
    tabSource = undefined;
    try {
      window.sessionStorage.removeItem(referralKey);
    } catch {
      // The current page has already cleared the source in memory.
    }
  }

  if (!incoming || incoming === tabSource) return tabSource;
  tabSource = incoming;
  try {
    window.sessionStorage.setItem(referralKey, incoming);
  } catch {
    // The current page retains the source in memory.
  }
  if (incoming === 'chatgpt' || incoming === 'google_search') trackConversion(`${incoming}_referral_visit`);
  else trackConversion('social_referral_visit', { source: incoming });
  return tabSource;
}

export function trackConversion(...args: Parameters<typeof track>): void {
  try {
    track(...args);
    const [name, properties, options] = args;
    if (name !== 'store_badge_click' && name !== 'partner_lead_received' && name !== 'subscription_plan_click') return;

    const source = captureReferral();
    if (source === 'chatgpt' || source === 'google_search') {
      track(`${source}_${name}`, properties, options);
    } else if (source) {
      // Keep the source and the selected store or plan within the two-property limit.
      const socialProperties = name === 'store_badge_click'
        ? { source, store: properties?.store }
        : name === 'subscription_plan_click'
          ? { source, plan: properties?.plan }
          : { source };
      track(`social_${name}`, socialProperties, options);
    }
  } catch {
    // Downloads, navigation and email draft handoff must still proceed.
  }
}
