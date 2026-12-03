import { Vector3 } from 'three';

export type Sauce = 'chocolate' | 'cream' | 'caramel';
export const GRAVITY = new Vector3(0, -9.81, 0);
export const confectionStyle = {
  chocolate: { color: '#482319', width: 0.061, height: 0.016, roughness: 0.24, spread: 0.3, settling: 1.25, mobility: 0.085, drag: 4.2, nozzle: 0.022 },
  cream: { color: '#fff5df', width: 0.049, height: 0.045, roughness: 0.43, spread: 0.055, settling: 0.55, mobility: 0, drag: 12, nozzle: 0.036 },
  caramel: { color: '#b66a23', width: 0.058, height: 0.012, roughness: 0.17, spread: 0.44, settling: 0.85, mobility: 0.2, drag: 3, nozzle: 0.018 },
} as const;

/** Exact ballistic path, including the initial velocity needed to reach the target. */
export function flightPosition(source: Vector3, target: Vector3, duration: number, age: number, out = new Vector3()) {
  const t = Math.min(1, Math.max(0, age / duration));
  return out.lerpVectors(source, target, t).addScaledVector(GRAVITY, 0.5 * duration * duration * (t * t - t));
}

/** Gravity projected onto a surface; viscosity damps motion, never accelerates uphill. */
export function surfaceVelocity(velocity: Vector3, normal: Vector3, sauce: Sauce, dt: number, out = new Vector3()) {
  const style = confectionStyle[sauce];
  const decay = Math.exp(-style.drag * dt);
  const vx = velocity.x, vy = velocity.y, vz = velocity.z;
  out.copy(GRAVITY).addScaledVector(normal, -GRAVITY.dot(normal));
  out.multiplyScalar(style.mobility * (1 - decay) / style.drag);
  out.x += vx * decay; out.y += vy * decay; out.z += vz * decay;
  return out.addScaledVector(normal, -out.dot(normal));
}

/** Elliptic cross-section: settling spreads the same volume instead of inflating it. */
export function depositProfile(sauce: Sauce, amount: number, age: number) {
  const style = confectionStyle[sauce];
  const volumeScale = Math.cbrt(Math.max(0.01, amount));
  const spread = 1 + style.spread * (1 - Math.exp(-Math.max(0, age) / style.settling));
  return { width: style.width * volumeScale * spread, height: style.height * volumeScale / (spread * spread) };
}
