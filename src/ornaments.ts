// Gold line-art drawn as inline SVG: no image downloads, sharp at any size.
// Every shape uses currentColor, so CSS picks the colour.

const n = (v: number) => Math.round(v * 10) / 10;

/** Budded cross on a stepped base, like the granite cross in front of Kerala Syrian churches. */
export function cross(cls = 'cross') {
  const bud = (x: number, y: number, dx: number, dy: number) => {
    const px = -dy, py = dx; // sideways
    const c = (ox: number, oy: number, r: number) => `<circle cx="${n(x + ox)}" cy="${n(y + oy)}" r="${r}"/>`;
    return c(dx * 5, dy * 5, 4.6) + c(px * 5.4 - dx * 0.5, py * 5.4 - dy * 0.5, 3.8) + c(-px * 5.4 - dx * 0.5, -py * 5.4 - dy * 0.5, 3.8);
  };
  const rays = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2, r1 = 30, r2 = i % 2 ? 40 : 47;
    return `M${n(60 + Math.cos(a) * r1)} ${n(56 + Math.sin(a) * r1)}L${n(60 + Math.cos(a) * r2)} ${n(56 + Math.sin(a) * r2)}`;
  }).join('');
  return `<svg class="${cls}" viewBox="0 0 120 170" aria-hidden="true">
  <path d="${rays}" fill="none" stroke="currentColor" stroke-width="1" opacity=".45"/>
  <g fill="currentColor">
    <path d="M56 22h8l1 30h27l-.5 8H65l3 66H52l3-66H28.5l-.5-8h27z"/>
    ${bud(60, 20, 0, -1)}${bud(94, 56, 1, 0)}${bud(26, 56, -1, 0)}
    <circle cx="60" cy="56" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <path d="M44 126h32l3 8H41zM36 136h48l4 9H32zM26 147h68l5 11H21z"/>
  </g>
</svg>`;
}

/** Jasmine (mullappoo) divider. */
export function jasmine(cls = 'divider') {
  const petals = Array.from({ length: 5 }, (_, i) =>
    `<ellipse cx="100" cy="11" rx="3.4" ry="8" transform="rotate(${i * 72} 100 19)"/>`).join('');
  const bud = (x: number) => `<ellipse cx="${x}" cy="19" rx="2.6" ry="4.6" transform="rotate(90 ${x} 19)"/>`;
  return `<svg class="${cls}" viewBox="0 0 200 38" aria-hidden="true">
  <path d="M8 19H76M124 19H192" stroke="currentColor" stroke-width="1" fill="none"/>
  <g fill="none" stroke="currentColor" stroke-width="1.3">${petals}</g>
  <circle cx="100" cy="19" r="2.4" fill="currentColor"/>
  <g fill="currentColor">${bud(84)}${bud(116)}<circle cx="70" cy="19" r="1.6"/><circle cx="130" cy="19" r="1.6"/></g>
</svg>`;
}

