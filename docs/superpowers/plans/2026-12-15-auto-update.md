# Auto-update Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stable builds update themselves from GitHub Releases. They check in the background on launch, and the settings dialog has a "Check for updates" button.

**Architecture:** Electrobun's built-in `Updater` does the downloading and applying, and `release.baseUrl` points it at GitHub Releases. A small module, `src/bun/updates.ts`, wraps `Updater` behind the plain results the view needs, so it can be tested with a fake updater. Restarting to update goes through the existing close guard, so open work is saved first. A GitHub Actions workflow builds the stable release on `v*` tags and uploads it.

**Tech Stack:** Electrobun 2.0.8 (`Updater` from `electrobun/main`), Bun test, Svelte 5, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-15-auto-update-design.md`

## Global Constraints

- `release.baseUrl` is exactly `https://github.com/hydrarguru/terraform/releases/latest/download`.
- Dev-channel builds never check, download or apply updates.
- A background check never shows an error. A manual check shows `Couldn't check: <reason>`.
- Applying an update saves open work through the close guard first.
- Windows (win-x64) is the only release target.
- No new dependencies.
- Copy: `Terraform X.Y.Z is ready. Restart to update.` / `Checking…` / `Up to date` / `Downloading…` / `Restart to update` / `Couldn't check: <reason>` / `Updates are off in dev builds`.

## Review Focus

1. **Offline at launch.** The background check fails silently and the app opens normally. This is pinned in Task 2: `checkInBackground swallows errors`.
2. **`Updater` reports a failure in `updateInfo().error` instead of throwing.** It must still be treated as a failure. Pinned in Task 2: `check returns the updater's error`.
3. **The user saves, the save fails, then the user clicks Restart to update.** The app must not restart until a second attempt, the same as closing. Pinned in Task 1.
4. **The settings dialog opens after the background download has finished.** It shows `Restart to update` immediately. This is the `readyVersion` prop in Task 4.
5. **"Check for updates" is clicked twice quickly.** The second click doesn't start a second download, because the button is disabled while busy (Task 4). `Updater` also de-duplicates calls that are already in flight (`UpdaterClient.ts:224-255`).

---

### Task 1: The close guard accepts a finishing action

**Files:**
- Modify: `src/bun/closeGuard.ts`
- Test: `src/bun/closeGuard.test.ts`

**Interfaces:**
- Produces: `requestClose(finish?: () => void | Promise<void>): Promise<void>`. `finish` defaults to the `close` passed to `createCloseGuard`, and it runs instead of `close` once saving is approved.

- [ ] **Step 1: Write the failing test** in `closeGuard.test.ts`

```ts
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
```

- [ ] **Step 2:** Run `bun test src/bun/closeGuard.test.ts`. Expected: the first new test FAILS on `expect(finished).toBe(1)`.
- [ ] **Step 3:** Add the `finish` parameter and call `await finish()` where `close()` is called today.
- [ ] **Step 4:** Run `bun test src/bun/closeGuard.test.ts`. Expected: all tests PASS.
- [ ] **Step 5:** Commit: `feat: let the close guard run a finishing action after saving`.

### Task 2: An updates module around `Updater`

**Files:**
- Create: `src/bun/updates.ts`
- Test: `src/bun/updates.test.ts`

**Interfaces:**
- Consumes: the shape of Electrobun's `Updater` (`UpdaterClient.ts:259-277`, `UpdaterTypes.ts:70`).
- Produces:

```ts
export type UpdaterLike = {
  checkForUpdate(): Promise<{ version: string; updateAvailable: boolean; error: string }>;
  downloadUpdate(): Promise<void>;
  updateInfo(): { version: string; updateReady: boolean; error: string };
  localInfo: { version(): Promise<string>; channel(): Promise<string> };
};
export type UpdateCheck = { available: string | null } | Failure; // Failure from src/shared/api.ts
export function createUpdates(updater: UpdaterLike, onReady: (version: string) => void): {
  appVersion(): Promise<{ version: string; updatesEnabled: boolean }>;
  check(): Promise<UpdateCheck>;
  download(): Promise<{ ok: true } | Failure>;
  checkInBackground(): Promise<void>;
};
```

