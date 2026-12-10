import { describe, expect, test } from "bun:test";
import { makeResolver } from "../core/index";
import { createAutosave, describeError, linkAction, parseTags, runAfterFlush } from "./editing";

describe("parseTags", () => {
  test("splits on commas, trims, drops empties and duplicates", () => {
    expect(parseTags(" coast, trade ,, coast ,")).toEqual(["coast", "trade"]);
  });

  test("empty text gives no tags", () => {
    expect(parseTags("  ")).toEqual([]);
  });
});

describe("createAutosave", () => {
  test("saves once with the latest value after the quiet period", async () => {
    const saved: string[] = [];
    const autosave = createAutosave(async (value: string) => void saved.push(value), 20);
    autosave.schedule("a");
    autosave.schedule("ab");
    expect(saved).toEqual([]);
    await Bun.sleep(60);
    expect(saved).toEqual(["ab"]);
  });

  test("flush saves a pending value immediately and only once", async () => {
    const saved: string[] = [];
    const autosave = createAutosave(async (value: string) => void saved.push(value), 20);
    autosave.schedule("a");
    await autosave.flush();
    expect(saved).toEqual(["a"]);
    await Bun.sleep(60);
    expect(saved).toEqual(["a"]);
  });

  test("flush waits for a save that is already running", async () => {
    const events: string[] = [];
    const autosave = createAutosave(async (value: string) => {
      await Bun.sleep(60);
      events.push(`saved ${value}`);
    }, 10);
    autosave.schedule("a");
    await Bun.sleep(30);
    await autosave.flush();
    events.push("flushed");
    expect(events).toEqual(["saved a", "flushed"]);
  });

  test("a failed save keeps the edit so the next flush retries it", async () => {
    const saved: string[] = [];
    let failures = 1;
    const autosave = createAutosave(async (value: string) => {
      if (failures-- > 0) throw new Error("disk full");
      saved.push(value);
    }, 10);
    autosave.schedule("a");
    await expect(autosave.flush()).rejects.toThrow("disk full");
    await autosave.flush();
    expect(saved).toEqual(["a"]);
  });

  test("a failed save does not overwrite a newer edit", async () => {
    const saved: string[] = [];
    let first = true;
    const autosave = createAutosave(async (value: string) => {
      if (first) {
        first = false;
        await Bun.sleep(30);
        throw new Error("boom");
      }
      saved.push(value);
    }, 10);
    autosave.schedule("a");
    const failing = autosave.flush();
    autosave.schedule("b");
    await expect(failing).rejects.toThrow("boom");
    await autosave.flush();
    expect(saved).toEqual(["b"]);
  });

  test("a failure on the timer path is reported to onError", async () => {
    const errors: string[] = [];
    const autosave = createAutosave(
      async () => {
        throw new Error("nope");
      },
      10,
      (error) => errors.push((error as Error).message),
    );
    autosave.schedule("a");
    await Bun.sleep(50);
    expect(errors).toEqual(["nope"]);
  });

  test("flush with nothing pending saves nothing", async () => {
    const saved: string[] = [];
    const autosave = createAutosave(async (value: string) => void saved.push(value), 20);
    await autosave.flush();
    expect(saved).toEqual([]);
  });
});

describe("linkAction", () => {
  const resolve = makeResolver(["Aldermere", "Twin", "TWIN"]);

  test("an existing target opens that entry", () => {
    expect(linkAction(resolve, "aldermere")).toEqual({ kind: "open", name: "Aldermere" });
  });

  test("a missing target is created", () => {
    expect(linkAction(resolve, "Ghost")).toEqual({ kind: "create", name: "Ghost" });
  });

  test("an ambiguous target offers its candidates", () => {
    expect(linkAction(resolve, "twin")).toEqual({ kind: "choose", names: ["Twin", "TWIN"] });
  });
});

describe("describeError", () => {
  test("explains known error codes", () => {
    expect(describeError("exists")).toBe("An entry with that name already exists.");
    expect(describeError("missing")).toBe("That entry no longer exists.");
  });

  test("falls back to the code itself", () => {
    expect(describeError("boom")).toBe("boom");
  });
});

describe("runAfterFlush", () => {
  test("runs the action after the flush succeeds", async () => {
    const events: string[] = [];
    const ran = await runAfterFlush(
      async () => void events.push("flushed"),
      async () => void events.push("action"),
    );
    expect(ran).toBe(true);
    expect(events).toEqual(["flushed", "action"]);
  });

  test("does not run the action when the flush fails", async () => {
    let acted = false;
    const ran = await runAfterFlush(
      async () => {
        throw new Error("disk full");
      },
      () => {
        acted = true;
      },
    );
    expect(ran).toBe(false);
    expect(acted).toBe(false);
  });

  test("works when there is no editor to flush", async () => {
    let acted = false;
    expect(await runAfterFlush(undefined, () => void (acted = true))).toBe(true);
    expect(acted).toBe(true);
  });
});
