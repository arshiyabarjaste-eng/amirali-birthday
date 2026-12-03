import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Confections, type SurfacePoint } from './confections';
import { FOOT_ASSET } from './foot-asset';
import { FootMaterial } from './foot-material';

export type Tool = 'chocolate' | 'cream' | 'caramel' | 'sprinkles' | 'polish';
export type StudioState = { mode: 'rotate' | 'decorate'; tool: Tool; canUndo: boolean; hasDecorations: boolean };
type SurfaceHit = THREE.Intersection<THREE.Mesh>;
type Snapshot = { strokes: number; nailColor: string | null };

export class BirthdayScene {
  private readonly scene = new THREE.Scene();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly softwareRendering: boolean;
  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;
  private disposed = false;
  private readonly camera = new THREE.PerspectiveCamera(35, 1, 0.1, 80);
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly footMeshes: THREE.Mesh[] = [];
  private readonly confections: Confections;
  private readonly surfaceRay = new THREE.Raycaster();
  private readonly footMaterials: FootMaterial[] = [];
  private readonly history: Snapshot[] = [];
  private modelBounds: THREE.Box3 | null = null;
  private readonly cameraHome = new THREE.Vector3(4.5, 3.9, 6.2);
  private readonly targetHome = new THREE.Vector3(0, 1.65, 0);
  private originalTriangles = 0;
  private smoothedTriangles = 0;
  private cameraTransition: { start: number; duration: number; from: THREE.Vector3; to: THREE.Vector3; fromTarget: THREE.Vector3; toTarget: THREE.Vector3 } | null = null;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private orbitActive = false;
  private mode: 'rotate' | 'decorate' = 'rotate';
  private tool: Tool = 'chocolate';
  private nailColor = '#ad3446';
  private appliedNailColor: string | null = null;
  private pendingSnapshot: Snapshot | null = null;
  private pointerDown = false;
  private activePointer: number | null = null;
  private lastFrame = 0;
  private lastHit: SurfaceHit | null = null;
  private loaded = false;
  private visible = true;
  private dirty = true;
  private renderUntil = 0;
  private limitNotified = false;
  private readonly normalMatrix = new THREE.Matrix3();