Rules:
- `updatesEnabled` is `channel !== "dev"`. When it's false, `check` returns `{ error: "Updates are off in dev builds" }`, and `download` and `checkInBackground` do nothing.
- `check` returns `{ available: version }` when an update is available, and `{ available: null }` when not. If `updateInfo.error` is non-empty, or the call throws, it returns `{ error }`.
- `download` calls `downloadUpdate`. If afterwards `updateInfo().updateReady` is true, it calls `onReady(updateInfo().version)` and returns `{ ok: true }`. Otherwise it returns `{ error: updateInfo().error || "Download failed" }`.
- `checkInBackground` runs `check`, then `download` if an update is available. It `console.warn`s every failure and never throws.

- [ ] **Step 1: Write failing tests** in `updates.test.ts`. Use a `fakeUpdater(overrides)` helper that returns a stable-channel, version `1.15.0`, no-update `UpdaterLike` and records calls. The tests:
  - `appVersion reports the version and that updates are on for stable`: expect `{ version: "1.15.0", updatesEnabled: true }`.
  - `dev builds never touch the updater`: with channel `dev`, run `check()` and `checkInBackground()`. Expect `check` to equal `{ error: "Updates are off in dev builds" }` and the fake's `checkForUpdate` to have been called 0 times.
  - `check returns the new version`: `{ updateAvailable: true, version: "1.16.0" }` gives `{ available: "1.16.0" }`.
  - `check returns null when up to date`: gives `{ available: null }`.
  - `check returns the updater's error`: `{ error: "404" }` from `checkForUpdate` gives `{ error: "404" }`.
  - `check returns a thrown error's message`: if `checkForUpdate` rejects with `new Error("offline")`, the result is `{ error: "offline" }`.
  - `download reports ready and notifies`: with `updateReady: true, version: "1.16.0"`, `onReady` is called once with `"1.16.0"` and the result is `{ ok: true }`.
  - `download returns an error when not ready`: with `updateReady: false, error: ""`, the result is `{ error: "Download failed" }` and `onReady` is never called.
  - `checkInBackground downloads an available update`: `onReady` is called with `"1.16.0"`.
  - `checkInBackground swallows errors`: if `checkForUpdate` rejects, `await checkInBackground()` resolves and `onReady` is never called.
- [ ] **Step 2:** Run `bun test src/bun/updates.test.ts`. Expected: FAIL on assertions, after a `createUpdates` stub that returns empty functions is in place.
- [ ] **Step 3:** Implement `createUpdates` to the rules above.
- [ ] **Step 4:** Run `bun test src/bun/updates.test.ts`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add an updates module around the Electrobun updater`.

### Task 3: Wire updates into the app and point the release at GitHub

**Files:**
- Modify: `electrobun.config.ts`, `src/shared/api.ts`, `src/shared/rpc.ts`, `src/bun/index.ts`, `src/mainview/api.ts`

**Interfaces:**
- Consumes: `createUpdates` (Task 2) and `requestClose(finish)` (Task 1).
- Produces, for Task 4:
  - `Api.appVersion(params: {}): Promise<{ version: string; updatesEnabled: boolean }>`
  - `Api.checkForUpdate(params: {}): Promise<UpdateCheck>`. Export `UpdateCheck` from `src/shared/api.ts` and have Task 2 import it from there.
  - `Api.downloadUpdate(params: {}): Promise<{ ok: true } | Failure>`
  - `Api.applyUpdate(params: {}): Promise<void>`
  - A webview message `updateReady: { version: string }` in `TerraRPC.webview.messages`.
  - In `src/mainview/api.ts`: `export const onUpdateReady = (listener: (version: string) => void) => …`, using the same module-level-variable pattern as `onBeforeClose`.

- [ ] **Step 1:** In `electrobun.config.ts`, add `release: { baseUrl: "https://github.com/hydrarguru/terraform/releases/latest/download" }`. The type is in `ElectrobunConfig.ts:770`.
- [ ] **Step 2:** Add the four `Api` methods and the `updateReady` message type.
- [ ] **Step 3:** In `src/bun/index.ts`:
  - Create `const updates = createUpdates(Updater, (version) => rpc.send.updateReady({ version }))` after `rpc` is defined.
  - Map the handlers: `appVersion → updates.appVersion`, `checkForUpdate → updates.check`, `downloadUpdate → updates.download`, `applyUpdate → closeGuard.requestClose(() => Updater.applyUpdate())`.
  - After `mainWindow` is created, call `void updates.checkInBackground()`.
  - Check the exact name of the bun-side send method in the Electrobun RPC types before using it.
- [ ] **Step 4:** In `src/mainview/api.ts`, register the `updateReady` message handler that calls the listener.
- [ ] **Step 5:** Run `bun test` and `bunx tsc --noEmit`. Expected: tests PASS, no type errors.
- [ ] **Step 6:** Run `hutch run start`. Expected: the app opens, and nothing about updates is logged except the dev-channel skip. Calling `api.appVersion({})` from DevTools returns `{ version: "1.15.0", updatesEnabled: false }`.
- [ ] **Step 7:** Commit: `feat: check GitHub Releases for updates on launch`.

### Task 4: Update banner and settings row

**Files:**
- Modify: `src/mainview/App.svelte`, `src/mainview/SettingsDialog.svelte`, `src/mainview/app.css` if shared styles are needed

**Interfaces:**
- Consumes: `api.appVersion`, `api.checkForUpdate`, `api.downloadUpdate`, `api.applyUpdate` and `onUpdateReady` (Task 3).
- Produces: a `readyVersion: string | null` prop on `SettingsDialog`.

- [ ] **Step 1:** In `App.svelte`:
  - Add `let readyVersion = $state<string | null>(null)` and `onUpdateReady((v) => (readyVersion = v))`.
  - When `readyVersion` is set, render a banner that doesn't block: `Terraform {readyVersion} is ready.` with a `Restart to update` button that calls `api.applyUpdate({})`, plus a dismiss button with an `aria-label`. Match the existing dialog and toolbar styles.
  - Pass `{readyVersion}` to `SettingsDialog`.
- [ ] **Step 2:** In `SettingsDialog.svelte`, add a row showing `Version {version}` and the check button. Status follows `$state<"idle" | "checking" | "downloading" | "current" | "ready" | "failed">`:
  - Start at `"ready"` if `readyVersion` is set.
  - Clicking runs `checkForUpdate`. A `Failure` goes to `"failed"` and shows `Couldn't check: {error}`. `null` goes to `"current"`. A version goes to `"downloading"` and calls `downloadUpdate`, which ends in `"ready"` or `"failed"`.
  - `"ready"` shows a `Restart to update` button that calls `api.applyUpdate({})`.
  - The button is disabled while checking or downloading. When `updatesEnabled` is false it is disabled and labelled `Updates are off in dev builds`.
  - The status line has `aria-live="polite"`.
