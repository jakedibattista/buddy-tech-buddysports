// Verifies download and inquiry navigation in a local browser without sending external requests.
import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page }) => {
  // Exercise local pages without sending telemetry or opening external services.
  await page.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:3417') ? route.continue() : route.abort());
});
test('download chooser and partner inquiry are reachable', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Download Puck Buddy', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'How it works' })).toBeAttached();
  await expect(page.getByRole('heading', { name: 'Ready to train?' })).toHaveCount(0);
  const partnerLink = page.getByRole('link', { name: 'Team & partner inquiries' });
  await expect(partnerLink.locator('..')).toHaveCSS('opacity', '1');
  await partnerLink.click();
  await expect(page).toHaveURL(/\/partner#contact$/);
  await expect(page.locator('#contact form')).toBeVisible();
  await page.goto('/puckbuddy');
  await expect(page.getByRole('heading', { name: 'Ready to train?' })).toBeAttached();
  await expect(page.locator('a[href*="apps.apple.com"]').first()).toBeVisible();
  await expect(page.locator('a[href*="play.google.com"]').first()).toBeVisible();
  const booking = page.getByRole('link', { name: /Book a 15-minute coach demo/ });
  await expect(booking).toBeVisible();
  await expect(booking).toHaveAttribute('href', 'https://calendar.app.google/v3qDFvqQPWRLbKWB9');
  await expect(booking).toHaveAttribute('target', '_blank');
  await page.goto('/partner');
  await page.getByRole('button', { name: 'Request a promo code' }).first().click();
  await expect(page.locator('#contact form')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Partner Program', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send inquiry', exact: true })).toBeVisible();
  expect(await page.locator('form').evaluate(form => (form as HTMLFormElement).checkValidity())).toBe(false);
});
test('Android home links hydrate to Google Play without hydration errors', async ({ browser }) => {
  const context = await browser.newContext({ userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36', viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:3417') ? route.continue() : route.abort());
  const errors: string[] = [];
  page.on('console', message => { if (message.type() === 'error' && /hydrat/i.test(message.text())) errors.push(message.text()); });
  await page.goto('/');
  await expect(page.locator('a[aria-label*="Google Play"]').first()).toHaveAttribute('href', /play.google.com/);
  expect(errors).toEqual([]);
  await context.close();
});
test('reduced-motion product previews hydrate as a static poster', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:3417') ? route.continue() : route.abort());
  const errors: string[] = [];
  page.on('console', message => { if (message.type() === 'error' && /hydrat/i.test(message.text())) errors.push(message.text()); });
  await page.goto('/puckbuddy');
  await expect(page.getByRole('img', { name: 'Scorecard feature showcase' })).toBeVisible();
  await expect(page.locator('video')).toHaveCount(0);
  expect(errors).toEqual([]);
  await context.close();
});
test('the screenshot demo navigates from Journal to Scoreboard', async ({ page }) => {
  await page.goto('/demo');
  await page.getByRole('button', { name: 'Journal', exact: true }).click();
  await page.getByRole('button', { name: 'Navigate to Scoreboard', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Scoreboard', exact: true })).toBeVisible();
});

test('partner receipt confirms only after the server acknowledges storage', async ({ page }) => {
  await page.route('**/api/partner-inquiries', async route => {
    const payload = route.request().postDataJSON();
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ received: true, reference: payload.id }) });
  });
  await page.goto('/partner#contact');
  await page.getByLabel('Name', { exact: false }).fill('Browser Fixture');
  await page.getByLabel('Email', { exact: false }).fill('fixture@example.test');
  await page.getByLabel('Tell us more', { exact: false }).fill('Local browser receipt check');
  await page.getByRole('button', { name: 'Send inquiry', exact: true }).click();
  await expect(page.getByText('Your inquiry has been received.')).toBeVisible();
});

