import { describe, expect, test } from "bun:test";
import { makeResolver } from "../../core/entries/index";
import { renderMarkdown } from "./markdown";

const resolve = makeResolver(["Aldermere", "Venn", "ALDERMERE2", "Twin", "TWIN"]);

describe("renderMarkdown", () => {
  test("a single newline becomes a line break", () => {
    expect(renderMarkdown("one\ntwo", makeResolver([]))).toContain("one<br>two");
  });

  test("a link to an existing entry becomes an anchor with the canonical name", () => {
    const html = renderMarkdown("Visit [[venn]].", resolve);
    expect(html).toContain('<a class="wikilink" data-target="Venn">venn</a>');
  });

  test("a link to a missing entry is marked unresolved", () => {
    const html = renderMarkdown("[[Ghost]]", resolve);
    expect(html).toContain('class="wikilink unresolved"');
    expect(html).toContain('data-target="Ghost"');
  });

  test("an ambiguous link is marked ambiguous", () => {
    const html = renderMarkdown("[[twin]]", resolve);
    expect(html).toContain('class="wikilink ambiguous"');
  });

  test("an alias is shown as the link text", () => {
    const html = renderMarkdown("[[Aldermere|the harbour]]", resolve);
    expect(html).toContain('data-target="Aldermere">the harbour</a>');
  });

  test("links inside code spans stay plain code", () => {
    const html = renderMarkdown("`[[Aldermere]]`", resolve);
    expect(html).toContain("<code>[[Aldermere]]</code>");
    expect(html).not.toContain("wikilink");
  });

  test("raw html in the body is escaped", () => {
    const html = renderMarkdown("<script>alert(1)</script>", resolve);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  test("target text is escaped inside attributes", () => {
    const html = renderMarkdown('[[a"b]]', resolve);
    expect(html).toContain('data-target="a&quot;b"');
  });

  test("images keep their relative path for later rewriting", () => {
    expect(renderMarkdown("![harbour](../images/a.png)", resolve)).toContain(
      'src="../images/a.png"',
    );
  });

  test("a javascript: link is rendered as plain text", () => {
    const html = renderMarkdown("[x](javascript:alert(1))", resolve);
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("href=");
  });

  test("an external link has no href so clicking cannot navigate the app", () => {
    const html = renderMarkdown("[site](https://example.com)", resolve);
    expect(html).not.toContain("href=");
    expect(html).toContain('data-url="https://example.com"');
  });

  test("a remote image is not loaded", () => {
    const html = renderMarkdown("![logo](https://example.com/a.png)", resolve);
    expect(html).not.toContain("<img");
  });
});
