import { getImage } from "astro:assets";
import { HEIGHT, WIDTH } from "../cards/card";
import type { BlogPost } from "./blog";

type Card = BlogPost["data"]["card"];

/** A card as link previews need it: plain URLs on this site. */
export interface ShareCard {
  image: string;
  video: string;
  alt: string;
}

const videos = import.meta.glob<string>("../content/blog/cards/**/*.mp4", {
  eager: true,
  query: "?url",
  import: "default",
});

export function cardVideo({ video }: Card): string {
  const url = videos[video.replace("./", "../content/blog/")];
  if (!url) throw new Error(`Card video not found: ${video}`);
  return url;
}

export async function shareCard(card: Card): Promise<ShareCard> {
  const { width, height } = card.image;
  if (width !== WIDTH || height !== HEIGHT) {
    throw new Error(`Card images must be ${WIDTH}x${HEIGHT}, not ${width}x${height}`);
  }
  // Not every link preview reads AVIF or WebP.
  const { src } = await getImage({ src: card.image, format: "png" });
  return { image: src, video: cardVideo(card), alt: card.alt };
}
