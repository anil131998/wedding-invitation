import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

type V = [number, number, number];

/** Classic heart curve, scaled so the bottom point sits at y = -1. */
function heartPoint(t: number): [number, number] {
  const x = 16 * Math.sin(t) ** 3;
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [x / 17, y / 17];
}
export const HEART = { halfWidth: 16 / 17, top: 0.7, bottom: -1 };

/** Small raindrop: a flat heart plus one triangle for its motion trail.
 *  `info` = (distance to edge 0..1, 1 if part of the trail).
 *  Trail vertices hold (side, position along the trail) instead of x and y. */
export function rainGeometry(segments: number): BufferGeometry {
  const pos = [-1, 0, 0, 1, 0, 0, 0, 1, 0, 0, -0.05, 0];
  const info = [0, 1, 0, 1, 1, 1, 0, 0];
  const index = [0, 1, 2];
  for (let i = 0; i <= segments; i++) {
    const [x, y] = heartPoint((i / segments) * Math.PI * 2);
    pos.push(x, y, 0);
    info.push(1, 0);
    if (i) index.push(3, 3 + i + 1, 3 + i);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('info', new BufferAttribute(new Float32Array(info), 2));
  g.setIndex(index);
  return g;
}

/** Photo droplet: a solid, rounded heart with normals. */
export function dropletGeometry(segments: number, rings: number): BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let r = 0; r <= rings; r++) {
      const e = Math.sin((r / rings) * (Math.PI / 2));
      const z = 0.36 * Math.sqrt(Math.max(0, 1 - e ** 3)) * side;
      for (let i = 0; i <= segments; i++) {
        const [x, y] = heartPoint((i / segments) * Math.PI * 2);
        pos.push(x * e, -0.05 + (y + 0.05) * e, z);
        if (r && i) {
          const d = base + r * (segments + 1) + i, c = d - 1, b = d - segments - 1, a = b - 1;
          if (side > 0) index.push(a, d, c, a, b, d);
          else index.push(a, c, d, a, d, b);
        }
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // The curve starts and ends in the dip at the top. Join both edges there, except near the dip itself.
  const n = g.getAttribute('normal');
  const row = segments + 1;
  for (let half = 0; half < 2; half++) {
    const base = half * (rings + 1) * row;
    for (let i = 0; i < row; i++) n.setXYZ(base + i, 0, 0, half ? -1 : 1);
    for (let r = 1; r < rings; r++) {
      const a = base + r * row, b = a + segments;
      const v = new Vector3(0, n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      const k = Math.max(0, 1 - (r / rings) ** 2);
      for (const j of [a, b]) {
        const w = new Vector3().fromBufferAttribute(n, j).lerp(v, k).normalize();
        n.setXYZ(j, w.x, w.y, w.z);
      }
    }
  }
  return g;
}

export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Collects plain triangles with a colour and one extra value per vertex. */
class Builder {
  private pos: number[] = [];
  private col: number[] = [];
  private extra: number[] = [];
  tri(a: V, b: V, c: V, ca: V, cb: V, cc: V, ea = 0, eb = ea, ec = ea) {
    this.pos.push(...a, ...b, ...c);
    this.col.push(...ca, ...cb, ...cc);
    this.extra.push(ea, eb, ec);
  }
  quad(a: V, b: V, c: V, d: V, ca: V, cb: V, cc: V, cd: V, ea = 0, eb = ea) {
    this.tri(a, b, c, ca, cb, cc, ea, ea, eb);
    this.tri(a, c, d, ca, cc, cd, ea, eb, eb);
  }
  build(extraName: string) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('tint', new BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute(extraName, new BufferAttribute(new Float32Array(this.extra), 1));
    return g;
  }
}
const scale = (c: V, k: number): V => [c[0] * k, c[1] * k, c[2] * k];
const LIGHT = new Vector3(-0.35, 0.85, 0.4).normalize();

/** Coconut tree in metres, about 9 m tall, light baked into the colours.
 *  `sway` = how far each vertex follows the wind. */
export function palmGeometry(fronds: number, leaflets: number, sides: number, rings: number, detailed: boolean): BufferGeometry {
  const rnd = random(5);
  const b = new Builder();
  const HEIGHT = 7.4;
  const trunk = (s: number): V => [1.15 * s * s, HEIGHT * s, 0.25 * Math.sin(s * 2.4)];

  for (let i = 0; i < rings; i++) {
    const s0 = i / rings, s1 = (i + 1) / rings;
    const p0 = trunk(s0), p1 = trunk(s1);
    const r0 = 0.17 - 0.06 * s0 + 0.14 * (1 - s0) ** 9, r1 = 0.155 - 0.06 * s1 + 0.14 * (1 - s1) ** 9;
    const band = i % 2 ? 1 : 0.84;
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * Math.PI * 2, a1 = ((k + 1) / sides) * Math.PI * 2;
      const shade = (a: number) => scale([0.5, 0.45, 0.37], band * (0.42 + 0.58 * Math.max(0, Math.cos(a - 2.3))));
      const at = (p: V, r: number, a: number): V => [p[0] + Math.cos(a) * r, p[1], p[2] + Math.sin(a) * r];
      b.quad(at(p0, r0, a0), at(p0, r0, a1), at(p1, r1, a1), at(p1, r1, a0),
        shade(a0), shade(a1), shade(a1), shade(a0), s0 * s0 * 0.35, s1 * s1 * 0.35);
    }
  }

  const crown = trunk(1);
  const up = new Vector3(0, 1, 0);
  const t = new Vector3(), side = new Vector3(), n = new Vector3(), e1 = new Vector3(), e2 = new Vector3();
  for (let f = 0; f < fronds; f++) {
    // young fronds stand up in the middle, old ones hang at the bottom
    const age = f / (fronds - 1);
    const az = f * 2.39996 + rnd() * 0.3;
    const rise = 1.15 - 1.5 * age + (rnd() - 0.5) * 0.15;
    const len = 2.7 + rnd() * 0.6 - 0.5 * (1 - age);
    const droop = 0.42 + 0.25 * age + rnd() * 0.1;
    const cr = Math.cos(rise), sr = Math.sin(rise);
    const at = (s: number): V => {
      const out = len * s * cr * (1 - 0.12 * s) + 0.08;
      return [crown[0] + Math.cos(az) * out, crown[1] + len * (s * sr - droop * s * s), crown[2] + Math.sin(az) * out];
    };
    const fresh = 1 - 0.45 * age;
    const base: V = [0.1 + 0.05 * age, 0.25 * fresh + 0.05, 0.11];
    const tip: V = [0.34 + 0.12 * age, 0.55 * fresh + 0.13, 0.19];
    const step = 0.92 / leaflets;
    for (let i = 0; i < leaflets; i++) {
      const s = 0.1 + step * i;
      const p = at(s), q = at(Math.min(1, s + step * 0.95));
      t.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
      side.crossVectors(t, up).normalize();
      const l = 0.95 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + s * 0.78)), 0.75);
      for (const k of [-1, 1]) {
        const j = l * (0.85 + rnd() * 0.3);
        const end: V = [
          p[0] + (side.x * k * 0.72 + t.x * 0.55) * j,
          p[1] + (side.y * k * 0.72 + t.y * 0.55) * j - j * (0.38 + 0.3 * s),
          p[2] + (side.z * k * 0.72 + t.z * 0.55) * j,
        ];
        e1.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
        e2.set(end[0] - p[0], end[1] - p[1], end[2] - p[2]);
        n.crossVectors(e1, e2).normalize();
        const light = 0.55 + 0.6 * Math.abs(n.dot(LIGHT));
        b.tri(p, q, end, scale(base, light), scale(base, light), scale(tip, light), 0.35 + 0.35 * s, 0.35 + 0.35 * s, 0.6 + 0.4 * s);
      }
    }
    const joints = detailed ? 5 : 2;
    for (let i = 0; i < joints; i++) {
      const p = at(i / joints), q = at((i + 1) / joints);
      t.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
      side.crossVectors(t, up).normalize();
      const w0 = 0.045 * (1 - i / joints) + 0.008, w1 = 0.045 * (1 - (i + 1) / joints) + 0.008;
      const rib: V = [0.44, 0.52, 0.23];
      const off = (v: V, w: number): V => [v[0] + side.x * w, v[1] + 0.015, v[2] + side.z * w];
      b.quad(off(p, -w0), off(p, w0), off(q, w1), off(q, -w1), rib, rib, rib, rib, 0.35 + 0.35 * (i / joints), 0.35 + 0.35 * ((i + 1) / joints));
    }
  }

  // coconuts: small octahedra under the crown
  for (let k = 0; k < (detailed ? 7 : 0); k++) {
    const a = k * 2.2, r = 0.17;
    const c: V = [crown[0] + Math.cos(a) * 0.26, crown[1] - 0.16 - 0.1 * (k % 3), crown[2] + Math.sin(a) * 0.26];
    const top: V = [c[0], c[1] + r * 1.15, c[2]], bottom: V = [c[0], c[1] - r * 1.15, c[2]];
    for (let i = 0; i < 6; i++) {
      const p = (j: number): V => [c[0] + Math.cos((j / 6) * 6.2832) * r, c[1], c[2] + Math.sin((j / 6) * 6.2832) * r];
      const mid: V = [0.52, 0.42, 0.15];
      b.tri(top, p(i), p(i + 1), [0.72, 0.62, 0.27], mid, mid, 0.35);
      b.tri(bottom, p(i + 1), p(i), [0.2, 0.17, 0.07], mid, mid, 0.35);
    }
  }
  return b.build('sway');
}

