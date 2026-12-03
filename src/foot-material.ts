import * as THREE from 'three';
import { NAIL_REGIONS } from './foot-asset';

function canvas(width: number, height: number) {
  const result = document.createElement('canvas');
  result.width = width; result.height = height;
  return result;
}

export type NailMask = { alpha: Uint8Array; counts: number[] };

/** Keep the largest red component per verified nail island and fill highlights. */
export function buildNailMask(data: Uint8ClampedArray, width: number, height: number): NailMask {
  const alpha = new Uint8Array(width * height), counts: number[] = [];
  for (const region of NAIL_REGIONS) {
    const x0 = Math.floor(region.x * width), y0 = Math.floor(region.y * height);
    const w = Math.ceil(region.width * width), h = Math.ceil(region.height * height);
    const red = new Uint8Array(w * h), seen = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = ((y0 + y) * width + x0 + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r > 24 && g < 110 && r > g * 1.8 && r > b * 1.45) red[y * w + x] = 1;
    }
    const visit = (seed: number, allowed: Uint8Array, visited: Uint8Array) => {
      const pixels = [seed]; visited[seed] = 1;
      for (let cursor = 0; cursor < pixels.length; cursor++) {
        const i = pixels[cursor], x = i % w, y = Math.floor(i / w);
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
          if (j >= 0 && allowed[j] && !visited[j]) { visited[j] = 1; pixels.push(j); }
        }
      }
      return pixels;
    };
    let largest: number[] = [];
    for (let i = 0; i < red.length; i++) if (red[i] && !seen[i]) {
      const component = visit(i, red, seen);
      if (component.length > largest.length) largest = component;
    }
    const outside = new Uint8Array(w * h), open = new Uint8Array(w * h).fill(1);
    for (const i of largest) open[i] = 0;
    for (let i = 0; i < open.length; i++) {
      const x = i % w, y = Math.floor(i / w);
      if ((x === 0 || x === w - 1 || y === 0 || y === h - 1) && open[i] && !outside[i]) visit(i, open, outside);
    }
    let count = 0;
    if (largest.length) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!outside[y * w + x]) { alpha[(y0 + y) * width + x0 + x] = 255; count++; }
    counts.push(count);
  }
  return { alpha, counts };
}

/** Preserve this GLB's own skin and PBR maps; only the nail pixels are editable. */
export class FootMaterial {
  readonly material: THREE.MeshPhysicalMaterial;
  readonly width: number;
  readonly height: number;
  readonly nailMask: NailMask;
  private readonly base: ImageData;
  private readonly paint: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly pixels: number[] = [];
  private readonly colorTexture: THREE.Texture;
  private appliedColor: string | null = null;
  private changes: { changedNailPixels: number; changedSkinPixels: number } | null = null;

