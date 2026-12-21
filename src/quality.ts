export interface Level { name: string; drops: number; pixelRatio: number; fps: number; gap: number; photo: number; rice: number; backTrees: boolean }

// gap = shortest time in ms between drawn frames. Set below 1000/fps so that 72, 90 and 120 Hz screens stay smooth.
export const LEVELS: Level[] = [
  { name: 'lowest', drops: 70, pixelRatio: 0.75, fps: 30, gap: 25, photo: 512, rice: 300, backTrees: false },
  { name: 'low', drops: 130, pixelRatio: 1, fps: 30, gap: 25, photo: 512, rice: 600, backTrees: false },
  { name: 'medium', drops: 240, pixelRatio: 1.5, fps: 60, gap: 10.5, photo: 768, rice: 1100, backTrees: true },
  { name: 'high', drops: 400, pixelRatio: 2, fps: 60, gap: 10.5, photo: 1024, rice: 1700, backTrees: true },
];

/** Picks a quality level from measured frame times, never from the phone model. */
export class Quality {
  index = 2;
  fps = 0;
  worst = 0;
  private locked = false;
  private ceiling = LEVELS.length - 1;
  private frames: number[] = [];
  private raw: number[] = [];
  private elapsed = 0;
  private good = 0;
  private settle = 1000;

  constructor(private onChange: () => void) {
    const forced = LEVELS.findIndex((l) => l.name === new URLSearchParams(location.search).get('q'));
    if (forced >= 0) { this.index = forced; this.locked = true; }
  }

  get level() { return LEVELS[this.index]; }

  /** Ignore the next moments, for example after the tab was hidden. */
  pause(ms = 600) { this.settle = ms; this.frames = []; this.raw = []; this.elapsed = 0; }

  /** Time between browser frames, including the ones skipped by the frame cap. */
  tick(ms: number) { if (this.settle <= 0) this.raw.push(ms); }

  /** Time between drawn frames. Returns true when a new measurement is ready. */
  frame(ms: number, scrolling: boolean): boolean {
    // A gap this long means the browser paused the page. It says nothing about the phone's speed.
    if (ms > 400) { this.pause(); return false; }
    if (this.settle > 0) { this.settle -= ms; return false; }
    this.frames.push(ms);
    this.elapsed += ms;
    if (this.elapsed < 1500) return false;
    // The median ignores a single hitch, such as a photo loading.
    const median = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1] ?? 0;
    const drawn = median(this.frames), raw = median(this.raw);
    this.fps = (1000 * this.frames.length) / this.elapsed;
    this.worst = Math.max(...this.frames);
    this.frames = []; this.raw = []; this.elapsed = 0;
    if (this.locked) return true;

    const budget = 1000 / this.level.fps;
    if (drawn > budget * 1.35 && this.index > 0) {
      this.ceiling = --this.index; // do not climb back to a level that failed
      this.good = 0;
      this.changed();
    } else if (raw < 18.5 && this.index < this.ceiling) {
      if (++this.good >= 3 && !scrolling) { this.index++; this.good = 0; this.changed(); }
    } else this.good = 0;
    return true;
  }

  private changed() { this.pause(); this.onChange(); }
}
