import { Spring } from "./springs";
import { prefersCalm } from "./stage";

/** Counts an element's number up or down to each new value instead of swapping it. */
export function roller(el: HTMLElement, format: (n: number) => string, start: number) {
  const spring = new Spring(start, 320, 34);
  let raf = 0;
  let last = 0;
  const frame = (now: number) => {
    spring.step(Math.min((now - last) / 1000, 1 / 30));
    last = now;
    if (spring.still) spring.snap();
    el.textContent = format(Math.round(spring.x));
    raf = spring.still ? 0 : requestAnimationFrame(frame);
  };
  return (to: number) => {
    spring.go(to);
    if (prefersCalm()) {
      spring.snap();
      el.textContent = format(to);
    } else if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
}
