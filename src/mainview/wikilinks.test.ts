import { describe, expect, test } from "bun:test";
import { activeLinkQuery, applySuggestion, suggestNames } from "./wikilinks";

describe("activeLinkQuery", () => {
  test("reports the open link at the caret", () => {
    expect(activeLinkQuery("see [[Ald", 9)).toEqual({ start: 6, query: "Ald" });
  });

  test("finds the most recent open link on the line", () => {
    expect(activeLinkQuery("a [[B]] [[C", 11)).toEqual({ start: 10, query: "C" });
    expect(activeLinkQuery("a [[B] [[C", 10)).toEqual({ start: 9, query: "C" });
  });

  test("an empty query right after the brackets suggests everything", () => {
    expect(activeLinkQuery("[[", 2)).toEqual({ start: 2, query: "" });
    expect(activeLinkQuery("[[Al", 2)).toEqual({ start: 2, query: "" });
  });

  test("ignores a link that is already closed", () => {
    expect(activeLinkQuery("[[Ald]]", 4)).toBeNull();
    expect(activeLinkQuery("[[Ald]]", 7)).toBeNull();
  });

  test("returns null when a pipe or closer sits before the caret", () => {
    expect(activeLinkQuery("[[Ald|x", 6)).toBeNull();
    expect(activeLinkQuery("[[Ald|", 6)).toBeNull();
    expect(activeLinkQuery("[[Ald] rest", 5)).toBeNull();
    expect(activeLinkQuery("[[Ald]] and [[Bea", 3)).toBeNull();
  });

  test("does not leak across lines", () => {
    expect(activeLinkQuery("[[\nx", 3)).toBeNull();
    expect(activeLinkQuery("[[Ald\n more", 8)).toBeNull();
  });

  test("returns null when no brackets precede the caret", () => {
    expect(activeLinkQuery("plain text", 5)).toBeNull();
    expect(activeLinkQuery("", 0)).toBeNull();
  });

  test("clamps a caret outside the body", () => {
    expect(activeLinkQuery("see [[Ald", 99)).toEqual({ start: 6, query: "Ald" });
    expect(activeLinkQuery("see [[Ald", -5)).toBeNull();
    expect(activeLinkQuery("[[", 99)).toEqual({ start: 2, query: "" });
  });

  test("counts indices the way the textarea reports them", () => {
    const body = "[[Älvdalen";
    expect(activeLinkQuery(body, body.length)).toEqual({ start: 2, query: "Älvdalen" });
    const withEmoji = "🙂 [[Twin";
    expect(activeLinkQuery(withEmoji, withEmoji.length)).toEqual({ start: 5, query: "Twin" });
  });
});

describe("suggestNames", () => {
  const names = ["Maldon", "Aldwin", "Baldric", "Elder", "Aldermere"];

  test("prefix matches come before substring-only matches", () => {
    expect(suggestNames(names, "al")).toEqual(["Aldermere", "Aldwin", "Baldric", "Maldon"]);
  });

  test("each group is sorted alphabetically", () => {
    expect(suggestNames(["Wald", "Alder", "Aldric", "Maldon"], "al")).toEqual([
      "Alder",
      "Aldric",
      "Maldon",
      "Wald",
    ]);
  });

  test("matching ignores case", () => {
    expect(suggestNames(["ALDERMERE", "Aldwin", "Elder"], "ALD")).toEqual([
      "ALDERMERE",
      "Aldwin",
    ]);
  });

  test("an empty or whitespace query returns the first names in input order", () => {
    expect(suggestNames(names, "")).toEqual(["Maldon", "Aldwin", "Baldric", "Elder", "Aldermere"]);
    expect(suggestNames(names, "   ")).toEqual(names);
    expect(suggestNames(names, "", 2)).toEqual(["Maldon", "Aldwin"]);
  });

  test("respects the limit, defaulting to eight", () => {
    const many = Array.from({ length: 10 }, (_, i) => `A${i}`);
    expect(suggestNames(many, "")).toHaveLength(8);
    expect(suggestNames(many, "", 3)).toEqual(["A0", "A1", "A2"]);
    expect(suggestNames(many, "a", 3)).toEqual(["A0", "A1", "A2"]);
  });

  test("no match gives an empty list", () => {
    expect(suggestNames(names, "zzz")).toEqual([]);
  });
});

describe("applySuggestion", () => {
  test("inserts the closing brackets and leaves the caret after them", () => {
    expect(applySuggestion("see [[Ald", 9, 6, "Aldermere")).toEqual({
      body: "see [[Aldermere]]",
      caret: 17,
    });
  });

  test("does not add brackets that are already there", () => {
    expect(applySuggestion("[[Ald]] tail", 5, 2, "Aldermere")).toEqual({
      body: "[[Aldermere]] tail",
      caret: 13,
    });
  });

  test("keeps the text around the link", () => {
    expect(applySuggestion("before [[Al after", 11, 9, "Pine")).toEqual({
      body: "before [[Pine]] after",
      caret: 15,
    });
  });

  test("works for a caret mid-line with an empty query", () => {
    expect(applySuggestion("[[]] and", 2, 2, "Twin")).toEqual({
      body: "[[Twin]] and",
      caret: 8,
    });
  });

  test("a query longer than the typed text still lands after the brackets", () => {
    expect(applySuggestion("[[Älvdalen", 10, 2, "Älvdalen")).toEqual({
      body: "[[Älvdalen]]",
      caret: 12,
    });
  });
});
