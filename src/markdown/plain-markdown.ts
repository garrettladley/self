import { defineMdastPlugin, mdxToMdast, type MdastNode } from "satteri";

/** HTML elements that show something Markdown text can't. */
const MEDIA = new Set([
  "audio",
  "canvas",
  "embed",
  "iframe",
  "img",
  "object",
  "picture",
  "svg",
  "video",
]);

interface Edit {
  start: number;
  end: number;
  text: string;
}

/**
 * Turns a post's MDX into plain Markdown. Prose is copied through untouched: only imports,
 * comments, link targets, and components change. A component becomes its `alt` text, so
 * every component and image needs one, and anything without a text form is an error.
 */
export function mdxToMarkdown(
  source: string,
  resolveUrl: (url: string) => string = (url) => url,
): string {
  const edits: Edit[] = [];
  const problems: string[] = [];

  function visit(node: MdastNode) {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) {
      throw new Error(`No source position for ${node.type}`);
    }
    const original = source.slice(start, end);
    const replace = (text: string) => edits.push({ start, end, text });
    const remove = () => {
      let after = end;
      while (source[after] === "\n") after++;
      edits.push({ start, end: after, text: "" });
    };
    const problem = (message: string) => problems.push(`${message}: ${original.split("\n")[0]}`);

    switch (node.type) {
      case "mdxjsEsm":
        remove();
        return;

      case "mdxFlowExpression":
      case "mdxTextExpression": {
        const isComment = /^\s*(?:\/\*[\s\S]*?\*\/\s*)*$/.test(node.value);
        const string = node.value.match(/^\s*"([^"\\]*)"\s*$/)?.[1];
        if (string !== undefined) replace(string);
        else if (!isComment) problem("Expressions have no Markdown form");
        else if (node.type === "mdxFlowExpression") remove();
        else replace("");
        return;
      }

      case "mdxJsxFlowElement":
      case "mdxJsxTextElement": {
        const isHtml = !node.name || /^[a-z][^.]*$/.test(node.name);
        if (isHtml && !MEDIA.has(node.name ?? "")) break;

        const alt = node.attributes.find(
          (attribute) => attribute.type === "mdxJsxAttribute" && attribute.name === "alt",
        )?.value;
        if (typeof alt === "string" && alt.trim()) {
          replace(`[Figure: ${alt.trim().replace(/\s+/g, " ")}]`);
        } else {
          problem('Needs descriptive alt text, as a plain alt="…" string');
        }
        return;
      }

      case "image":
      case "imageReference":
        if (!node.alt?.trim()) problem("Image needs descriptive alt text");
        break;
    }

    if (node.type === "link" || node.type === "image" || node.type === "definition") {
      const resolved = resolveUrl(node.url);
      if (resolved !== node.url) {
        // The target follows the label, so it's the last place the URL can be opened.
        const opening = Math.max(
          ...["](", "](<", "]: ", "]: <"].map((open) => {
            const at = original.lastIndexOf(open + node.url);
            return at === -1 ? -1 : at + open.length;
          }),
        );
        if (opening === -1) {
          problem("Can't find the URL to make it absolute");
        } else {
          const at = start + opening;
          edits.push({ start: at, end: at + node.url.length, text: resolved });
        }
      }
    }

    if ("children" in node) for (const child of node.children) visit(child as MdastNode);
  }

  visit(mdxToMdast(source));
  if (problems.length > 0) throw new Error(problems.map((line) => `- ${line}`).join("\n"));

  let markdown = "";
  let position = 0;
  for (const edit of edits.sort((a, b) => a.start - b.start)) {
    markdown += source.slice(position, edit.start) + edit.text;
    position = edit.end;
  }
  return `${(markdown + source.slice(position)).trim()}\n`;
}

/** Fails the build, drafts included, when a post can't be turned into Markdown. */
export const mdastRequireMarkdownForm = defineMdastPlugin({
  name: "mdast-require-markdown-form",
  before(_root, { source, sourceFormat, fileURL }) {
    if (sourceFormat !== "mdx") return;
    try {
      mdxToMarkdown(source);
    } catch (error) {
      const file = fileURL?.pathname.split("/").at(-1) ?? "MDX";
      throw new Error(`${file} has no complete Markdown version:\n${(error as Error).message}`, {
        cause: error,
      });
    }
  },
});
