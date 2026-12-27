/** Every card is the size link previews expect, and loops without a seam. */
export const WIDTH = 1200;
export const HEIGHT = 630;
export const FPS = 60;
export const SECONDS = 6;

/**
 * Seconds into the loop by which every card has settled back into its still. A first showing ends
 * here, because motion that starts by itself has to stop within five seconds.
 */
export const SETTLED = 4.6;

/**
 * Draws the card at `t`, from 0 up to 1 around the loop. It must depend on `t` alone, and
 * `t = 0` is the still image, so the picture never jumps when the video takes over.
 */
export type DrawCard = (ctx: CanvasRenderingContext2D, t: number) => void;
