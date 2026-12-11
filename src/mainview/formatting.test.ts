import { describe, expect, test } from "bun:test";
import { applyEdit, linePrefix, link, wrap } from "./formatting";

const run = (body: string, edit: ReturnType<typeof wrap>) => applyEdit(body, edit);

describe("wrap", () => {
  test("wraps the selection", () => {
    const edit = wrap("a word b", 2, 6, "**", "bold");
    expect(run("a word b", edit).body).toBe("a **word** b");
    expect(run("a word b", edit).selection).toEqual([4, 8]);
  });

  test("inserts a selected placeholder when nothing is selected", () => {
    const result = run("", wrap("", 0, 0, "*", "italic"));
    expect(result.body).toBe("*italic*");
    expect(result.selection).toEqual([1, 7]);
  });
});

describe("linePrefix", () => {
  test("prefixes every selected line", () => {
    const body = "one\ntwo\nthree";
    expect(run(body, linePrefix(body, 1, 6, "- ")).body).toBe("- one\n- two\nthree");
  });

  test("removes the prefix when every line already has it", () => {
    const body = "- one\n- two";
    expect(run(body, linePrefix(body, 0, body.length, "- ")).body).toBe("one\ntwo");
  });

  test("leaves the caret after the prefix on an empty line so typing keeps it", () => {
    const body = "one\n";
    const result = run(body, linePrefix(body, 4, 4, "## ", true));
    expect(result.body).toBe("one\n## ");
    expect(result.selection).toEqual([7, 7]);
  });

  test("leaves the caret at the line end when nothing was selected", () => {
    const body = "title";
    expect(run(body, linePrefix(body, 2, 2, "- ")).selection).toEqual([7, 7]);
  });

  test("keeps a multi-line selection selected", () => {
    const body = "one\ntwo";
    expect(run(body, linePrefix(body, 0, 7, "- ")).selection).toEqual([0, 11]);
  });

  test("replaces an existing heading level", () => {
    const body = "# title";
    expect(run(body, linePrefix(body, 0, 0, "## ", true)).body).toBe("## title");
  });
});

describe("link", () => {
  test("wraps the selection and selects the url", () => {
    const result = run("see docs", link("see docs", 4, 8));
    expect(result.body).toBe("see [docs](url)");
    expect(result.selection).toEqual([11, 14]);
  });
});
