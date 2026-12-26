// Copyright 2026 Esad Kopru, https://efkopru.github.io/geospatial-web-lab/. All rights reserved: see LICENSE.
import { test, expect } from '@playwright/test';

// Chromium never requests a module again after it failed once in a page, so a map that lost a file
// needs a new page load. These checks refuse one real map file and watch the app recover.
const url = 'http://127.0.0.1:5174/';
const message = 'Some map files did not load.';

async function refuseOnce(page, file) {
  const lost = { refused: 0 };
  await page.route(file, (route) => {
    if (lost.refused) return route.continue();
    lost.refused++;
    return route.fulfill({ status: 503, body: '' });
  });
  return lost;
}
async function signIn(page) {
  await page.goto(url);
  await page.getByLabel('Email', { exact: true }).fill('staff@example.test');
  await page.getByLabel('Password', { exact: true }).fill('Learning123!');
  await page.getByRole('button', { name: 'Open workspace' }).click();
  await expect(page.locator('.geo-map canvas').first()).toBeVisible({ timeout: 45000 });
}

for (const [name, file] of [['starts the map', /mapViewDeps/], ['draws the basemap', /\/TileLayerView2D/]]) {
  test(`an unused page reloads itself after losing the file that ${name}`, async ({ page }) => {
    await signIn(page);
    const lost = await refuseOnce(page, file);
    let loads = 0;
    page.on('domcontentloaded', () => { loads++; });
    await page.reload();
    await expect.poll(() => loads, { timeout: 30000 }).toBe(2);
    await expect(page.locator('.geo-map canvas').first()).toBeVisible({ timeout: 45000 });
    await expect(page.getByText(message)).toHaveCount(0);
    expect(lost.refused).toBe(1);
  });
}

test('a page in use keeps what was typed and reloads only on request', async ({ page }) => {
  await signIn(page);
  await refuseOnce(page, /mapViewDeps/);
  let loads = 0;
  page.on('domcontentloaded', () => { loads++; });
  await page.reload();
  await page.getByLabel('Scenario name').fill('Draft not saved yet');
  await expect(page.getByText(message)).toBeVisible({ timeout: 30000 });
  // Longer than the wait before an automatic reload.
  await page.waitForTimeout(3000);
  await expect(page.getByLabel('Scenario name')).toHaveValue('Draft not saved yet');
  expect(loads).toBe(1);
  await page.getByRole('button', { name: 'Reload page' }).click();
  await expect(page.locator('.geo-map canvas').first()).toBeVisible({ timeout: 45000 });
  await expect(page.getByText(message)).toHaveCount(0);
});
