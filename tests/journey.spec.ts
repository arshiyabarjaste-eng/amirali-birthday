import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { BoxGeometry } from 'three';
import { smoothGeometry } from '../src/subdivide';

type Diagnostics = { loaded: boolean; mode: string; chapter: number; nailColor: string | null; decorations: Record<string, number>; camera: number[]; cameraTransitioning: boolean; originalTriangles: number; smoothedTriangles: number; completed: number[] };
const state = (page: Page) => page.evaluate(() => (window as unknown as { __birthdayStudio: { getState(): Diagnostics } }).__birthdayStudio.getState());
test.afterEach(async ({ page }, testInfo) => {
  if (!page.isClosed() && testInfo.status !== testInfo.expectedStatus) {
    const diagnostics = await state(page).catch(() => null);
    await testInfo.attach('scene-diagnostics', { body: JSON.stringify(diagnostics, null, 2), contentType: 'application/json' });
  }
  if (!page.isClosed()) await page.evaluate(() => (window as unknown as { __birthdayStudio?: { dispose(): void } }).__birthdayStudio?.dispose()).catch(() => {});
});
async function enter(page: Page) {
  await page.goto('/');
  await page.locator('#identity-yes').click();
  await page.locator('#start-button').click();
  await expect(page.locator('#scene-loading')).toHaveClass(/is-loaded/);
  await expect.poll(async () => (await state(page)).cameraTransitioning, { timeout: 20000 }).toBe(false);
  await page.evaluate(() => document.fonts.ready);
}
async function paint(page: Page, tool?: string, touch = false) {
  if (tool) await page.locator(`[data-tool="${tool}"]`).click();
  await page.locator('#scene-mount').scrollIntoViewIfNeeded();
  const point = await page.evaluate(() => (window as unknown as { __birthdayStudio: { getPaintPoint(): { x: number; y: number } | null } }).__birthdayStudio.getPaintPoint());
  expect(point).not.toBeNull();
  if (touch) await page.touchscreen.tap(point!.x, point!.y);
  else { await page.mouse.move(point!.x, point!.y); await page.mouse.down(); await page.waitForTimeout(130); await page.mouse.move(point!.x + 8, point!.y + 6, { steps: 3 }); await page.mouse.up(); }
}

test('invitation: no skips the experience, shows a joke paywall, and can return', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const modelRequests: string[] = [];
  page.on('request', request => { if (/\.(fbx|glb)(\?|$)/i.test(request.url())) modelRequests.push(request.url()); });
  await page.goto('/');
  await expect(page.locator('#identity-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#identity-dialog')).toBeVisible();
  await expect(page.locator('#experience-screen')).not.toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('01-invitation.png'), fullPage: true });
  await page.locator('#identity-no').click();
  await expect(page.locator('#paywall-screen')).toBeVisible();
  await expect(page.locator('.plan-price')).toContainText('۹٬۹۹۹٬۹۹۹٬۹۹۹');
  await expect(page.locator('.payment-disclaimer')).toContainText('پرداخت واقعی');
  expect(await page.locator('#paywall-screen input, #paywall-screen form').count()).toBe(0);
  await page.screenshot({ path: testInfo.outputPath('02-joke-paywall.png'), fullPage: true });
  await page.locator('#fake-subscribe').click();
  await expect(page.locator('#identity-dialog')).toBeVisible();
  await page.locator('#identity-yes').click();
  await expect(page.locator('#welcome-screen')).toBeVisible();
  await expect(page.locator('#experience-screen')).not.toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('03-welcome.png'), fullPage: true });
  expect(modelRequests).toEqual([]);
  await page.goBack();
  await expect(page.locator('#identity-dialog')).toBeVisible();
});

