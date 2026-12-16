import { describe, expect, test } from "bun:test";
import { countText } from "./textStats";

describe("countText", () => {
  test("empty text has no words or characters", () => {
    expect(countText("")).toEqual({ words: 0, characters: 0 });
  });

  test("whitespace-only text has no words", () => {
    expect(countText("  \n\t ")).toEqual({ words: 0, characters: 5 });
  });

  test("words are split on any whitespace", () => {
    expect(countText("one  two\nthree\tfour")).toEqual({ words: 4, characters: 19 });
  });
});
