// Checks best-effort telemetry forwarding and synchronous SDK failures without external delivery.
import { afterEach, expect, it, vi } from 'vitest';
import { track } from '@vercel/analytics';
vi.mock('@vercel/analytics', () => ({ track: vi.fn() }));
import { trackConversion } from '../src/app/lib/conversionAnalytics';

afterEach(() => {
  window.history.replaceState(null, '', '/');
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
});

it('preserves the event name, properties and SDK options', () => {
  const properties = { store: 'android', location: 'hero' };
  const options = {};
  trackConversion('store_badge_click', properties, options);
  expect(track).toHaveBeenCalledExactlyOnceWith('store_badge_click', properties, options);
});
it('supports an event without properties', () => {
  trackConversion('fixture_event');
  expect(track).toHaveBeenCalledExactlyOnceWith('fixture_event');
});
it('contains an SDK exception so the caller can continue', () => {
  vi.mocked(track).mockImplementationOnce(() => { throw new Error('SDK unavailable'); });
  expect(() => trackConversion('fixture_event')).not.toThrow();
  expect(track).toHaveBeenCalledOnce();
});

it('attributes both conversions after leaving a tagged landing page', async () => {
  vi.resetModules();
  const analytics = await import('../src/app/lib/conversionAnalytics');
  window.history.replaceState(null, '', '/?utm_source=chatgpt.com');
  expect(analytics.captureReferral()).toBe('chatgpt');
  expect(analytics.captureReferral()).toBe('chatgpt');
  window.history.replaceState(null, '', '/partner');
  vi.resetModules();
  const nextPage = await import('../src/app/lib/conversionAnalytics');
  nextPage.trackConversion('store_badge_click', { store: 'app_store' });
  nextPage.trackConversion('partner_lead_received', { tier: 'partner' });
  expect(vi.mocked(track).mock.calls.map(([name]) => name)).toEqual([
    'chatgpt_referral_visit', 'store_badge_click', 'chatgpt_store_badge_click',
    'partner_lead_received', 'chatgpt_partner_lead_received',
  ]);
  expect(track).toHaveBeenNthCalledWith(3, 'chatgpt_store_badge_click', { store: 'app_store' }, undefined);
  expect(track).toHaveBeenNthCalledWith(5, 'chatgpt_partner_lead_received', { tier: 'partner' }, undefined);
});

it('recognizes the exact ChatGPT referrer with storage disabled', async () => {
  vi.resetModules();
  const analytics = await import('../src/app/lib/conversionAnalytics');
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://chatgpt.com/');
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked'); });
  expect(analytics.captureReferral()).toBe('chatgpt');
});

it('leaves unrelated referrals untagged and handles server rendering', async () => {
  vi.resetModules();
  const analytics = await import('../src/app/lib/conversionAnalytics');
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://chatgpt.com.example.test/');
  expect(analytics.captureReferral()).toBeUndefined();
  vi.stubGlobal('window', undefined);
  expect(analytics.captureReferral()).toBeUndefined();
  vi.unstubAllGlobals();
});

it.each(['instagram', 'facebook', 'tiktok', 'youtube'])('attributes %s visits and conversions across pages', async source => {
  vi.resetModules();
  window.history.replaceState(null, '', `/puckbuddy?utm_source=${source}`);
  const landing = await import('../src/app/lib/conversionAnalytics');
  expect(landing.captureReferral()).toBe(source);
  expect(landing.captureReferral()).toBe(source);
  landing.trackConversion('store_badge_click', { store: 'play_store', location: 'hero' });

  vi.resetModules();
  window.history.replaceState(null, '', '/partner#contact');
  const partner = await import('../src/app/lib/conversionAnalytics');
  partner.trackConversion('partner_lead_received', { tier: 'partner', delivery: 'private_receipt' });
  expect(vi.mocked(track).mock.calls).toEqual([
    ['social_referral_visit', { source }],
    ['store_badge_click', { store: 'play_store', location: 'hero' }],
    ['social_store_badge_click', { source, store: 'play_store' }, undefined],
    ['partner_lead_received', { tier: 'partner', delivery: 'private_receipt' }],
    ['social_partner_lead_received', { source }, undefined],
  ]);
});