test('ChatGPT referrals distinguish plan clicks, both stores and confirmed inquiries', async ({ page }) => {
  await page.addInitScript(() => {
    const browserWindow = window as unknown as { referralTestEvents: { name: string; data?: unknown }[]; va: (type: string, event: { name: string; data?: unknown }) => void };
    browserWindow.referralTestEvents = [];
    // Keep the fixture on the site while allowing the React click handlers to run.
    document.addEventListener('click', event => {
      if (event.target instanceof Element && event.target.closest('#pricing a, a[href^="https://apps.apple.com/"], a[href^="https://play.google.com/"]')) {
        event.preventDefault();
      }
    });
    browserWindow.va = (type, event) => {
      if (type === 'event') browserWindow.referralTestEvents.push(event);
    };
  });
  await page.route('**/api/partner-inquiries', async route => {
    const payload = route.request().postDataJSON();
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ received: true, reference: payload.id }) });
  });
  const eventNames = () => page.evaluate(() => (window as unknown as { referralTestEvents: { name: string }[] }).referralTestEvents.map(event => event.name));
  await page.goto('/puckbuddy?utm_source=chatgpt.com&utm_campaign=pb261226a');
  await expect.poll(eventNames).toContain('campaign_visit');
  await expect.poll(eventNames).toContain('chatgpt_referral_visit');
  await page.locator('#pricing').getByRole('link', { name: /Annual subscription/ }).click();
  await expect.poll(eventNames).toContain('chatgpt_subscription_plan_click');
  expect(await eventNames()).not.toContain('store_badge_click');
  expect(await eventNames()).not.toContain('chatgpt_store_badge_click');

  const storeEvents = () => page.evaluate(() => {
    const events = (window as unknown as { referralTestEvents: { name: string; data?: { store: string } }[] }).referralTestEvents;
    return events.filter(event => event.name === 'chatgpt_store_badge_click').map(event => event.data?.store);
  });
  const badge = page.getByRole('link', { name: 'Get it on Google Play', exact: true }).first();
  await expect(badge).toHaveAttribute('href', /referrer=.*pb261226a/);
  await page.evaluate(() => document.addEventListener('auxclick', event => {
    event.preventDefault();
    const url = (event.target as Element).closest('a')!.href;
    document.body.dataset.middle = new URL(url).searchParams.get('referrer') ?? '';
  }, { once: true }));
  await badge.click({ button: 'middle' });
  await expect(page.locator('body')).toHaveAttribute('data-middle', /utm_campaign=pb261226a/);
  expect(await storeEvents()).toEqual([]);
  await page.getByRole('link', { name: 'Download on the App Store', exact: true }).first().click();
  await page.getByRole('link', { name: 'Get it on Google Play', exact: true }).first().click();
  await expect.poll(storeEvents).toEqual(['app_store', 'play_store']);
  expect((await eventNames()).filter(name => name === 'campaign_store_click')).toHaveLength(2);
  const play = page.getByRole('link', { name: 'Get it on Google Play', exact: true }).first();
  const url = new URL((await play.getAttribute('href'))!);
  expect(url.searchParams.get('referrer')).toBe('utm_source=chatgpt&utm_campaign=pb261226a&utm_medium=buddy_web');
  await page.getByRole('link', { name: 'Ask Buddy Tech about team access', exact: true }).click();
  await expect(page).toHaveURL(/\/partner#contact$/);
  // Wait for the new page's form to handle input before filling its controlled fields.
  const customDevelopment = page.getByRole('button', { name: 'Custom Development', exact: true });
  await expect(async () => {
    await customDevelopment.click();
    await expect(customDevelopment).toHaveAttribute('aria-pressed', 'true');
  }).toPass();
  await page.getByLabel('Name', { exact: false }).fill('Attribution Fixture');
  await page.getByLabel('Email', { exact: false }).fill('fixture@example.test');
  await page.getByLabel('Tell us more', { exact: false }).fill('Local attribution check');
  await page.getByRole('button', { name: 'Send inquiry', exact: true }).click();
  await expect(page.getByText('Your inquiry has been received.')).toBeVisible();
  await expect.poll(eventNames).toContain('chatgpt_partner_lead_received');
  await expect.poll(eventNames).toContain('campaign_partner_lead_received');
});

