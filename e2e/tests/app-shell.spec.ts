import { expect, test } from '@playwright/test';
import { expectNoSeriousA11yViolations } from '../support/axe.js';
import { signInAsOwner } from '../support/auth.js';

test('first-run setup or sign-in, then the five tabs and a healthy server', async ({ page }) => {
  await signInAsOwner(page);
  await page.goto('/settings');
  await expect(page.getByText('Server: OK')).toBeVisible();

  const nav = page.getByRole('navigation', { name: 'Main' });
  for (const label of ['Today', 'Items', 'Add', 'Search', 'Settings']) {
    const tab = nav.getByRole('link', { name: label, exact: true });
    await expect(tab).toBeVisible();
    await tab.click();
    await expect(tab).toHaveAttribute('aria-current', 'page');
  }

  await expectNoSeriousA11yViolations(page);
});

test('the sign-in screen is reachable without an account and passes axe', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await ctx.close();
});
