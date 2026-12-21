// Paints the PROTOTYPE art (background + stand-in photos) and writes JPEGs to public/.
// Run: node tools/make-placeholders.mjs
// Phase 2 replaces public/scene/field.jpg with a Blender render.
// Real photos simply replace public/photos/1.jpg ... 5.jpg (square, about 1024 px).
import { mkdirSync, existsSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const hash = (x, y) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const noise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return mix(mix(hash(xi, yi), hash(xi + 1, yi), u), mix(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
};
const fbm = (x, y, o = 5) => {
  let s = 0, a = 0.5;
  for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 9; a *= 0.5; }
  return s;
};

// ---------- Flat paddy field (only used when a phone cannot run 3D) ----------
const HORIZON = 0.45;
const MIST = hex(0xcfdbd0);
function field(u, v, px, py) {
  const x = (u - 0.5) * (4 / 3);
  if (v < HORIZON) {
    const s = v / HORIZON;
    let c = mix3(hex(0x587079), MIST, Math.pow(s, 1.25));
    const cloud = fbm(x * 3.2 + 4, v * 9 + 2, 6);
    c = mix3(c, hex(0x43585f), smooth(0.45, 0.8, cloud) * 0.6 * (1 - s * 0.75));
    c = mix3(c, hex(0xe6ebe0), smooth(0.55, 0.25, cloud) * 0.4);
    const ridges = [
      [0.135, 2.1, 11, hex(0x7f9c9b), 0.62],
      [0.085, 3.4, 47, hex(0x5f8379), 0.42],
      [0.045, 6.0, 83, hex(0x46705a), 0.24],
    ];
    for (const [height, freq, seed, col, mist] of ridges) {
      const top = HORIZON - height * (0.35 + 0.95 * fbm(x * freq + seed, seed, 4));
      const a = smooth(top - 0.0012, top + 0.0012, v);
      if (a > 0) c = mix3(c, mix3(col, MIST, mist + 0.4 * smooth(top, HORIZON, v)), a);
    }
    // far tree line at the edge of the field
    const line = HORIZON - 0.012 - 0.022 * fbm(x * 30, 5, 4) - 0.012 * noise(x * 9, 40);
    return mix3(c, mix3(hex(0x2f5a3f), MIST, 0.14), smooth(line - 0.001, line + 0.0015, v));
  }
  const d = v - HORIZON;
  const z = 1 / (d + 0.012);           // distance from the viewer
  const near = clamp(d / (1 - HORIZON));
  const wx = x * z;
  let c = mix3(hex(0x8fb568), hex(0x3f7a35), Math.pow(near, 0.55));
  const patch = fbm(wx * 0.28 + 3, z * 0.35, 4);
  c = mix3(c, hex(0xb4c768), smooth(0.45, 0.75, patch) * 0.45);
  // planted rows running to the horizon, with sky showing in the water between them
  const wob = fbm(wx * 0.5, z * 0.7, 3) * 1.4;
  const row = 0.5 + 0.5 * Math.sin((wx * 1.9 + wob) * 6.283);
  const rowFade = smooth(0.03, 0.2, d);
  c = mix3(c, mix3(hex(0x9fb8b0), hex(0x5d8480), near), smooth(0.8, 1, row) * 0.5 * rowFade);
  // blades
  const blade = noise(px * mix(0.9, 0.22, near), py * mix(0.5, 0.045, near) + noise(px * 0.05, 3) * 5);
  c = mix3(c, hex(0x1f4a26), (1 - blade) * 0.5 * smooth(0, 0.12, d));
  c = mix3(c, hex(0xc9de8a), smooth(0.72, 1, blade) * 0.4 * (1 - near * 0.5));
  // mud bunds between plots
  for (const [bz, bend] of [[13, 0.16], [6.6, -0.1], [3.9, 0.06]]) {
    const pos = 1 / bz - 0.012 + bend * x * (1 / bz) + 0.004 * noise(x * 14, bz);
    const t = Math.abs(d - pos) / (0.035 / bz + 0.0012);
    if (t < 1.6) c = mix3(c, mix3(hex(0x55683a), hex(0x3c4a2a), near), (1 - smooth(0.8, 1.6, t)) * 0.85);
  }
  c = mix3(c, MIST, Math.exp(-d * 17) * 0.62);
  // darken towards the bottom so cream text stays readable
  return mix3(c, hex(0x0d2419), smooth(0.05, 0.42, d) * 0.72);
}

// ---------- Stand-in photos: a couple under an umbrella ----------
const seg = (px, py, ax, ay, bx, by, r) => {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t) - r;
};
const PALETTES = [
  [0xf2c9a1, 0x6f8f7a, 0xb8434f, 0x24352f],
  [0xf5d58c, 0x4f8076, 0xd97b4a, 0x26323a],
  [0xe9b7b2, 0x5a6f93, 0xe3b04b, 0x2a2a3c],
  [0xcfe0c3, 0x3f7a62, 0xc9505c, 0x1d3329],
  [0xf6c178, 0xa65a4e, 0xf1e3c4, 0x3a2430],
].map((p) => p.map(hex));

