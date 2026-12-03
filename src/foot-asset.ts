/** Active asset from the user's foot.zip. The former FBX stays untouched. */
export const FOOT_ASSET = {
  url: './assets/foot-v2/base_basic_pbr.glb',
  name: 'foot-v2-pbr',
  triangles: 8698,
  bytes: 10214240,
  textureSize: 2048,
  rotationY: 0.28,
} as const;

// Image coordinates, top-to-bottom, on this GLB's embedded diffuse map.
// These are deliberately limited to the five nails: red scan details around
// the ankle and toe creases are skin, not paintable nails.
export const NAIL_REGIONS = [
  { name: 'toe-3', x: 0.009, y: 0.352, width: 0.045, height: 0.039 },
  { name: 'big-toe', x: 0.11, y: 0.529, width: 0.057, height: 0.071 },
  { name: 'toe-2', x: 0.294, y: 0.624, width: 0.042, height: 0.049 },
  { name: 'toe-4', x: 0.322, y: 0.823, width: 0.027, height: 0.044 },
  { name: 'toe-5', x: 0.305, y: 0.901, width: 0.028, height: 0.038 },
] as const;
