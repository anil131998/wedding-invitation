import type { Texture } from 'three';
import content from './content.json';
import { onStep } from './input';
import { Quality } from './quality';
import { loadTexture, WeddingScene } from './scene';

const root = document.documentElement;
const BASE = import.meta.env.BASE_URL;
const params = new URLSearchParams(location.search);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- Page text (ordinary HTML over the canvas) ----------
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
const story = document.getElementById('story')!;
function addSection(kind: string, ...children: HTMLElement[]) {
  const section = el('section', `chapter ${kind}`);
  section.append(...children);
  story.append(section);
  return section;
}

const { names, line, hint } = content.opening;
const title = el('h1');
title.append(el('span', '', names[0]), el('span', 'and', '&'), el('span', '', names[1]));
const heading = el('div');
heading.append(title, el('p', 'line', line));
const sections = [addSection('opening', heading, el('p', 'hint', hint))];

for (const c of content.chapters) {
  const img = el('img', 'flat');
  img.loading = 'lazy';
  img.alt = c.alt;
  img.src = BASE + c.photo;
  const text = el('div', 'text');
  text.append(el('h2', '', c.title), el('p', '', c.body));
  if (c.link) {
    const a = el('a', 'go', c.link.label);
    a.href = c.link.href;
    a.target = '_blank';
    a.rel = 'noopener';
    text.append(a);
  }
  sections.push(addSection('photo', img, text));
}
const last = el('div', 'text');
last.append(el('h2', '', content.closing.title), el('p', '', content.closing.body));
sections.push(addSection('closing', last));

/** Without WebGL this is an ordinary scrolling page that snaps to each section. */
function flatPage() {
  root.classList.remove('live');
  root.classList.add('no-webgl');
  sections.forEach((s) => s.removeAttribute('style'));
}

