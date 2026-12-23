// Builds the page's HTML from content.json and the photo list at build time,
// so the invitation shows at once, before any script has loaded.
import { cross, jasmine, palm, paddy, icon } from './ornaments.ts';

export interface Person { name: string; fullName: string; parents: string; home?: string }
export interface WeddingEvent {
  title: string; icon?: string; photo?: string; photoAlt?: string; credit?: string;
  time: string; place: string; address?: string; mapQuery?: string; map?: string;
}
export interface Content {
  siteUrl: string;
  bride: Person; groom: Person;
  date: string;
  blessing: string; cover: string;
  invite: { title: string; body: string };
  verse: { text: string; ref: string };
  moments: { title: string; body: string; alt?: string; focus?: string }[];
  events: WeddingEvent[];
  countdown: { title: string; done: string };
  gallery: { title: string };
  closing: { title: string; body: string; hosts?: string };
  rsvp: { whatsapp: string; label: string; message: string };
}
export interface Photo { src: string; srcset: string; w: number; h: number }
export interface Photos { photos: Photo[]; places: Record<string, Photo>; share: string }

const esc = (s = '') => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const text = (s = '') => esc(s).replace(/\n/g, '<br>');
const a = (d: number, cls = '') => `class="a${cls ? ' ' + cls : ''}" style="--d:${d}"`;

const IST = 'Asia/Kolkata';
function longDate(iso: string) {
  const d = new Date(iso);
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: IST, ...o }).format(d);
  return { weekday: part({ weekday: 'long' }), day: part({ day: 'numeric' }), month: part({ month: 'long' }), year: part({ year: 'numeric' }) };
}

function img(p: Photo, alt: string, sizes: string, focus = '50% 35%', eager = false) {
  return `<img src="${p.src}" srcset="${p.srcset}" sizes="${sizes}" width="${p.w}" height="${p.h}" alt="${esc(alt)}" style="object-position:${esc(focus)}" decoding="async"${eager ? '' : ' loading="lazy"'}>`;
}