function couple(n) {
  const [sky, ground, umb, dark] = PALETTES[n];
  const lean = [0, 0.02, -0.02, 0.015, 0][n];
  return (u, v) => {
    const x = u - 0.5, y = v - 0.5;
    let c = mix3(mix3(sky, [255, 250, 238], 0.35 * (1 - Math.hypot(x, y + 0.1) * 1.5)), ground, smooth(0.1, 0.62, y + 0.08 * fbm(u * 5 + n * 9, 2, 3)));
    const bokeh = noise(u * 9 + n * 31, v * 9);
    c = mix3(c, [255, 255, 245], smooth(0.78, 0.95, bokeh) * 0.18);
    const edge = 0.0025;
    const put = (dist, col) => { c = mix3(c, col, smooth(edge, -edge, dist)); };
    // two people
    put(seg(x, y, -0.085, 0.08, -0.12, 0.52, 0.075 + 0.09 * clamp((y - 0.08) * 1.6)), umb.map((k) => k * 0.82));
    put(seg(x, y, 0.09, 0.03, 0.1, 0.52, 0.085), mix3(dark, [235, 228, 212], 0.82));
    put(seg(x, y, -0.03, 0.17, 0.03, 0.17, 0.022), hex(0x9b6a4d));
    put(Math.hypot(x + 0.075 + lean, y + 0.045) - 0.056, hex(0x9b6a4d));
    put(Math.hypot(x - 0.082 + lean, y + 0.1) - 0.056, hex(0x8a5c42));
    put(seg(x, y, -0.092 + lean, -0.06, -0.115, 0.09, 0.05), dark);
    put(Math.max(Math.hypot(x - 0.082 + lean, y + 0.112) - 0.06, y + 0.092), dark);
    // umbrella
    put(seg(x, y, 0.004, -0.3, 0.012, 0.17, 0.005), dark);
    const r = Math.hypot(x, (y + 0.13) * 1.25);
    const scallop = -0.13 - 0.018 * Math.abs(Math.sin((x / 0.29) * Math.PI * 2));
    const canopy = Math.max(r - 0.29, y - scallop);
    const rib = 0.86 + 0.14 * Math.cos((x / Math.max(0.03, 0.29 * Math.sqrt(clamp(1 - ((y + 0.13) * 1.25 / 0.29) ** 2)))) * Math.PI * 4);
    put(canopy, umb.map((k) => k * rib));
    return c;
  };
}

// ---------- Sky for the 3D scene: 150 degrees wide, from the horizon (bottom) up ----------
function sky(u, v) {
  const el = (1 - v) * 1.2, az = (u - 0.5) * 2.6;
  let c = mix3(MIST, hex(0x587079), Math.pow(clamp(el / 0.95), 0.75));
  const cloud = fbm(az * 2.1 + 14, el * 5.5 + 2, 6);
  const amount = smooth(0.02, 0.35, el);
  c = mix3(c, hex(0x40545b), smooth(0.45, 0.78, cloud) * 0.62 * amount);
  c = mix3(c, hex(0xe9eee4), smooth(0.52, 0.25, cloud) * 0.5 * (1 - 0.5 * amount));
  for (const [height, freq, seed, col, mist] of [
    [0.125, 1.7, 11, hex(0x7f9c9b), 0.6],
    [0.082, 2.9, 47, hex(0x5f8379), 0.42],
    [0.046, 5.2, 83, hex(0x46705a), 0.28],
  ]) {
    const top = height * (0.35 + 0.95 * fbm(az * freq + seed, seed, 4));
    const a = smooth(top + 0.0015, top - 0.0015, el);
    if (a > 0) c = mix3(c, mix3(mix3(col, MIST, mist), MIST, smooth(top, 0, el) * 0.85), a);
  }
  const line = 0.012 + 0.03 * fbm(az * 24, 5, 4) + 0.01 * noise(az * 60, 40);
  return mix3(c, mix3(mix3(hex(0x3c6a4c), MIST, 0.35), MIST, smooth(line, 0, el) * 0.8), smooth(line + 0.0015, line - 0.0015, el));
}

