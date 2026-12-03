import * as THREE from 'three';
import { confectionStyle, depositProfile, flightPosition, GRAVITY, surfaceVelocity, type Sauce } from './confection-physics';
import { ConfectionSurface, type SurfacePoint } from './confection-surface';

export type Confection = Sauce | 'sprinkles';
export type { SurfacePoint } from './confection-surface';
type SurfaceProjector = (point: THREE.Vector3, normal: THREE.Vector3) => SurfacePoint | null;
type SurfaceTrace = (from: THREE.Vector3, to: THREE.Vector3) => SurfacePoint | null;
type Node = SurfacePoint & { base: SurfacePoint; layer: number; age: number; amount: number; previous: Node | null; next: Node | null; width: number; height: number; ring: number };
type Flow = { node: Node; reservoir: Node; velocity: THREE.Vector3; age: number; elapsed: number; travelled: number };
type Stroke = { id: number; tool: Confection; nodes: Node[]; flow: Flow | null; last: Node | null; lastSplash: number };
type Packet = { stroke: Stroke; source: THREE.Vector3; target: SurfacePoint; end: SurfacePoint; position: THREE.Vector3; age: number; duration: number; radius: number };
type Sprinkle = { stroke: Stroke; source: THREE.Vector3; base: SurfacePoint; target: SurfacePoint; position: THREE.Vector3; age: number; duration: number; angle: number; color: THREE.Color; size: number };
type Droplet = { stroke: Stroke; position: THREE.Vector3; traceFrom: THREE.Vector3; origin: THREE.Vector3; normal: THREE.Vector3; velocity: THREE.Vector3; age: number; radius: number; amount: number; runoff: boolean };

const SAUCES = ['chocolate', 'cream', 'caramel'] as const;
const MAX_NODES = 1300;
const MAX_PACKETS = 256;
const MAX_SPRINKLES = 1300;
const MAX_POOL_AMOUNT = 64;
const Z = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);
const sprinkleColors = ['#bf4c45', '#e1b241', '#b4bf8c', '#b9a0cf', '#faf1d7', '#e8919a'];

