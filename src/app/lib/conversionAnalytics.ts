// Records conversion telemetry without letting an SDK failure interrupt the user's action.
// Carries an allowlisted referral source within the current tab for conversion reporting.
import { track } from '@vercel/analytics';

const referralKey = 'buddy-referral-source';
const legacyChatGPTKey = 'buddy-chatgpt-referral';
const socialSources = ['instagram', 'facebook', 'tiktok', 'youtube', 'linkedin'] as const;
const googleSearchHosts = /^(?:www\.)?google\.(?:com|ca|co\.uk|com\.au)$/;
const googleAdTags = ['gclid', 'gbraid', 'wbraid', 'dclid', 'gad_source', 'gad_campaignid'];
type ReferralSource = 'chatgpt' | 'google_search' | (typeof socialSources)[number];
let tabSource: ReferralSource | undefined;
let lastLanding: string | undefined;
const campaignKey = 'buddy-campaign';
let campaign = '';
// Only public campaign names can leave the page. Never forward arbitrary URL values.
const campaigns = new Set(['six_words_coach', 'holiday26_team_drill', 'holiday26_follow_through',
  'holiday26_weight_transfer', 'holiday26_ice_time', 'holiday26_new_stick', 'link_in_bio', 'bio']);

function knownCampaign(value: string | null) {
  return value && (campaigns.has(value) || /^pb[0-9]{6}[a-z]$/.test(value)) ? value : '';
}

function campaignLabel(source: ReferralSource) {
  return source + '.' + (campaign || 'unassigned');
}

// Only shorten oversized Apple labels. Keep existing web and Play reporting keys stable.
function appleCampaignToken(source: ReferralSource) {
  const token = campaignLabel(source).replace('.', '_');
  if (token.length <= 30) return token;
  const shortName = campaign.replace('holiday26_', 'h26_');
  return (source + '_' + shortName).slice(0, 30);
}

function readSource(value: string | null): ReferralSource | undefined {
  if (value === 'chatgpt' || value === 'google_search') return value;
  if (value === 'ig') return 'instagram';
  return socialSources.find(source => source === value);
}

export function captureReferral(): ReferralSource | undefined {
  if (typeof window === 'undefined') return undefined;

  // Re-reading a tagged landing during activation must not invalidate its verified referrer.
  const landing = window.location.pathname + window.location.search;
  if (lastLanding === landing) return tabSource;
  const params = new URLSearchParams(window.location.search);
  const utm = params.get('utm_source');
  const taggedSource = utm === 'google_search' ? undefined : readSource(utm === 'chatgpt.com' ? 'chatgpt' : utm);
  const medium = params.get('utm_medium')?.toLowerCase();
  const hasAdTag = googleAdTags.some(tag => params.has(tag));
  // The document referrer stays the same during client-side navigation.
  const referrer = lastLanding || taggedSource ? '' : document.referrer;
  lastLanding = landing;
  const referrerHost = referrer ? new URL(referrer).hostname : '';
  const isGoogleSearch = !hasAdTag && (!medium || medium === 'organic') &&
    (!utm || utm.toLowerCase() === 'google') && googleSearchHosts.test(referrerHost);
  const incoming = taggedSource ??
    (!utm && !hasAdTag && referrerHost === 'chatgpt.com' ? 'chatgpt' : undefined) ??
    (isGoogleSearch ? 'google_search' : undefined);

  try {
    if (!tabSource) {
      tabSource = readSource(window.sessionStorage.getItem(referralKey));
      campaign = knownCampaign(window.sessionStorage.getItem(campaignKey));
    }
    if (!tabSource && window.sessionStorage.getItem(legacyChatGPTKey) === '1') tabSource = 'chatgpt';
  } catch {
    // The in-memory source works when browser storage is unavailable.
  }

  if (!incoming && (utm || hasAdTag || params.has('utm_campaign') || (medium && medium !== 'organic'))) {
    campaign = '';
    tabSource = undefined;
    try {
      window.sessionStorage.removeItem(referralKey);
      window.sessionStorage.removeItem(legacyChatGPTKey);
      window.sessionStorage.removeItem(campaignKey);
    } catch {
      // The current page has already cleared the source in memory.
    }
  }

  if (!incoming) return tabSource;
  const nextCampaign = taggedSource ? knownCampaign(params.get('utm_campaign')) : '';
  if (incoming === tabSource && nextCampaign === campaign) return tabSource;
  campaign = nextCampaign;
  tabSource = incoming;
  try {
    window.sessionStorage.setItem(referralKey, incoming);
    window.sessionStorage.setItem(campaignKey, campaign);
  } catch {
    // The current page retains the source in memory.
  }
  if (incoming === 'chatgpt' || incoming === 'google_search') trackConversion(`${incoming}_referral_visit`);
  else trackConversion('social_referral_visit', { source: incoming });
  if (campaign) trackConversion('campaign_visit', { campaign: campaignLabel(incoming) });
  return tabSource;
}

// The first refs run before Analytics installs its event queue. WebsiteAnalytics
// tags those links after capturing the visit. Later mounts can tag immediately.
export function prepareStoreLink(anchor: HTMLAnchorElement | null) {
  if (lastLanding && anchor) tagStoreLink(anchor);
}

export function tagStoreLink(anchor: HTMLAnchorElement) {
  try {
    const url = new URL(anchor.href);
    const source = captureReferral();
    if (url.origin === 'https://play.google.com' && url.pathname === '/store/apps/details' &&
        url.searchParams.get('id') === 'com.buddyllc.puckbuddyandroid') {
      url.searchParams.delete('referrer');
      if (source) url.searchParams.set('referrer', new URLSearchParams({
        utm_source: source, utm_campaign: campaign || 'unassigned', utm_medium: 'buddy_web',
      }).toString());
    } else if (url.origin === 'https://apps.apple.com' && url.pathname.endsWith('/id6752230304')) {
      const token = process.env.NEXT_PUBLIC_APPLE_PROVIDER_TOKEN;
      if (!token || !/^[0-9]{1,20}$/.test(token)) return;
      for (const key of ['pt', 'ct', 'mt']) url.searchParams.delete(key);
      if (source) {
        url.searchParams.set('pt', token);
        url.searchParams.set('ct', appleCampaignToken(source));
        url.searchParams.set('mt', '8');
      }
    } else return;
    anchor.href = url.href;
  } catch {
    // A browser limitation must never prevent opening the original link.
  }
}

export function trackConversion(...args: Parameters<typeof track>): void {
  try {
    track(...args);
    const [name, properties, options] = args;
    if (name !== 'store_badge_click' && name !== 'partner_lead_received' && name !== 'subscription_plan_click') return;

    const source = captureReferral();
    if (source && campaign) {
      const label = campaignLabel(source);
      if (name === 'store_badge_click') {
        const store = properties?.store;
        const channel = store === 'android' ? 'play_store' : store === 'ios' ? 'app_store' : store;
        track('campaign_store_click', { campaign: label, store: channel }, options);
      } else if (name === 'partner_lead_received') {
        track('campaign_partner_lead_received', { campaign: label }, options);
      }
    }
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