  constructor(private readonly mount: HTMLElement, private readonly onChange: (state: StudioState) => void, private readonly notify: (message: string) => void, private readonly onInteract: (kind: 'rotate' | 'decorate' | 'polish') => void = () => {}) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    const gl = this.renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const backend = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : '';
    this.softwareRendering = /swiftshader|llvmpipe|software/i.test(backend);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.softwareRendering ? 1 : innerWidth < 700 ? 1.75 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    this.renderer.setClearColor('#0e1319', 1);
    this.scene.fog = new THREE.FogExp2('#0e1319', 0.048);
    this.mount.append(this.renderer.domElement);
    this.renderer.domElement.setAttribute('aria-label', 'صحنهٔ تعاملی سه‌بعدی تولد');
    this.camera.position.copy(this.cameraHome);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.targetHome);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.enablePan = false;
    this.controls.minDistance = 4.8;
    this.controls.maxDistance = 12;
    this.controls.minPolarAngle = 0.2;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.rotateSpeed = 0.7;
    this.controls.addEventListener('change', () => { this.dirty = true; if (this.loaded && this.orbitActive) this.onInteract('rotate'); });
    this.controls.addEventListener('start', () => { this.orbitActive = true; this.cameraTransition = null; this.renderUntil = performance.now() + 1600; });
    this.controls.addEventListener('end', () => { this.orbitActive = false; this.renderUntil = performance.now() + 1000; });
    this.controls.update();
    this.buildLighting();
    this.buildStage();
    this.confections = new Confections(this.scene, this.projectSurface, this.reducedMotion, () => { this.onInteract('decorate'); this.dirty = true; }, () => {
      if (!this.limitNotified) { this.notify('شاهکارت حسابی پُر شده! عکس بگیر یا یک بوم تازه باز کن.'); this.limitNotified = true; }
    }, this.traceSurface);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.mount);
    this.intersectionObserver = new IntersectionObserver((entries) => {
      // Hidden preloading and the reveal can arrive in the same delivery. The
      // first entry may still describe display:none; the newest one wins.
      const latest = entries[entries.length - 1];
      if (latest) { this.visible = latest.isIntersecting; this.dirty = true; }
    }, { rootMargin: '150px' });
    this.intersectionObserver.observe(this.mount);
    this.mount.addEventListener('pointerdown', this.onPointerDown);
    this.mount.addEventListener('pointermove', this.onPointerMove);
    this.mount.addEventListener('pointerup', this.onPointerEnd);
    this.mount.addEventListener('pointercancel', this.onPointerEnd);
    this.mount.addEventListener('lostpointercapture', this.onPointerEnd);
    window.addEventListener('blur', this.finishStroke);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.resize();
    this.renderer.setAnimationLoop(this.animate);
    this.emit();
  }

  private buildLighting() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.05).texture;
    this.scene.environmentIntensity = 0.38;
    room.dispose();
    pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight('#c6dcf7', '#261b16', 0.52));
    const key = new THREE.DirectionalLight('#ffe5cb', 3.05);
    key.position.set(-3.5, 6, 5);
    key.castShadow = true;
    const shadowSize = this.softwareRendering ? 512 : innerWidth < 700 ? 1024 : 2048;
    key.shadow.mapSize.set(shadowSize, shadowSize);
    key.shadow.radius = 3;
    key.shadow.blurSamples = this.softwareRendering ? 4 : 6;
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 6, bottom: -4, near: 0.5, far: 18 });
    key.shadow.normalBias = 0.025;
    key.shadow.bias = -0.0003;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight('#a0b9db', 1.3);
    fill.position.set(4, 3, -4);
    this.scene.add(fill);
    const edge = new THREE.DirectionalLight('#d7a96a', 2.2);
    edge.position.set(-5, 3, -2);
    this.scene.add(edge);
  }

  private buildStage() {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.12, 2.22, 0.22, 128), new THREE.MeshPhysicalMaterial({ color: '#171c24', metalness: 0.55, roughness: 0.27, clearcoat: 0.5 }));
    base.position.y = 0.015;
    base.receiveShadow = true;
    base.castShadow = true;
    this.scene.add(base);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.08, 2.1, 0.09, 128), new THREE.MeshPhysicalMaterial({ color: '#31353a', metalness: 0.35, roughness: 0.32, clearcoat: 0.55 }));
    plate.position.y = 0.15;
    plate.receiveShadow = true;
    this.scene.add(plate);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.105, 0.013, 10, 128), new THREE.MeshStandardMaterial({ color: '#c6a16c', metalness: 0.8, roughness: 0.23, emissive: '#bd8c49', emissiveIntensity: 0.55 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.125;
    this.scene.add(rim);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#10151c', metalness: 0.18, roughness: 0.5 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.08;
    floor.receiveShadow = true;
    this.scene.add(floor);
    // A soft contact shadow keeps the scene grounded without a heavy postprocessing pass.
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = shadowCanvas.height = 128;
    const context = shadowCanvas.getContext('2d')!;
    const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 64);
    gradient.addColorStop(0, '#000000e0'); gradient.addColorStop(0.65, '#00000070'); gradient.addColorStop(1, '#00000000');
    context.fillStyle = gradient; context.fillRect(0, 0, 128, 128);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(6.1, 5.3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.065;
    this.scene.add(shadow);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.009, 8, 160), new THREE.MeshBasicMaterial({ color: '#4e493d', transparent: true, opacity: 0.4 }));
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.065;
    this.scene.add(halo);
  }

  async load() {
    const { scene: source } = await new GLTFLoader().loadAsync(FOOT_ASSET.url);
    const materials = new Map<THREE.Material, FootMaterial>();
    const replaced = new Set<THREE.Material>();
    const unusedTextures = new Set<THREE.Texture>();
    const anisotropy = Math.min(this.renderer.capabilities.getMaxAnisotropy(), 8);
    const foot = new THREE.Group();
    foot.name = FOOT_ASSET.name;
    source.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const geometry = object.geometry;
      if (!geometry.getAttribute('uv') || !geometry.getAttribute('normal')) throw new Error('The PBR foot requires its original UVs and normals.');
      this.originalTriangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
      const convert = (original: THREE.Material) => {
        if (!(original instanceof THREE.MeshStandardMaterial)) throw new Error('The new foot asset must have a PBR material.');
        let editable = materials.get(original);
        if (!editable) {
          editable = new FootMaterial(original, anisotropy);
          materials.set(original, editable); this.footMaterials.push(editable);
          for (const texture of [original.map, original.roughnessMap, original.metalnessMap]) if (texture && texture !== original.normalMap) unusedTextures.add(texture);
          replaced.add(original);
        }
        return editable.material;
      };
      object.material = Array.isArray(object.material) ? object.material.map(convert) : convert(object.material);
      object.castShadow = true; object.receiveShadow = true;
      this.footMeshes.push(object);
    });
    if (!this.footMeshes.length) throw new Error('The new GLB asset contains no mesh.');
    // This model already carries its own detail and normals; subdividing it
    // like the former low-poly FBX would alter the supplied shape and UV fit.
    this.smoothedTriangles = this.originalTriangles;
    unusedTextures.forEach(texture => texture.dispose());
    replaced.forEach(material => material.dispose());
    foot.add(source);
    foot.rotation.y = FOOT_ASSET.rotationY;
    const bounds = new THREE.Box3().setFromObject(foot);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const scale = 3.55 / Math.max(size.x, size.y, size.z);
    foot.scale.setScalar(scale);
    foot.position.set(-center.x * scale, 0.21 - bounds.min.y * scale, -center.z * scale);
    this.scene.add(foot);
    this.scene.updateMatrixWorld(true);
    this.modelBounds = new THREE.Box3().setFromObject(foot);
    this.loaded = true;
    this.renderUntil = performance.now() + 1200;
    this.dirty = true;
    this.emit();
  }

  private repaintTexture() {
    for (const material of this.footMaterials) material.setNailColor(this.appliedNailColor);
    this.dirty = true;
  }

  private resize() {
    const { width, height } = this.mount.getBoundingClientRect();
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.fov = width < 430 ? 39 : 35;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.dirty = true;
  }

  private onVisibilityChange = () => { if (document.hidden) this.finishStroke(); else this.dirty = true; };

  private emit() { this.onChange({ mode: this.mode, tool: this.tool, canUndo: this.history.length > 0, hasDecorations: this.confections.hasDecorations || !!this.appliedNailColor }); }

  setTool(tool: Tool) { this.finishStroke(); this.tool = tool; this.setMode('decorate'); }
  setMode(mode: 'rotate' | 'decorate') {
    this.finishStroke();
    this.mode = mode;
    this.controls.enabled = mode === 'rotate';
    this.renderer.domElement.style.cursor = mode === 'rotate' ? 'grab' : 'crosshair';
    this.emit();
  }
  setNailColor(color: string) { this.nailColor = color; }
  focusChapter(chapter: 'reveal' | 'decorate' | 'polish' | 'photo') {
    const views = {
      reveal: { position: this.cameraHome, target: this.targetHome },
      decorate: { position: new THREE.Vector3(3.9, 3.7, 5.8), target: new THREE.Vector3(0, 1.5, 0) },
      polish: { position: new THREE.Vector3(3.1, 2.9, 4.9), target: new THREE.Vector3(0, 1.1, 0) },
      photo: { position: this.cameraHome, target: this.targetHome },
    };
    const view = views[chapter];
    const damping = this.controls.enableDamping;
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = damping;
    if (this.reducedMotion) { this.camera.position.copy(view.position); this.controls.target.copy(view.target); this.controls.update(); this.cameraTransition = null; }
    else this.cameraTransition = { start: performance.now(), duration: 1050, from: this.camera.position.clone(), to: view.position.clone(), fromTarget: this.controls.target.clone(), toTarget: view.target.clone() };
    this.renderUntil = performance.now() + 1300;
    this.dirty = true;
  }
  resetCamera() {
    this.finishStroke();
    this.cameraTransition = null;
    // Flush any remaining orbit inertia before restoring the exact home view.
    const damping = this.controls.enableDamping;
    this.controls.enableDamping = false;
    this.controls.update();
    this.camera.position.copy(this.cameraHome);
    this.controls.target.copy(this.targetHome);
    this.controls.update();
    this.controls.enableDamping = damping;
    this.dirty = true;
  }

  private hitTest(clientX: number, clientY: number): SurfaceHit | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set((clientX - rect.left) / rect.width * 2 - 1, -(clientY - rect.top) / rect.height * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObjects(this.footMeshes, false)[0] as SurfaceHit ?? null;
  }

  private surfacePoint(hit: SurfaceHit): SurfacePoint {
    this.normalMatrix.getNormalMatrix(hit.object.matrixWorld);
    return { point: hit.point.clone(), normal: (hit.normal ?? hit.face!.normal).clone().applyMatrix3(this.normalMatrix).normalize() };
  }
  private projectSurface = (point: THREE.Vector3, normal: THREE.Vector3): SurfacePoint | null => {
    this.surfaceRay.set(point.clone().addScaledVector(normal, 0.14), normal.clone().negate());
    this.surfaceRay.near = 0; this.surfaceRay.far = 0.3;
    const hit = this.surfaceRay.intersectObjects(this.footMeshes, false)[0] as SurfaceHit | undefined;
    return hit && hit.point.distanceTo(point) < 0.11 ? this.surfacePoint(hit) : null;
  };

  private traceSurface = (from: THREE.Vector3, to: THREE.Vector3): SurfacePoint | null => {
    const direction = to.clone().sub(from), length = direction.length();
    if (length < 1e-6) return null;
    this.surfaceRay.set(from, direction.clone().divideScalar(length));
    this.surfaceRay.near = 0.0005; this.surfaceRay.far = length;
    const hit = this.surfaceRay.intersectObjects(this.footMeshes, false)[0] as SurfaceHit | undefined;
    // Sweep to the plate too; testing just the last position lets fast drops
    // cross the plate or a toe between two animation frames.
    if (from.y > 0.199 && to.y <= 0.199) {
      const fraction = (from.y - 0.199) / (from.y - to.y);
      const point = from.clone().addScaledVector(direction, fraction);
      if (point.x * point.x + point.z * point.z < 2.08 ** 2 && (!hit || length * fraction < hit.distance)) return { point, normal: new THREE.Vector3(0, 1, 0) };
    }
    return hit ? this.surfacePoint(hit) : null;
  };

  private onPointerDown = (event: PointerEvent) => {
    if (!this.loaded || this.mode !== 'decorate' || (event.pointerType === 'mouse' && event.button !== 0) || this.activePointer !== null) return;
    const hit = this.hitTest(event.clientX, event.clientY);
    if (!hit) return;
    // A deliberate brush stroke takes priority over an introductory camera move.
    this.cameraTransition = null;
    this.controls.update();
    event.preventDefault();
    this.activePointer = event.pointerId;
    this.mount.setPointerCapture(event.pointerId);
    this.pointerDown = true;
    this.lastHit = hit;
    this.pendingSnapshot = this.snapshot();
    if (this.tool === 'polish') {
      if (this.appliedNailColor !== this.nailColor) { this.appliedNailColor = this.nailColor; this.repaintTexture(); this.onInteract('polish'); }
    } else this.confections.begin(this.tool, this.surfacePoint(hit));
    this.dirty = true;
  };
  private onPointerMove = (event: PointerEvent) => {
    if (!this.pointerDown || event.pointerId !== this.activePointer) return;
    this.lastHit = this.hitTest(event.clientX, event.clientY);
    this.confections.setTarget(this.lastHit ? this.surfacePoint(this.lastHit) : null);
  };
  private onPointerEnd = (event: PointerEvent) => { if (event.pointerId === this.activePointer) this.finishStroke(); };
  private finishStroke = () => {
    this.confections.end();
    if (this.pendingSnapshot) {
      const after = this.snapshot();
      if (JSON.stringify(after) !== JSON.stringify(this.pendingSnapshot)) { this.history.push(this.pendingSnapshot); if (this.history.length > 40) this.history.shift(); }
    }
    this.pendingSnapshot = null;
    this.pointerDown = false;
    const pointer = this.activePointer;
    this.activePointer = null;
    this.lastHit = null;
    if (pointer !== null && this.mount.hasPointerCapture(pointer)) this.mount.releasePointerCapture(pointer);
    this.dirty = true;
    this.emit();
  };

  private snapshot(): Snapshot {
    return { strokes: this.confections.strokeCount, nailColor: this.appliedNailColor };
  }

  undo() {
    this.finishStroke();
    const state = this.history.pop();
    if (!state) return;
    this.confections.restore(state.strokes);
    this.appliedNailColor = state.nailColor;
    this.limitNotified = false;
    this.repaintTexture();
    this.emit();
  }
  clear() {
    this.finishStroke();
    this.history.length = 0;
    this.confections.clear();
    this.appliedNailColor = null;
    this.limitNotified = false;
    this.repaintTexture();
    this.emit();
  }

  private animate = (time: number) => {
    const dt = this.lastFrame ? (time - this.lastFrame) / 1000 : 1 / 60;
    this.lastFrame = time;
    if (this.disposed || !this.visible || document.hidden) return;
    if (this.cameraTransition) {
      const transition = this.cameraTransition;
      const progress = THREE.MathUtils.clamp((time - transition.start) / transition.duration, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      this.camera.position.lerpVectors(transition.from, transition.to, eased);
      this.controls.target.lerpVectors(transition.fromTarget, transition.toTarget, eased);
      this.camera.lookAt(this.controls.target);
      this.dirty = true;
      if (progress === 1) { this.cameraTransition = null; this.controls.update(); }
    } else if (this.controls.enabled && time < this.renderUntil) this.controls.update();
    if (this.confections.update(dt)) this.dirty = true;
    if (this.dirty || time < this.renderUntil) { this.renderer.render(this.scene, this.camera); this.dirty = false; }
  };

  async capture(): Promise<Blob> {
    this.finishStroke();
    this.confections.settle();
    if (this.cameraTransition) {
      this.camera.position.copy(this.cameraTransition.to);
      this.controls.target.copy(this.cameraTransition.toTarget);
      this.cameraTransition = null;
      this.controls.update();
    }
    await document.fonts.ready;
    const originalPixelRatio = this.renderer.getPixelRatio();
    const exportPixelRatio = Math.max(originalPixelRatio, Math.min(3.5, 1100 / this.mount.clientWidth));
    this.renderer.setPixelRatio(exportPixelRatio);
    this.renderer.render(this.scene, this.camera);
    const sceneImage = document.createElement('canvas');
    sceneImage.width = this.renderer.domElement.width;
    sceneImage.height = this.renderer.domElement.height;
    try { sceneImage.getContext('2d')!.drawImage(this.renderer.domElement, 0, 0); }
    finally { this.renderer.setPixelRatio(originalPixelRatio); this.renderer.render(this.scene, this.camera); }
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 1440;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#0b1016'; context.fillRect(0, 0, 1200, 1440);
    context.fillStyle = '#d4b37b'; context.textAlign = 'center'; context.direction = 'ltr';
    context.font = '600 19px "Manrope Variable"'; context.letterSpacing = '4px';
    context.fillText("AMIRALI'S BIRTHDAY TABLE", 600, 80);
    context.letterSpacing = '0px';
    context.direction = 'rtl'; context.font = '650 44px "Vazirmatn Variable"'; context.fillStyle = '#eee9df';
    context.fillText('شام مخصوص، فقط برای امیرعلی.', 600, 155);
    const gradient = context.createLinearGradient(0, 220, 0, 1200);
    gradient.addColorStop(0, '#0e1319'); gradient.addColorStop(1, '#0e1319');
    context.fillStyle = gradient; context.beginPath(); context.roundRect(50, 210, 1100, 1020, 32); context.fill();
    const source = sceneImage;
    const fit = Math.min(1100 / source.width, 1020 / source.height);
    const width = source.width * fit;
    const height = source.height * fit;
    context.drawImage(source, 600 - width / 2, 720 - height / 2, width, height);
    context.fillStyle = '#d4b37b'; context.font = '500 32px "Vazirmatn Variable"';
    context.fillText('چاشنی‌اش از تو، خاطره‌اش برای همیشه.', 600, 1310);
    context.fillStyle = '#858e98'; context.font = '400 18px "Vazirmatn Variable"';
    context.fillText('تولدت مبارک، امیرعلی', 600, 1363);
    return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Photo could not be encoded.')), 'image/png'));
  }

  dispose() {
    if (this.disposed) return;
    this.finishStroke();
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.controls.dispose();
    this.mount.removeEventListener('pointerdown', this.onPointerDown);
    this.mount.removeEventListener('pointermove', this.onPointerMove);
    this.mount.removeEventListener('pointerup', this.onPointerEnd);
    this.mount.removeEventListener('pointercancel', this.onPointerEnd);
    this.mount.removeEventListener('lostpointercapture', this.onPointerEnd);
    window.removeEventListener('blur', this.finishStroke);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        materials.add(material);
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
      }
    });
    if (this.scene.environment) textures.add(this.scene.environment);
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    textures.forEach((texture) => texture.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  getDiagnostics() { return { loaded: this.loaded, mode: this.mode, tool: this.tool, nailColor: this.appliedNailColor, nailMaskPixels: this.footMaterials.reduce((sum, material) => sum + material.nailMask.counts.reduce((total, count) => total + count, 0), 0), materials: this.footMaterials.map(material => material.getDiagnostics()), model: FOOT_ASSET.name, modelURL: FOOT_ASSET.url, modelBounds: this.modelBounds ? { min: this.modelBounds.min.toArray(), max: this.modelBounds.max.toArray() } : null, undoSteps: this.history.length, ...this.confections.getDiagnostics(), drawCalls: this.renderer.info.render.calls, meshes: this.footMeshes.length, camera: this.camera.position.toArray(), cameraTransitioning: !!this.cameraTransition, originalTriangles: this.originalTriangles, smoothedTriangles: this.smoothedTriangles, softwareRendering: this.softwareRendering, visible: this.visible, documentHidden: document.hidden, lastFrame: this.lastFrame, contextLost: this.renderer.getContext().isContextLost() }; }
  getPaintPoint() {
    const rect = this.renderer.domElement.getBoundingClientRect();
    // Find a visible point on the imported mesh; used only by development tests.
    for (const y of [0.5, 0.6, 0.4, 0.7, 0.35]) for (const x of [0.5, 0.4, 0.6, 0.35, 0.65]) { const px = rect.left + rect.width * x; const py = rect.top + rect.height * y; if (this.hitTest(px, py)) return { x: px, y: py }; }
    return null;
  }
}
