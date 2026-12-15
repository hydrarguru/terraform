import type { Failure, UpdateCheck } from "../shared/api";

export type UpdaterLike = {
  checkForUpdate(): Promise<{ version: string; updateAvailable: boolean; error: string }>;
  downloadUpdate(): Promise<void>;
  updateInfo(): { version: string; updateReady: boolean; error: string };
  localInfo: { version(): Promise<string>; channel(): Promise<string> };
};

const DEV_BUILD: Failure = { error: "Updates are off in dev builds" };

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function createUpdates(updater: UpdaterLike, onReady: (version: string) => void) {
  const updatesEnabled = async () => (await updater.localInfo.channel()) === "stable";

  async function check(): Promise<UpdateCheck> {
    if (!(await updatesEnabled())) return DEV_BUILD;
    try {
      const info = await updater.checkForUpdate();
      if (info.error) return { error: info.error };
      return { available: info.updateAvailable ? info.version : null };
    } catch (error) {
      return { error: messageOf(error) };
    }
  }

  async function download(): Promise<{ ok: true } | Failure> {
    if (!(await updatesEnabled())) return DEV_BUILD;
    try {
      await updater.downloadUpdate();
    } catch (error) {
      return { error: messageOf(error) };
    }
    const info = updater.updateInfo();
    if (!info.updateReady) return { error: info.error || "Download failed" };
    onReady(info.version);
    return { ok: true };
  }

  return {
    async appVersion() {
      return { version: await updater.localInfo.version(), updatesEnabled: await updatesEnabled() };
    },
    check,
    download,
    async checkInBackground() {
      if (!(await updatesEnabled().catch(() => false))) return;
      const found = await check();
      if ("error" in found) return console.warn("Update check failed:", found.error);
      if (!found.available) return;
      const downloaded = await download();
      if ("error" in downloaded) console.warn("Update download failed:", downloaded.error);
    },
  };
}
