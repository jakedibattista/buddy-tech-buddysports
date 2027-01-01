// Checks store destinations, hydration-safe links and download analytics behavior.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { track } from '@vercel/analytics';
import SmartAppLink from '../src/app/components/SmartAppLink';
import { resolveAppStoreDestination, appStoreLinkProps, appStoreAriaLabel, APP_STORE_URL, PLAY_STORE_URL } from '../src/app/hooks/useAppStoreUrl';
vi.mock('@vercel/analytics', () => ({ track: vi.fn() }));
afterEach(cleanup);
describe('download destination contract', () => {
  it.each([
    ['Android 14', 0, 'android', PLAY_STORE_URL], ['iPhone', 0, 'ios', APP_STORE_URL], ['iPad', 1, 'ios', APP_STORE_URL],
    ['Macintosh; Intel Mac OS X', 5, 'ios', APP_STORE_URL], ['Macintosh', 0, 'ios', APP_STORE_URL],
    ['Windows NT', 0, 'chooser', '/puckbuddy'], ['Linux x86_64', 0, 'chooser', '/puckbuddy'], ['', 0, 'chooser', '/puckbuddy'],
  ])('routes %s safely', (ua, touch, platform, href) => {
    const destination = resolveAppStoreDestination(ua, touch);
    expect(destination).toEqual({ platform, href, external: platform !== 'chooser' });
    expect(appStoreLinkProps(destination)).toEqual(platform === 'chooser' ? {} : { target: '_blank', rel: 'noopener noreferrer' });
    expect(appStoreAriaLabel(destination, 'hero')).toContain('(hero)');
  });
  it('server renders a stable chooser before browser detection', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Android');
    expect(renderToString(<SmartAppLink>Download</SmartAppLink>)).toContain('href="/puckbuddy"');
  });
  it('counts the on-site download chooser as navigation', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Windows NT');
    vi.mocked(track).mockClear();
    render(<SmartAppLink context="hero" onClick={event => event.preventDefault()}>Download</SmartAppLink>);
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('/puckbuddy');
    fireEvent.click(link);
    expect(track).toHaveBeenCalledExactlyOnceWith('navigation_cta_click', { target: 'same_tab', location: 'hero' });
  });
  it('updates the rendered link for Android and records the clicked store', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Android');
    const click = vi.fn((event: React.MouseEvent) => event.preventDefault());
    render(<SmartAppLink context="hero" onClick={click}>Download</SmartAppLink>);
    await waitFor(() => expect(screen.getByRole('link').getAttribute('href')).toBe(PLAY_STORE_URL));
    fireEvent.click(screen.getByRole('link'));
    expect(click).toHaveBeenCalledOnce();
    expect(track).toHaveBeenCalledWith('store_badge_click', { store: 'android', location: 'hero' });
  });
});
it('keeps the consumer click handler working when conversion telemetry fails', () => {
  vi.mocked(track).mockImplementationOnce(() => { throw new Error('Telemetry unavailable'); });
  const click = vi.fn((event: React.MouseEvent) => event.preventDefault());
  render(<SmartAppLink onClick={click}>Download</SmartAppLink>);
  fireEvent.click(screen.getByRole('link'));
  expect(click).toHaveBeenCalledOnce();
});

it('tags the activated Android link and pairs its click with its campaign', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Android');
  window.history.replaceState(null, '', '/puckbuddy?utm_source=youtube&utm_campaign=pb261226a');
  render(<SmartAppLink onClick={event => event.preventDefault()}>Campaign</SmartAppLink>);
  const link = screen.getByRole('link', { name: /Google Play/i }) as HTMLAnchorElement;
  fireEvent.click(link);
  expect(new URL(link.href).searchParams.get('referrer')).toBe('utm_source=youtube&utm_campaign=pb261226a&utm_medium=buddy_web');
  expect(track).toHaveBeenCalledWith('campaign_visit', { campaign: 'youtube.pb261226a' });
  expect(track).toHaveBeenCalledWith('campaign_store_click', { campaign: 'youtube.pb261226a', store: 'play_store' }, undefined);
  window.history.replaceState(null, '', '/');
  window.sessionStorage.clear();
});