test('desktop: chapters reveal in order, actions unlock continuation, decorations survive navigation, export works', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 1050 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await enter(page);
  const original = await state(page);
  expect(original.originalTriangles).toBe(8698);
  expect(original.smoothedTriangles).toBe(8698);
  await expect(page.locator('#decorate-panel')).not.toBeVisible();
  await expect(page.locator('#polish-panel')).not.toBeVisible();
  await expect(page.locator('#photo-button')).not.toBeVisible();
  await expect(page.locator('#next-button')).toBeDisabled();
  const box = (await page.locator('#scene-mount').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 85, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('#next-button')).toBeEnabled();
  expect((await state(page)).camera).not.toEqual(original.camera);
  await page.locator('#camera-reset').click();
  const reset = (await state(page)).camera;
  for (let i = 0; i < 3; i++) expect(reset[i]).toBeCloseTo(original.camera[i], 3);
  await page.screenshot({ path: testInfo.outputPath('04-desktop-reveal.png'), fullPage: true });
  await page.locator('#next-button').click();
  expect((await state(page)).chapter).toBe(1);
  await expect(page.locator('#decorate-panel')).toBeVisible();
  await expect(page.locator('#next-button')).toBeDisabled();
  for (const tool of ['chocolate', 'cream', 'caramel', 'sprinkles']) {
    await paint(page, tool);
    expect((await state(page)).decorations[tool]).toBeGreaterThan(0);
  }
  await page.screenshot({ path: testInfo.outputPath('05-desktop-decorate.png'), fullPage: true });
  await page.locator('#next-button').click();
  await expect(page.locator('#polish-panel')).toBeVisible();
  await expect(page.locator('#decorate-panel')).not.toBeVisible();
  await expect(page.locator('#next-button')).toBeDisabled();
  await paint(page);
  expect((await state(page)).nailColor).toBe('#a12d43');
  await page.getByRole('button', { name: 'لاک یاسی', exact: true }).click();
  await paint(page);
  expect((await state(page)).nailColor).toBe('#ad95c8');
  await page.locator('#undo-button').click();
  expect((await state(page)).nailColor).toBe('#a12d43');
  await page.screenshot({ path: testInfo.outputPath('06-desktop-polish.png'), fullPage: true });
  await page.locator('#next-button').click();
  await expect(page.locator('#photo-panel')).toBeVisible();
  await expect(page.locator('#photo-button')).toBeVisible();
  await page.locator('#next-button').click();
  await expect(page.locator('#photo-dialog')).toBeVisible();
  await page.locator('#photo-preview').evaluate((image: HTMLImageElement) => image.decode());
  const downloadEvent = page.waitForEvent('download');
  await page.locator('#download-button').click();
  const download = await downloadEvent;
  await download.saveAs(testInfo.outputPath('birthday-photo.png'));
  const photo = await readFile(testInfo.outputPath('birthday-photo.png'));
  expect(photo.readUInt32BE(16)).toBe(1200);
  expect(photo.readUInt32BE(20)).toBe(1440);
  await page.getByRole('button', { name: 'بستن عکس', exact: true }).click();
  await page.locator('[data-chapter="1"]').click();
  expect((await state(page)).decorations.chocolate).toBeGreaterThan(0);
  await page.locator('#clear-button').click();
  await page.locator('#confirm-clear').click();
  const cleared = await state(page);
  expect(Object.values(cleared.decorations).every(count => count === 0)).toBe(true);
  expect(cleared.nailColor).toBeNull();
  await expect(page.locator('#undo-button')).toBeDisabled();
  await expect(page.locator('[data-chapter="3"]')).toBeEnabled();
  expect(errors).toEqual([]);
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  test('touch journey, chapter skipping, all screens fit, and keyboard dialogs work', async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/');
    await page.screenshot({ path: testInfo.outputPath('mobile-gate.png'), fullPage: true });
    await page.locator('#identity-no').tap();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('mobile-paywall.png'), fullPage: true });
    await page.locator('#paywall-back').tap();
    await page.locator('#identity-yes').tap();
    await page.screenshot({ path: testInfo.outputPath('mobile-welcome.png'), fullPage: true });
    await page.locator('#start-button').tap();
    await expect(page.locator('#scene-loading')).toHaveClass(/is-loaded/);
    await expect(page.locator('#skip-button')).toBeEnabled();
    await page.screenshot({ path: testInfo.outputPath('mobile-reveal.png'), fullPage: true });
    await page.locator('#skip-button').tap();
    await paint(page, 'chocolate', true);
    expect((await state(page)).decorations.chocolate).toBeGreaterThan(0);
    await page.screenshot({ path: testInfo.outputPath('mobile-decorate.png'), fullPage: true });
    await page.locator('#next-button').tap();
    await paint(page, undefined, true);
    expect((await state(page)).nailColor).toBe('#a12d43');
    await page.locator('#next-button').tap();
    await page.locator('#photo-button').tap();
    await expect(page.locator('#photo-dialog')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('mobile-photo.png'), fullPage: true });
    await page.getByRole('button', { name: 'بستن عکس', exact: true }).tap();
    await page.locator('#help-open').tap();
    await expect(page.locator('#help-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#help-open')).toBeFocused();
    expect(errors).toEqual([]);
  });
});

test('responsive layouts and invitation focus trap at narrow and wide sizes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const width of [320, 360, 430, 650, 768, 1024, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.locator('#identity-no').focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('#identity-yes')).toBeFocused();
  await page.locator('#identity-no').click();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.locator('#paywall-back').click();
  await page.locator('#identity-yes').click();
  await page.locator('#start-button').click();
  await expect(page.locator('#scene-loading')).toHaveClass(/is-loaded/);
  for (const width of [320, 360, 430, 650, 768, 1024, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('camera chapter transitions finish and the reveal can return to the welcome', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await enter(page);
  await page.locator('#skip-button').click();
  await expect.poll(async () => (await state(page)).cameraTransitioning).toBe(false);
  expect((await state(page)).chapter).toBe(1);
  await page.locator('#back-button').click();
  await page.locator('#back-button').click();
  await expect(page.locator('#welcome-screen')).toBeVisible();
});

test('subdivision increases smoothness without losing UVs or making invalid coordinates', () => {
  const source = new BoxGeometry(1, 1, 1);
  const result = smoothGeometry(source, 2);
  expect(result.attributes.position.count / 3).toBe(12 * 16);
  expect(result.attributes.uv.count).toBe(result.attributes.position.count);
  expect([...result.attributes.position.array].every(Number.isFinite)).toBe(true);
  expect([...result.attributes.normal.array].every(Number.isFinite)).toBe(true);
  expect([...result.attributes.uv.array].every(value => value >= 0 && value <= 1)).toBe(true);
  source.dispose(); result.dispose();
});