it('replaces a legacy ChatGPT attribution with an explicit social link', async () => {
  vi.resetModules();
  window.sessionStorage.setItem('buddy-chatgpt-referral', '1');
  window.history.replaceState(null, '', '/partner?utm_source=instagram#contact');
  const analytics = await import('../src/app/lib/conversionAnalytics');
  expect(analytics.captureReferral()).toBe('instagram');
  analytics.trackConversion('partner_lead_received');
  expect(vi.mocked(track).mock.calls.map(([name]) => name)).toEqual([
    'social_referral_visit', 'partner_lead_received', 'social_partner_lead_received',
  ]);
});

it('keeps an explicit social source after navigating away from a link opened in ChatGPT', async () => {
  vi.resetModules();
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://chatgpt.com/');
  window.history.replaceState(null, '', '/puckbuddy?utm_source=youtube');
  const analytics = await import('../src/app/lib/conversionAnalytics');
  expect(analytics.captureReferral()).toBe('youtube');
  window.history.replaceState(null, '', '/partner#contact');
  analytics.trackConversion('partner_lead_received');
  expect(vi.mocked(track).mock.calls).toEqual([
    ['social_referral_visit', { source: 'youtube' }],
    ['partner_lead_received'],
    ['social_partner_lead_received', { source: 'youtube' }, undefined],
  ]);
});


it('attributes Instagram’s automatic bio tag to the Instagram channel', async () => {
  vi.resetModules();
  window.history.replaceState(null, '', '/?utm_source=ig&utm_medium=social&utm_content=link_in_bio');
  const analytics = await import('../src/app/lib/conversionAnalytics');
  expect(analytics.captureReferral()).toBe('instagram');
  analytics.trackConversion('store_badge_click', { store: 'app_store' });
  expect(vi.mocked(track).mock.calls).toEqual([
    ['social_referral_visit', { source: 'instagram' }],
    ['store_badge_click', { store: 'app_store' }],
    ['social_store_badge_click', { source: 'instagram', store: 'app_store' }, undefined],
  ]);
});

it('attributes Google Search referrals to store clicks and successful partner inquiries after navigation', async () => {
  vi.resetModules();
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://www.google.ca/');
  window.history.replaceState(null, '', '/puckbuddy');
  const landing = await import('../src/app/lib/conversionAnalytics');
  expect(landing.captureReferral()).toBe('google_search');
  expect(landing.captureReferral()).toBe('google_search');
  landing.trackConversion('store_badge_click', { store: 'play_store', location: 'puckbuddy_hero' });

  vi.resetModules();
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://buddysports.app/puckbuddy');
  window.history.replaceState(null, '', '/partner#contact');
  const partner = await import('../src/app/lib/conversionAnalytics');
  partner.trackConversion('partner_lead_received', { tier: 'partner', delivery: 'private_receipt' });
  expect(vi.mocked(track).mock.calls).toEqual([
    ['google_search_referral_visit'],
    ['store_badge_click', { store: 'play_store', location: 'puckbuddy_hero' }],
    ['google_search_store_badge_click', { store: 'play_store', location: 'puckbuddy_hero' }, undefined],
    ['partner_lead_received', { tier: 'partner', delivery: 'private_receipt' }],
    ['google_search_partner_lead_received', { tier: 'partner', delivery: 'private_receipt' }, undefined],
  ]);
});

