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
