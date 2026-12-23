// Makes small, phone-friendly copies of every photo before the site is built.
//   photos/   your photos, shown in file-name order (01.jpg, 02.jpg ...)
//   places/   venue photos, used by name (church.jpg -> "photo": "church" in content.json)
// Output goes to public/p/ and src/photos.gen.json; both are rebuilt every time and never committed.
// Location and camera details are dropped from every copy.
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { readdirSync, statSync, mkdirSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { join, parse } from 'node:path';

const root = join(import.meta.dirname, '..');
const OUT = join(root, 'public', 'p');
const LIST = join(root, 'src', 'photos.gen.json');
const IMAGE = /\.(jpe?g|png|webp|avif|tiff?|heic|heif)$/i;
const SIZES = [720, 1400];

const list = (dir) => existsSync(join(root, dir))
  ? readdirSync(join(root, dir)).filter((f) => IMAGE.test(f))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }))
    .map((f) => join(root, dir, f))
  : [];

mkdirSync(OUT, { recursive: true });
const keep = new Set();

const key = (file) => {
  const s = statSync(file);
  return createHash('sha1').update(`${parse(file).base}|${s.size}|${s.mtimeMs}|v2`).digest('hex').slice(0, 8);
};

async function shrink(file, name) {
  const id = key(file);
  const out = SIZES.map((w) => `${name}-${id}-${w}.jpg`);
  out.forEach((f) => keep.add(f));
  if (!out.every((f) => existsSync(join(OUT, f)))) {
    for (const [i, w] of SIZES.entries()) {
      await sharp(file, { failOn: 'none' }).rotate()
        .resize({ width: w, height: Math.round(w * 1.5), fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: w > 1000 ? 74 : 78, mozjpeg: true })
        .toFile(join(OUT, out[i]));
    }
  }
  const widths = await Promise.all(out.map((f) => sharp(join(OUT, f)).metadata()));
  return {
    src: `p/${out[1]}`,
    srcset: out.map((f, i) => `p/${f} ${widths[i].width}w`).join(', '),
    w: widths[1].width, h: widths[1].height,
  };
}

const result = { photos: [], places: {}, share: '' };

for (const [i, file] of list('photos').entries()) {
  try {
    result.photos.push(await shrink(file, String(i + 1).padStart(2, '0')));
  } catch (e) {
    console.warn(`Skipped ${parse(file).base}: ${e.message} (try saving it as JPEG)`);
  }
}
for (const file of list('places')) {
  const name = parse(file).name.toLowerCase();
  try { result.places[name] = await shrink(file, `place-${name}`); }
  catch (e) { console.warn(`Skipped ${parse(file).base}: ${e.message}`); }
}

// Link preview for WhatsApp and others: the first photo, cropped to 1200 x 630 around the faces.
const first = list('photos')[0];
if (first) {
  const name = `share-${key(first)}.jpg`;
  keep.add(name);
  if (!existsSync(join(OUT, name))) {
    await sharp(first, { failOn: 'none' }).rotate()
      .resize(1200, 630, { fit: 'cover', position: sharp.strategy.attention })
      .jpeg({ quality: 78, mozjpeg: true }).toFile(join(OUT, name));
  }
  result.share = `p/${name}`;
}

for (const f of readdirSync(OUT)) if (!keep.has(f)) rmSync(join(OUT, f));
writeFileSync(LIST, JSON.stringify(result, null, 2));
console.log(`Photos ready: ${result.photos.length} photos, ${Object.keys(result.places).length} places.`);
