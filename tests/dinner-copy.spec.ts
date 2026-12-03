import { test, expect } from '@playwright/test';

test.afterEach(async ({ page }) => {
  if (!page.isClosed()) await page.evaluate(() => (window as unknown as { __birthdayStudio?: { dispose(): void } }).__birthdayStudio?.dispose()).catch(() => {});
});

test('dinner copy stays consistent across the invitation, opening, chapters, photo and return', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    const texts: string[] = [];
    Object.assign(window, { __dinnerPhotoCopy: texts });
    const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (/امیرعلی|چاشنی|BIRTHDAY TABLE/.test(text)) texts.push(text);
      draw.call(this, text, x, y, maxWidth);
    };
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page).toHaveTitle('فقط برای امیرعلی — یک شام متفاوت');
  await expect(page.locator('#identity-dialog')).toContainText('قبل از سرو شام');
  await expect(page.locator('#identity-description')).toContainText('این میز فقط برای یک نفر رزرو شده.');
  await page.locator('#identity-yes').click();
  await expect(page.locator('#welcome-title')).toContainText('شام امشب،');
  await expect(page.locator('#welcome-title')).toContainText('چاشنیِ عشق');
  await expect(page.getByRole('button', { name: 'شامم رو سرو کن', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'سرو شام مخصوص امیرعلی', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('dinner-welcome-desktop.png'), fullPage: true });
  // Internal gift-* identifiers are intentionally retained; no old gift copy
  // should remain in the rendered interface, including accessible labels.
  expect(await page.locator('#app').textContent()).not.toMatch(/کادو|هدیه/);
  const labels = await page.locator('[aria-label]').evaluateAll(elements => elements.map(element => element.getAttribute('aria-label')).join(' '));
  expect(labels).not.toMatch(/کادو|هدیه/);
  await page.locator('#start-button').click();
  await expect(page.locator('#scene-loading')).toHaveClass(/is-loaded/);
  await expect(page.locator('#chapter-title')).toHaveText('اول، شام مخصوصت رو ببین.');
  await expect(page.locator('.live-label')).toContainText('یک شام، فقط برای تو');
  await page.locator('#skip-button').click();
  await expect(page.locator('#chapter-title')).toHaveText('حالا نوبت چاشنی‌هاست.');
  await page.locator('#skip-button').click();
  await expect(page.locator('#chapter-title')).toHaveText('تزئین آخر، به رنگ خودت.');
  await page.locator('#skip-button').click();
  await expect(page.locator('#chapter-title')).toHaveText('قبل از اولین لقمه، یک عکس.');
  await page.locator('#photo-button').click();
  await expect(page.locator('#photo-title')).toHaveText('شام امشب، با امضای خودت.');
  await expect(page.locator('#photo-preview')).toHaveAttribute('alt', 'عکس یادگاری شام مخصوص تولد امیرعلی');
  const photoCopy = await page.evaluate(() => (window as unknown as { __dinnerPhotoCopy: string[] }).__dinnerPhotoCopy);
  expect(photoCopy).toEqual(expect.arrayContaining(["AMIRALI'S BIRTHDAY TABLE", 'شام مخصوص، فقط برای امیرعلی.', 'چاشنی‌اش از تو، خاطره‌اش برای همیشه.']));
  await page.getByRole('button', { name: 'بستن عکس', exact: true }).click();
  await page.locator('#brand-link').click();
  await expect(page.locator('#gift-status')).toContainText('بزن تا شام مخصوصت سرو بشه.');
  await expect(page.locator('#start-button')).toHaveText(/شامم رو سرو کن/);
});

test('dinner landing text fits narrow mobile widths', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('#identity-yes').click();
  for (const width of [320, 360, 390, 650]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath('dinner-welcome-mobile.png'), fullPage: true });
});
