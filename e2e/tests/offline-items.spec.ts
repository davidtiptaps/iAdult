import { expect, test } from '@playwright/test';
import { signInAsOwner } from '../support/auth.js';

const TITLE = `Replace water filter ${Date.now()}`;

test('an item added offline shows at once and reaches the server when back online', async ({ page, context }) => {
  await signInAsOwner(page);
  await page.goto('/add');
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Reminder' }).click();
  await page.getByLabel('What is it?').fill(TITLE);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Items' })).toBeVisible();
  await expect(page.getByText(TITLE)).toBeVisible();

  await context.setOffline(false);
  await page.evaluate("window.dispatchEvent(new Event('online'))");
  await expect
    .poll(async () => {
      const res = await page.request.get('/api/items');
      const list = (await res.json()) as Array<{ title: string }>;
      return list.some((i) => i.title === TITLE);
    })
    .toBe(true);
});
