import { describe, expect, test } from "bun:test";
import { createCloseGuard } from "./closeGuard";

const setup = (save: () => Promise<boolean>) => {
  let closed = 0;
  const guard = createCloseGuard(save, () => void closed++);
  return { guard, closes: () => closed };
};

const willClose = () => ({}) as { response?: { allow: boolean } };

describe("close guard", () => {
  test("closes after the open work is saved", async () => {
    const { guard, closes } = setup(async () => true);
    await guard.requestClose();
    expect(closes()).toBe(1);
  });

  test("stays open when saving fails, and closes on the next attempt even if it fails again", async () => {
    const { guard, closes } = setup(async () => false);
    await guard.requestClose();
    expect(closes()).toBe(0);
    await guard.requestClose();
    expect(closes()).toBe(1);
  });

  test("runs the given finishing action instead of closing", async () => {
    const { guard, closes } = setup(async () => true);
    let finished = 0;
    await guard.requestClose(() => void finished++);
    expect(finished).toBe(1);
    expect(closes()).toBe(0);
  });

  test("does not run the finishing action when saving fails the first time", async () => {
    const { guard } = setup(async () => false);
    let finished = 0;
    await guard.requestClose(() => void finished++);
    expect(finished).toBe(0);
  });

  test("saves again on the next close when the finishing action fails", async () => {
    let saves = 0;
    const { guard, closes } = setup(async () => (saves++, true));
    await guard.requestClose(() => Promise.reject(new Error("apply failed")));
    guard.onWillClose(willClose());
    await Promise.resolve();
    expect(saves).toBe(2);
    expect(closes()).toBe(1);
  });

  test("closes when the view cannot answer", async () => {
    const { guard, closes } = setup(() => Promise.reject(new Error("timeout")));
    await guard.requestClose();
    expect(closes()).toBe(1);
  });

  test("holds a native close until saving finishes", async () => {
    let finish: (saved: boolean) => void = () => {};
    const { guard, closes } = setup(() => new Promise((resolve) => (finish = resolve)));
    const event = willClose();
    guard.onWillClose(event);
    expect(event.response).toEqual({ allow: false });
    expect(closes()).toBe(0);
    finish(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(closes()).toBe(1);
  });

  test("saves once when close is asked for twice", async () => {
    let saves = 0;
    const { guard, closes } = setup(async () => (saves++, true));
    await Promise.all([guard.requestClose(), guard.requestClose()]);
    expect(saves).toBe(1);
    expect(closes()).toBe(1);
  });

  test("lets the native close through once saving is done", async () => {
    const { guard } = setup(async () => true);
    await guard.requestClose();
    const event = willClose();
    guard.onWillClose(event);
    expect(event.response).toBeUndefined();
  });
});
