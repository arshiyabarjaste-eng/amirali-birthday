import { test, expect, type Page } from '@playwright/test';

type Diagnostics = { cameraTransitioning: boolean; undoSteps: number; decorations: Record<string, number>; fluid: { airborne: number; streamVertices: number; surfaceNodes: number; strokes: number; moving: boolean; layeredNodes: number } };
type DebugStudio = { getState(): Diagnostics; getPaintPoint(): { x: number; y: number } | null; dispose(): void };
const state = (page: Page) => page.evaluate(() => (window as unknown as { __birthdayStudio: DebugStudio }).__birthdayStudio.getState());

test.afterEach(async ({ page }) => {
  if (!page.isClosed()) await page.evaluate(() => (window as unknown as { __birthdayStudio?: DebugStudio }).__birthdayStudio?.dispose()).catch(() => {});
});

test('real render loop: continuous flow, falling tail, cream, undo and clear without ghost material', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await page.locator('#identity-yes').click();
  await page.locator('#start-button').click();
  await expect(page.locator('#scene-loading')).toHaveClass(/is-loaded/);
  await page.locator('#skip-button').click();
  await expect.poll(async () => (await state(page)).cameraTransitioning).toBe(false);
  await page.locator('#scene-mount').scrollIntoViewIfNeeded();
  const point = await page.evaluate(() => (window as unknown as { __birthdayStudio: DebugStudio }).__birthdayStudio.getPaintPoint());
  expect(point).not.toBeNull();
  await page.mouse.move(point!.x, point!.y);
  await page.mouse.down();
  await expect.poll(async () => (await state(page)).fluid.streamVertices).toBeGreaterThan(0);
  await page.mouse.move(point!.x + 10, point!.y - 26, { steps: 12 });
  await expect.poll(async () => (await state(page)).fluid.surfaceNodes).toBeGreaterThan(0);
  await page.locator('#stage').screenshot({ path: testInfo.outputPath('flow-01-chocolate-pouring.png') });
  await page.mouse.up();
  await expect.poll(async () => (await state(page)).fluid.airborne).toBe(0);
  expect((await state(page)).undoSteps).toBe(1);
  const chocolateStrokes = (await state(page)).fluid.strokes;

  await page.locator('[data-tool="cream"]').click();
  await page.mouse.move(point!.x - 7, point!.y);
  await page.mouse.down();
  await expect.poll(async () => (await state(page)).fluid.airborne).toBeGreaterThan(0);
  await page.mouse.move(point!.x - 12, point!.y + 30, { steps: 12 });
  await expect.poll(async () => (await state(page)).decorations.cream).toBeGreaterThan(0);
  await page.mouse.up();
  await expect.poll(async () => (await state(page)).fluid.airborne).toBe(0);
  await page.locator('#stage').screenshot({ path: testInfo.outputPath('flow-02-cream-and-chocolate.png') });
  await page.locator('#undo-button').click();
  expect((await state(page)).fluid.strokes).toBe(chocolateStrokes);
  expect((await state(page)).decorations.cream).toBe(0);
  expect((await state(page)).decorations.chocolate).toBeGreaterThan(0);

  await page.locator('#clear-button').click();
  await page.locator('#confirm-clear').click();
  await page.waitForTimeout(700);
  const cleared = await state(page);
  expect(cleared.fluid.airborne).toBe(0);
  expect(cleared.fluid.surfaceNodes).toBe(0);
  expect(cleared.fluid.strokes).toBe(0);
  expect(Object.values(cleared.decorations).every(count => count === 0)).toBe(true);
  expect(errors).toEqual([]);
});

test('on the imported model, chocolate rests on cream and undo reveals the preserved cream layer', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 1050 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await page.locator('#identity-yes').click();
  await page.locator('#start-button').click();
  await expect(page.locator('#scene-loading')).toHaveClass(/is-loaded/);
  await page.locator('#skip-button').click();
  await page.locator('#scene-mount').scrollIntoViewIfNeeded();
  const point = await page.evaluate(() => (window as unknown as { __birthdayStudio: DebugStudio }).__birthdayStudio.getPaintPoint());
  expect(point).not.toBeNull();
  await page.locator('[data-tool="cream"]').click();
  await page.mouse.move(point!.x, point!.y);
  await page.mouse.down();
  await page.waitForTimeout(400);
  await page.mouse.up();
  await expect.poll(async () => (await state(page)).decorations.cream).toBeGreaterThan(0);
  const creamCount = (await state(page)).decorations.cream;
  await page.locator('[data-tool="chocolate"]').click();
  await page.mouse.click(point!.x, point!.y, { delay: 130 });
  await expect.poll(async () => (await state(page)).fluid.layeredNodes).toBeGreaterThan(0);
  await page.locator('#stage').screenshot({ path: testInfo.outputPath('flow-03-layered-cream.png') });
  await page.locator('[data-tool="sprinkles"]').click();
  await page.mouse.click(point!.x, point!.y);
  await expect.poll(async () => (await state(page)).decorations.sprinkles).toBeGreaterThan(0);
  await page.locator('#stage').screenshot({ path: testInfo.outputPath('flow-04-layered-sprinkles.png') });
  await page.locator('#undo-button').click();
  await page.locator('#undo-button').click();
  const undone = await state(page);
  expect(undone.decorations.chocolate).toBe(0);
  expect(undone.decorations.sprinkles).toBe(0);
  expect(undone.decorations.cream).toBe(creamCount);
  expect(undone.fluid.layeredNodes).toBe(0);
  expect(errors).toEqual([]);
});
