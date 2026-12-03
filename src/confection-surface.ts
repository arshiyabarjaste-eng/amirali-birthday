import { Vector3 } from 'three';

export type SurfacePoint = { point: Vector3; normal: Vector3 };
export type SurfacePatch = SurfacePoint & { base: SurfacePoint; width: number; height: number; layer: number };
const CELL_SIZE = 0.18;

/** A bounded-neighbourhood height field, not raycasts against animated topping meshes. */
export class ConfectionSurface {
  private readonly cells = new Map<string, SurfacePatch[]>();
  private maxRadius = 0;

  clear() { this.cells.clear(); this.maxRadius = 0; }

  add(patch: SurfacePatch) {
    if (patch.width <= 0 || patch.height <= 0) return;
    const point = patch.base.point;
    const key = this.key(Math.floor(point.x / CELL_SIZE), Math.floor(point.y / CELL_SIZE), Math.floor(point.z / CELL_SIZE));
    const cell = this.cells.get(key);
    if (cell) cell.push(patch);
    else this.cells.set(key, [patch]);
    this.maxRadius = Math.max(this.maxRadius, patch.width * 1.4 + 0.025);
  }

  sample(base: SurfacePoint, beforeLayer = Infinity): SurfacePoint {
    const point = base.point, ray = base.normal;
    const cellX = Math.floor(point.x / CELL_SIZE), cellY = Math.floor(point.y / CELL_SIZE), cellZ = Math.floor(point.z / CELL_SIZE);
    const range = Math.ceil(this.maxRadius / CELL_SIZE);
    let lift = 0;
    const normal = ray.clone();
    for (let x = cellX - range; x <= cellX + range; x++) for (let y = cellY - range; y <= cellY + range; y++) for (let z = cellZ - range; z <= cellZ + range; z++) {
      const patches = this.cells.get(this.key(x, y, z));
      if (!patches) continue;
      for (const patch of patches) {
        if (patch.layer >= beforeLayer) continue;
        // Nearby opposite sides of a thin mesh must never support one another.
        if (patch.base.normal.dot(ray) < 0.65 || patch.base.point.distanceToSquared(point) > (patch.width * 1.4 + 0.025) ** 2) continue;
        const n = patch.normal;
        const offset = patch.height * 0.55 + 0.002;
        const dx = point.x - patch.point.x - n.x * offset;
        const dy = point.y - patch.point.y - n.y * offset;
        const dz = point.z - patch.point.z - n.z * offset;
        const dn = dx * n.x + dy * n.y + dz * n.z;
        const rn = ray.dot(n);
        const iw = 1 / (patch.width * patch.width), ih = 1 / (patch.height * patch.height);
        const a = (1 - rn * rn) * iw + rn * rn * ih;
        const b = 2 * ((dx * ray.x + dy * ray.y + dz * ray.z - dn * rn) * iw + dn * rn * ih);
        const c = (dx * dx + dy * dy + dz * dz - dn * dn) * iw + dn * dn * ih - 1;
        const discriminant = b * b - 4 * a * c;
        if (discriminant < 0) continue;
        const height = (-b + Math.sqrt(discriminant)) / (2 * a);
        if (height <= lift || height > 0.8) continue;
        lift = height;
        const px = dx + ray.x * height, py = dy + ray.y * height, pz = dz + ray.z * height;
        const pn = px * n.x + py * n.y + pz * n.z;
        normal.set((px - n.x * pn) * iw + n.x * pn * ih, (py - n.y * pn) * iw + n.y * pn * ih, (pz - n.z * pn) * iw + n.z * pn * ih).normalize();
        // A gentler contact normal prevents sharp rims from tipping the next layer over.
        normal.lerp(ray, 0.45).normalize();
      }
    }
    return { point: point.clone().addScaledVector(ray, lift), normal };
  }

  private key(x: number, y: number, z: number) { return `${x},${y},${z}`; }
}
