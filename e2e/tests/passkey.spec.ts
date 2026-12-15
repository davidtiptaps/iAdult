import { expect, test } from '@playwright/test';
import { signInAsOwner } from '../support/auth.js';

// A virtual authenticator exists only in Chromium, so this runs there and checks the real WebAuthn path.
test('an invited person registers a real passkey and signs back in with it', async ({ page, browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'virtual authenticator is Chromium-only');
  await signInAsOwner(page);
  const res = await page.request.post('/api/invites', { data: { name: 'Sam', role: 'adult' } });
  expect(res.status()).toBe(201);
  const { url } = (await res.json()) as { url: string };
  // WebAuthn refuses IP addresses, so the invited person opens the app as http://localhost.
  const joinPath = `http://localhost:${new URL(page.url()).port}${new URL(url).pathname}`;

  const ctx = await browser.newContext();
  const sam = await ctx.newPage();
  const cdp = await ctx.newCDPSession(sam);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  await sam.goto(joinPath);
  await expect(sam.getByRole('heading', { name: /Join/ })).toBeVisible();
  await sam.getByRole('button', { name: /I am connected/ }).click();
  await sam.getByRole('button', { name: 'Create passkey and join' }).click();
  await expect(sam.getByTestId('recovery-code')).toBeVisible();
  await sam.getByLabel('I have saved my recovery code').check();
  await sam.getByRole('button', { name: 'Continue' }).click();
  await sam.getByRole('button', { name: 'Start using iAdult' }).click();
  await expect(sam.getByRole('heading', { name: 'Today' })).toBeVisible();

  // The invite link now fails with a friendly message.
  const again = await ctx.newPage();
  await again.goto(joinPath);
  await expect(again.getByText(/already been used/)).toBeVisible();

  // Sign out, then sign in with the passkey alone.
  await sam.goto(new URL('/settings', joinPath).href);
  await sam.getByRole('button', { name: 'Sign out of this device' }).click();
  await expect(sam.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await sam.getByRole('button', { name: 'Sign in with passkey' }).click();
  // Back on the page they signed out from, as Sam (an Adult, so no Add person button).
  await expect(sam.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(sam.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Sam');
  await expect(sam.getByRole('button', { name: 'Add person' })).toHaveCount(0);
  await ctx.close();
});
