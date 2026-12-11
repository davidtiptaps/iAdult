import { expect, test } from '@playwright/test';
import { expectNoSeriousA11yViolations } from '../support/axe.js';

test('user opens the app and sees the five tabs and a healthy server', async ({ page }) => {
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