// ---------- Ground data, repeats every 5 m. R = leaf shade, G = open water, B = large patches ----------
const wrapNoise = (x, y, n) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const m = (a) => ((a % n) + n) % n;
  const a = xf * xf * (3 - 2 * xf), b = yf * yf * (3 - 2 * yf);
  return mix(mix(hash(m(xi), m(yi)), hash(m(xi + 1), m(yi)), a), mix(hash(m(xi), m(yi + 1)), hash(m(xi + 1), m(yi + 1)), a), b);
};
const wrapFbm = (u, v, n, o) => {
  let s = 0, a = 0.5;
  for (let i = 0; i < o; i++) { s += a * wrapNoise(u * n, v * n, n); n *= 2; a *= 0.5; }
  return s;
};
function ground(u, v) {
  const row = 0.5 + 0.5 * Math.sin(Math.PI * 2 * 12 * u + (wrapFbm(u, v, 6, 2) - 0.4) * 2.2);
  const leaf = 0.55 * wrapNoise(u * 128, v * 64, 64) + 0.45 * wrapFbm(u, v, 24, 3);
  const water = smooth(0.5, 0.85, row) * smooth(0.75, 0.35, wrapFbm(u, v, 40, 2));
  return [leaf * 255, water * 255, clamp(wrapFbm(u, v, 3, 3) * 1.4 - 0.1) * 255];
}

const IMAGES = {
  'public/scene/field.jpg': [1600, 1200, field],
  'public/scene/sky.jpg': [2048, 1024, sky],
  'public/scene/ground.jpg': [512, 512, ground],
  ...Object.fromEntries(PALETTES.map((_, i) => [`public/photos/${i + 1}.jpg`, [1024, 1024, couple(i)]])),
};

if (isMainThread) {
  const { default: sharp } = await import('sharp');
  mkdirSync('public/scene', { recursive: true });
  mkdirSync('public/photos', { recursive: true });
  // Existing files are kept, so a real photo is never overwritten. Name a file to repaint it.
  const wanted = Object.keys(IMAGES).filter((f) => !existsSync(f) || process.argv.includes(f));
  const n = Math.max(1, Math.min(6, availableParallelism() - 2));
  for (const file of wanted) {
    const [w, h] = IMAGES[file];
    const bands = await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done, fail) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { file, from: Math.floor((h * i) / n), to: Math.floor((h * (i + 1)) / n) } });
      worker.once('message', (m) => done(Buffer.from(m)));
      worker.once('error', fail);
    })));
    await sharp(Buffer.concat(bands), { raw: { width: w, height: h, channels: 3 } })
      .jpeg({ quality: 80, mozjpeg: true, chromaSubsampling: file.includes('ground') ? '4:4:4' : '4:2:0' }).toFile(file);
    console.log('wrote', file);
  }
} else {
  const { file, from, to } = workerData;
  const [w, h, shade] = IMAGES[file];
  const buf = new Uint8Array(w * (to - from) * 3);
  for (let y = from; y < to; y++) for (let x = 0; x < w; x++) {
    const c = shade((x + 0.5) / w, (y + 0.5) / h, x, y);
    const grain = (hash(x, y) - 0.5) * 3; // hides banding
    const i = ((y - from) * w + x) * 3;
    for (let k = 0; k < 3; k++) buf[i + k] = clamp(c[k] + grain, 0, 255);
  }
  parentPort.postMessage(buf);
}