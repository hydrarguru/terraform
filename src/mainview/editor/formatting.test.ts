import { describe, expect, test } from "bun:test";
import {
  applyEdit,
  continueList,
  indentList,
  indentText,
  linePrefix,
  link,
  toggleList,
  wrap,
  type Edit,
} from "./formatting";

const run = (body: string, edit: Edit) => applyEdit(body, edit);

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

describe("continueList", () => {
  test("does not continue a list inside a code fence", () => {
    const body = "```\n- x";
    expect(continueList(body, body.length, body.length)).toBeNull();
  });

  test("continues a list after a closed code fence", () => {
    const body = "```\nx\n```\n- y";
    expect(run(body, continueList(body, body.length, body.length)!).body).toBe(`${body}\n- `);
  });

  test("continues a bullet list on the next line", () => {
    const result = continueList("- one", 5, 5);
    expect(result).not.toBeNull();
    expect(run("- one", result!).body).toBe("- one\n- ");
    expect(result!.select).toEqual([8, 8]);
  });

  test("increments an ordered list item", () => {
    const result = continueList("1. one", 6, 6);
    expect(run("1. one", result!).body).toBe("1. one\n2. ");
    expect(result!.select).toEqual([10, 10]);
  });

  test("keeps the ordered delimiter and carries over two-digit numbers", () => {
    const result = continueList("9) nine", 7, 7);
    expect(run("9) nine", result!).body).toBe("9) nine\n10) ");
  });

  test("splits the item at the caret and keeps the indentation", () => {
    const body = "  - onetwo";
    const result = continueList(body, 7, 7);
    expect(run(body, result!).body).toBe("  - one\n  - two");
  });

  test("continues a task list with an unchecked box", () => {
    const body = "- [x] done";
    const result = continueList(body, body.length, body.length);
    expect(run(body, result!).body).toBe("- [x] done\n- [ ] ");
  });

  test("exits the list when Enter is pressed on an empty item", () => {
    const body = "- one\n- ";
    const result = continueList(body, body.length, body.length);
    expect(run(body, result!).body).toBe("- one\n");
    expect(result!.select).toEqual([6, 6]);
  });

  test("outdents an empty nested item instead of exiting the list", () => {
    const body = "- a\n  - ";
    const result = continueList(body, body.length, body.length);
    expect(run(body, result!).body).toBe("- a\n- ");
    expect(result!.select).toEqual([6, 6]);
  });

  test("leaves non-list lines to the browser", () => {
    expect(continueList("plain text", 10, 10)).toBeNull();
  });
});

describe("indentList", () => {
  test("maps a selection across a marker that grows from 1. to 10.", () => {
    const body = "9. a\n   1. b";
    const result = indentList(body, 1, body.length, "out")!;
    expect(run(body, result).body).toBe("9. a\n10. b");
    expect(result.select).toEqual([1, 10]);
  });

  test("indents a bullet under the previous bullet", () => {
    const body = "- a\n- b";
    const result = indentList(body, 7, 7, "in");
    expect(run(body, result!).body).toBe("- a\n  - b");
    expect(result!.select).toEqual([9, 9]);
  });

  test("starts a new sublist at 1 when indenting an ordered item", () => {
    const body = "1. a\n2. b";
    const result = indentList(body, body.length, body.length, "in");
    expect(run(body, result!).body).toBe("1. a\n   1. b");
    expect(result!.select).toEqual([12, 12]);
  });

  test("starts an ordered sublist at 1 under its previous sibling", () => {
    const body = "1. a\n2. b\n3. c";
    const result = indentList(body, body.length, body.length, "in");
    expect(run(body, result!).body).toBe("1. a\n2. b\n   1. c");
  });

  test("continues the target list level when indenting", () => {
    const body = "1. a\n2. b\n   1. x\n3. c";
    const result = indentList(body, body.length, body.length, "in");
    expect(run(body, result!).body).toBe("1. a\n2. b\n   1. x\n   2. c");
  });

  test("indents after a deeper block to become its sibling", () => {
    const body = "1. a\n   1. x\n2. b";
    const result = indentList(body, body.length, body.length, "in");
    expect(run(body, result!).body).toBe("1. a\n   1. x\n   2. b");
  });

  test("outdents an ordered item and continues the parent numbering", () => {
    const body = "1. a\n2. b\n   1. c";
    const result = indentList(body, body.length, body.length, "out");
    expect(run(body, result!).body).toBe("1. a\n2. b\n3. c");
  });

  test("outdents a nested item one level", () => {
    const body = "- a\n  - b";
    const result = indentList(body, 9, 9, "out");
    expect(run(body, result!).body).toBe("- a\n- b");
    expect(result!.select).toEqual([7, 7]);
  });

  test("outdents to the parent level when nested multiple levels deep", () => {
    const body = "- a\n    - b\n        - c";
    const result = indentList(body, body.length, body.length, "out");
    expect(run(body, result!).body).toBe("- a\n    - b\n    - c");
  });

  test("indents every selected list line", () => {
    const body = "- a\n- b\n- c";
    const result = indentList(body, 4, body.length, "in");
    expect(run(body, result!).body).toBe("- a\n  - b\n  - c");
  });

  test("leaves plain lines where Tab keeps moving focus", () => {
    expect(indentList("plain text", 2, 2, "in")).toBeNull();
  });
});

