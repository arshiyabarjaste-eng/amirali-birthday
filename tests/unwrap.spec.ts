import { test, expect, type Page } from '@playwright/test';

// Freeze the actual timeline for repeatable inspection, not screenshots taken
// after an arbitrary delay while software WebGL competes for browser frames.
async function holdOpening(page: Page, time: number) {
  await page.evaluate(time => {
    for (const animation of document.getAnimations()) {
      const target = (animation.effect as KeyframeEffect | null)?.target;
      if (target instanceof Element && (target.closest('#gift-universe') || target.id === 'gift-transition')) { animation.pause(); animation.currentTime = time; }
    }
  }, time);
}
async function resumeOpening(page: Page) {
  await page.evaluate(() => { for (const animation of document.getAnimations()) if (animation.playState === 'paused') animation.play(); });
}

test.afterEach(async ({ page }) => {
  if (!page.isClosed()) await page.evaluate(() => (window as unknown as { __birthdayStudio?: { dispose(): void } }).__birthdayStudio?.dispose()).catch(() => {});
});

test('the gift itself unwraps ribbon, lid and paper before entering; repeated clicks cannot skip it', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const models: string[] = [], errors: string[] = [];
  page.on('request', request => { if (/\.(fbx|glb)(\?|$)/i.test(request.url())) models.push(request.url()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.locator('#identity-yes').click();
  expect(models).toHaveLength(0);
  const closedLid = await page.locator('.gift-lid').evaluate(element => getComputedStyle(element).transform);
  await page.locator('#gift-button').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#welcome-screen')).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('#start-button')).toBeDisabled();
  await expect(page.locator('#gift-button')).toBeDisabled();
  await expect(page.locator('#experience-screen')).toBeHidden();
  await page.locator('#start-button').dispatchEvent('click');
  await page.locator('#gift-button').dispatchEvent('click');
  await holdOpening(page, 650);
  await page.screenshot({ path: testInfo.outputPath('gift-01-ribbon.png'), fullPage: true });
  await holdOpening(page, 1900);
  expect(await page.locator('.gift-lid').evaluate(element => getComputedStyle(element).transform)).not.toBe(closedLid);
  expect(Number(await page.locator('.bow-one').evaluate(element => getComputedStyle(element).opacity))).toBeLessThan(0.1);
  expect(Number(await page.locator('#gift-transition').evaluate(element => getComputedStyle(element).opacity))).toBe(0);
  await expect(page.locator('#experience-screen')).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath('gift-02-opening.png'), fullPage: true });
  await resumeOpening(page);
  await expect(page.locator('#experience-screen')).toBeVisible();
  await expect(page.locator('#scene-loading')).toHaveClass(/is-loaded/);
  await expect(page.locator('#gift-transition')).toBeHidden();
  expect(models).toHaveLength(1);
  expect(errors).toEqual([]);
  await page.locator('#back-button').click();
  await expect(page.locator('#gift-button')).toBeEnabled();
  await expect(page.locator('#welcome-screen')).not.toHaveAttribute('aria-busy');
});

test('browser back cancels an opening without a delayed jump into the experience', async ({ page }) => {
  await page.goto('/');
  await page.locator('#identity-yes').click();
  await page.locator('#start-button').click();
  await expect(page.locator('#gift-universe')).toHaveClass(/is-opening/);
  await page.goBack();
  await expect(page.locator('#identity-dialog')).toBeVisible();
  await expect(page.locator('#gift-transition')).toBeHidden();
  await page.waitForTimeout(3800);
  await expect(page.locator('#experience-screen')).toBeHidden();
  await expect(page.locator('#identity-dialog')).toBeVisible();
  await page.locator('#identity-yes').click();
  await expect(page.locator('#gift-button')).toBeEnabled();
  await expect(page.locator('#gift-universe')).not.toHaveClass(/is-opening/);
});

test('reduced motion skips the large unwrapping movements', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('#identity-yes').click();
  expect(await page.locator('.gift-perspective').evaluate(element => getComputedStyle(element).animationName)).toBe('none');
  await page.locator('#gift-button').click();
  await expect(page.locator('#experience-screen')).toBeVisible({ timeout: 2500 });
  await expect(page.locator('#gift-transition')).toBeHidden();
});

test('a batched hidden/visible notification cannot freeze the preloaded scene', async ({ page }) => {
  await page.addInitScript(() => {
    const NativeObserver = window.IntersectionObserver;
    window.IntersectionObserver = class extends NativeObserver {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        super((entries, observer) => {
          const latest = entries[entries.length - 1];
          if (latest?.isIntersecting && latest.target.id === 'scene-mount') {
            // Reproduce the real race deterministically: both records are
            // delivered together, with the hidden record first.
            const stale = { isIntersecting: false, target: latest.target, time: latest.time - 1 } as IntersectionObserverEntry;
            callback([stale, latest], observer);
          } else callback(entries, observer);
        }, options);
      }
    };
  });
  await page.goto('/');
  await page.locator('#identity-yes').click();
  await page.locator('#start-button').click();
  await expect(page.locator('#scene-loading')).toHaveClass(/is-loaded/);
  await expect(page.locator('#experience-screen')).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const studio = (window as unknown as { __birthdayStudio: { getState(): { visible: boolean; cameraTransitioning: boolean; drawCalls: number } } }).__birthdayStudio;
    const current = studio.getState();
    return current.visible && !current.cameraTransitioning && current.drawCalls > 11;
  })).toBe(true);
});

test.describe('mobile gift', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  test('the wrapped and opened gift stay within the viewport', async ({ page }, testInfo) => {
    await page.goto('/');
    await page.locator('#identity-yes').tap();
    await page.locator('#gift-button').scrollIntoViewIfNeeded();
    await page.locator('#gift-button').tap();
    await holdOpening(page, 1900);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('gift-mobile-opening.png'), fullPage: true });
    await page.setViewportSize({ width: 320, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await resumeOpening(page);
    await expect(page.locator('#experience-screen')).toBeVisible();
    await expect(page.locator('#gift-transition')).toBeHidden();
  });
});
