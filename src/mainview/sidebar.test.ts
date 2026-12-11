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

describe("rail open state", () => {
  test("defaults to open, separately from the sidebar", () => {
    const storage = fakeStorage();
    setSidebarOpen(storage, false);
    expect(isSidebarOpen(storage, "rail")).toBe(true);
  });

  test("closing the rail leaves the sidebar open", () => {
    const storage = fakeStorage();
    setSidebarOpen(storage, false, "rail");
    expect(isSidebarOpen(storage, "rail")).toBe(false);
    expect(isSidebarOpen(storage)).toBe(true);
  });
});
