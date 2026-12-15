import { describe, expect, test } from "bun:test";
import { createUpdates, type UpdaterLike } from "./updates";

type FakeOptions = {
  channel?: string;
  updateAvailable?: boolean;
  version?: string;
  checkError?: string;
  checkThrows?: Error;
  updateReady?: boolean;
  downloadError?: string;
};

function fakeUpdater(options: FakeOptions = {}) {
  const calls = { check: 0, download: 0 };
  const latest = options.version ?? "1.15.0";
  const updater: UpdaterLike = {
    async checkForUpdate() {
      calls.check++;
      if (options.checkThrows) throw options.checkThrows;
      return {
        version: latest,
        updateAvailable: options.updateAvailable ?? false,
        error: options.checkError ?? "",
      };
    },
    async downloadUpdate() {
      calls.download++;
    },
    updateInfo: () => ({
      version: latest,
      updateReady: options.updateReady ?? false,
      error: options.downloadError ?? "",
    }),
    localInfo: {
      version: async () => "1.15.0",
      channel: async () => options.channel ?? "stable",
    },
  };
  return { updater, calls };
}

function setup(options: FakeOptions = {}) {
  const { updater, calls } = fakeUpdater(options);
  const ready: string[] = [];
  const updates = createUpdates(updater, (version) => ready.push(version));
  return { updates, calls, ready };
}

const available = { updateAvailable: true, version: "1.16.0" };

describe("updates", () => {
  test("appVersion reports the version and that updates are on for stable", async () => {
    const { updates } = setup();
    expect(await updates.appVersion()).toEqual({ version: "1.15.0", updatesEnabled: true });
  });

  test("dev builds never touch the updater", async () => {
    const { updates, calls } = setup({ channel: "dev", ...available });
    expect(await updates.check()).toEqual({ error: "Updates are off in dev builds" });
    await updates.checkInBackground();
    expect(calls).toEqual({ check: 0, download: 0 });
  });

  test("canary builds never touch the updater", async () => {
    const { updates, calls } = setup({ channel: "canary", ...available });
    expect(await updates.appVersion()).toEqual({ version: "1.15.0", updatesEnabled: false });
    await updates.checkInBackground();
    expect(calls).toEqual({ check: 0, download: 0 });
  });

  test("check returns the new version", async () => {
    expect(await setup(available).updates.check()).toEqual({ available: "1.16.0" });
  });

  test("check returns null when up to date", async () => {
    expect(await setup().updates.check()).toEqual({ available: null });
  });

  test("check returns the updater's error", async () => {
    expect(await setup({ checkError: "404" }).updates.check()).toEqual({ error: "404" });
  });

  test("check returns a thrown error's message", async () => {
    const { updates } = setup({ checkThrows: new Error("offline") });
    expect(await updates.check()).toEqual({ error: "offline" });
  });

  test("download reports ready and notifies", async () => {
    const { updates, ready } = setup({ ...available, updateReady: true });
    expect(await updates.download()).toEqual({ ok: true });
    expect(ready).toEqual(["1.16.0"]);
  });

  test("download returns an error when not ready", async () => {
    const { updates, ready } = setup(available);
    expect(await updates.download()).toEqual({ error: "Download failed" });
    expect(ready).toEqual([]);
  });

  test("checkInBackground downloads an available update", async () => {
    const { updates, ready } = setup({ ...available, updateReady: true });
    await updates.checkInBackground();
    expect(ready).toEqual(["1.16.0"]);
  });

  test("checkInBackground swallows errors", async () => {
    const { updates, ready } = setup({ checkThrows: new Error("offline") });
    await updates.checkInBackground();
    expect(ready).toEqual([]);
  });
});