/** Coconut palm in fine lines. */
export function palm(cls = 'palm', seed = 1) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const crown = [150, 92];
  // trunk: gentle curve from the ground to the crown, with ring marks
  const base = [70, 430], ctrl = [40, 250];
  const at = (t: number) => [
    (1 - t) ** 2 * base[0] + 2 * (1 - t) * t * ctrl[0] + t * t * crown[0],
    (1 - t) ** 2 * base[1] + 2 * (1 - t) * t * ctrl[1] + t * t * crown[1],
  ];
  let trunk = `M${base[0] - 7} ${base[1]}Q${ctrl[0] - 6} ${ctrl[1]} ${crown[0] - 3} ${crown[1] + 6}M${base[0] + 7} ${base[1]}Q${ctrl[0] + 8} ${ctrl[1]} ${crown[0] + 4} ${crown[1] + 7}`;
  for (let t = 0.08; t < 0.95; t += 0.055) {
    const [x, y] = at(t), w = 7 - t * 3;
    trunk += `M${n(x - w)} ${n(y + 1)}Q${n(x)} ${n(y + 3)} ${n(x + w)} ${n(y - 1)}`;
  }
  let fronds = '', leaves = '';
  const angles = [-172, -148, -122, -96, -70, -44, -18, 8, 30];
  for (const deg of angles) {
    const a = ((deg + (rnd() - 0.5) * 10) * Math.PI) / 180;
    const len = 118 + rnd() * 40, dx = Math.cos(a), dy = Math.sin(a);
    const droop = len * (0.25 + 0.45 * Math.abs(dx));
    const p1 = [crown[0] + dx * len * 0.55, crown[1] + dy * len * 0.55 - 10];
    const p2 = [crown[0] + dx * len, crown[1] + dy * len * 0.6 + droop];
    fronds += `M${crown[0]} ${crown[1]}Q${n(p1[0])} ${n(p1[1])} ${n(p2[0])} ${n(p2[1])}`;
    for (let t = 0.14; t < 0.97; t += 0.06) {
      const x = (1 - t) ** 2 * crown[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0];
      const y = (1 - t) ** 2 * crown[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1];
      let tx = 2 * (1 - t) * (p1[0] - crown[0]) + 2 * t * (p2[0] - p1[0]);
      let ty = 2 * (1 - t) * (p1[1] - crown[1]) + 2 * t * (p2[1] - p1[1]);
      const tl = Math.hypot(tx, ty); tx /= tl; ty /= tl;
      const l = 30 * (1 - t) + 9;
      for (const side of [1, -1]) {
        let lx = -ty * side * 0.75 + tx * 0.45, ly = tx * side * 0.75 + ty * 0.45 + 0.75;
        const ll = Math.hypot(lx, ly); lx /= ll; ly /= ll;
        leaves += `M${n(x)} ${n(y)}l${n(lx * l)} ${n(ly * l)}`;
      }
    }
  }
  return `<svg class="${cls}" viewBox="0 0 320 432" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">
  <path d="${trunk}" stroke-width="1.6"/>
  <path d="${fronds}" stroke-width="2"/>
  <path d="${leaves}" stroke-width="1.1"/>
  <g fill="currentColor" stroke="none"><circle cx="145" cy="102" r="5"/><circle cx="155" cy="104" r="5"/><circle cx="150" cy="111" r="5"/></g>
</svg>`;
}

/** Rows of paddy tufts fading into the distance. */
export function paddy(cls = 'paddy') {
  let s = 7, d = '';
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const rows = [[8, 0.55, 26], [22, 0.8, 20], [40, 1.1, 15], [62, 1.45, 11]];
  for (const [y, k, gap] of rows) {
    for (let x = rnd() * gap; x < 1000; x += gap * (0.8 + rnd() * 0.4)) {
      const h = 9 * k;
      d += `M${n(x)} ${y + h}q${n(-2 * k)} ${n(-h * 0.6)} ${n(-4 * k)} ${n(-h)}M${n(x)} ${y + h}l${n(0.4 * k)} ${n(-h * 1.1)}M${n(x)} ${y + h}q${n(2 * k)} ${n(-h * 0.6)} ${n(4.5 * k)} ${n(-h * 0.9)}`;
    }
  }
  return `<svg class="${cls}" viewBox="0 0 1000 80" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/></svg>`;
}

/** Small icons for each event. */
export function icon(name: string | undefined) {
  if (name === 'rings') return `<svg class="icon" viewBox="0 0 100 70" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4">
  <circle cx="40" cy="42" r="19"/><circle cx="60" cy="42" r="19"/>
  <path d="M34 20l6-8 6 8-6 4z" fill="currentColor" stroke-width="1"/></svg>`;
  // Kerala church front: stepped gable, scroll shoulders, arched door, cross on top
  return `<svg class="icon" viewBox="0 0 100 80" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
  <path d="M50 4v12M45 8.5h10"/>
  <path d="M24 76V40q0-6 6-8l6-2V22l14-6 14 6v8l6 2q6 2 6 8v36z"/>
  <path d="M8 76V56h16M92 76V56H76M4 56l20-6M96 56l-20-6"/>
  <path d="M43 76V62a7 7 0 0 1 14 0v14M47 34a3 3 0 0 1 6 0v6h-6zM2 76h96"/></svg>`;
}
