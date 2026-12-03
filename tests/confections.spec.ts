import { test, expect } from '@playwright/test';
import { Scene, Vector3, Mesh } from 'three';
import { confectionStyle, depositProfile, flightPosition, surfaceVelocity } from '../src/confection-physics';
import { Confections, type SurfacePoint } from '../src/confections';

const surface = (x = 0, y = 1): SurfacePoint => ({ point: new Vector3(x, y, 0), normal: new Vector3(0, 0, 1) });
const projector = (point: Vector3): SurfacePoint => ({ point: new Vector3(point.x, point.y, 0), normal: new Vector3(0, 0, 1) });
const advance = (system: Confections, seconds: number) => { for (let i = 0; i < Math.ceil(seconds * 60); i++) system.update(1 / 60); };

test('pour trajectories meet their targets and accelerate under gravity', () => {
  const source = new Vector3(0.1, 2, 0.2), target = new Vector3(0, 1, 0);
  expect(flightPosition(source, target, 0.4, 0).toArray()).toEqual(source.toArray());
  expect(flightPosition(source, target, 0.4, 0.4).toArray()).toEqual(target.toArray());
  const a = flightPosition(source, target, 0.4, 0.1);
  const b = flightPosition(source, target, 0.4, 0.2);
  const c = flightPosition(source, target, 0.4, 0.3);
  expect((c.y - 2 * b.y + a.y) / 0.01).toBeCloseTo(-9.81, 7);
  expect(b.y - c.y).toBeGreaterThan(a.y - b.y);
});

test('viscosity is surface-tangential, frame-rate independent, and distinguishes cream from caramel', () => {
  const normal = new Vector3(0, 0.5, 0.8660254).normalize();
  const zero = new Vector3();
  const chocolate = surfaceVelocity(zero, normal, 'chocolate', 1);
  const caramel = surfaceVelocity(zero, normal, 'caramel', 1);
  expect(chocolate.dot(normal)).toBeCloseTo(0, 10);
  expect(chocolate.y).toBeLessThan(0);
  expect(caramel.length()).toBeGreaterThan(chocolate.length());
  expect(surfaceVelocity(zero, normal, 'cream', 1).length()).toBe(0);
  expect(surfaceVelocity(zero, new Vector3(0, 1, 0), 'caramel', 1).length()).toBe(0);
  const split = surfaceVelocity(zero, normal, 'chocolate', 0.5);
  surfaceVelocity(split, normal, 'chocolate', 0.5, split);
  expect(split.distanceTo(chocolate)).toBeLessThan(1e-9);
});

test('settling spreads syrup without creating volume; cream keeps its piped shape', () => {
  for (const sauce of ['chocolate', 'cream', 'caramel'] as const) {
    const fresh = depositProfile(sauce, 3, 0), settled = depositProfile(sauce, 3, 5);
    expect(settled.width).toBeGreaterThan(fresh.width);
    expect(settled.height).toBeLessThan(fresh.height);
    expect(settled.width ** 2 * settled.height).toBeCloseTo(fresh.width ** 2 * fresh.height, 12);
    const style = confectionStyle[sauce];
    expect(settled.width ** 2 * settled.height).toBeCloseTo(style.width ** 2 * style.height * 3, 12);
  }
  const cream = depositProfile('cream', 1, 5), caramel = depositProfile('caramel', 1, 5);
  expect(cream.width / confectionStyle.cream.width).toBeLessThan(caramel.width / confectionStyle.caramel.width);
});