it.each(['gclid=ad', 'gbraid=ad', 'wbraid=ad', 'utm_source=google&utm_medium=cpc', 'utm_source=google_search&gclid=ad'])(
  'excludes Google ad landings and clears a previous search attribution for %s',
  async query => {
    vi.resetModules();
    vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://www.google.com/');
    window.sessionStorage.setItem('buddy-referral-source', 'google_search');
    window.history.replaceState(null, '', `/puckbuddy?${query}`);
    const analytics = await import('../src/app/lib/conversionAnalytics');
    analytics.trackConversion('store_badge_click', { store: 'app_store' });
    expect(track).toHaveBeenCalledExactlyOnceWith('store_badge_click', { store: 'app_store' });
    expect(window.sessionStorage.getItem('buddy-referral-source')).toBeNull();
  },
);

it('does not accept Google lookalikes as search referrers', async () => {
  vi.resetModules();
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://www.google.com.example.test/');
  const analytics = await import('../src/app/lib/conversionAnalytics');
  expect(analytics.captureReferral()).toBeUndefined();
  expect(track).not.toHaveBeenCalled();
});


it('preserves the selected plan and social source without recording a store click', async () => {
  vi.resetModules();
  const analytics = await import('../src/app/lib/conversionAnalytics');
  window.history.replaceState(null, '', '/puckbuddy?utm_source=instagram');
  analytics.captureReferral();
  vi.mocked(track).mockClear();
  analytics.trackConversion('subscription_plan_click', { plan: 'monthly', location: 'puckbuddy_pricing' });
  expect(vi.mocked(track).mock.calls).toEqual([
    ['subscription_plan_click', { plan: 'monthly', location: 'puckbuddy_pricing' }],
    ['social_subscription_plan_click', { source: 'instagram', plan: 'monthly' }, undefined],
  ]);
});

it('passes only approved campaign fields to Play across internal navigation', async () => {
  vi.resetModules();
  const { captureReferral, tagStoreLink, trackConversion } = await import('../src/app/lib/conversionAnalytics');
  window.history.replaceState(null, '', '/?utm_source=linkedin&utm_campaign=holiday26_team_drill&email=private');
  captureReferral();
  window.history.replaceState(null, '', '/puckbuddy');
  const link = document.createElement('a');
  link.href = 'https://play.google.com/store/apps/details?id=com.buddyllc.puckbuddyandroid&hl=en_US';
  tagStoreLink(link);
  expect(new URL(link.href).searchParams.get('referrer')).toBe('utm_source=linkedin&utm_campaign=holiday26_team_drill&utm_medium=buddy_web');
  trackConversion('store_badge_click', { store: 'android' });
  expect(track).toHaveBeenCalledWith('campaign_store_click', { campaign: 'linkedin.holiday26_team_drill', store: 'play_store' }, undefined);
  window.history.replaceState(null, '', '/?utm_source=linkedin&utm_campaign=private');
  tagStoreLink(link);
  expect(new URL(link.href).searchParams.get('referrer')).toContain('utm_campaign=unassigned');
  window.history.replaceState(null, '', '/?utm_source=unrecognized');
  tagStoreLink(link);
  expect(link.href).not.toContain('referrer');
});

it('only uses Apple campaign links with an actual configured provider token', async () => {
  vi.resetModules();
  const { tagStoreLink } = await import('../src/app/lib/conversionAnalytics');
  window.history.replaceState(null, '', '/?utm_source=tiktok&utm_campaign=holiday26_ice_time');
  const link = document.createElement('a');
  link.href = 'https://apps.apple.com/us/app/puck-buddy/id6752230304';
  vi.stubEnv('NEXT_PUBLIC_APPLE_PROVIDER_TOKEN', '');
  tagStoreLink(link);
  expect(link.search).toBe('');
  vi.stubEnv('NEXT_PUBLIC_APPLE_PROVIDER_TOKEN', '123456');
  tagStoreLink(link);
  expect(link.search).toBe('?pt=123456&ct=tiktok_holiday26_ice_time&mt=8');
  vi.unstubAllEnvs();
});

