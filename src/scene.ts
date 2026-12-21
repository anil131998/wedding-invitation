import {
  BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DoubleSide, FrontSide, InstancedBufferAttribute,
  InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NoColorSpace,
  PerspectiveCamera, Quaternion, RepeatWrapping, Scene, ShaderMaterial, Texture, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { bankGeometry, dropletGeometry, HEART, palmGeometry, rainGeometry, random, riceGeometry } from './geometry';
import type { Level } from './quality';

// ---------- World (metres; the camera travels towards -z) ----------
const STEP = 15;            // distance between stops
const DROP = 0.7;           // size of a photo droplet
const ROW = 5 / 12;         // spacing of the rice, matches ground.jpg
const RAIN_BOX = { x: 18, y: 14, z: 28 };
const RICE = { x: 34, z: 50 }; // plants per side of the patch that follows the camera
const MAX_RAIN = 400;
const MAX_RICE = RICE.x * RICE.z;

const glsl = (n: number) => n.toFixed(4);

/** Fog, evening light and the darker lower edge behind the text. Shared by every material. */
const FINISH = /* glsl */ `
  uniform float uWarm; uniform vec2 uShade;
  const vec3 MIST = vec3(0.812, 0.859, 0.816);
  vec3 warm(vec3 c) { return mix(c, c * vec3(1.26, 1.03, 0.70) + vec3(0.07, 0.035, 0.0), uWarm); }
  vec3 finish(vec3 c, float fog) {
    c = warm(mix(c, MIST, fog));
    return c * mix(1.0, smoothstep(-0.35, 1.0, gl_FragCoord.y * uShade.x), uShade.y);
  }
`;
const FOG = /* glsl */ `
  float fogAt(float d) { d *= 0.0165; return 1.0 - exp(-d * d); }
`;
const VERTEX_COLOUR = /* glsl */ `
  varying vec4 vColor; ${FINISH}
  void main() { gl_FragColor = vec4(finish(vColor.rgb, vColor.a), 1.0); }
`;

interface Stop { position: Vector3; rotation: Quaternion; forward: Vector3; toDrop: Vector3 }
interface Tree { side: number; offset: number; z: number; size: number; turn: number; back: boolean }
interface Droplet { mesh: Mesh; material: ShaderMaterial; centre: Vector3; facing: Quaternion; phase: number }

export interface FrameState {
  /** Position along the flight: 2 = at the second droplet, 2.5 = halfway to the third. */
  at: number;
  dt: number;
  time: number;
  fall: number;
  fallSpeed: number;
  warmth: number;
  rain: number;
  shade: number;
  /** 0 switches off idle movement for guests who prefer reduced motion. */
  drift: number;
  photos: (Texture | null)[];
}

export class WeddingScene {
  readonly renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(50, 1, 0.1, 160);
  private uShade = { value: new Vector2(1, 0.6) };
  private uWarm = { value: 0 };
  private uWind = { value: 0 };
  private uCorridor = { value: 4 };
  private shared = { uWarm: this.uWarm, uShade: this.uShade };
  private blank = new Texture();

  private sky!: { mesh: Mesh; material: ShaderMaterial };
  private ground!: { mesh: Mesh; material: ShaderMaterial };
  private rain!: ShaderMaterial;
  private rainShape = new InstancedBufferGeometry();
  private rice!: ShaderMaterial;
  private riceShape = new InstancedBufferGeometry();

  private trees: Tree[] = [];
  private nearTrees = new InstancedBufferGeometry();
  private farTrees = new InstancedBufferGeometry();
  private sortedAt = new Vector3(Infinity, 0, 0);
  private backTrees = true;
  private treeDetail = 21; // metres

  private droplets: Droplet[] = [];
  private dropletNear = dropletGeometry(64, 9);
  private dropletFar = dropletGeometry(24, 4);
  private stops: Stop[] = [];
  private viewDistance = 2.3;
  private turnIn = 0; // turns the droplets to face the camera when they sit at the side of the screen
  private lastPosition = new Vector3();
  private velocity = new Vector3();
  private v1 = new Vector3();
  private forward = new Vector3();
  private q = new Quaternion();

  constructor(canvas: HTMLCanvasElement, photoCount: number) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x587079);
    this.addTrees();
    this.addRice();
    this.addBanks();
    this.addGround();
    this.addSky();
    this.addRain();
    this.addDroplets(photoCount);
  }

  private add(geometry: BufferGeometry, material: ShaderMaterial, order: number) {
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false; // every object either follows the camera or is sorted by hand
    mesh.renderOrder = order;
    this.scene.add(mesh);
    return mesh;
  }

  // ---------- Coconut trees, one row on each bank and a looser row behind ----------
  private addTrees() {
    const rnd = random(21);
    for (const side of [-1, 1]) {
      for (let z = 4 + side * 1.4; z > -138; z -= 5.6) {
        this.trees.push({ side, offset: (rnd() - 0.5) * 1.1, z: z + (rnd() - 0.5) * 2, size: 0.86 + rnd() * 0.3, turn: rnd() * 1.4 - 0.7, back: false });
      }
      for (let z = -4 - side * 3; z > -138; z -= 9) {
        this.trees.push({ side, offset: 5 + rnd() * 9, z: z + (rnd() - 0.5) * 5, size: 0.8 + rnd() * 0.45, turn: rnd() * 6.28, back: true });
      }
    }
    const material = new ShaderMaterial({
      uniforms: { ...this.shared, uTime: this.uWind },
      // place = (x, z, size, turn)
      vertexShader: /* glsl */ `
        attribute vec3 tint; attribute float sway; attribute vec4 place;
        uniform float uTime; varying vec4 vColor; ${FOG}
        void main() {
          float phase = place.x * 1.7 + place.y * 0.9;
          float bend = sway * sway;
          vec3 p = position;
          p.x += (sin(uTime * 0.9 + phase) + 0.5 * sin(uTime * 2.3 + phase * 1.7 + p.z)) * bend * 0.16;
          p.y += sin(uTime * 1.9 + phase + p.x * 1.5 + p.z) * bend * 0.07;
          float c = cos(place.w), s = sin(place.w);
          p.xz = mat2(c, -s, s, c) * p.xz;
          vec4 v = viewMatrix * vec4(p * place.z + vec3(place.x, 0.3, place.y), 1.0);
          vColor = vec4(tint, fogAt(-v.z));
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: VERTEX_COLOUR,
      side: DoubleSide,
    });
    for (const [target, source] of [
      [this.nearTrees, palmGeometry(17, 17, 7, 14, true)],
      [this.farTrees, palmGeometry(12, 7, 3, 4, false)],
    ] as const) {
      for (const name of ['position', 'tint', 'sway']) target.setAttribute(name, source.getAttribute(name));
      target.setAttribute('place', new InstancedBufferAttribute(new Float32Array(this.trees.length * 4), 4));
      target.instanceCount = 0;
      this.add(target, material, 0);
    }
  }

  /** Detailed trees close by, simple ones far away, none outside the view. */
  private sortTrees() {
    const cam = this.camera.position, f = this.forward;
    if (cam.distanceToSquared(this.sortedAt) < 0.2) return;
    this.sortedAt.copy(cam);
    const wide = Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect * 1.15;
    const places = [this.nearTrees, this.farTrees].map((g) => g.getAttribute('place') as InstancedBufferAttribute);
    const counts = [0, 0];
    for (const t of this.trees) {
      if (t.back && !this.backTrees) continue;
      const x = t.side * (this.uCorridor.value + t.offset);
      const dx = x - cam.x, dz = t.z - cam.z;
      const ahead = dx * f.x + dz * f.z;
      const across = Math.abs(dx * f.z - dz * f.x);
      if (ahead < -3.5 || across > Math.max(0, ahead) * wide + 5) continue;
      const lod = ahead < this.treeDetail ? 0 : 1;
      places[lod].setXYZW(counts[lod]++, x, t.z, t.size, (t.side > 0 ? Math.PI : 0) + t.turn); // lean over the field
    }
    this.nearTrees.instanceCount = counts[0];
    this.farTrees.instanceCount = counts[1];
    places.forEach((p) => (p.needsUpdate = true));
  }

  // ---------- Rice plants ----------
  private addRice() {
    const plant = riceGeometry(7);
    for (const name of ['position', 'tint', 'sway']) this.riceShape.setAttribute(name, plant.getAttribute(name));
    const rnd = random(9);
    const cells = Array.from({ length: MAX_RICE }, (_, i) => i);
    for (let i = cells.length - 1; i > 0; i--) { // shuffled, so using fewer plants thins them evenly
      const j = Math.floor(rnd() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    const seeds = new Float32Array(MAX_RICE * 4);
    cells.forEach((c, i) => seeds.set([
      ((c % RICE.x) + 0.75) * ROW, (Math.floor(c / RICE.x) + rnd() * 0.5) * ROW, 0.75 + rnd() * 0.5, rnd() * 6.28,
    ], i * 4));
    this.riceShape.setAttribute('seed', new InstancedBufferAttribute(seeds, 4));
    this.rice = new ShaderMaterial({
      uniforms: { ...this.shared, uTime: this.uWind, uCentre: { value: new Vector2() }, uCorridor: this.uCorridor },
      // The patch follows the camera, but each plant keeps its place in the field.
      vertexShader: /* glsl */ `
        attribute vec3 tint; attribute float sway; attribute vec4 seed;
        uniform float uTime; uniform vec2 uCentre; uniform float uCorridor; varying vec4 vColor; ${FOG}
        void main() {
          vec2 size = vec2(${glsl(RICE.x * ROW)}, ${glsl(RICE.z * ROW)});
          vec2 rel = mod(seed.xy - uCentre + size * 0.5, size) - size * 0.5;
          vec2 at = uCentre + rel;
          vec2 edge = 1.0 - abs(rel) / (size * 0.5);
          float grow = seed.z * smoothstep(0.0, 0.22, min(edge.x, edge.y));
          grow *= step(1.1, abs(abs(at.x) - uCorridor)); // not on the banks
          float c = cos(seed.w), s = sin(seed.w);
          vec3 p = position * grow;
          p.xz = mat2(c, -s, s, c) * p.xz;
          float gust = sin(at.x * 0.55 + at.y * 0.35 + uTime * 1.6) + 0.4 * sin(at.y * 1.7 + uTime * 3.1);
          p.x += gust * sway * 0.09;
          vec4 v = viewMatrix * vec4(at.x + p.x, p.y, at.y + p.z, 1.0);
          vColor = vec4(tint * (0.92 + 0.13 * gust * sway), fogAt(-v.z));
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: VERTEX_COLOUR,
      side: DoubleSide,
    });
    this.add(this.riceShape, this.rice, 1);
  }

  // ---------- Earth banks ----------
  private addBanks() {
    this.add(bankGeometry(170, STEP), new ShaderMaterial({
      uniforms: { ...this.shared, uCorridor: this.uCorridor },
      vertexShader: /* glsl */ `
        attribute vec3 tint; attribute float side; uniform float uCorridor; varying vec4 vColor; ${FOG}
        void main() {
          vec4 v = viewMatrix * vec4(position.x + side * uCorridor, position.yz, 1.0);
          vColor = vec4(tint, fogAt(-v.z));
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: VERTEX_COLOUR,
      side: DoubleSide,
    }), 2);
  }

  // ---------- Field surface: leaves with water between the rows ----------
  private addGround() {
    const g = new BufferGeometry();
    const s = 150;
    g.setAttribute('position', new BufferAttribute(new Float32Array([-s, 0, s, s, 0, s, s, 0, -s, -s, 0, s, s, 0, -s, -s, 0, -s]), 3));
    const material = new ShaderMaterial({
      uniforms: { ...this.shared, uMap: { value: this.blank } },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; varying vec3 vWorld; ${FOG} ${FINISH}
        void main() {
          vec3 d = texture2D(uMap, vWorld.xz * 0.2).rgb;
          float area = texture2D(uMap, vWorld.xz * 0.021).b;
          vec3 toEye = cameraPosition - vWorld;
          float dist = length(toEye);
          float glancing = 1.0 - toEye.y / dist;
          vec3 c = mix(vec3(0.13, 0.30, 0.12), vec3(0.43, 0.62, 0.25), d.r * 0.75 + area * 0.35);
          c = mix(c, vec3(0.62, 0.71, 0.32), smoothstep(0.55, 0.9, area) * 0.4);
          vec3 water = mix(vec3(0.16, 0.24, 0.20), MIST, glancing * glancing * 0.8);
          c = mix(c, water, d.g * smoothstep(45.0, 6.0, dist) * 0.85);
          gl_FragColor = vec4(finish(c, fogAt(dist)), 1.0);
        }`,
      side: DoubleSide,
    });
    this.ground = { mesh: this.add(g, material, 3), material };
  }

  // ---------- Sky: part of a cylinder around the camera, 150 degrees wide ----------
  private addSky() {
    const pos: number[] = [], uv: number[] = [], index: number[] = [];
    const parts = 20;
    for (let i = 0; i <= parts; i++) {
      const a = (i / parts - 0.5) * 2.6;
      for (const [y, v] of [[-0.12, 1.1], [0, 1], [1.2, 0], [4, -2.33]]) {
        pos.push(Math.sin(a) * 100, y * 100, -Math.cos(a) * 100);
        uv.push(i / parts, v);
      }
      if (i) for (let k = 0; k < 3; k++) {
        const d = i * 4 + k, c = d - 4;
        index.push(c, d, d + 1, c, d + 1, c + 1);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(index);
    const material = new ShaderMaterial({
      uniforms: { ...this.shared, uMap: { value: this.blank } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position.z = gl_Position.w * 0.99999;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; varying vec2 vUv; ${FINISH}
        void main() {
          vec3 c = texture2D(uMap, vUv).rgb;
          vec2 d = (vUv - vec2(0.5, 0.93)) * vec2(4.2, 2.6);
          c += vec3(0.34, 0.19, 0.04) * uWarm * max(0.0, 1.0 - dot(d, d));
          gl_FragColor = vec4(finish(c, 0.0), 1.0);
        }`,
      depthWrite: false,
      side: DoubleSide,
    });
    this.sky = { mesh: this.add(g, material, 4), material };
  }

  // ---------- Heart rain ----------
  private addRain() {
    const heart = rainGeometry(20);
    this.rainShape.index = heart.index;
    this.rainShape.setAttribute('position', heart.getAttribute('position'));
    this.rainShape.setAttribute('info', heart.getAttribute('info'));
    const seeds = new Float32Array(MAX_RAIN * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    this.rainShape.setAttribute('seed', new InstancedBufferAttribute(seeds, 4));
    this.rain = new ShaderMaterial({
      uniforms: {
        ...this.shared, uFall: { value: 0 }, uAmount: { value: 1 },
        uCentre: { value: new Vector2() }, uTail: { value: new Vector3() }, uNear: { value: 0.5 },
      },
      // Each drop has a fixed place in the world, so the camera really flies past it.
      // The trail points along the drop's movement as seen from the moving camera.
      vertexShader: /* glsl */ `
        attribute vec2 info; attribute vec4 seed;
        uniform float uFall; uniform float uAmount; uniform vec2 uCentre; uniform vec3 uTail; uniform float uNear;
        varying vec2 vP; varying vec4 vInfo; ${FOG}
        void main() {
          const vec3 box = vec3(${glsl(RAIN_BOX.x)}, ${glsl(RAIN_BOX.y)}, ${glsl(RAIN_BOX.z)});
          vec2 at = uCentre + mod(seed.xz * box.xz - uCentre, box.xz) - box.xz * 0.5;
          float y = mod(seed.y * box.y - uFall * (0.8 + 0.4 * seed.w), box.y);
          float size = mix(0.06, 0.125, seed.w) * smoothstep(box.y, box.y - 1.5, y);
          size *= smoothstep(0.0, 0.06, uAmount - fract(seed.w * 37.7) * 0.94);
          vec3 c = (viewMatrix * vec4(at.x, y, at.y, 1.0)).xyz;
          vec3 heart = c + vec3(position.xy * size, 0.0);
          vec3 end = c + uTail;
          end.z = min(end.z, -0.2);
          vec2 along = end.xy / end.z - c.xy / min(c.z, -0.2);
          vec2 across = normalize(vec2(along.y, -along.x) + 1e-5);
          vec3 trail = mix(c, end, position.y) + vec3(across * position.x * size * 0.42, 0.0) * (1.0 - position.y);
          vP = position.xy;
          vInfo = vec4(info, smoothstep(uNear, uNear + 1.5, -c.z) * smoothstep(0.0, 0.03, size), fogAt(-c.z) * 0.8);
          gl_Position = projectionMatrix * vec4(mix(heart, trail, info.y), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec4 vInfo; ${FINISH}
        void main() {
          float edge = vInfo.x;
          vec2 s = vP - vec2(-0.42, 0.3);
          float shine = clamp(1.0 - dot(s, s) * 9.0, 0.0, 1.0);
          vec3 c = mix(vec3(0.86, 0.27, 0.37), vec3(1.0, 0.72, 0.74), edge * edge * 0.75);
          c = mix(c, vec3(1.0, 0.96, 0.94), shine * 0.9);
          float a = mix(0.75, 0.96, edge * edge);
          c = mix(c, vec3(1.0, 0.88, 0.88), vInfo.y);
          a = mix(a, 0.34 * (1.0 - edge), vInfo.y);
          gl_FragColor = vec4(finish(c, vInfo.w), a * vInfo.z);
        }`,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });
    this.add(this.rainShape, this.rain, 5);
  }

  // ---------- Photo droplets ----------
  private addDroplets(count: number) {
    for (let i = 0; i < count; i++) {
      const material = new ShaderMaterial({
        uniforms: { ...this.shared, uMap: { value: this.blank }, uReveal: { value: 0 }, uFade: { value: 1 }, uFog: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vP; varying vec3 vN; varying vec3 vLocal; varying vec3 vEye;
          void main() {
            vP = position.xy;
            vLocal = normal;
            vN = mat3(modelMatrix) * normal;
            vec4 w = modelMatrix * vec4(position, 1.0);
            vEye = cameraPosition - w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        // Water look without real refraction: the photo bends where the surface curves away,
        // and the rim mirrors a simple sky and field.
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap; uniform float uReveal; uniform float uFade; uniform float uFog;
          varying vec2 vP; varying vec3 vN; varying vec3 vLocal; varying vec3 vEye; ${FINISH}
          void main() {
            vec3 n = normalize(vN), eye = normalize(vEye);
            float rim = 1.0 - clamp(dot(n, eye), 0.0, 1.0);
            float rim2 = rim * rim;
            vec3 r = reflect(-eye, n);
            vec2 q = (vP + vec2(0.0, 0.15)) / 1.92 * 0.94 - vLocal.xy * rim2 * 0.05;
            vec3 photo = texture2D(uMap, vec2(0.5 + q.x, 0.5 - q.y)).rgb;
            vec3 glass = mix(vec3(0.82, 0.24, 0.35), vec3(1.0, 0.68, 0.71), clamp(vP.y * 0.5 + 0.5, 0.0, 1.0));
            vec3 world = mix(vec3(0.20, 0.36, 0.17), vec3(0.90, 0.95, 0.94), smoothstep(-0.15, 0.35, r.y));
            vec3 c = mix(glass, photo, uReveal);
            c = mix(c, vec3(1.0, 0.60, 0.66), rim * 0.35);
            c = mix(c, world, rim2 * 0.6);
            float shine = pow(max(dot(r, normalize(vec3(-0.68, 0.62, 0.40))), 0.0), 60.0);
            c += vec3(1.0, 0.97, 0.94) * shine * 0.6;
            c = mix(c, MIST, uFog);
            gl_FragColor = vec4(mix(c, warm(c), 0.4), uFade);
          }`,
        transparent: true,
        side: FrontSide,
      });
      // A random spot for this visit: left and right in turn, from just above the rice to under the palm leaves.
      const side = i % 2 ? -1 : 1;
      const centre = new Vector3(side * (0.5 + Math.random() * 1.5), 2.1 + Math.random() * 2.3, -STEP * (i + 1) + (Math.random() - 0.5) * 4);
      const facing = new Quaternion().setFromRotationMatrix(new Matrix4().makeRotationY(side * (0.1 + Math.random() * 0.26)));
      facing.multiply(this.q.setFromAxisAngle(this.v1.set(1, 0, 0), (Math.random() - 0.4) * 0.16));
      this.droplets.push({ mesh: this.add(this.dropletFar, material, 6), material, centre, facing, phase: Math.random() * 6 });
    }
  }

  // ---------- Camera ----------
  /** Where the camera stands for each section. The droplet fills the same part of the screen every time. */
  private placeStops(height: number) {
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const { aspect } = this.camera;
    const sideways = height <= 480 && aspect > 1; // photo left, text right (matches style.css)
    const d = (this.viewDistance = sideways
      ? Math.max(DROP / (0.42 * tan * aspect), DROP / (0.95 * tan))
      : Math.max((DROP * HEART.halfWidth) / (0.9 * tan * aspect), DROP / (0.6 * tan)));
    const x = sideways ? -0.45 * d * tan * aspect : 0;
    this.turnIn = Math.atan(-x / d) * 0.85;
    const y = sideways ? 0.15 * DROP : 0.8 * d * tan - HEART.top * DROP;
    const stop = (position: Vector3, rotation: Quaternion, toDrop: Vector3): Stop =>
      ({ position, rotation, forward: new Vector3(0, 0, -1).applyQuaternion(rotation), toDrop });
    const pitch = (angle: number) => new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), angle);

    this.stops = [stop(new Vector3(0, 2.6, 5), pitch(0.06), new Vector3())];
    for (const { centre, facing } of this.droplets) {
      const offset = new Vector3(-x, -y, 0).applyQuaternion(facing);
      const position = new Vector3(0, 0, d).applyQuaternion(facing).add(centre).add(offset);
      this.stops.push(stop(position, facing, offset.negate()));
    }
    this.stops.push(stop(new Vector3(0, 4, -STEP * (this.droplets.length + 1) - 2), pitch(0.03), new Vector3()));
  }

  private fly(at: number, time: number, drift: number) {
    const last = this.stops.length - 1;
    const i = Math.min(last - 1, Math.max(0, Math.floor(at)));
    const t = Math.min(1, Math.max(0, at - i));
    const a = this.stops[i], b = this.stops[i + 1];
    const p = this.camera.position;
    const length = a.position.distanceTo(b.position);
    const t2 = t * t, t3 = t2 * t;
    // leave straight ahead, arrive straight on
    p.set(0, 0, 0)
      .addScaledVector(a.position, 2 * t3 - 3 * t2 + 1)
      .addScaledVector(a.forward, (t3 - 2 * t2 + t) * length)
      .addScaledVector(b.position, 3 * t2 - 2 * t3)
      .addScaledVector(b.forward, (t3 - t2) * length);
    // rise into the droplet and pass through its middle
    const through = Math.min(0.4, this.viewDistance / length);
    p.addScaledVector(a.toDrop, t < through ? smooth(t / through) : 1 - smooth((t - through) / 0.4));
    this.camera.quaternion.slerpQuaternions(a.rotation, b.rotation, smooth(t));
    // lean into the turn
    const bank = Math.sin(Math.PI * t) * (a.position.x - b.position.x) * 0.045 * drift;
    this.camera.quaternion.multiply(this.q.setFromAxisAngle(this.v1.set(0, 0, 1), bank));
    // slow drift while resting, so the depth stays visible
    p.x += Math.sin(time * 0.55) * 0.05 * drift;
    p.y += Math.sin(time * 0.8 + 1) * 0.03 * drift;
    this.camera.updateMatrixWorld();
    this.camera.getWorldDirection(this.forward);
  }

  resize(width: number, height: number, level: Level, pixelRatio: number) {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    const wide = Math.min(1, Math.max(0, (aspect - 0.5) / 0.9)); // 0 = upright phone, 1 = landscape
    this.camera.aspect = aspect;
    this.camera.fov = 65 - 15 * wide;
    this.camera.updateProjectionMatrix();
    this.uCorridor.value = 3.9 + 2.2 * wide; // trees stand closer on narrow screens, so both sides stay visible
    this.uShade.value.x = 2 / (height * pixelRatio);
    this.rainShape.instanceCount = Math.min(level.drops, MAX_RAIN);
    this.riceShape.instanceCount = Math.min(level.rice, MAX_RICE);
    this.backTrees = level.backTrees;
    this.treeDetail = level.backTrees ? 20 : 14;
    this.sortedAt.x = Infinity;
    this.placeStops(height);
  }

  setTextures(sky: Texture, ground: Texture) {
    ground.wrapS = ground.wrapT = RepeatWrapping;
    ground.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    this.sky.material.uniforms.uMap.value = sky;
    this.ground.material.uniforms.uMap.value = ground;
  }

  /** Copy a photo to the GPU now, so it does not stutter when first shown. */
  upload(texture: Texture) { this.renderer.initTexture(texture); }

  render(state: FrameState) {
    this.fly(state.at, state.time, state.drift);
    const cam = this.camera.position, f = this.forward;

    // the camera's own speed stretches the rain trails
    if (state.dt > 0) {
      this.v1.subVectors(cam, this.lastPosition).divideScalar(state.dt);
      if (this.v1.lengthSq() > 2500) this.v1.set(0, 0, 0); // a jump, not a flight
      this.velocity.lerp(this.v1, 0.4);
    }
    this.lastPosition.copy(cam);
    const rain = this.rain.uniforms;
    (rain.uTail.value as Vector3).set(0, state.fallSpeed, 0).add(this.velocity).multiplyScalar(0.11).clampLength(0, 1.8)
      .applyQuaternion(this.q.copy(this.camera.quaternion).invert());
    rain.uCentre.value.set(cam.x + f.x * 11, cam.z + f.z * 11);
    rain.uFall.value = state.fall;
    rain.uAmount.value = state.rain;
    rain.uNear.value = 2.4 - 1.9 * Math.min(1, this.velocity.length() / 3); // at rest, keep big drops off the text
    this.rice.uniforms.uCentre.value.set(cam.x + f.x * 8.5, cam.z + f.z * 8.5);
    this.uWind.value = state.time;
    this.uWarm.value = state.warmth;
    this.uShade.value.y = state.shade;
    this.ground.mesh.position.set(cam.x, 0, cam.z);
    this.sky.mesh.position.copy(cam);

    this.droplets.forEach(({ mesh, material, centre, facing, phase }, i) => {
      const depth = this.v1.subVectors(centre, cam).dot(f);
      const near = this.viewDistance;
      mesh.visible = depth > near * 0.12 && depth < 48;
      if (!mesh.visible) return;
      mesh.geometry = depth < 11 ? this.dropletNear : this.dropletFar;
      const away = Math.min(1, Math.max(0, (depth - near) / 9)) * state.drift; // spin and sway only while far away
      mesh.position.copy(centre);
      mesh.position.y += Math.sin(state.time * 1.1 + phase) * (0.012 * state.drift + 0.12 * away);
      mesh.quaternion.copy(facing).multiply(this.q.setFromAxisAngle(this.v1.set(0, 1, 0), this.turnIn + Math.sin(state.time * 0.9 + phase) * 0.45 * away));
      mesh.scale.setScalar(DROP);
      const photo = state.photos[i], u = material.uniforms;
      u.uMap.value = photo ?? this.blank;
      u.uReveal.value = photo ? 1 - smooth((depth - near * 2) / (near * 3)) : 0;
      u.uFade.value = smooth((depth - near * 0.12) / (near * 0.38));
      u.uFog.value = 1 - Math.exp(-((depth * 0.013) ** 2));
    });

    this.sortTrees();
    this.renderer.render(this.scene, this.camera);
  }
}

function smooth(t: number) { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }

/** Decode off the main thread where the browser allows it. */
export async function loadTexture(url: string, size: number | null, mipmaps: boolean): Promise<Texture> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const blob = await response.blob();
  let image: ImageBitmap | HTMLImageElement;
  try {
    image = size
      ? await createImageBitmap(blob, { resizeWidth: size, resizeHeight: size, resizeQuality: 'medium' })
      : await createImageBitmap(blob);
  } catch {
    image = new Image();
    image.src = URL.createObjectURL(blob);
    await image.decode();
    URL.revokeObjectURL(image.src);
  }
  const t = new Texture(image as HTMLImageElement);
  t.flipY = false; // shaders read from the top
  t.colorSpace = NoColorSpace;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.magFilter = LinearFilter;
  t.generateMipmaps = mipmaps;
  t.minFilter = mipmaps ? LinearMipmapLinearFilter : LinearFilter;
  t.needsUpdate = true;
  return t;
}
