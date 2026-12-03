import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { FOOT_ASSET, NAIL_REGIONS } from '../src/foot-asset';
import { buildNailMask } from '../src/foot-material';

type MaterialState = { width: number; height: number; nailRegions: number[]; nailMaskPixels: number; flipY: boolean; normalMap: boolean; roughnessMap: boolean; changedNailPixels: number; changedSkinPixels: number };
type ModelState = { loaded: boolean; model: string; modelURL: string; originalTriangles: number; smoothedTriangles: number; materials: MaterialState[]; modelBounds: { min: number[]; max: number[] } };
type Studio = { getState(): ModelState; getPaintPoint(): { x: number; y: number } | null; dispose(): void };
const state = (page: Page) => page.evaluate(() => (window as unknown as { __birthdayStudio: Studio }).__birthdayStudio.getState());
test.afterEach(async ({ page }) => {
  if (!page.isClosed()) await page.evaluate(() => (window as unknown as { __birthdayStudio?: Studio }).__birthdayStudio?.dispose()).catch(() => {});
});

test('active GLB is the exact supplied PBR asset with 8698 triangles and three embedded 2K maps', async () => {
  const bytes = await readFile('public/assets/foot-v2/base_basic_pbr.glb');
  expect(bytes.length).toBe(FOOT_ASSET.bytes);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe('9be24c601c6beb248d4ba59de09222fd3811bc52454fc984dd8eac5cef94ea8d');
  expect(bytes.readUInt32LE(0)).toBe(0x46546c67);
  const jsonLength = bytes.readUInt32LE(12);
  const document = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8').trim());
  const primitive = document.meshes[0].primitives[0];
  expect(document.accessors[primitive.indices].count / 3).toBe(FOOT_ASSET.triangles);
  expect(primitive.attributes.TEXCOORD_0).toBeDefined();
  expect(primitive.attributes.NORMAL).toBeDefined();
  expect(document.images).toHaveLength(3);
  for (const image of document.images) {
    expect(image.uri).toBeUndefined();
    const view = document.bufferViews[image.bufferView];
    const offset = 20 + jsonLength + 8 + (view.byteOffset ?? 0);
    expect(bytes.readUInt32BE(offset + 16)).toBe(2048);
    expect(bytes.readUInt32BE(offset + 20)).toBe(2048);
  }
  // The replaced asset is retained as a backup, not silently overwritten.
  expect((await readFile('public/assets/WomensFoot.fbx')).length).toBe(58204);
});

test('nail masking includes enclosed highlights but ignores red skin marks and toe creases', () => {
  const size = 1024, pixels = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < pixels.length; i += 4) { pixels[i] = 210; pixels[i + 1] = 160; pixels[i + 2] = 140; pixels[i + 3] = 255; }
  const red = (x: number, y: number) => { const i = (y * size + x) * 4; pixels[i] = 120; pixels[i + 1] = 3; pixels[i + 2] = 8; };
  const centers: [number, number][] = [];
  for (const region of NAIL_REGIONS) {
    const x = Math.floor((region.x + region.width / 2) * size), y = Math.floor((region.y + region.height / 2) * size);
    centers.push([x, y]);
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (Math.abs(dx) > 1 || Math.abs(dy) > 1) red(x + dx, y + dy);
  }
  red(700, 400); red(450, 450); red(50, 520);
  const mask = buildNailMask(pixels, size, size);
  expect(mask.counts).toEqual([81, 81, 81, 81, 81]);
  for (const [x, y] of centers) expect(mask.alpha[y * size + x]).toBe(255);
  for (const [x, y] of [[700, 400], [450, 450], [50, 520]]) expect(mask.alpha[y * size + x]).toBe(0);
});

test('new PBR model retains its skin, repaints only five nail islands, and undo/clear restore the source texture', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 1050 });
  const requests: string[] = [], errors: string[] = [];
  page.on('request', request => { if (/\.(fbx|glb|png|jpe?g)(\?|$)/i.test(request.url())) requests.push(request.url()); });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await page.locator('#identity-yes').click();
  expect(requests).toEqual([]);
  await page.locator('#start-button').click();
  await expect(page.locator('#scene-loading')).toHaveClass(/is-loaded/);
  const initial = await state(page);
  expect(initial.model).toBe('foot-v2-pbr');
  expect(initial.originalTriangles).toBe(8698);
  expect(initial.smoothedTriangles).toBe(8698);
  expect(initial.materials).toHaveLength(1);
  expect(initial.materials[0]).toMatchObject({ width: 2048, height: 2048, flipY: false, normalMap: true, roughnessMap: true, changedNailPixels: 0, changedSkinPixels: 0 });
  expect(initial.materials[0].nailRegions).toHaveLength(5);
  expect(initial.materials[0].nailRegions.every(count => count > 100)).toBe(true);
  expect(initial.modelBounds.min[1]).toBeCloseTo(0.21, 4);
  expect(initial.modelBounds.max[1]).toBeLessThan(4);
  expect(requests.filter(url => url.endsWith('.glb'))).toHaveLength(1);
  expect(requests.some(url => /WomensFoot|T_CLR|T_NRM|sub_scin|shaded/.test(url))).toBe(false);
  await page.locator('#stage').screenshot({ path: testInfo.outputPath('foot-v2-pbr-original.png') });
  await page.locator('#skip-button').click();
  await page.locator('#skip-button').click();
  await page.getByRole('button', { name: 'لاک یاسی', exact: true }).click();
  await page.locator('#scene-mount').scrollIntoViewIfNeeded();
  const point = await page.evaluate(() => (window as unknown as { __birthdayStudio: Studio }).__birthdayStudio.getPaintPoint());
  expect(point).not.toBeNull();
  await page.mouse.click(point!.x, point!.y);
  let painted = await state(page);
  expect(painted.materials[0].changedNailPixels).toBeGreaterThan(500);
  expect(painted.materials[0].changedSkinPixels).toBe(0);
  await page.locator('#stage').screenshot({ path: testInfo.outputPath('foot-v2-pbr-polish.png') });
  await page.locator('#undo-button').click();
  expect((await state(page)).materials[0].changedNailPixels).toBe(0);
  await page.mouse.click(point!.x, point!.y);
  await page.locator('#clear-button').click();
  await page.locator('#confirm-clear').click();
  painted = await state(page);
  expect(painted.materials[0].changedNailPixels).toBe(0);
  expect(painted.materials[0].changedSkinPixels).toBe(0);
  expect(errors).toEqual([]);
});