// ---------- 3D scene ----------
function start(scene: WeddingScene, canvas: HTMLCanvasElement) {
  root.classList.add('live');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const stats = document.getElementById('stats')!;
  const showStats = params.has('stats'); // add ?stats to the address to see the speed
  const end = sections.length - 1;

  // --- Size and quality ---
  let width = 0, height = 0;
  const quality = new Quality(applyQuality);
  function applyQuality() {
    scene.resize(width, height, quality.level, Math.min(devicePixelRatio || 1, quality.level.pixelRatio));
  }
  function measure() {
    if (canvas.clientWidth === width && canvas.clientHeight === height) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    applyQuality();
    quality.pause();
  }
  measure();
  addEventListener('resize', measure);

  // --- Steps: `target` is the section asked for, `at` is where the camera is now ---
  let target = clamp(Number(params.get('stop')) || 0, 0, end); // ?stop=2 opens there, ?stop=2.4 freezes a flight
  let lead = target, at = target, speed = 0;
  function goTo(next: number) {
    next = clamp(next, 0, end);
    if (next === target) return;
    target = next;
    if (calm.matches) { // no flight: fade out, move, fade in
      canvas.style.opacity = '0';
      setTimeout(() => { lead = at = target; speed = 0; canvas.style.opacity = ''; }, 350);
    }
  }
  onStep(
    (direction) => { if (Math.abs(target - at) < 0.45) goTo(target + direction); }, // finish most of a flight first
    (to) => goTo(to === 'first' ? 0 : end),
  );
  // Tabbing to a link brings its section into view.
  sections.forEach((s, i) => s.addEventListener('focusin', () => goTo(i)));

  // --- Photos: only the ones around the camera are kept in memory ---
  const photos: (Texture | null)[] = content.chapters.map(() => null);
  const failed = new Set<number>();
  let loading = false;
  function keepPhotos() {
    const here = Math.round(target) - 1;
    photos.forEach((t, i) => {
      if (!t || Math.abs(i - here) <= 1 || Math.abs(i - (at - 1)) <= 1.2) return;
      t.dispose();
      (t.image as Partial<ImageBitmap>).close?.();
      photos[i] = null;
    });
    if (loading) return;
    const next = [here, here + 1, here - 1].find((i) => i >= 0 && i < photos.length && !photos[i] && !failed.has(i));
    if (next === undefined) return;
    loading = true;
    loadTexture(BASE + content.chapters[next].photo, quality.level.photo, true)
      .then((t) => { scene.upload(t); photos[next] = t; })
      .catch((e) => { console.error(e); failed.add(next); })
      .finally(() => { loading = false; });
  }

  // --- Main loop ---
  const shown = sections.map(() => -1);
  function fadeText() {
    sections.forEach((s, i) => {
      const o = Math.round((1 - ramp(0.06, 0.3, Math.abs(at - i))) * 50) / 50;
      if (o === shown[i]) return;
      shown[i] = o;
      s.style.opacity = String(o);
      s.style.visibility = o || i === target ? 'visible' : 'hidden';
      s.style.pointerEvents = o > 0.5 ? 'auto' : 'none';
    });
  }

  let previous = 0, drawn = 0, time = Math.random() * 50, fall = 0, raf = 0;
  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    if (previous) quality.tick(now - previous);
    previous = now;
    const ms = now - drawn;
    if (ms < quality.level.gap) return; // frame cap
    drawn = now;
    const dt = Math.min(ms, 100) / 1000;

    // The lead moves at a steady pace and the camera follows it on a soft spring:
    // gentle start, gentle stop, and no jerk when the next swipe comes early.
    for (let left = dt; left > 0; left -= 0.02) {
      const h = Math.min(0.02, left);
      lead += clamp(target - lead, -0.8 * h * Math.max(1, Math.abs(target - lead)), 0.8 * h * Math.max(1, Math.abs(target - lead)));
      speed += ((lead - at) * 30 - speed * 11) * h;
      at += speed * h;
    }
    at = clamp(at, 0, end);

    const flying = clamp(Math.abs(speed) / 0.7);
    const motion = calm.matches ? 0.25 : 1;
    const fallSpeed = (1.5 + 3.5 * flying) * motion; // rain slows down when the camera rests
    time += dt * motion;
    fall += fallSpeed * dt;
    const progress = at / end;

    keepPhotos();
    fadeText();
    scene.render({
      at, dt, time, fall, fallSpeed, photos,
      warmth: ramp(0.5, 1, progress),
      rain: 1 - 0.88 * ramp(0.65, 1, progress),
      shade: 0.62,
      drift: calm.matches ? 0 : 1,
    });

    if (quality.frame(ms, flying > 0.05) && showStats) {
      const { calls, triangles } = scene.renderer.info.render;
      stats.textContent =
        `${quality.fps.toFixed(0)} fps  slowest ${quality.worst.toFixed(0)} ms\n` +
        `${quality.level.name}  ${canvas.width}x${canvas.height}\n${calls} draws  ${triangles} tris`;
    }
  }
  function run() {
    cancelAnimationFrame(raf);
    if (document.hidden) return;
    previous = 0;
    drawn = performance.now();
    quality.pause();
    raf = requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', run);

  // If the phone takes the graphics context away and does not return it, show the plain page.
  let lost = 0;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    cancelAnimationFrame(raf);
    lost = window.setTimeout(() => location.replace('?flat'), 3000);
  });
  canvas.addEventListener('webglcontextrestored', () => { clearTimeout(lost); applyQuality(); run(); });

  fadeText();
  Promise.all([loadTexture(BASE + 'scene/sky.jpg', null, false), loadTexture(BASE + 'scene/ground.jpg', null, true)])
    .then(([sky, ground]) => scene.setTextures(sky, ground))
    .catch(console.error)
    .finally(() => { run(); root.classList.add('ready'); });
}

const canvas = document.getElementById('scene') as HTMLCanvasElement;
let scene: WeddingScene | null = null;
if (!params.has('flat')) {
  try { scene = new WeddingScene(canvas, content.chapters.length); } catch (e) { console.warn('WebGL is not available', e); }
}
if (scene) start(scene, canvas);
else flatPage();
