import { defineMdastPlugin } from "satteri";

const WORDS_PER_MINUTE = 200;

export const mdastReadingTimePlugin = defineMdastPlugin({
  name: "mdast-reading-time",
  after(root, context) {
    if (context.data.astro === undefined) return;

    const words = context.textContent(root).match(/\S+/g)?.length ?? 0;
    const minutes = Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
    context.data.astro.frontmatter.minutesRead = `${minutes} min read`;
  },
});
