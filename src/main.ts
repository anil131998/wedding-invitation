import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/great-vibes/latin-400.css';
import { onStep } from './input';

declare global { interface Window { __ready?: boolean } }

const root = document.documentElement;
const params = new URLSearchParams(location.search);
const sections = [...document.querySelectorAll<HTMLElement>('.sec')];
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

if (!params.has('flat') && sections.length > 1) start();
else root.classList.remove('live');
window.__ready = true;
startCountdown();

function start() {
  root.classList.add('live');
  const dots = document.getElementById('dots')!;
  const buttons = sections.map((s, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', s.getAttribute('aria-label') || `Section ${i + 1}`);
    b.addEventListener('click', () => goTo(i));
    dots.append(b);
    return b;
  });

  let current = -1, changed = 0;
  const last = sections.length - 1;

  function goTo(index: number) {
    index = Math.max(0, Math.min(last, index));
    if (index === current) return;
    changed = performance.now();
    current = index;
    sections.forEach((s, i) => {
      s.classList.toggle('on', i === index);
      s.classList.toggle('above', i < index);
      s.classList.toggle('near', i !== index && i >= index - 1 && i <= index + 2); // keeps neighbours' photos loaded
      s.inert = i !== index;
    });
    buttons.forEach((b, i) => b.toggleAttribute('aria-current', i === index));
    root.classList.toggle('at-end', index === last);
  }

  const wait = () => (reduce.matches ? 350 : 800);
  onStep(
    (dir) => { if (performance.now() - changed > wait()) goTo(current + dir); },
    (to) => goTo(to === 'first' ? 0 : last),
  );
  goTo(Number(params.get('stop')) || 0);
}

function startCountdown() {
  const box = document.querySelector<HTMLElement>('.count');
  if (!box) return;
  const when = new Date(box.dataset.date!).getTime();
  const units = Object.fromEntries([...box.querySelectorAll<HTMLElement>('[data-u]')].map((el) => [el.dataset.u!, el]));
  const tick = () => {
    let left = Math.max(0, Math.floor((when - Date.now()) / 1000));
    if (left === 0) { box.textContent = box.dataset.done || ''; box.classList.add('done'); return; }
    const d = Math.floor(left / 86400); left -= d * 86400;
    const h = Math.floor(left / 3600); left -= h * 3600;
    const m = Math.floor(left / 60), s = left - m * 60;
    units.d.textContent = String(d);
    units.h.textContent = String(h).padStart(2, '0');
    units.m.textContent = String(m).padStart(2, '0');
    units.s.textContent = String(s).padStart(2, '0');
    setTimeout(tick, 1000 - (Date.now() % 1000));
  };
  tick();
}
