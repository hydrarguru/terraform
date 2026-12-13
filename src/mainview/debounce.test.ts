import { describe, expect, test } from "bun:test";
import { createDebouncedSaver } from "./debounce";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("createDebouncedSaver", () => {
  test("coalesces many schedule calls into one save", async () => {
    let saves = 0;
    const saver = createDebouncedSaver(async () => void saves++, 10);
    saver.schedule();
    saver.schedule();
    saver.schedule();
    await wait(40);
    expect(saves).toBe(1);
  });

  test("flush saves immediately when pending and cancels the timer", async () => {
    let saves = 0;
    const saver = createDebouncedSaver(async () => void saves++, 10);
    saver.schedule();
    await saver.flush();
    expect(saves).toBe(1);
    await wait(40);
    expect(saves).toBe(1);
  });

  test("flush is a no-op when nothing is pending", async () => {
    let saves = 0;
    const saver = createDebouncedSaver(async () => void saves++, 10);
    await saver.flush();
    expect(saves).toBe(0);
  });

  test("a failing save does not leave a stuck timer or an unhandled rejection", async () => {
    let saves = 0;
    const saver = createDebouncedSaver(async () => {
      saves++;
      if (saves === 1) throw new Error("disk full");
    }, 10);
    saver.schedule();
    await wait(40);
    saver.schedule();
    await wait(40);
    expect(saves).toBe(2);
  });
});