function creamCapGeometry() {
  const geometry = new THREE.SphereGeometry(1, 36, 20);
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const ridge = (1 + 0.1 * Math.cos(Math.atan2(y, x) * 6)) * (1 - Math.max(0, z) * 0.18);
    positions.setXYZ(i, x * ridge, y * ridge, z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A single reusable tube buffer, with smooth normals and optional piping ridges. */
class Ribbon {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly positions: THREE.BufferAttribute;
  private readonly normals: THREE.BufferAttribute;
  private readonly indices: THREE.BufferAttribute;
  private indexCount = 0;
  private readonly side = new THREE.Vector3();
  private readonly radial = new THREE.Vector3();
  private readonly smoothNormal = new THREE.Vector3();

  constructor(material: THREE.MeshPhysicalMaterial, private readonly capacity: number, private readonly sides: number, private readonly fluted = false) {
    const geometry = new THREE.BufferGeometry();
    this.positions = new THREE.BufferAttribute(new Float32Array(capacity * sides * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.normals = new THREE.BufferAttribute(new Float32Array(capacity * sides * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.indices = new THREE.BufferAttribute(new Uint16Array(capacity * sides * 6), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('normal', this.normals);
    geometry.setIndex(this.indices);
    geometry.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }

  begin() { this.indexCount = 0; }
  ring(index: number, point: THREE.Vector3, tangent: THREE.Vector3, normal: THREE.Vector3, width: number, height: number, previous: number | null) {
    if (index >= this.capacity) return;
    this.side.crossVectors(tangent, normal).normalize();
    if (this.side.lengthSq() < 0.1) this.side.set(1, 0, 0);
    this.radial.crossVectors(this.side, tangent).normalize();
    for (let j = 0; j < this.sides; j++) {
      const angle = j / this.sides * Math.PI * 2;
      const ridge = this.fluted ? 1 + 0.11 * Math.cos(angle * 6) : 1;
      const ridgeDerivative = this.fluted ? -0.66 * Math.sin(angle * 6) : 0;
      const x = Math.cos(angle), y = Math.sin(angle);
      const vertex = index * this.sides + j;
      this.positions.setXYZ(vertex, point.x + this.side.x * x * width * ridge + this.radial.x * y * height * ridge, point.y + this.side.y * x * width * ridge + this.radial.y * y * height * ridge, point.z + this.side.z * x * width * ridge + this.radial.z * y * height * ridge);
      this.smoothNormal.copy(this.side).multiplyScalar(height * (ridge * x + ridgeDerivative * y)).addScaledVector(this.radial, width * (ridge * y - ridgeDerivative * x)).normalize();
      this.normals.setXYZ(vertex, this.smoothNormal.x, this.smoothNormal.y, this.smoothNormal.z);
      if (previous !== null) {
        const next = (j + 1) % this.sides;
        const a = previous * this.sides + j, b = previous * this.sides + next;
        const c = index * this.sides + j, d = index * this.sides + next;
        // The normal points outwards for the side/radial basis above.
        for (const value of [a, c, b, b, c, d]) this.indices.setX(this.indexCount++, value);
      }
    }
  }
  end(count: number) {
    this.mesh.visible = this.indexCount > 0;
    this.mesh.geometry.setDrawRange(0, this.indexCount);
    for (const attribute of [this.positions, this.normals]) {
      attribute.clearUpdateRanges(); attribute.addUpdateRange(0, Math.max(1, count * this.sides * 3)); attribute.needsUpdate = true;
    }
    this.indices.clearUpdateRanges(); this.indices.addUpdateRange(0, Math.max(1, this.indexCount)); this.indices.needsUpdate = true;
  }
}

/** Art-directed viscous flow on the actual mesh, not a full volumetric fluid solver. */
export class Confections {
  private readonly strokes: Stroke[] = [];
  private readonly packets: Packet[] = [];
  private readonly sprinkles: Sprinkle[] = [];
  private readonly droplets: Droplet[] = [];
  private readonly caps = new Map<Sauce, THREE.InstancedMesh>();
  private readonly trails = new Map<Sauce, Ribbon>();
  private readonly streams = new Map<Sauce, Ribbon>();
  private readonly beads = new Map<Sauce, THREE.InstancedMesh>();
  private readonly sprinkleMesh: THREE.InstancedMesh;
  private readonly surface = new ConfectionSurface();
  private readonly dirtySauces = new Set<Sauce>(SAUCES);
  private active: Stroke | null = null;
  private target: SurfacePoint | null = null;
  private emitterAge = 0;
  private nextId = 0;
  private clock = 0;
  private surfaceDirty = true;
  private streamsDirty = true;
  private beadsDirty = true;
  private sprinklesDirty = true;
  private moving = false;
  private collisionCursor = 0;
  private secondaryImpacts = 0;
  private readonly rebuilds = { surface: 0, streams: 0, beads: 0, sprinkles: 0 };
  private readonly dummy = new THREE.Object3D();
  private readonly tangent = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly center = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();

  constructor(scene: THREE.Scene, private readonly project: SurfaceProjector, private readonly reducedMotion: boolean, private readonly onImpact: () => void, private readonly onLimit: () => void, private readonly trace: SurfaceTrace = () => null) {
    const geometry = new THREE.SphereGeometry(1, 16, 10);
    const creamGeometry = creamCapGeometry();
    for (const sauce of SAUCES) {
      const style = confectionStyle[sauce];
      const material = new THREE.MeshPhysicalMaterial({ color: style.color, roughness: style.roughness, metalness: 0, clearcoat: sauce === 'cream' ? 0.12 : 0.9, clearcoatRoughness: sauce === 'caramel' ? 0.12 : 0.22, sheen: sauce === 'cream' ? 0.3 : 0, sheenColor: new THREE.Color('#fff3dd'), sheenRoughness: 0.6, ior: 1.46 });
      const caps = new THREE.InstancedMesh(sauce === 'cream' ? creamGeometry : geometry, material, MAX_NODES);
      caps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      caps.count = 0; caps.visible = false; caps.castShadow = true; caps.receiveShadow = true; caps.frustumCulled = false;
      caps.name = `${sauce}-rounded-caps`;
      this.caps.set(sauce, caps);
      const trail = new Ribbon(material, MAX_NODES, sauce === 'cream' ? 24 : 12, sauce === 'cream');
      const stream = new Ribbon(material, MAX_PACKETS * 4, sauce === 'cream' ? 18 : 10, sauce === 'cream');
      trail.mesh.name = `${sauce}-surface-ribbon`;
      stream.mesh.name = `${sauce}-pouring-thread`;
      this.trails.set(sauce, trail); this.streams.set(sauce, stream);
      const beads = new THREE.InstancedMesh(geometry, material, 96);
      beads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      beads.count = 0; beads.visible = false; beads.frustumCulled = false; beads.castShadow = true;
      beads.name = `${sauce}-falling-beads`;
      this.beads.set(sauce, beads);
      scene.add(caps, trail.mesh, stream.mesh, beads);
    }
    this.sprinkleMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.011, 0.052, 4, 6), new THREE.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.3 }), MAX_SPRINKLES);
    this.sprinkleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sprinkleMesh.count = 0; this.sprinkleMesh.visible = false; this.sprinkleMesh.castShadow = true; this.sprinkleMesh.frustumCulled = false;
    this.sprinkleMesh.name = 'falling-sprinkles';
    scene.add(this.sprinkleMesh);
  }

  get strokeCount() { return this.strokes.length; }
  get hasDecorations() { return this.strokes.length > 0; }

  begin(tool: Confection, target: SurfacePoint) {
    this.end();
    if (this.count(tool) >= (tool === 'sprinkles' ? MAX_SPRINKLES - 7 : MAX_NODES - 8)) { this.onLimit(); return; }
    this.active = { id: ++this.nextId, tool, nodes: [], flow: null, last: null, lastSplash: -1 };
    this.strokes.push(this.active);
    this.setTarget(target);
    this.emitterAge = 0;
    this.emit();
  }
  setTarget(target: SurfacePoint | null) {
    this.target = target ? { point: target.point.clone(), normal: target.normal.clone() } : null;
  }
  end() { this.active = null; this.target = null; }

  private count(tool: Confection) {
    if (tool === 'sprinkles') return this.sprinkles.length;
    return this.strokes.reduce((sum, stroke) => sum + (stroke.tool === tool ? stroke.nodes.length : 0), 0) + this.packets.filter(packet => packet.stroke.tool === tool).length;
  }

  private emit() {
    if (!this.active || !this.target) return;
    const stroke = this.active, target = this.target;
    if (this.count(stroke.tool) >= (stroke.tool === 'sprinkles' ? MAX_SPRINKLES - 7 : MAX_NODES - 8)) { this.onLimit(); return; }
    if (stroke.tool !== 'sprinkles' && stroke.last && stroke.last.amount >= MAX_POOL_AMOUNT && stroke.last.base.point.distanceTo(target.point) < confectionStyle[stroke.tool].width * 0.48) { this.onLimit(); return; }
    if (stroke.tool === 'sprinkles') {
      this.tangent.crossVectors(target.normal, Math.abs(target.normal.y) > 0.9 ? Z : UP).normalize();
      this.side.crossVectors(target.normal, this.tangent).normalize();
      for (let i = 0; i < 7; i++) {
        const point = target.point.clone().addScaledVector(this.tangent, (Math.random() - 0.5) * 0.24).addScaledVector(this.side, (Math.random() - 0.5) * 0.24);
        const base = this.project(point, target.normal) ?? target;
        const surface = this.surface.sample(base, stroke.id);
        const source = surface.point.clone().addScaledVector(surface.normal, 0.12).addScaledVector(UP, 0.55 + Math.random() * 0.22);
        this.sprinkles.push({ stroke, source, base: { point: base.point.clone(), normal: base.normal.clone() }, target: surface, position: source.clone(), age: this.reducedMotion ? 2 : 0, duration: 0.3 + Math.random() * 0.09, angle: Math.random() * Math.PI * 2, color: new THREE.Color(sprinkleColors[Math.floor(Math.random() * sprinkleColors.length)]), size: 0.85 + Math.random() * 0.3 });
      }
      if (this.reducedMotion) this.onImpact();
      this.sprinklesDirty = true;
    } else if (this.reducedMotion) this.land(stroke, target, 0.34);
    else if (this.packets.length < MAX_PACKETS) {
      const cream = stroke.tool === 'cream';
      const supported = this.surface.sample(target, stroke.id + 1);
      const source = supported.point.clone().addScaledVector(supported.normal, cream ? 0.095 : 0.16).addScaledVector(UP, cream ? 0.27 : 0.72);
      const height = source.y - supported.point.y;
      const duration = (Math.sqrt(0.55 * 0.55 + 2 * 9.81 * height) - 0.55) / 9.81;
      this.packets.push({ stroke, source, target: { point: target.point.clone(), normal: target.normal.clone() }, end: supported, position: source.clone(), age: 0, duration, radius: confectionStyle[stroke.tool].nozzle });
      this.streamsDirty = true;
      this.beadsDirty = true;
    }
  }

  private addNode(stroke: Stroke, target: SurfacePoint, amount: number, previous: Node | null) {
    const supported = this.surface.sample(target, stroke.id);
    const node: Node = { base: { point: target.point.clone(), normal: target.normal.clone() }, layer: stroke.id, ...supported, amount, age: this.reducedMotion ? 10 : 0, previous, next: null, width: 0, height: 0, ring: 0 };
    if (previous) previous.next = node;
    stroke.nodes.push(node);
    this.surfaceDirty = true;
    if (stroke.tool !== 'sprinkles') this.dirtySauces.add(stroke.tool);
    return node;
  }

  private land(stroke: Stroke, target: SurfacePoint, amount: number) {
    if (stroke.tool === 'sprinkles') return;
    const style = confectionStyle[stroke.tool];
    const previous = stroke.last;
    const distance = previous?.base.point.distanceTo(target.point) ?? Infinity;
    let node: Node;
    if (previous && distance < style.width * 0.48 && previous.base.normal.dot(target.normal) > 0.88) {
      previous.amount = Math.min(MAX_POOL_AMOUNT, previous.amount + amount);
      // A continuous pour grows a pool, rather than stacking identical flat stamps.
      previous.age = this.reducedMotion ? 10 : Math.min(previous.age, 0.5);
      node = previous;
    } else {
      let linked = previous && distance < 0.42 && previous.base.normal.dot(target.normal) > 0.4 ? previous : null;
      // Resample fast pointer movement onto the mesh; never bridge an empty gap.
      if (linked && distance > 0.065) {
        const steps = Math.min(6, Math.ceil(distance / 0.05));
        for (let i = 1; i < steps; i++) {
          this.point.lerpVectors(previous!.base.point, target.point, i / steps);
          this.normal.lerpVectors(previous!.base.normal, target.normal, i / steps).normalize();
          const surface = this.project(this.point, this.normal);
          if (!surface || this.count(stroke.tool) >= MAX_NODES - 8) { linked = null; break; }
          linked = this.addNode(stroke, surface, amount, linked);
        }
      }
      node = this.addNode(stroke, target, amount, linked);
      stroke.last = node;
    }
    if (!this.reducedMotion && style.mobility && node.normal.y < 0.94 && (!stroke.flow || node.point.distanceTo(stroke.flow.node.point) > 0.13)) {
      stroke.flow = { node, reservoir: node, velocity: new THREE.Vector3(), age: 0, elapsed: 0, travelled: 0 };
    }
    if (!this.reducedMotion && stroke.tool !== 'cream' && this.clock - stroke.lastSplash > 0.17) {
      const profile = depositProfile(stroke.tool, node.amount, node.age);
      this.splash(stroke, { point: node.point.clone().addScaledVector(node.normal, profile.height * 1.55 + 0.002), normal: node.normal });
      stroke.lastSplash = this.clock;
    }
    this.onImpact();
    this.surfaceDirty = true;
    this.dirtySauces.add(stroke.tool);
  }

  private splash(stroke: Stroke, target: SurfacePoint) {
    this.tangent.crossVectors(target.normal, Math.abs(target.normal.y) > 0.9 ? Z : UP).normalize();
    this.side.crossVectors(target.normal, this.tangent).normalize();
    const count = stroke.tool === 'caramel' ? 3 : 2;
    for (let i = 0; i < count && this.droplets.length < 90; i++) {
      const velocity = target.normal.clone().multiplyScalar(0.25 + Math.random() * 0.22).addScaledVector(this.tangent, (Math.random() - 0.5) * 0.55).addScaledVector(this.side, (Math.random() - 0.5) * 0.55);
      const position = target.point.clone().addScaledVector(target.normal, 0.025);
      this.droplets.push({ stroke, position, traceFrom: position.clone(), origin: target.point.clone(), normal: target.normal.clone(), velocity, age: 0, radius: 0.006 + Math.random() * 0.007, amount: 0.008, runoff: false });
    }
    this.beadsDirty = true;
  }

  private updateFlows(dt: number) {
    let projections = 4;
    for (const stroke of this.strokes) {
      const flow = stroke.flow;
      if (!flow || stroke.tool === 'sprinkles') continue;
      flow.age += dt; flow.elapsed += dt;
      if (flow.age > 3.6 || flow.travelled > 0.7 || this.count(stroke.tool) >= MAX_NODES - 8) { stroke.flow = null; continue; }
      if (flow.elapsed < 1 / 15 || projections <= 0) continue;
      projections--;
      const step = Math.min(flow.elapsed, 0.1);
      flow.elapsed = 0;
      const amount = Math.max(0.035, 0.085 * (1 - flow.age / 4));
      if (flow.reservoir.amount < amount + 0.12) { stroke.flow = null; continue; }
      surfaceVelocity(flow.velocity, flow.node.base.normal, stroke.tool, step, flow.velocity);
      this.point.copy(flow.node.base.point).addScaledVector(flow.velocity, step);
      if (this.point.distanceToSquared(flow.node.base.point) < 0.000015) { flow.elapsed = step; continue; }
      const surface = this.project(this.point, flow.node.base.normal);
      if (surface && surface.point.y <= flow.node.base.point.y + 0.005 && surface.point.distanceTo(flow.node.base.point) < 0.13 && surface.normal.dot(flow.node.base.normal) > 0.2) {
        flow.travelled += flow.node.base.point.distanceTo(surface.point);
        // A thin downhill rivulet is connected to its source and tapers as it drains.
        flow.reservoir.amount -= amount;
        flow.node = this.addNode(stroke, surface, amount, flow.node);
      } else {
        if (!surface && this.droplets.length < 90) {
          const position = flow.node.point.clone().addScaledVector(flow.node.normal, 0.025);
          flow.reservoir.amount -= amount;
          this.droplets.push({ stroke, position, traceFrom: position.clone(), origin: flow.node.point.clone(), normal: flow.node.normal.clone(), velocity: flow.velocity.clone(), age: 0, radius: 0.025, amount, runoff: true });
          this.beadsDirty = true;
        }
        stroke.flow = null;
      }
    }
  }

  update(dt: number) {
    dt = Math.max(0, Math.min(dt, 0.05));
    this.clock += dt;
    let moving = false;
    if (this.active && this.target) {
      this.emitterAge += dt;
      const interval = this.active.tool === 'sprinkles' ? 0.16 : 1 / 50;
      for (let n = 0; this.emitterAge >= interval && n < 4; n++) { this.emitterAge -= interval; this.emit(); }
      moving = true;
    }
    for (let i = 0; i < this.packets.length;) {
      const packet = this.packets[i];
      packet.age += dt;
      packet.end = this.surface.sample(packet.target, packet.stroke.id + 1);
      flightPosition(packet.source, packet.end.point, packet.duration, packet.age, packet.position);
      if (packet.age >= packet.duration) { this.land(packet.stroke, packet.target, 0.34); this.packets.splice(i, 1); }
      else i++;
      moving = true;
      this.streamsDirty = true;
      this.beadsDirty = true;
    }
    for (const sprinkle of this.sprinkles) {
      if (sprinkle.age > sprinkle.duration + 0.25) continue;
      const wasAirborne = sprinkle.age < sprinkle.duration;
      sprinkle.age += dt;
      if (wasAirborne && sprinkle.age >= sprinkle.duration) this.onImpact();
      moving = true;
      this.sprinklesDirty = true;
    }
    if (!this.reducedMotion) this.updateFlows(dt);
    for (const stroke of this.strokes) {
      if (stroke.flow) moving = true;
      for (const node of stroke.nodes) if (node.age < 5) { node.age += dt; moving = true; this.surfaceDirty = true; }
    }
    // A rotating collision budget bounds raycasts even during a long pour.
    // Every drop keeps its last traced position, so skipped frames cannot tunnel.
    const checked = new Set<Droplet>();
    for (let i = 0; i < Math.min(6, this.droplets.length); i++) checked.add(this.droplets[(this.collisionCursor + i) % this.droplets.length]);
    this.collisionCursor += checked.size;
    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const drop = this.droplets[i];
      drop.age += dt;
      drop.velocity.addScaledVector(GRAVITY, dt);
      drop.position.addScaledVector(drop.velocity, dt);
      const contact = checked.has(drop) ? this.trace(drop.traceFrom, drop.position) : null;
      if (checked.has(drop)) drop.traceFrom.copy(drop.position);
      const insidePlate = drop.position.x * drop.position.x + drop.position.z * drop.position.z < 2.08 * 2.08;
      if (contact) {
        this.secondaryImpacts++;
        if (this.count(drop.stroke.tool) < MAX_NODES) this.addNode(drop.stroke, contact, drop.amount, null);
        this.droplets.splice(i, 1);
      } else if (drop.runoff && drop.position.y <= 0.199 && insidePlate) {
        const point = drop.position.clone(); point.y = 0.199;
        if (this.count(drop.stroke.tool) < MAX_NODES) this.addNode(drop.stroke, { point, normal: UP }, drop.amount, null);
        this.droplets.splice(i, 1);
      } else if (drop.age > (drop.runoff ? 2.2 : 0.8) || drop.position.y < -0.1) this.droplets.splice(i, 1);
      moving = true;
      this.beadsDirty = true;
    }
    const changed = this.surfaceDirty || this.streamsDirty || this.beadsDirty || this.sprinklesDirty;
    if (changed) this.build();
    this.moving = moving;
    return changed;
  }

  private build() {
    if (this.surfaceDirty) this.buildSurfaces();
    if (this.streamsDirty) this.buildStreams();
    if (this.beadsDirty) this.buildBeads();
    if (this.sprinklesDirty) this.buildSprinkles();
    this.surfaceDirty = this.streamsDirty = this.beadsDirty = this.sprinklesDirty = false;
  }

  private prepareSurface() {
    this.surface.clear();
    // Chronological insertion makes every layer follow the settling layer below,
    // without allowing a stroke to inflate by repeatedly supporting itself.
    for (const stroke of this.strokes) {
      if (stroke.tool === 'sprinkles') continue;
      for (const node of stroke.nodes) {
        const profile = depositProfile(stroke.tool, node.amount, node.age);
        const growth = this.reducedMotion ? 1 : Math.max(0.06, THREE.MathUtils.smoothstep(node.age, 0, 0.09));
        const width = profile.width * growth, height = profile.height * growth;
        const supported = this.surface.sample(node.base, stroke.id);
        if (Math.abs(node.width - width) > 1e-7 || Math.abs(node.height - height) > 1e-7 || node.point.distanceToSquared(supported.point) > 1e-12 || node.normal.distanceToSquared(supported.normal) > 1e-10) this.dirtySauces.add(stroke.tool);
        node.width = width; node.height = height;
        node.point.copy(supported.point); node.normal.copy(supported.normal);
      }
      for (const node of stroke.nodes) this.surface.add(node);
    }
    for (const sprinkle of this.sprinkles) {
      const target = this.surface.sample(sprinkle.base, sprinkle.stroke.id);
      if (sprinkle.target.point.distanceToSquared(target.point) > 1e-12 || sprinkle.target.normal.distanceToSquared(target.normal) > 1e-10) this.sprinklesDirty = true;
      sprinkle.target = target;
    }
  }

  private buildSurfaces() {
    this.prepareSurface();
    for (const sauce of SAUCES) {
      if (!this.dirtySauces.has(sauce)) continue;
      this.rebuilds.surface++;
      const ribbon = this.trails.get(sauce)!, caps = this.caps.get(sauce)!;
      ribbon.begin(); caps.count = 0;
      let ring = 0;
      for (const stroke of this.strokes) {
        if (stroke.tool !== sauce) continue;
        for (const node of stroke.nodes) {
          if (ring >= MAX_NODES) break;
          const next = node.next;
          if (next && node.previous) this.tangent.subVectors(next.point, node.previous.point);
          else if (next) this.tangent.subVectors(next.point, node.point);
          else if (node.previous) this.tangent.subVectors(node.point, node.previous.point);
          else this.tangent.crossVectors(node.normal, Math.abs(node.normal.y) > 0.9 ? Z : UP);
          this.tangent.addScaledVector(node.normal, -this.tangent.dot(node.normal)).normalize();
          if (this.tangent.lengthSq() < 0.1) this.tangent.crossVectors(node.normal, Z).normalize();
          this.center.copy(node.point).addScaledVector(node.normal, node.height * 0.55 + 0.002);
          ribbon.ring(ring, this.center, this.tangent, node.normal, node.width, node.height, node.previous?.ring ?? null);
          node.ring = ring++;
          // Rounded end caps and pools; the connected middle is one continuous mesh.
          if (!node.previous || !next || node.amount > 1.1) {
            this.dummy.position.copy(this.center);
            this.dummy.quaternion.setFromUnitVectors(Z, node.normal);
            this.dummy.scale.set(node.width, node.width, node.height);
            this.dummy.updateMatrix();
            caps.setMatrixAt(caps.count++, this.dummy.matrix);
          }
        }
      }
      ribbon.end(ring);
      caps.visible = caps.count > 0;
      caps.instanceMatrix.needsUpdate = true;
    }
    this.dirtySauces.clear();
  }

  private buildStreams() {
    this.rebuilds.streams++;
    for (const sauce of SAUCES) {
      const stream = this.streams.get(sauce)!;
      stream.begin(); let ring = 0;
      let lastPacket: Packet | undefined;
      for (let i = 0; i < this.packets.length; i++) {
        const packet = this.packets[i];
        if (packet.stroke.tool !== sauce) continue;
        const linked = lastPacket?.stroke === packet.stroke && lastPacket.position.distanceTo(packet.position) < 0.25;
        let previous: number | null = linked ? ring - 1 : null;
        // Keep a wet contact at the bottom of an established stream. The first
        // falling packet still travels through the air instead of teleporting.
        if (!linked && packet.duration - packet.age < 0.025 && packet.position.distanceToSquared(packet.end.point) > 1e-8) {
          this.streamRing(stream, ring, packet, packet.duration, packet.end.point, null, 1.35);
          previous = ring++;
        }
        this.streamRing(stream, ring, packet, packet.age, packet.position, previous);
        lastPacket = packet; ring++;
        // An active pour reaches the nozzle continuously; after release the
        // upper end drains away with its last packet, rather than vanishing.
        if (this.packets[i + 1]?.stroke !== packet.stroke && this.active === packet.stroke && this.target && packet.position.distanceToSquared(packet.source) > 1e-8) {
          this.streamRing(stream, ring, packet, 0, packet.source, ring - 1);
          ring++;
        }
      }
      stream.end(ring);
    }
  }

  private streamRing(stream: Ribbon, ring: number, packet: Packet, age: number, point: THREE.Vector3, previous: number | null, flare = 1) {
    // The linked order is bottom-to-top, opposite to the falling velocity.
    this.tangent.subVectors(packet.end.point, packet.source).divideScalar(packet.duration).addScaledVector(GRAVITY, age - packet.duration * 0.5).normalize().negate();
    this.normal.crossVectors(this.tangent, Z).cross(this.tangent).normalize();
    if (this.normal.lengthSq() < 0.1) this.normal.set(0, 1, 0);
    const radius = packet.radius * Math.sqrt(0.55 / (0.55 + age * 9.81)) * flare;
    stream.ring(ring, point, this.tangent, this.normal, radius, radius, previous);
  }

  private buildBeads() {
    this.rebuilds.beads++;
    for (const sauce of SAUCES) {
      const beads = this.beads.get(sauce)!;
      beads.count = 0;
      for (const drop of this.droplets) {
        if (drop.stroke.tool !== sauce || beads.count >= 96) continue;
        this.dummy.position.copy(drop.position);
        this.dummy.quaternion.setFromUnitVectors(UP, this.tangent.copy(drop.velocity).normalize());
        this.dummy.scale.set(drop.radius, drop.radius * (1 + Math.min(2.2, drop.velocity.length() * 0.35)), drop.radius);
        this.dummy.updateMatrix(); beads.setMatrixAt(beads.count++, this.dummy.matrix);
      }
      for (let i = 0; i < this.packets.length && beads.count < 96; i++) {
        const packet = this.packets[i];
        if (packet.stroke.tool !== sauce) continue;
        const previous = this.packets[i - 1], next = this.packets[i + 1];
        if (previous?.stroke === packet.stroke && next?.stroke === packet.stroke) continue;
        // A quick tap produces a visible falling drop even without enough
        // packets to form a ribbon. These also round off the stream's ends.
        const radius = packet.radius * Math.sqrt(0.55 / (0.55 + packet.age * 9.81));
        this.tangent.subVectors(packet.end.point, packet.source).divideScalar(packet.duration).addScaledVector(GRAVITY, packet.age - packet.duration * 0.5).normalize();
        this.dummy.position.copy(packet.position);
        this.dummy.quaternion.setFromUnitVectors(UP, this.tangent);
        this.dummy.scale.set(radius, radius * 1.65, radius);
        this.dummy.updateMatrix(); beads.setMatrixAt(beads.count++, this.dummy.matrix);
      }
      beads.visible = beads.count > 0;
      beads.instanceMatrix.needsUpdate = true;
    }
  }

  private buildSprinkles() {
    this.rebuilds.sprinkles++;
    this.sprinkleMesh.count = this.sprinkles.length;
    for (let i = 0; i < this.sprinkles.length; i++) {
      const sprinkle = this.sprinkles[i];
      const t = sprinkle.age - sprinkle.duration;
      flightPosition(sprinkle.source, sprinkle.target.point, sprinkle.duration, sprinkle.age, sprinkle.position);
      const bounce = t > 0 && t < 0.18 ? 0.035 * Math.sin(t / 0.18 * Math.PI) * Math.exp(-t * 5) : 0;
      this.dummy.position.copy(sprinkle.position).addScaledVector(sprinkle.target.normal, 0.014 + bounce);
      this.dummy.quaternion.setFromUnitVectors(Z, sprinkle.target.normal);
      this.dummy.rotateZ(sprinkle.angle + (t < 0 ? t * 13 : 0));
      if (t < 0) this.dummy.rotateX(t * 9);
      this.dummy.scale.setScalar(sprinkle.size); this.dummy.updateMatrix();
      this.sprinkleMesh.setMatrixAt(i, this.dummy.matrix);
      this.sprinkleMesh.setColorAt(i, sprinkle.color);
    }
    this.sprinkleMesh.visible = this.sprinkles.length > 0;
    this.sprinkleMesh.instanceMatrix.needsUpdate = true;
    if (this.sprinkleMesh.instanceColor) this.sprinkleMesh.instanceColor.needsUpdate = true;
  }

  restore(strokeCount: number) {
    this.end();
    this.strokes.length = Math.min(strokeCount, this.strokes.length);
    const keep = new Set(this.strokes);
    for (const list of [this.packets, this.sprinkles, this.droplets]) {
      for (let i = list.length - 1; i >= 0; i--) if (!keep.has(list[i].stroke)) list.splice(i, 1);
    }
    this.surfaceDirty = this.streamsDirty = this.beadsDirty = this.sprinklesDirty = true;
    for (const sauce of SAUCES) this.dirtySauces.add(sauce);
    this.update(0);
  }
  clear() { this.restore(0); }

  /** Capture the settled result, including material that is still in flight. */
  settle() {
    this.end();
    for (const packet of this.packets) this.land(packet.stroke, packet.target, 0.34);
    this.packets.length = 0; this.droplets.length = 0;
    for (const stroke of this.strokes) { stroke.flow = null; for (const node of stroke.nodes) node.age = 10; }
    for (const sprinkle of this.sprinkles) sprinkle.age = 10;
    this.surfaceDirty = this.streamsDirty = this.beadsDirty = this.sprinklesDirty = true;
    this.update(0);
  }

  getDiagnostics() {
    const decorations = Object.fromEntries([...SAUCES, 'sprinkles' as const].map(tool => [tool, this.count(tool)]));
    return { decorations, fluid: { strokes: this.strokes.length, airborne: this.packets.length + this.sprinkles.filter(sprinkle => sprinkle.age < sprinkle.duration).length, splashes: this.droplets.length, flowing: this.strokes.filter(stroke => stroke.flow).length, moving: this.moving, surfaceNodes: this.strokes.reduce((sum, stroke) => sum + stroke.nodes.length, 0), streamVertices: [...this.streams.values()].reduce((sum, ribbon) => sum + ribbon.mesh.geometry.drawRange.count, 0), layeredNodes: this.strokes.reduce((sum, stroke) => sum + stroke.nodes.filter(node => node.point.distanceToSquared(node.base.point) > 1e-6).length, 0), secondaryImpacts: this.secondaryImpacts, rebuilds: { ...this.rebuilds }, viscosity: { chocolate: confectionStyle.chocolate.mobility, cream: confectionStyle.cream.mobility, caramel: confectionStyle.caramel.mobility } } };
  }
}
