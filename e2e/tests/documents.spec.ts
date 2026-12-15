import { expect, test } from '@playwright/test';
import { signInAsOwner } from '../support/auth.js';

// A 1x1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test('uploading a passport scan with an expiry shows it in Needs attention and stores it on the server', async ({ page }) => {
  await signInAsOwner(page);
  const name = `Passport ${Date.now()}`;
  const soon = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  await page.goto('/docs/new');
  await page.getByLabel('Choose files').setInputFiles({ name: 'passport.png', mimeType: 'image/png', buffer: PNG });
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Expiry date').fill(soon);
  await page.getByRole('button', { name: 'Save document' }).click();
  await expect(page.getByRole('heading', { name: 'Documents' })).toBeVisible();
  await expect(page.getByText(/Needs attention/)).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(`${name} expires in`) })).toBeVisible();

  // It reaches the server with a real file attached.
  await expect
    .poll(async () => {
      const list = (await (await page.request.get('/api/items')).json()) as Array<{ title: string; data: { fileIds?: string[] } }>;
      const doc = list.find((i) => i.title === name);
      const id = doc?.data.fileIds?.[0];
      if (!id || id.startsWith('tmp-')) return 0;
      const file = await page.request.get(`/api/files/${id}`);
      return file.status() === 200 ? (await file.body()).length : 0;
    })
    .toBeGreaterThan(0);
});
