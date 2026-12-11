import { describe, expect, test } from "bun:test";
import { isSidebarOpen, setSidebarOpen } from "./sidebar";

const fakeStorage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
};

describe("sidebar open state", () => {
  test("defaults to open", () => {
    expect(isSidebarOpen(fakeStorage())).toBe(true);
  });

  test("an explicit closed state is read back", () => {
    const storage = fakeStorage();
    storage.setItem("terra.sidebar.open", "false");
    expect(isSidebarOpen(storage)).toBe(false);
  });

  test("set then get round-trips both ways", () => {
    const storage = fakeStorage();
    setSidebarOpen(storage, false);
    expect(isSidebarOpen(storage)).toBe(false);
    setSidebarOpen(storage, true);
    expect(isSidebarOpen(storage)).toBe(true);
  });
});
