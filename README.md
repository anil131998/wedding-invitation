# Wedding invitation

A one-page wedding invitation in plain HTML and CSS: ivory and kasavu gold, a budded cross, jasmine, and coconut palms over a paddy field.
Each swipe, wheel turn or arrow key moves to the next section.

Live at **https://anil131998.github.io/wedding-invitation/**. Every change to `main` republishes it in about a minute.

## Updating from your phone

Open the repository on github.com (the GitHub app or a browser).

**Words, names, date, venues** live in [`src/content.json`](src/content.json). Tap the file, then the pencil, edit the text between the quotes, and choose *Commit changes*.

- `date` is the wedding start time in India time, for example `2027-02-06T11:00:00+05:30`. The countdown, calendar button and dates on every page come from it.
- `\n` starts a new line.
- `rsvp.whatsapp` holds the number with country code, for example `919876543210`. The RSVP button shows only when it is filled in.
- Directions open Google Maps searching for `mapQuery`, or for the place and address. Paste a Maps share link into `map` to use that instead.
- Each event can have a `photo` from the `places/` folder (for example `church` for `places/church.jpg`), or an `icon`: `church` or `rings`.

**Photos** live in the [`photos/`](photos) folder and appear in file-name order: `01.jpg` first.

- To add photos: open `photos/`, choose *Add file → Upload files*, pick them, and commit.
- To change the order, rename the files (`01`, `02` ...). To remove one, open it and delete it.
- The first photo is also the preview picture when the link is shared on WhatsApp.
- Each photo pairs with one entry in `moments` in `content.json` (title and line of text, plus `focus`, the part of the photo to keep in the arch: `"50% 30%"` means centre, upper third).
  Photos beyond the number of moments go into small galleries of four.
- JPEG works everywhere. iPhone HEIC files may be skipped: share them as "Most Compatible" or JPEG.
- The site makes small copies of every photo when it publishes and drops location and camera details from them.
  The files you upload stay in the repository as they are, and the repository is public, so upload copies without location if that matters to you.

## On a computer

```
npm install
npm run dev       # local preview, also on your phone over Wi-Fi
npm run build     # the published files, in dist/
npm run preview   # serve dist/ on port 4173
```

`?stop=3` opens at the fourth section; `?flat` shows the plain scrolling page used when scripts are off.

## How it is built

- `src/render.ts` turns `content.json` into the page's HTML when the site is built, so the invitation shows before any script loads.
- `src/ornaments.ts` draws the cross, jasmine, palms, paddy and icons as small inline SVG.
- `src/main.ts` and `src/input.ts` handle one-section-per-swipe and the countdown (about 3 KB).
- `tools/photos.mjs` makes the 720 px and 1400 px copies of each photo and the 1200 × 630 share picture.
- Church photo: Mor Sabor Mor Afroth Cathedral, Akaparambu, by Challiyan on Malayalam Wikipedia, released into the public domain.
