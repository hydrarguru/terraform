import { describe, expect, test } from "bun:test";
import {
  readCursorFill,
  readCursorMode,
  readReadingFont,
  readUiFont,
  readWritingFont,
  readEntryMode,
  readGridSize,
  readShowGrid,
  readShowButtonIcons,
  saveShowButtonIcons,
  saveShowGrid,
  saveGridSize,
  readTheme,
  readZoom,
  resolveTheme,
  saveCursorFill,
  saveCursorMode,
  saveReadingFont,
  saveUiFont,
  saveWritingFont,
  saveEntryMode,
  saveTheme,
  saveZoom,
} from "./preferences";

const memory = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
};

describe("cursor mode", () => {
  test("defaults to the custom cursor and returns a saved choice", () => {
    const storage = memory();
    expect(readCursorMode(storage)).toBe("custom");
    saveCursorMode(storage, "native");
    expect(readCursorMode(storage)).toBe("native");
  });
});

describe("cursor fill", () => {
  test("defaults to filled", () => {
    expect(readCursorFill(memory())).toBe("filled");
  });

  test("moves a saved outline choice to filled while outline is disabled", () => {
    const storage = memory();
    storage.setItem("terra.cursor.fill", "outline");
    expect(readCursorFill(storage)).toBe("filled");
  });

  test("saves the chosen fill", () => {
    const storage = memory();
    saveCursorFill(storage, "filled");
    expect(storage.getItem("terra.cursor.fill")).toBe("filled");
  });
});

describe("grid size", () => {
  test("defaults to off and returns a saved choice", () => {
    const storage = memory();
    expect(readGridSize(storage)).toBe("off");
    saveGridSize(storage, "64");
    expect(readGridSize(storage)).toBe("64");
  });

  test("falls back to off for an unknown stored value", () => {
    const storage = memory();
    storage.setItem("terra.grid", "7");
    expect(readGridSize(storage)).toBe("off");
  });
});

describe("grid visibility", () => {
  test("defaults to shown and returns the saved choice", () => {
    const storage = memory();
    expect(readShowGrid(storage)).toBe(true);
    saveShowGrid(storage, false);
    expect(readShowGrid(storage)).toBe(false);
    saveShowGrid(storage, true);
    expect(readShowGrid(storage)).toBe(true);
  });
});

describe("button icon visibility", () => {
  test("defaults to shown and persists both visibility choices", () => {
    const storage = memory();
    expect(readShowButtonIcons(storage)).toBe(true);
    saveShowButtonIcons(storage, false);
    expect(readShowButtonIcons(storage)).toBe(false);
    saveShowButtonIcons(storage, true);
    expect(readShowButtonIcons(storage)).toBe(true);
  });
});

describe("theme", () => {
  test("defaults to following the system", () => {
    expect(readTheme(memory())).toBe("system");
  });

  test("returns a saved theme", () => {
    const storage = memory();
    saveTheme(storage, "dark");
    expect(readTheme(storage)).toBe("dark");
  });

  test("falls back to system for an unknown stored value", () => {
    const storage = memory();
    storage.setItem("terra.theme", "sepia");
    expect(readTheme(storage)).toBe("system");
  });

  test("system resolves to the OS preference, explicit themes win", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

describe("entry mode", () => {
  test("defaults to read", () => {
    expect(readEntryMode(memory())).toBe("preview");
  });

  test("returns a saved mode", () => {
    const storage = memory();
    saveEntryMode(storage, "write");
    expect(readEntryMode(storage)).toBe("write");
  });

  test("returns a saved split mode", () => {
    const storage = memory();
    saveEntryMode(storage, "split");
    expect(readEntryMode(storage)).toBe("split");
  });

  test("falls back to read for an unknown stored value", () => {
    const storage = memory();
    storage.setItem("terra.entry.mode", "edit");
    expect(readEntryMode(storage)).toBe("preview");
  });
});

describe("zoom", () => {
  test("defaults to 100%", () => {
    expect(readZoom(memory())).toBe(1);
  });

  test("returns a saved level", () => {
    const storage = memory();
    saveZoom(storage, 1.3);
    expect(readZoom(storage)).toBe(1.3);
  });

  test("falls back to 100% for missing or out-of-range values", () => {
    for (const stored of ["", "abc", "0.1", "5"]) {
      const storage = memory();
      storage.setItem("terra.zoom", stored);
      expect(readZoom(storage)).toBe(1);
    }
  });
});

describe("interface, writing and reading fonts", () => {
  test("default to Epilogue and are saved independently", () => {
    const storage = memory();
    expect(readWritingFont(storage)).toBe("epilogue");
    expect(readReadingFont(storage)).toBe("epilogue");
    expect(readUiFont(storage)).toBe("epilogue");
    saveUiFont(storage, "inter");
    saveWritingFont(storage, "jetbrains-mono");
    saveReadingFont(storage, "literata");
    expect(readUiFont(storage)).toBe("inter");
    expect(readWritingFont(storage)).toBe("jetbrains-mono");
    expect(readReadingFont(storage)).toBe("literata");
  });

  test("fall back to Epilogue for an unknown stored value", () => {
    const storage = memory();
    storage.setItem("terra.font.writing", "comic-sans");
    storage.setItem("terra.font.reading", "comic-sans");
    storage.setItem("terra.font.ui", "comic-sans");
    expect(readUiFont(storage)).toBe("epilogue");
    expect(readWritingFont(storage)).toBe("epilogue");
    expect(readReadingFont(storage)).toBe("epilogue");
  });
});