test('flow keeps falling after release, joins onto the surface, and eventually sleeps', () => {
  const scene = new Scene();
  let impacts = 0;
  const system = new Confections(scene, projector, false, () => impacts++, () => {});
  system.begin('chocolate', surface());
  advance(system, 0.2);
  system.end();
  const falling = system.getDiagnostics();
  expect(falling.fluid.airborne).toBeGreaterThan(0);
  expect(falling.fluid.streamVertices).toBeGreaterThan(0);
  expect(falling.fluid.surfaceNodes).toBe(0);
  advance(system, 0.8);
  expect(impacts).toBeGreaterThan(0);
  expect(system.getDiagnostics().fluid.airborne).toBe(0);
  expect(system.getDiagnostics().fluid.surfaceNodes).toBeGreaterThan(1);
  advance(system, 10);
  expect(system.getDiagnostics().fluid.moving).toBe(false);
  scene.traverse(object => {
    if (!(object instanceof Mesh)) return;
    for (const name of ['position', 'normal']) {
      const attribute = object.geometry.getAttribute(name);
      if (attribute) expect([...attribute.array].every(Number.isFinite)).toBe(true);
    }
  });
});

test('undo removes a whole stroke including airborne material but preserves earlier strokes', () => {
  const system = new Confections(new Scene(), projector, false, () => {}, () => {});
  system.begin('chocolate', surface());
  advance(system, 0.1);
  system.end();
  const snapshot = system.strokeCount;
  system.begin('cream', surface(0.2));
  advance(system, 0.1);
  system.end();
  expect(system.strokeCount).toBe(2);
  system.restore(snapshot);
  advance(system, 0.8);
  expect(system.getDiagnostics().decorations.chocolate).toBeGreaterThan(0);
  expect(system.getDiagnostics().decorations.cream).toBe(0);
  system.clear();
  advance(system, 2);
  expect(system.getDiagnostics().fluid.airborne).toBe(0);
  expect(system.getDiagnostics().fluid.surfaceNodes).toBe(0);
  expect(Object.values(system.getDiagnostics().decorations).every(count => count === 0)).toBe(true);
  expect(system.hasDecorations).toBe(false);
});

test('pouring ribbons have outward triangle winding, not a backface-culled hollow stream', () => {
  for (const sauce of ['chocolate', 'cream', 'caramel'] as const) {
    const scene = new Scene();
    const system = new Confections(scene, projector, false, () => {}, () => {});
    system.begin(sauce, surface()); advance(system, 0.12);
    const mesh = scene.getObjectByName(`${sauce}-pouring-thread`) as Mesh;
    const geometry = mesh.geometry, index = geometry.index!;
    const position = geometry.getAttribute('position'), normals = geometry.getAttribute('normal');
    expect(geometry.drawRange.count).toBeGreaterThan(0);
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), outward = new Vector3();
    for (let i = 0; i < geometry.drawRange.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i));
      b.fromBufferAttribute(position, index.getX(i + 1));
      c.fromBufferAttribute(position, index.getX(i + 2));
      outward.fromBufferAttribute(normals, index.getX(i));
      const face = b.sub(a).cross(c.sub(a));
      expect(face.dot(outward)).toBeGreaterThan(0);
    }
  }
});

test('reduced motion deposits immediately, and export settles queued cream and sprinkles', () => {
  const reduced = new Confections(new Scene(), projector, true, () => {}, () => {});
  reduced.begin('cream', surface());
  reduced.end(); reduced.update(0);
  expect(reduced.getDiagnostics().fluid.airborne).toBe(0);
  expect(reduced.getDiagnostics().fluid.surfaceNodes).toBe(1);
  expect(reduced.getDiagnostics().fluid.flowing).toBe(0);

  const system = new Confections(new Scene(), projector, false, () => {}, () => {});
  system.begin('cream', surface()); advance(system, 0.05); system.end();
  system.begin('sprinkles', surface(0.2)); system.end();
  expect(system.getDiagnostics().fluid.airborne).toBeGreaterThan(0);
  system.settle();
  expect(system.getDiagnostics().fluid.airborne).toBe(0);
  expect(system.getDiagnostics().fluid.flowing).toBe(0);
  expect(system.getDiagnostics().fluid.moving).toBe(false);
  expect(system.getDiagnostics().decorations.cream).toBeGreaterThan(0);
  expect(system.getDiagnostics().decorations.sprinkles).toBe(7);
});