describe("toggleList", () => {
  test("prefixes every selected line with bullets", () => {
    const body = "one\ntwo";
    const result = run(body, toggleList(body, 0, body.length, "bullet"));
    expect(result.body).toBe("- one\n- two");
    expect(result.selection).toEqual([0, 11]);
  });

  test("adds a bullet to an empty line", () => {
    const result = run("", toggleList("", 0, 0, "bullet"));
    expect(result.body).toBe("- ");
    expect(result.selection).toEqual([2, 2]);
  });

  test("numbers an empty line", () => {
    const result = run("", toggleList("", 0, 0, "ordered"));
    expect(result.body).toBe("1. ");
    expect(result.selection).toEqual([3, 3]);
  });

  test("adds a bullet to an empty line between other lines", () => {
    const body = "one\n\ntwo";
    expect(run(body, toggleList(body, 4, 4, "bullet")).body).toBe("one\n- \ntwo");
  });

  test("removes bullets when every line is already a bullet", () => {
    const body = "- one\n- two";
    expect(run(body, toggleList(body, 0, body.length, "bullet")).body).toBe("one\ntwo");
  });

  test("numbers ordered lines sequentially", () => {
    const body = "one\ntwo\nthree";
    expect(run(body, toggleList(body, 0, body.length, "ordered")).body).toBe(
      "1. one\n2. two\n3. three",
    );
  });

  test("converts bullets to ordered lines", () => {
    const body = "- a\n- b";
    expect(run(body, toggleList(body, 0, body.length, "ordered")).body).toBe("1. a\n2. b");
  });

  test("removes numbered markers and indentation", () => {
    const body = "1. a\n   2. b";
    expect(run(body, toggleList(body, 0, body.length, "ordered")).body).toBe("a\nb");
  });

  test("skips empty lines when numbering", () => {
    const body = "one\n\ntwo";
    expect(run(body, toggleList(body, 0, body.length, "ordered")).body).toBe("1. one\n\n2. two");
  });
});

describe("indentText", () => {
  test("indents a plain line by two spaces and keeps the caret after them", () => {
    const result = indentText("hello", 0, 0, "in");
    expect(run("hello", result!).body).toBe("  hello");
    expect(result!.select).toEqual([2, 2]);
  });

  test("outdents a plain line by two spaces", () => {
    const result = indentText("  hello", 7, 7, "out");
    expect(run("  hello", result!).body).toBe("hello");
    expect(result!.select).toEqual([5, 5]);
  });

  test("does nothing when there is no indentation to remove", () => {
    expect(indentText("hello", 2, 2, "out")).toBeNull();
  });

  test("leaves list lines alone so Tab on a first item is a no-op", () => {
    expect(indentText("- a", 3, 3, "in")).toBeNull();
  });

  test("indents every selected line", () => {
    const body = "one\ntwo";
    expect(run(body, indentText(body, 0, body.length, "in")!).body).toBe("  one\n  two");
  });
});
