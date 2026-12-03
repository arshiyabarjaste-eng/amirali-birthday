import { readFileSync } from 'node:fs';
import { Box3, Vector3, Texture, TextureLoader } from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

TextureLoader.prototype.load = function (_url, onLoad) {
  const texture = new Texture();
  onLoad?.(texture);
  return texture;
};
const bytes = readFileSync(new URL('../public/assets/WomensFoot.fbx', import.meta.url));
const model = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
model.updateMatrixWorld(true);
const box = new Box3().setFromObject(model);
const meshes = [];
const nails = [];
model.traverse((object) => {
  if (!object.isMesh) return;
  const materials = Array.isArray(object.material) ? object.material : [object.material];
  meshes.push({
    name: object.name,
    vertices: object.geometry.attributes.position.count,
    uv: !!object.geometry.attributes.uv,
    groups: object.geometry.groups,
    materials: materials.map((material) => ({ name: material.name, color: material.color?.getHexString(), map: material.map?.name })),
    position: object.position.toArray(),
    rotation: object.rotation.toArray(),
  });
  const positions = object.geometry.attributes.position;
  const uvs = object.geometry.attributes.uv;
  for (const [px, py] of [[240, 363], [338, 383], [452, 370], [494, 380], [24, 808]]) {
    let nearest = Infinity;
    let chosen = -1;
    for (let i = 0; i < uvs.count; i++) {
      const distance = (uvs.getX(i) - px / 1024) ** 2 + (uvs.getY(i) - (1 - py / 1024)) ** 2;
      if (distance < nearest) { nearest = distance; chosen = i; }
    }
    nails.push(new Vector3().fromBufferAttribute(positions, chosen).applyMatrix4(object.matrixWorld).toArray());
  }
});
console.log(JSON.stringify({ min: box.min.toArray(), max: box.max.toArray(), size: box.getSize(new Vector3()).toArray(), meshes, nails }, null, 2));