function mapLink(e: WeddingEvent) {
  if (e.map) return e.map;
  const q = e.mapQuery || [e.place, e.address].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

function calendarLink(c: Content) {
  const start = new Date(c.date), end = new Date(start.getTime() + 4 * 3600e3);
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const where = c.events[0] ? [c.events[0].place, c.events[0].address].filter(Boolean).join(', ') : '';
  const q = new URLSearchParams({
    action: 'TEMPLATE', text: `Wedding of ${c.bride.name} & ${c.groom.name}`,
    dates: `${f(start)}/${f(end)}`, location: where, details: c.siteUrl,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

type Section = { id: string; label: string; cls: string; html: string; back?: string };

export function render(c: Content, ph: Photos) {
  const d = longDate(c.date);
  const names = `${c.bride.name} &amp; ${c.groom.name}`;
  const sections: Section[] = [];
  const add = (id: string, label: string, cls: string, html: string, back?: string) => sections.push({ id, label, cls, html, back });
  const scenery = (a: number, b: number) => `<div class="scenery">${palm('palm left', a)}${palm('palm right', b)}${paddy()}</div>`;

  add('welcome', 'Welcome', 'cover', `
    <p ${a(0, 'blessing')}>${esc(c.blessing)}</p>
    <div ${a(1)}>${cross()}</div>
    <p ${a(2, 'eyebrow')}>${esc(c.cover)}</p>
    <h1 ${a(3, 'names')}><span>${esc(c.bride.name)}</span><span class="amp">&amp;</span><span>${esc(c.groom.name)}</span></h1>
    <p ${a(4, 'when')}><span>${esc(d.weekday)}</span><b>${esc(d.day)} ${esc(d.month)} ${esc(d.year)}</b></p>
    <p ${a(6, 'hint')}><span class="touch">Swipe up</span><span class="mouse">Scroll down</span><i></i></p>`, scenery(3, 11));

  add('invite', 'Invitation', 'verse', `
    <h2 ${a(0)}>${esc(c.invite.title)}</h2>
    <p ${a(1, 'lead')}>${text(c.invite.body)}</p>
    <div ${a(2)}>${jasmine()}</div>
    <blockquote ${a(3)}><p>&ldquo;${esc(c.verse.text)}&rdquo;</p><cite>${esc(c.verse.ref)}</cite></blockquote>`);

  c.moments.forEach((m, i) => {
    const p = ph.photos[i];
    if (!p) return;
    add(`moment-${i + 1}`, m.title, `moment${i % 2 ? ' alt' : ''}`, `
    <figure ${a(0, 'arch')}>${img(p, m.alt || m.title, '(min-aspect-ratio: 5/4) 36vw, 78vw', m.focus)}</figure>
    <div class="txt">
      <div ${a(1)}>${jasmine()}</div>
      <h2 ${a(2)}>${esc(m.title)}</h2>
      <p ${a(3, 'lead')}>${text(m.body)}</p>
    </div>`);
  });

  const person = (p: Person, role: string, d0: number) => `
      <div ${a(d0, 'person')}><p class="eyebrow">${role}</p><h3>${esc(p.fullName)}</h3><p>${text(p.parents)}</p>${p.home ? `<p class="home">${text(p.home)}</p>` : ''}</div>`;
  add('families', 'Families', 'families', `
    <h2 ${a(0)}>Our families</h2>
    <div class="pair">${person(c.bride, 'The bride', 1)}<p ${a(2, 'amp')}>&amp;</p>${person(c.groom, 'The groom', 3)}</div>`);

  c.events.forEach((e, i) => {
    const p = e.photo ? ph.places[e.photo.toLowerCase()] : undefined;
    add(`event-${i + 1}`, e.title, `event${p ? ' has-photo' : ''}`, `
    ${p ? `<figure ${a(0, 'wide')}>${img(p, e.photoAlt || e.place, '(min-aspect-ratio: 5/4) 40vw, 86vw', '50% 40%')}${e.credit ? `<figcaption>${esc(e.credit)}</figcaption>` : ''}</figure>` : `<div ${a(0)}>${icon(e.icon)}</div>`}
    <div class="txt">
      <p ${a(1, 'eyebrow')}>${esc(d.weekday)}, ${esc(d.day)} ${esc(d.month)} &middot; ${esc(e.time)}</p>
      <h2 ${a(2)}>${esc(e.title)}</h2>
      <p ${a(3, 'place')}>${text(e.place)}</p>
      ${e.address ? `<p ${a(4, 'lead')}>${text(e.address)}</p>` : ''}
      <p ${a(5)}><a class="btn" href="${esc(mapLink(e))}" target="_blank" rel="noopener">Get directions</a></p>
    </div>`);
  });

  add('countdown', 'Countdown', 'countdown', `
    <div ${a(0)}>${jasmine()}</div>
    <h2 ${a(1)}>${esc(c.countdown.title)}</h2>
    <div ${a(2, 'count')} data-date="${esc(c.date)}" data-done="${esc(c.countdown.done)}" role="timer">
      <p><b data-u="d">&ndash;</b><span>Days</span></p><p><b data-u="h">&ndash;</b><span>Hours</span></p>
      <p><b data-u="m">&ndash;</b><span>Minutes</span></p><p><b data-u="s">&ndash;</b><span>Seconds</span></p>
    </div>
    <p ${a(3, 'when')}><span>${esc(d.weekday)}</span><b>${esc(d.day)} ${esc(d.month)} ${esc(d.year)}</b></p>
    <p ${a(4)}><a class="btn" href="${esc(calendarLink(c))}" target="_blank" rel="noopener">Add to calendar</a></p>`);

  const extra = ph.photos.slice(c.moments.length);
  for (let i = 0; i < extra.length && i < 12; i += 4) {
    const page = extra.slice(i, i + 4);
    add(`gallery-${i / 4 + 1}`, c.gallery.title, `gallery n${page.length}`, `
    <h2 ${a(0)}>${esc(c.gallery.title)}</h2>
    <div class="grid">${page.map((p, k) => `<figure ${a(k + 1)}>${img(p, 'Photo of the couple', '(min-aspect-ratio: 5/4) 20vw, 42vw')}</figure>`).join('')}</div>`);
  }

  const wa = c.rsvp.whatsapp.replace(/\D/g, '');
  add('rsvp', 'With love', 'closing', `
    <div ${a(0)}>${cross('cross small')}</div>
    <h2 ${a(1)}>${esc(c.closing.title)}</h2>
    <p ${a(2, 'lead')}>${text(c.closing.body)}</p>
    ${c.closing.hosts ? `<p ${a(3, 'hosts')}>${text(c.closing.hosts)}</p>` : ''}
    ${wa ? `<p ${a(4)}><a class="btn solid" href="https://wa.me/${wa}?text=${encodeURIComponent(c.rsvp.message)}" target="_blank" rel="noopener">${esc(c.rsvp.label)}</a></p>` : ''}
    <p ${a(5, 'names small')}>${names}</p>`, scenery(5, 17));

  const html = sections.map((s, i) =>
    `<section id="${s.id}" class="sec ${s.cls}${i === 0 ? ' on' : i === 1 ? ' near' : ''}" aria-label="${esc(s.label)}">${s.back || ''}<div class="in">${s.html}</div></section>`).join('\n');

  const title = `${c.bride.name} & ${c.groom.name} · Wedding Invitation`;
  const desc = `${d.weekday}, ${d.day} ${d.month} ${d.year}${c.events[0] ? ` · ${c.events[0].place}` : ''}`;
  const image = ph.share ? new URL(ph.share, c.siteUrl).href : '';
  const meta = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(c.siteUrl)}">`,
    image && `<meta property="og:image" content="${esc(image)}">`,
    image && `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  ].filter(Boolean).join('\n    ');
  return { html, meta };
}
