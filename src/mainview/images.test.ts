import { describe, expect, test } from "bun:test";
import { imageFileName, insertImageMarkdown, isImageFile, safeImageName } from "./images";

describe("insertImageMarkdown", () => {
  test("inserts the reference at the caret and moves the caret after it", () => {
    const result = insertImageMarkdown("ab", 1, "x.png", "harbour");
    expect(result.body).toBe("a![harbour](../images/x.png)b");
    expect(result.caret).toBe(1 + "![harbour](../images/x.png)".length);
  });

  test("encodes spaces so the markdown stays valid", () => {
    const result = insertImageMarkdown("", 0, "my pic.png", "pic");
    expect(result.body).toBe("![pic](../images/my%20pic.png)");
  });
});

describe("imageFileName", () => {
  test("extracts the file name from an images path", () => {
    expect(imageFileName("../images/my%20pic.png")).toBe("my pic.png");
  });

  test("ignores other sources", () => {
    expect(imageFileName("https://example.com/a.png")).toBeNull();
    expect(imageFileName("../images/../secret")).toBeNull();
  });
});

describe("isImageFile", () => {
  test("accepts image mime types only", () => {
    expect(isImageFile({ type: "image/png" })).toBe(true);
    expect(isImageFile({ type: "text/plain" })).toBe(false);
    expect(isImageFile({ type: "" })).toBe(false);
  });
});

describe("safeImageName", () => {
  test("replaces characters the file module rejects", () => {
    expect(safeImageName("a:b/c.png")).toBe("a-b-c.png");
  });

  test("strips leading dots and falls back for empty names", () => {
    expect(safeImageName(".hidden.png")).toBe("hidden.png");
    expect(safeImageName("")).toBe("image.png");
  });
});
