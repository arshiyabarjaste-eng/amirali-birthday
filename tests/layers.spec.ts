import { test, expect } from '@playwright/test';
import { InstancedMesh, Matrix4, Scene, Vector3 } from 'three';
import { ConfectionSurface, type SurfacePatch, type SurfacePoint } from '../src/confection-surface';
import { Confections } from '../src/confections';
import { depositProfile } from '../src/confection-physics';

const base = (x = 0): SurfacePoint => ({ point: new Vector3(x, 1, 0), normal: new Vector3(0, 0, 1) });
const projector = (point: Vector3): SurfacePoint => ({ point: new Vector3(point.x, point.y, 0), normal: new Vector3(0, 0, 1) });
const advance = (system: Confections, seconds: number) => { for (let i = 0; i < Math.ceil(seconds * 60); i++) system.update(1 / 60); };
const center = (mesh: InstancedMesh, index = 0) => { const matrix = new Matrix4(); mesh.getMatrixAt(index, matrix); return new Vector3().setFromMatrixPosition(matrix); };
const patch = (layer = 1, height = 0.04): SurfacePatch => ({ base: base(), ...base(), width: 0.1, height, layer });

test('surface support finds the top of a pool and does not mutate the original mesh contact', () => {
  const field = new ConfectionSurface(), layer = patch();
  field.add(layer);
  const contact = base(), supported = field.sample(contact);
  expect(supported.point.z).toBeCloseTo(layer.height * 1.55 + 0.002, 8);
  expect(supported.normal.toArray()).toEqual(contact.normal.toArray());
  expect(contact.point.z).toBe(0);
  expect(field.sample(base(0.3)).point.z).toBe(0);
});

test('layers exclude themselves and opposite faces, and follow the settling layer below', () => {
  const field = new ConfectionSurface(), layer = patch(2);
  field.add(layer);
  expect(field.sample(base(), 2).point.z).toBe(0);
  expect(field.sample(base(), 3).point.z).toBeGreaterThan(0);
  const opposite = base(); opposite.normal.negate();
  expect(field.sample(opposite).point.z).toBe(0);
  const original = field.sample(base()).point.z;
  layer.height *= 0.5;
  expect(field.sample(base()).point.z).toBeLessThan(original);
  field.clear();
  expect(field.sample(base()).point.z).toBe(0);
});

test('cream supports a chocolate layer; undo removes the top layer without moving the bottom', () => {
  const scene = new Scene();
  const system = new Confections(scene, projector, true, () => {}, () => {});
  system.begin('cream', base()); system.end(); system.update(0);
  const cream = scene.getObjectByName('cream-rounded-caps') as InstancedMesh;
  const original = center(cream);
  system.begin('chocolate', base()); system.end(); system.update(0);
  const chocolate = scene.getObjectByName('chocolate-rounded-caps') as InstancedMesh;
  const creamHeight = depositProfile('cream', 0.34, 10).height;
  expect(center(chocolate).z).toBeGreaterThan(original.z + creamHeight);
  expect(system.getDiagnostics().fluid.layeredNodes).toBe(1);
  system.restore(1);
  expect(center(cream).distanceTo(original)).toBeLessThan(1e-8);
  expect(chocolate.count).toBe(0);
  expect(system.getDiagnostics().fluid.layeredNodes).toBe(0);
});

test('sprinkles rest above cream rather than disappearing into the original skin surface', () => {
  const scene = new Scene();
  const system = new Confections(scene, () => base(), true, () => {}, () => {});
  system.begin('cream', base()); system.end(); system.update(0);
  system.begin('sprinkles', base()); system.end(); system.update(0);
  const sprinkles = scene.getObjectByName('falling-sprinkles') as InstancedMesh;
  const top = depositProfile('cream', 0.34, 10).height * 1.55 + 0.002;
  expect(sprinkles.count).toBe(7);
  for (let i = 0; i < sprinkles.count; i++) expect(center(sprinkles, i).z).toBeCloseTo(top + 0.014, 5);
});

test('falling sprinkles do not re-upload the settled sauce buffers, and idle simulation does no rebuilds', () => {
  const scene = new Scene();
  const system = new Confections(scene, projector, false, () => {}, () => {});
  system.begin('cream', base()); advance(system, 0.05); system.end(); system.settle();
  const cream = scene.getObjectByName('cream-rounded-caps') as InstancedMesh;
  const before = system.getDiagnostics().fluid.rebuilds;
  const version = cream.instanceMatrix.version;
  system.begin('sprinkles', base()); system.end(); advance(system, 0.8);
  const after = system.getDiagnostics().fluid.rebuilds;
  expect(after.surface).toBe(before.surface);
  expect(after.streams).toBe(before.streams);
  expect(cream.instanceMatrix.version).toBe(version);
  expect(after.sprinkles).toBeGreaterThan(before.sprinkles);
  advance(system, 1);
  expect(system.getDiagnostics().fluid.rebuilds).toEqual(after);
});

test('secondary drops sweep into a surface and deposit there, with at most six traces per step', () => {
  let calls = 0, maximum = 0;
  const trace = (from: Vector3, to: Vector3): SurfacePoint | null => {
    calls++;
    if (from.y <= 0.85 || to.y > 0.85) return null;
    const fraction = (from.y - 0.85) / (from.y - to.y);
    return { point: from.clone().lerp(to, fraction), normal: new Vector3(0, 1, 0) };
  };
  const scene = new Scene();
  const system = new Confections(scene, projector, false, () => {}, () => {}, trace);
  system.begin('caramel', base());
  for (let i = 0; i < 90; i++) {
    calls = 0; system.update(1 / 60); maximum = Math.max(maximum, calls);
    if (i === 30) system.end();
  }
  expect(maximum).toBeGreaterThan(0);
  expect(maximum).toBeLessThanOrEqual(6);
  expect(system.getDiagnostics().fluid.secondaryImpacts).toBeGreaterThan(0);
  const caps = scene.getObjectByName('caramel-rounded-caps') as InstancedMesh;
  expect(Array.from({ length: caps.count }, (_, i) => center(caps, i)).some(point => point.y > 0.85 && point.y < 0.87)).toBe(true);
  system.clear(); advance(system, 1);
  expect(system.getDiagnostics().fluid.surfaceNodes).toBe(0);
});

test('a short tap has a visible falling bead even before a continuous ribbon can form', () => {
  const scene = new Scene();
  const system = new Confections(scene, projector, false, () => {}, () => {});
  system.begin('chocolate', base()); system.end(); system.update(1 / 60);
  const bead = scene.getObjectByName('chocolate-falling-beads') as InstancedMesh;
  expect(bead.count).toBe(1);
  expect(bead.visible).toBe(true);
  expect(center(bead).y).toBeGreaterThan(1);
});

test('holding a pour at one point cannot grow an unbounded pool or search neighbourhood', () => {
  let limited = false;
  const scene = new Scene();
  const system = new Confections(scene, projector, true, () => {}, () => { limited = true; });
  system.begin('cream', base()); advance(system, 10); system.end();
  const cream = scene.getObjectByName('cream-rounded-caps') as InstancedMesh;
  const matrix = new Matrix4(); cream.getMatrixAt(0, matrix);
  const scale = new Vector3().setFromMatrixScale(matrix);
  expect(limited).toBe(true);
  expect(scale.x).toBeLessThan(0.3);
  expect(system.getDiagnostics().fluid.surfaceNodes).toBe(1);
});
