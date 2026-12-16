import { Marked, type Tokens } from "marked";
import type { ResolveResult } from "../../core/entries/index";

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function renderMarkdown(body: string, resolve: (target: string) => ResolveResult): string {
  const marked = new Marked({
    breaks: true,
    renderer: {
      html: ({ text }) => escapeHtml(text),
      link({ href, tokens }) {
        const label = this.parser.parseInline(tokens);
        return /^https?:\/\//i.test(href)
          ? `<a class="external" data-url="${escapeHtml(href)}">${label}</a>`
          : label;
      },
      image: ({ href, text }) => (href.startsWith("../images/") ? false : escapeHtml(text)),
    },
    extensions: [
      {
        name: "wikilink",
        level: "inline",
        start: (src) => src.indexOf("[["),
        tokenizer(src) {
          const match = /^\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/.exec(src);
          if (!match) return undefined;
          return {
            type: "wikilink",
            raw: match[0],
            target: match[1]!.trim(),
            label: (match[2] ?? match[1]!).trim(),
          };
        },
        renderer(token: Tokens.Generic) {
          const result = resolve(token.target);
          const target = result.status === "found" ? result.name : token.target;
          const state =
            result.status === "found"
              ? ""
              : ` ${result.status === "missing" ? "unresolved" : "ambiguous"}`;
          return `<a class="wikilink${state}" data-target="${escapeHtml(target)}">${escapeHtml(token.label)}</a>`;
        },
      },
    ],
  });
  return marked.parse(body, { async: false });
}
