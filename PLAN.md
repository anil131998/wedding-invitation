# Wedding invitation: site plan

## 1. The idea

A monsoon day over a paddy field, framed by coconut trees on both sides. The rain is made of small hearts. Larger heart droplets hang in the rain, each holding one of your photos. Each scroll flies the camera through the 3D field to the next droplet, with a wedding detail below it.

The rain eases as the page goes on. By the last section it has almost stopped, and the light has turned from grey-green to gold.

**Scrolling is the only input.** There is no "tap to open" and no scratch card. The only things to tap are ordinary links: map, WhatsApp and calendar.

## 2. What to take from the two references

| Section | wooowinvites | bigdate | Ours |
|---|---|---|---|
| Opening | Envelope, tap to open | Photo and names | Rain scene and names, no tap |
| Date | Scratch to reveal | Scratch to reveal | Revealed by scrolling |
| Invitation message | Yes | - | Yes |
| Couple and parents' names | - | Yes, round portraits | Yes, one heart drop each |
| Our story | Long text | - | 2 or 3 short moments, one photo each |
| Venue and map | Yes | Yes, with venue photo | Yes |
| Schedule | Yes | - | Yes |
| RSVP | Form | - | WhatsApp button |
| Thank you and share | - | Yes | Yes |

## 3. Scroll storyboard

| # | Chapter | In the heart drop | Text |
|---|---|---|---|
| 0 | Opening | None, full scene | Names, "are getting married", scroll hint |
| 1 | Invitation | Best photo of you both | Invitation message |
| 2 | Bride | Solo photo | Name, parents' names |
| 3 | Groom | Solo photo | Name, parents' names |
| 4 | Our story | 2 or 3 photos, one drop each | One or two lines per photo |
| 5 | The date | Couple photo | Day, month and year appear in turn, then a countdown |
| 6 | Venue | Venue photo | Address, time, "Open in Maps" |
| 7 | Schedule | None, rain thins out | Ceremony, reception, other events |
| 8 | Closing | Final photo, golden light | Thank you, RSVP on WhatsApp, add to calendar, share |

**One swipe, one section.** Any scroll gesture (swipe, wheel, trackpad or arrow key) moves exactly one section, forwards or back.

**The camera does the moving.** The photo droplets hang at fixed places in the field. On each swipe the camera flies through the droplet in front of it, down the row of trees, and stops at the next one. The rain slows down while it rests.

**"Random" droplets:** each droplet's place, height and angle are random on every visit. The camera always stops where the photo and text are easy to read.
## 4. Look

- **Colours:** paddy green, wet palm green, rain-cloud grey, warm cream for text, gold for the ending
- **Type:** one display font for names and headings, one plain font for details, cut down to the characters used
- **Photos:** the heart crops the corners and the top centre, so faces need to sit near the middle
- **Layout:** designed for a 360 px wide phone first. On desktop the scene widens and the text stays in a narrow column

## 5. How it is built

**Stack:** Vite, TypeScript and Three.js. No React and no animation library. All names, dates, text and photos live in one `content.json`.

**Two layers**

1. One fixed Three.js canvas: field, trees, rain, photo drops
2. Normal HTML on top for all text and links, so it stays sharp, readable and tappable

The page itself does not scroll. `src/input.ts` turns each gesture into one step.

**Scene parts** (all real 3D, lit by colours stored in the models)

| Part | Method | Why it is cheap |
|---|---|---|
| Coconut trees | Two 3D models: detailed nearby, simple far away | Trees outside the view are not drawn |
| Rice plants | One patch of 3D plants that follows the camera | One draw call, moved on the GPU |
| Field, banks, sky | Simple shapes with two small images | Little to compute per pixel |
| Heart rain | Hearts with fixed places in the world, trails stretched by the camera's speed | One draw call, moved on the GPU |
| Photo droplets | Rounded 3D hearts with a faked water surface | No real refraction, which is too slow |

**Not used:** real-time shadows, post-processing, physical glass materials, video backgrounds.
## 6. Performance rules

**Target:** a steady 30 fps on a budget Android phone with 2-3 GB RAM (Redmi 9A class), and 60 fps on mid-range phones and up.

| Budget | Limit |
|---|---|
| Download before the opening scene shows | 1 MB |
| Full page including all photos | 3 MB |
| Draw calls per frame | 15 |
| Triangles per frame | 30,000 on Low, 60,000 on High |
| Texture memory | 40 MB |

| Quality level | Drops | Rice plants | Max pixel ratio | Target fps |
|---|---|---|---|---|
| Lowest | 70 | 300 | 0.75 | 30 |
| Low | 130 | 600 | 1 | 30 |
| Medium | 240 | 1,100 | 1.5 | 60 |
| High | 400 | 1,700 | 2 | 60 |
- Every phone starts on Medium. It moves up or down based on measured frame time, not on guessing the phone model.
- Only the previous, current and next photos stay in GPU memory. Each is uploaded before it is needed, during a hold, to avoid stutter.
- Rendering stops when the tab is hidden.
- If WebGL is missing or crashes, the guest gets a still background with the same photos and text. Guests who have reduced motion turned on get a calmer version.

These limits are design targets. Phase 1 tests them on a real phone.

## 7. Tools

- **Blender:** connected and working. Optional now: the trees, rice and field are 3D models generated in code. Blender can replace them if you want more realism.
- **Figma:** not connected to this session. It is optional, because the layout can be designed directly in the browser at phone size.

## 8. Build phases

1. **Prototype:** heart rain, one photo drop and scrolling, with placeholder art. *Done when it holds 30 fps on your slowest phone.*
2. **Final art:** trees, field and light, in code or Blender. *Done when you approve the opening screen.*
3. **All chapters:** full storyboard with your text and photos. *Done when it reads properly from top to bottom and back.*
4. **Optimise and test:** quality levels, fallback, budgets. *Done when it passes on low-end Android, on iPhone, and inside the WhatsApp and Instagram browsers.*
5. **Launch:** static hosting, link preview image and title for WhatsApp, hidden from search engines.

The prototype comes before the art on purpose. If the main effect is too slow, it is better to know before the scene is drawn.

## 9. Needed from you

**Before phase 1**

- The slowest phone you can test on

**Before phase 3**

- Names as they should appear, and parents' names
- Date, times, venue names and map links
- 7 to 9 photos: 3 or 4 of you both, one solo each, 2 or 3 for the story
- Invitation message and 2 or 3 short story moments
- Language: English only, or a second language too
- WhatsApp number for RSVPs. Anyone with the link can see it

## 10. Choices already made (say so if you disagree)

- **RSVP by WhatsApp, not a form.** No database to run, and replies come to your phone.
- **No music by default.** Browsers block sound until the guest taps, so it cannot start from scrolling. A small sound button can be added.
- **The heart fills most of the screen, not all of it.** This leaves room for text and is lighter on slow phones.
