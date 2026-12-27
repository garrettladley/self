/** Shared canvas plumbing: device-pixel sizing, and a loop that only runs on screen. */
export interface Stage {
  /** Run the loop until `frame` returns false. */
  wake: () => void;
}

export const prefersCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A theme color for canvas, by token name: `token("clay")` is `--color-clay`. */
export const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();

/**
 * `frame` draws in CSS pixels and returns whether it needs another frame.
 */
export function createStage(
  canvas: HTMLCanvasElement,
  frame: (
    ctx: CanvasRenderingContext2D,
    size: { w: number; h: number; dpr: number },
    dt: number,
  ) => boolean,
): Stage {
  const ctx = canvas.getContext("2d")!;
  let raf = 0;
  let last = 0;
  let visible = false;

  const draw = (now: number) => {
    raf = 0;
    if (!canvas.isConnected) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const more = frame(ctx, { w, h, dpr }, dt);
    last = more ? now : 0;
    if (more && visible) raf = requestAnimationFrame(draw);
  };
  const wake = () => {
    if (visible && !raf) raf = requestAnimationFrame(draw);
  };

  new ResizeObserver(wake).observe(canvas);
  new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) {
        last = 0;
        return;
      }
      wake();
    },
    { rootMargin: "80px" },
  ).observe(canvas);

  return { wake };
}

/** Run once per matching element, on first load and after client-side navigation. */
export function mount(selector: string, init: (root: HTMLElement) => void) {
  const done = new WeakSet<HTMLElement>();
  const run = () =>
    document.querySelectorAll<HTMLElement>(selector).forEach((root) => {
      if (done.has(root)) return;
      done.add(root);
      init(root);
    });
  document.addEventListener("astro:page-load", run);
  run();
}
