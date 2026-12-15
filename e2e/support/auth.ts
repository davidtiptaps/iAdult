import { expect, type Page } from '@playwright/test';

export const PIN = '482916';
export const OWNER_NAME = 'Olivia Owner';

/**
 * Gets the page to a signed-in state. The first call does first-run setup (using the setup link the
 * server printed); later calls sign in with the PIN. WebKit has no virtual passkey, so this uses the
 * development-only "skip passkey" button; the real passkey path is covered in passkey.spec.ts.
 */
export async function signInAsOwner(page: Page): Promise<void> {
  const setupUrl = process.env.E2E_SETUP_URL;
  const status = await page.request.get('/api/setup/status');
  const { needsSetup } = (await status.json()) as { needsSetup: boolean };
  if (needsSetup) {
    if (!setupUrl) throw new Error('No setup link captured from the server output');
    await page.goto(setupUrl);
    await page.getByLabel('Household name').fill('The Smiths');
    await page.getByLabel('Your name').fill(OWNER_NAME);
    await page.getByLabel(/PIN/).fill(PIN);
    await page.getByRole('button', { name: /Skip the passkey/ }).click();
    await expect(page.getByTestId('recovery-code')).toBeVisible();
    await page.getByLabel('I have saved my recovery code').check();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
    return;
  }
  await page.goto('/');
  await page.getByRole('button', { name: new RegExp(OWNER_NAME.split(' ')[0]!) }).click();
  await page.getByLabel('PIN').fill(PIN);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
}