  constructor(source: THREE.MeshStandardMaterial, anisotropy: number) {
    if (!source.map?.image) throw new Error('The new foot asset has no embedded diffuse map.');
    const image = source.map.image as HTMLImageElement | ImageBitmap;
    this.width = image.width; this.height = image.height;
    this.paint = canvas(this.width, this.height);
    this.context = this.paint.getContext('2d', { willReadFrequently: true })!;
    this.context.drawImage(image, 0, 0);
    this.base = this.context.getImageData(0, 0, this.width, this.height);
    this.nailMask = buildNailMask(this.base.data, this.width, this.height);
    if (this.nailMask.counts.some(count => count < 15)) throw new Error('The new foot nail mask does not match all five nail islands.');
    for (let i = 0; i < this.nailMask.alpha.length; i++) if (this.nailMask.alpha[i]) this.pixels.push(i);
    this.colorTexture = source.map.clone();
    this.colorTexture.source = new THREE.TextureSource(this.paint);
    this.colorTexture.anisotropy = anisotropy;
    this.colorTexture.needsUpdate = true;
    const coat = canvas(this.width, this.height), coatContext = coat.getContext('2d')!;
    const coatData = coatContext.createImageData(this.width, this.height);
    const roughness = canvas(this.width, this.height), roughnessContext = roughness.getContext('2d')!;
    if (source.roughnessMap?.image) roughnessContext.drawImage(source.roughnessMap.image as CanvasImageSource, 0, 0, this.width, this.height);
    else { roughnessContext.fillStyle = '#b0b0b0'; roughnessContext.fillRect(0, 0, this.width, this.height); }
    const roughnessData = roughnessContext.getImageData(0, 0, this.width, this.height);
    for (const pixel of this.pixels) {
      const i = pixel * 4;
      coatData.data[i] = coatData.data[i + 1] = coatData.data[i + 2] = coatData.data[i + 3] = 255;
      roughnessData.data[i + 1] = 65;
    }
    coatContext.putImageData(coatData, 0, 0);
    roughnessContext.putImageData(roughnessData, 0, 0);
    const coatMap = new THREE.CanvasTexture(coat), roughnessMap = new THREE.CanvasTexture(roughness);
    for (const map of [coatMap, roughnessMap]) {
      map.flipY = source.map.flipY;
      map.wrapS = source.map.wrapS; map.wrapT = source.map.wrapT;
      map.anisotropy = anisotropy;
    }
    if (source.normalMap) source.normalMap.anisotropy = anisotropy;
    this.material = new THREE.MeshPhysicalMaterial({ name: 'foot-v2-skin-and-nails', map: this.colorTexture, color: source.color, normalMap: source.normalMap, normalScale: source.normalScale.clone().multiplyScalar(0.7), roughnessMap, roughness: source.roughness, metalness: 0, side: source.side, clearcoat: 0.75, clearcoatMap: coatMap, clearcoatRoughness: 0.2, sheen: 0.08, sheenColor: new THREE.Color('#e4b8a4'), sheenRoughness: 0.75 });
  }

  setNailColor(color: string | null) {
    if (color === this.appliedColor) return;
    const image = new ImageData(new Uint8ClampedArray(this.base.data), this.width, this.height);
    if (color) {
      const srgb = new THREE.Color(color).convertLinearToSRGB();
      for (const pixel of this.pixels) {
        const i = pixel * 4;
        const shading = THREE.MathUtils.clamp(Math.pow(this.base.data[i] / 130, 0.4), 0.55, 1.18);
        const glint = Math.max(0, (Math.min(this.base.data[i], this.base.data[i + 1], this.base.data[i + 2]) - 150) / 105) * 0.8;
        image.data[i] = Math.min(255, srgb.r * 255 * shading) * (1 - glint) + 255 * glint;
        image.data[i + 1] = Math.min(255, srgb.g * 255 * shading) * (1 - glint) + 255 * glint;
        image.data[i + 2] = Math.min(255, srgb.b * 255 * shading) * (1 - glint) + 255 * glint;
      }
    }
    this.context.putImageData(image, 0, 0);
    this.colorTexture.needsUpdate = true;
    this.appliedColor = color;
    this.changes = null;
  }

  getDiagnostics() {
    if (!this.changes) {
      const data = this.context.getImageData(0, 0, this.width, this.height).data;
      let changedNailPixels = 0, changedSkinPixels = 0;
      for (let pixel = 0; pixel < this.width * this.height; pixel++) {
        const i = pixel * 4;
        if (data[i] === this.base.data[i] && data[i + 1] === this.base.data[i + 1] && data[i + 2] === this.base.data[i + 2]) continue;
        if (this.nailMask.alpha[pixel]) changedNailPixels++;
        else changedSkinPixels++;
      }
      this.changes = { changedNailPixels, changedSkinPixels };
    }
    return { width: this.width, height: this.height, nailRegions: this.nailMask.counts, nailMaskPixels: this.pixels.length, flipY: this.colorTexture.flipY, normalMap: !!this.material.normalMap, roughnessMap: !!this.material.roughnessMap, ...this.changes };
  }
}