it('deduplicates visits and keeps confirmed leads separate from pricing and downloads', async () => {
  vi.resetModules();
  const analytics = await import('../src/app/lib/conversionAnalytics');
  window.history.replaceState(null, '', '/?utm_source=instagram&utm_campaign=pb261226a');
  analytics.captureReferral();
  analytics.captureReferral();
  window.history.replaceState(null, '', '/puckbuddy?utm_source=instagram&utm_campaign=pb261226a');
  analytics.captureReferral();
  analytics.trackConversion('subscription_plan_click', { plan: 'annual' });
  expect(vi.mocked(track).mock.calls.filter(([name]) => name.startsWith('campaign_'))).toEqual([
    ['campaign_visit', { campaign: 'instagram.pb261226a' }],
  ]);
  window.history.replaceState(null, '', '/partner');
  vi.resetModules();
  const partner = await import('../src/app/lib/conversionAnalytics');
  partner.trackConversion('partner_lead_received', { tier: 'partner' });
  expect(track).toHaveBeenCalledWith('campaign_partner_lead_received', { campaign: 'instagram.pb261226a' }, undefined);
  for (const store of ['ios', 'app_store']) {
    partner.trackConversion('store_badge_click', { store });
    expect(track).toHaveBeenCalledWith('campaign_store_click', { campaign: 'instagram.pb261226a', store: 'app_store' }, undefined);
  }
});

it.each(['utm_campaign=pb261227a', 'utm_medium=email', 'utm_source=other'])(
  'clears an earlier campaign for an unattributed landing with %s', async query => {
    vi.resetModules();
    window.sessionStorage.setItem('buddy-referral-source', 'instagram');
    window.sessionStorage.setItem('buddy-campaign', 'bio');
    window.history.replaceState(null, '', '/?' + query);
    const analytics = await import('../src/app/lib/conversionAnalytics');
    expect(analytics.captureReferral()).toBeUndefined();
    expect(window.sessionStorage.getItem('buddy-campaign')).toBeNull();
  },
);

it('removes obsolete Apple tags and leaves other products alone', async () => {
  vi.resetModules();
  const { tagStoreLink } = await import('../src/app/lib/conversionAnalytics');
  vi.stubEnv('NEXT_PUBLIC_APPLE_PROVIDER_TOKEN', '123456');
  try {
    const link = document.createElement('a');
    link.href = 'https://apps.apple.com/us/app/puck-buddy/id6752230304';
    window.history.replaceState(null, '', '/?utm_source=youtube');
    tagStoreLink(link);
    expect(link.search).toContain('ct=youtube_unassigned');
    window.history.replaceState(null, '', '/?utm_source=other');
    tagStoreLink(link);
    expect(link.search).toBe('');
    link.href = 'https://play.google.com/store/apps/details?id=unrelated&referrer=original';
    tagStoreLink(link);
    expect(link.search).toBe('?id=unrelated&referrer=original');
  } finally {
    vi.unstubAllEnvs();
  }
});

it('keeps a verified organic Google landing through repeated capture, activation and receipt', async () => {
  vi.resetModules();
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://www.google.com/search');
  window.history.replaceState(null, '', '/puckbuddy?utm_source=google&utm_medium=organic');
  const analytics = await import('../src/app/lib/conversionAnalytics');
  expect(analytics.captureReferral()).toBe('google_search');
  expect(analytics.captureReferral()).toBe('google_search');
  const link = document.createElement('a');
  link.href = 'https://play.google.com/store/apps/details?id=com.buddyllc.puckbuddyandroid';
  analytics.tagStoreLink(link);
  expect(new URL(link.href).searchParams.get('referrer')).toContain('utm_source=google_search');
  analytics.trackConversion('store_badge_click', { store: 'android' });
  analytics.trackConversion('partner_lead_received');
  expect(vi.mocked(track).mock.calls.map(([name]) => name)).toEqual([
    'google_search_referral_visit', 'store_badge_click', 'google_search_store_badge_click',
    'partner_lead_received', 'google_search_partner_lead_received',
  ]);
  window.history.replaceState(null, '', '/puckbuddy?utm_source=google&utm_medium=cpc');
  expect(analytics.captureReferral()).toBeUndefined();
});

