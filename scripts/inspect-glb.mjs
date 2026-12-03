import { readFileSync } from 'node:fs';

export function inspectGLB(path) {
  const bytes = readFileSync(path);
  if (bytes.readUInt32LE(0) !== 0x46546c67 || bytes.readUInt32LE(4) !== 2) throw new Error('Expected a glTF 2.0 binary asset.');
  if (bytes.readUInt32LE(8) !== bytes.length) throw new Error('GLB byte length does not match its header.');
  const length = bytes.readUInt32LE(12);
  const document = JSON.parse(bytes.subarray(20, 20 + length).toString('utf8').trim());
  const bin = bytes.subarray(20 + length + 8);
  return { bytes, document, bin };
}

if (process.argv[1]?.endsWith('inspect-glb.mjs') && process.argv[2]) {
  const { bytes, document: gltf, bin } = inspectGLB(process.argv[2]);
  const accessors = gltf.accessors ?? [];
  const images = (gltf.images ?? []).map(image => {
    const view = gltf.bufferViews[image.bufferView];
    const data = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const size = image.mimeType === 'image/png' ? [data.readUInt32BE(16), data.readUInt32BE(20)] : null;
    return { ...image, bytes: data.length, size };
  });
  console.log(JSON.stringify({ path: process.argv[2], bytes: bytes.length, asset: gltf.asset, extensions: gltf.extensionsUsed, scene: gltf.scenes, nodes: gltf.nodes, meshes: gltf.meshes?.map(mesh => ({ name: mesh.name, primitives: mesh.primitives.map(primitive => ({ material: primitive.material, mode: primitive.mode ?? 4, indices: accessors[primitive.indices], attributes: Object.fromEntries(Object.entries(primitive.attributes).map(([name, index]) => [name, accessors[index]])) })) })), materials: gltf.materials, textures: gltf.textures, images }, null, 2));
}
