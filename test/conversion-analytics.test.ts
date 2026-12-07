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