it('keeps Apple tokens distinct within 30 characters and preserves Play and web attribution', async () => {
  vi.resetModules();
  const { tagStoreLink } = await import('../src/app/lib/conversionAnalytics');
  vi.stubEnv('NEXT_PUBLIC_APPLE_PROVIDER_TOKEN', '123456');
  const apple = document.createElement('a');
  apple.href = 'https://apps.apple.com/us/app/puck-buddy/id6752230304';
  const play = document.createElement('a');
  play.href = 'https://play.google.com/store/apps/details?id=com.buddyllc.puckbuddyandroid';
  const tokens = new Set<string>();
  try {
    for (const source of ['instagram', 'facebook', 'tiktok', 'youtube', 'linkedin', 'chatgpt']) {
      for (const name of ['six_words_coach', 'holiday26_team_drill', 'holiday26_follow_through',
        'holiday26_weight_transfer', 'holiday26_ice_time', 'holiday26_new_stick', 'link_in_bio', 'bio', 'pb270101z']) {
        window.history.replaceState(null, '', '/?utm_source=' + source + '&utm_campaign=' + name);
        tagStoreLink(apple);
        tagStoreLink(play);
        const token = new URL(apple.href).searchParams.get('ct') ?? '';
        expect(token).toMatch(/^[a-z0-9_]{1,30}$/);
        expect(tokens.has(token)).toBe(false);
        tokens.add(token);
        const original = source + '_' + name;
        expect(token).toBe(original.length <= 30 ? original : original.replace('holiday26_', 'h26_'));
        expect(new URL(play.href).searchParams.get('referrer')).toBe(
          'utm_source=' + source + '&utm_campaign=' + name + '&utm_medium=buddy_web');
        expect(track).toHaveBeenCalledWith('campaign_visit', { campaign: source + '.' + name });
      }
    }
  } finally {
    vi.unstubAllEnvs();
  }
});

it('records only a visit and two store clicks for the legacy production handoff', async () => {
  vi.resetModules();
  const { tagStoreLink, trackConversion } = await import('../src/app/lib/conversionAnalytics');
  vi.stubEnv('NEXT_PUBLIC_APPLE_PROVIDER_TOKEN', '123456');
  try {
    window.history.replaceState(null, '', '/puckbuddy?utm_source=instagram&utm_campaign=holiday26_weight_transfer');
    const campaign = 'instagram.holiday26_weight_transfer';
    const apple = document.createElement('a');
    apple.href = 'https://apps.apple.com/us/app/puck-buddy/id6752230304';
    tagStoreLink(apple);
    expect(apple.search).toBe('?pt=123456&ct=instagram_h26_weight_transfer&mt=8');
    trackConversion('store_badge_click', { store: 'ios' });

    const play = document.createElement('a');
    play.href = 'https://play.google.com/store/apps/details?id=com.buddyllc.puckbuddyandroid&hl=en_US';
    tagStoreLink(play);
    expect(new URL(play.href).searchParams.get('referrer')).toBe(
      'utm_source=instagram&utm_campaign=holiday26_weight_transfer&utm_medium=buddy_web');
    trackConversion('store_badge_click', { store: 'android' });
    expect(vi.mocked(track).mock.calls.filter(([name]) => name.startsWith('campaign_'))).toEqual([
      ['campaign_visit', { campaign }],
      ['campaign_store_click', { campaign, store: 'app_store' }, undefined],
      ['campaign_store_click', { campaign, store: 'play_store' }, undefined],
    ]);
  } finally {
    vi.unstubAllEnvs();
  }
});