/** One rice plant: a few single-triangle blades fanning out. `sway` is 0 at the root, 1 at the tips. */
export function riceGeometry(blades: number): BufferGeometry {
  const rnd = random(3);
  const b = new Builder();
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + rnd() * 0.6;
    const h = 0.5 + rnd() * 0.28, out = 0.1 + rnd() * 0.2, w = 0.028;
    const x = Math.cos(a), z = Math.sin(a);
    const root: V = [0.07, 0.2, 0.08], tip: V = [0.5 + rnd() * 0.14, 0.7 + rnd() * 0.08, 0.24];
    b.tri([x * 0.03 - z * w, 0, z * 0.03 + x * w], [x * 0.03 + z * w, 0, z * 0.03 - x * w], [x * out, h, z * out], root, root, tip, 0, 0, 1);
  }
  return b.build('sway');
}

/** Earth banks: one under each row of trees, and low paths across the field.
 *  `side` = -1 or 1 for banks that move with the tree rows, 0 for the cross paths. */
export function bankGeometry(length: number, every: number): BufferGeometry {
  const b = new Builder();
  const top: V = [0.32, 0.42, 0.2], slope: V = [0.24, 0.24, 0.14], foot: V = [0.15, 0.17, 0.1];
  for (const s of [-1, 1]) {
    for (const [x0, y0, c0, x1, y1, c1] of [
      [-1.15, 0, foot, -0.75, 0.38, slope], [-0.75, 0.38, top, 0.75, 0.4, top], [0.75, 0.4, slope, 1.15, 0, foot],
    ] as [number, number, V, number, number, V][]) {
      const parts = 16;
      for (let i = 0; i < parts; i++) {
        const z0 = 12 - (length * i) / parts, z1 = 12 - (length * (i + 1)) / parts;
        b.quad([x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1], c0, c1, c1, c0, s);
      }
    }
  }
  for (let z = -every * 0.5; z > 12 - length; z -= every) {
    for (let i = -5; i < 5; i++) { // split up, because fog is worked out per corner
      const l = i * 11, r = l + 11;
      b.quad([l, 0, z + 0.42], [r, 0, z + 0.42], [r, 0.24, z + 0.2], [l, 0.24, z + 0.2], foot, foot, slope, slope, 0);
      b.quad([l, 0.24, z + 0.2], [r, 0.24, z + 0.2], [r, 0.24, z - 0.25], [l, 0.24, z - 0.25], top, top, top, top, 0);
    }
  }
  return b.build('side');
}
