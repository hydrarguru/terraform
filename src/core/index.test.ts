import { describe, expect, test } from "bun:test";
import type { Entry, EntryType } from "./entry";
import { buildIndex, makeResolver, planRename } from "./index";

const make = (name: string, body = "", type: EntryType = "idea", tags: string[] = []): Entry => ({
  name,
  type,
  tags,
  body,
  extra: {},
});

describe("backlinks", () => {
  test("lists linking entries case-insensitively, once each, without self-links", () => {
    const index = buildIndex([
      make("Aldermere"),
      make("Venn", "Sails to [[aldermere]] and [[Aldermere]]."),
      make("Port", "[[Aldermere]]"),
      make("Aldermere2", ""),
      make("Self", "[[Self]] and [[Aldermere]]"),
    ]);
    expect(index.backlinks("Aldermere")).toEqual(["Port", "Self", "Venn"]);
    expect(index.backlinks("Self")).toEqual([]);
  });

  test("a link inside a code span does not count", () => {
    const index = buildIndex([make("A"), make("B", "`[[A]]`")]);
    expect(index.backlinks("A")).toEqual([]);
  });
});

describe("unresolved", () => {
  test("reports links to names with no entry", () => {
    const index = buildIndex([make("A", "[[Ghost]] [[Ghost]] [[B]]"), make("B")]);
    expect(index.unresolved()).toEqual([{ from: "A", target: "Ghost" }]);
  });
});

describe("resolve", () => {
  const index = buildIndex([make("Aldermere"), make("ALDERMERE"), make("Venn")]);

  test("exact match wins over case-insensitive matches", () => {
    expect(index.resolve("Aldermere")).toEqual({ status: "found", name: "Aldermere" });
  });

  test("case-only match with several candidates is ambiguous", () => {
    expect(index.resolve("aldermere")).toEqual({
      status: "ambiguous",
      names: ["Aldermere", "ALDERMERE"],
    });
  });

  test("single case-insensitive match is found", () => {
    expect(index.resolve("venn")).toEqual({ status: "found", name: "Venn" });
  });

  test("unknown target is missing", () => {
    expect(index.resolve("Nobody")).toEqual({ status: "missing" });
  });

  test("both case-variant entries are known to the index", () => {
    expect(index.search("")).toEqual(["Aldermere", "ALDERMERE", "Venn"]);
  });
});

describe("tags and search", () => {
  const index = buildIndex([
    make("Aldermere", "A busy harbour.", "place", ["coast", "trade"]),
    make("Venn", "Harbour master.", "character", ["trade"]),
    make("Hills", "No water.", "place", ["inland"]),
  ]);

  test("tags are counted across entries", () => {
    expect(index.tags()).toEqual([
      { tag: "trade", count: 2 },
      { tag: "coast", count: 1 },
      { tag: "inland", count: 1 },
    ]);
  });

  test("search matches names and bodies case-insensitively", () => {
    expect(index.search("HARBOUR")).toEqual(["Aldermere", "Venn"]);
    expect(index.search("hills")).toEqual(["Hills"]);
  });

  test("search filters by type and tag together", () => {
    expect(index.search("harbour", { type: "place", tag: "coast" })).toEqual(["Aldermere"]);
    expect(index.search("harbour", { type: "character", tag: "coast" })).toEqual([]);
    expect(index.search("", { tag: "trade" })).toEqual(["Aldermere", "Venn"]);
  });
});

describe("planRename", () => {
  const entries = [
    make("Old", "I am [[Old]]."),
    make("A", "See [[Old]], [[old|the town]] and `[[Old]]`.\n```\n[[Old]]\n```"),
    make("B", "Nothing here"),
  ];

  test("rewrites incoming links outside code and keeps aliases", () => {
    const plan = planRename(entries, "Old", "New");
    expect(Array.isArray(plan)).toBe(true);
    const changed = plan as Entry[];
    expect(changed.map((e) => e.name)).toEqual(["New", "A"]);
    expect(changed[0]!.body).toBe("I am [[New]].");
    expect(changed[1]!.body).toBe(
      "See [[New]], [[New|the town]] and `[[Old]]`.\n```\n[[Old]]\n```",
    );
  });

  test("does not touch entries without links to it", () => {
    const changed = planRename(entries, "Old", "New") as Entry[];
    expect(changed.some((e) => e.name === "B")).toBe(false);
  });

  test("refuses a name that exists in any case", () => {
    expect(planRename(entries, "Old", "b")).toEqual({ error: "exists" });
  });

  test("refuses invalid names", () => {
    expect(planRename(entries, "Old", "a/b")).toEqual({ error: "invalid" });
    expect(planRename(entries, "Old", "")).toEqual({ error: "invalid" });
  });

  test("does not rewrite links that are ambiguous", () => {
    const ambiguous = [make("Old"), make("OLD"), make("C", "[[old]]")];
    const changed = planRename(ambiguous, "Old", "New") as Entry[];
    expect(changed.map((e) => e.name)).toEqual(["New"]);
  });
});

describe("makeResolver", () => {
  test("resolves a target against a plain list of names", () => {
    const resolve = makeResolver(["Aldermere", "Venn"]);
    expect(resolve("venn")).toEqual({ status: "found", name: "Venn" });
    expect(resolve("Nobody")).toEqual({ status: "missing" });
  });
});