test('partner entrance animations stay inside the mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/partner');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#offerings').scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#contact').scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('homepage preview follows live reduced-motion changes without hydration errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && /hydrat/i.test(message.text())) errors.push(message.text()); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('img', { name: 'Puck Buddy scorecard showing AI shot analysis on a phone' })).toBeVisible();
  await expect(page.getByLabel('Puck Buddy app scorecard preview')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const preview = page.getByLabel('Puck Buddy app scorecard preview');
  await expect(preview).toBeVisible();
  const detached = await preview.elementHandle();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(preview).toHaveCount(0);
  expect(await detached!.evaluate(video => (video as HTMLVideoElement).paused)).toBe(true);
  expect(errors).toEqual([]);
});

test('partner inquiry selection exposes its state and honors reduced-motion scrolling', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = function (options) {
      (window as unknown as { inquiryScrolls: unknown[] }).inquiryScrolls ??= [];
      (window as unknown as { inquiryScrolls: unknown[] }).inquiryScrolls.push(options);
      original.call(this, options);
    };
  });
  await page.route('**/api/partner-inquiries', async route => {
    const body = route.request().postDataJSON(); expect(body.tier).toBe('custom');
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ received: true, reference: body.id }) });
  });
  await page.goto('/partner'); await page.getByRole('button', { name: 'Request a promo code' }).click();
  const group = page.getByRole('group', { name: /interested in/ });
  await expect(group.getByRole('button', { name: 'Partner Program' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate(() => (window as unknown as { inquiryScrolls?: unknown[] }).inquiryScrolls)).toContainEqual({ behavior: 'auto', block: 'start' });
  await group.getByRole('button', { name: 'Custom Development' }).click();
  await expect(group.getByRole('button', { name: 'Custom Development' })).toHaveAttribute('aria-pressed', 'true');
  await expect(group.getByRole('button', { name: 'Partner Program' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByLabel('Name', { exact: false }).fill('Browser Fixture');
  await page.getByLabel('Email', { exact: false }).fill('fixture@example.test');
  await page.getByLabel('Tell us more', { exact: false }).fill('Controlled tier override');
  await page.getByRole('button', { name: 'Send inquiry' }).click();
  await expect(page.getByText('Your inquiry has been received.')).toBeVisible();
});

test('the shared hook updates through its legacy-query boundary while framework queries keep native APIs', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      const media = matchMedia(query);
      // Framer Motion has a separate query and requires modern EventTarget methods.
      // This fixture isolates our hook's legacy boundary, not a full legacy browser.
      if (query === '(prefers-reduced-motion: reduce)') Object.defineProperties(media, { addEventListener: { value: undefined }, removeEventListener: { value: undefined } });
      return media;
    };
  });
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/');
  await expect(page.getByRole('img', { name: 'Puck Buddy scorecard showing AI shot analysis on a phone' })).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'no-preference' }); const video = page.getByLabel('Puck Buddy app scorecard preview'); await expect(video).toBeVisible(); const previous = await video.elementHandle();
  await page.emulateMedia({ reducedMotion: 'reduce' }); await expect(video).toHaveCount(0); expect(await previous!.evaluate(element => (element as HTMLVideoElement).paused)).toBe(true); expect(errors).toEqual([]);
});

test('a cold landing queues exactly one visit before any store activation', async ({ page }) => {
  // Leave window.va unset so the real Analytics effect must install its queue.
  await page.route('**/insights/script*.js*', route => route.abort());
  await page.goto('/puckbuddy?utm_source=youtube&utm_campaign=pb270101z');
  const badge = page.getByRole('link', { name: 'Get it on Google Play', exact: true }).first();
  await expect(badge).toHaveAttribute('href', /referrer=.*pb270101z/);
  await expect.poll(() => page.evaluate(() => {
    const queue = (window as unknown as { vaq?: [string, { name: string }][] }).vaq ?? [];
    return queue.filter(([type]) => type === 'event').map(([, event]) => event.name)
      .filter(name => ['social_referral_visit', 'campaign_visit', 'store_badge_click'].includes(name));
  })).toEqual(['social_referral_visit', 'campaign_visit']);
});
