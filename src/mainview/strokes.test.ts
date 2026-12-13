import { describe, expect, test } from "bun:test";
import { createDebouncedSaver, createUndoStack } from "./strokes";

const heights = (value: number) => new Uint8Array([value]);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("createUndoStack", () => {
  test("pops in reverse order", () => {
    const stack = createUndoStack();
    stack.push(heights(1));
    stack.push(heights(2));
    expect(stack.pop()).toEqual(heights(2));
    expect(stack.pop()).toEqual(heights(1));
    expect(stack.pop()).toBeUndefined();
  });

  test("drops the oldest past the limit", () => {
    const stack = createUndoStack(2);
    [1, 2, 3].forEach((v) => stack.push(heights(v)));
    expect(stack.size).toBe(2);
    stack.pop();
    expect(stack.pop()).toEqual(heights(2));
  });

  test("clear empties the stack", () => {
    const stack = createUndoStack();
    stack.push(heights(1));
    stack.clear();
    expect(stack.size).toBe(0);
  });
});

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
});
