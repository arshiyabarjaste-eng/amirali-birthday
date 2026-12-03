import { BufferGeometry, Float32BufferAttribute, Vector2, Vector3 } from 'three';

type Face = { ids: [number, number, number]; uv: [Vector2, Vector2, Vector2] };
type Edge = { a: number; b: number; opposite: number[]; next?: number };

/** Smooth the supplied mesh without welding its UV islands or inventing texture detail. */
export function smoothGeometry(source: BufferGeometry, iterations = 2): BufferGeometry {
  const positions = source.getAttribute('position');
  const uvs = source.getAttribute('uv');
  const index = source.getIndex();
  const vertices: Vector3[] = [];
  const vertexIds = new Map<string, number>();
  let faces: Face[] = [];
  const count = index?.count ?? positions.count;
  for (let corner = 0; corner < count; corner += 3) {
    const ids: number[] = [];
    const faceUV: Vector2[] = [];
    for (let j = 0; j < 3; j++) {
      const i = index ? index.getX(corner + j) : corner + j;
      const vertex = new Vector3().fromBufferAttribute(positions, i);
      const key = `${Math.round(vertex.x * 1e5)},${Math.round(vertex.y * 1e5)},${Math.round(vertex.z * 1e5)}`;
      let id = vertexIds.get(key);
      if (id === undefined) { id = vertices.length; vertexIds.set(key, id); vertices.push(vertex); }
      ids.push(id);
      faceUV.push(uvs ? new Vector2(uvs.getX(i), uvs.getY(i)) : new Vector2());
    }
    faces.push({ ids: ids as Face['ids'], uv: faceUV as Face['uv'] });
  }
  let points = vertices;
  const edgeKey = (a: number, b: number) => a < b ? `${a}:${b}` : `${b}:${a}`;
  for (let iteration = 0; iteration < iterations; iteration++) {
    const neighbors = points.map(() => new Set<number>());
    const boundaries = points.map(() => new Set<number>());
    const edges = new Map<string, Edge>();
    for (const face of faces) {
      for (let i = 0; i < 3; i++) {
        const a = face.ids[i], b = face.ids[(i + 1) % 3], c = face.ids[(i + 2) % 3];
        neighbors[a].add(b); neighbors[b].add(a);
        const key = edgeKey(a, b);
        const edge = edges.get(key);
        if (edge) edge.opposite.push(c);
        else edges.set(key, { a, b, opposite: [c] });
      }
    }
    for (const edge of edges.values()) if (edge.opposite.length === 1) { boundaries[edge.a].add(edge.b); boundaries[edge.b].add(edge.a); }
    const next = points.map((point, i) => {
      const boundary = [...boundaries[i]];
      if (boundary.length === 2) return point.clone().multiplyScalar(0.75).addScaledVector(points[boundary[0]], 0.125).addScaledVector(points[boundary[1]], 0.125);
      const n = neighbors[i].size;
      if (n < 3 || boundary.length) return point.clone();
      const beta = n === 3 ? 3 / 16 : 3 / (8 * n);
      const smoothed = point.clone().multiplyScalar(1 - n * beta);
      for (const neighbor of neighbors[i]) smoothed.addScaledVector(points[neighbor], beta);
      return smoothed;
    });
    for (const edge of edges.values()) {
      const point = new Vector3().addVectors(points[edge.a], points[edge.b]);
      if (edge.opposite.length === 2) { point.multiplyScalar(3 / 8).addScaledVector(points[edge.opposite[0]], 1 / 8).addScaledVector(points[edge.opposite[1]], 1 / 8); }
      else point.multiplyScalar(0.5);
      edge.next = next.length;
      next.push(point);
    }
    const newFaces: Face[] = [];
    for (const face of faces) {
      const [a, b, c] = face.ids;
      const ab = edges.get(edgeKey(a, b))!.next!, bc = edges.get(edgeKey(b, c))!.next!, ca = edges.get(edgeKey(c, a))!.next!;
      const [ua, ub, uc] = face.uv;
      const uab = ua.clone().lerp(ub, 0.5), ubc = ub.clone().lerp(uc, 0.5), uca = uc.clone().lerp(ua, 0.5);
      newFaces.push({ ids: [a, ab, ca], uv: [ua, uab, uca] }, { ids: [ab, b, bc], uv: [uab, ub, ubc] }, { ids: [ca, bc, c], uv: [uca, ubc, uc] }, { ids: [ab, bc, ca], uv: [uab, ubc, uca] });
    }
    points = next;
    faces = newFaces;
  }
  const normals = points.map(() => new Vector3());
  const ab = new Vector3(), ac = new Vector3(), normal = new Vector3();
  for (const face of faces) {
    const [a, b, c] = face.ids;
    normal.crossVectors(ab.subVectors(points[b], points[a]), ac.subVectors(points[c], points[a]));
    for (const id of face.ids) normals[id].add(normal);
  }
  normals.forEach((value) => value.normalize());
  const outputPositions: number[] = [], outputUVs: number[] = [], outputNormals: number[] = [];
  for (const face of faces) for (let i = 0; i < 3; i++) { const id = face.ids[i]; outputPositions.push(...points[id].toArray()); outputNormals.push(...normals[id].toArray()); outputUVs.push(...face.uv[i].toArray()); }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(outputPositions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(outputNormals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(outputUVs, 2));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