- [ ] **Step 3:** Run `bun run lint` and `bunx tsc --noEmit`. Expected: no warnings or errors.
- [ ] **Step 4:** Run `hutch run start` and open Settings (Ctrl+,). Expected: `Version 1.15.0` and a disabled `Updates are off in dev builds` button. Temporarily setting `readyVersion = "9.9.9"` in App shows the banner and `Restart to update` in Settings. Revert that before committing.
- [ ] **Step 5:** Commit: `feat: show update status in settings and a restart banner`.

### Task 5: Release workflow, changelog and version bump

**Files:**
- Create: `.github/workflows/release.yml`
- Modify: `CHANGELOG.md`, `package.json`, `electrobun.config.ts`

- [ ] **Step 1:** Find out how to install hutch 0.31.0 on a `windows-latest` runner (hutch docs or `~/.hutch`). Record the install command in the workflow. If there's no non-interactive install, stop and ask.
- [ ] **Step 2:** Write `release.yml`:
  - Trigger on `push: tags: ["v*"]`, with `permissions: contents: write` and `runs-on: windows-latest`.
  - Steps: checkout, install hutch, `hutch run install`, `hutch run build`, then `gh release create "$GITHUB_REF_NAME" artifacts/* --generate-notes` using `GH_TOKEN: ${{ github.token }}`.
  - Fail the job if the tag doesn't equal `v` + the `version` in `package.json`.
- [ ] **Step 3:** Run `hutch run build` locally and list `artifacts/`. Expected: a `stable-win-x64-update.json` and a tarball whose names match `getUpdateInfoUrl` and `getTarballUrl` in `naming.ts`. Confirm the glob uploads them flat, with no folders, because GitHub release assets can't have paths.
- [ ] **Step 4:** Bump `package.json` and `electrobun.config.ts` to `1.16.0`. Add a `## [1.16.0]` section to `CHANGELOG.md` with an `### Added` entry: `Stable builds check GitHub Releases for updates on launch and offer a restart once one is downloaded; Settings has a Check for updates button.`
- [ ] **Step 5:** Commit: `ci: build and publish releases on version tags` and `chore: bump version to 1.16.0`.

Verification gap to report after Task 5: whether an update actually applies on an installed build can only be tested with two real tagged releases. Tag `v1.16.0`, install it, then tag a `v1.16.1` test release and confirm the update applies.
