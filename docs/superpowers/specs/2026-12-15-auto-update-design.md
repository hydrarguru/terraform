# Auto-update design

## Intent

People who install a tagged release keep getting new versions without coming back to GitHub. The releases are hosted on GitHub Releases.

## Goals

- Stable builds check for updates in the background on launch and download any newer release.
- When an update is ready, a small banner that doesn't block the app says "Terraform X.Y.Z is ready. Restart to update."
- Settings has a "Check for updates" button that shows the current version and the result of the check.
- Tagging `v*` builds the release and attaches its files.

## Non-goals

- Update channels other than stable, release notes in the app, and opting out of updates.
- Code signing.

## Anti-goals

- An update must never discard unsaved work. A restart goes through the same save path as closing the window.
- A background check never shows an error.

## Approaches

1. **Electrobun's built-in `Updater` with `release.baseUrl` pointing at GitHub Releases (picked).** This needs no new dependency. Electrobun names the files flat so they work on GitHub, and it can generate delta patches.
2. **A custom checker that calls the GitHub API and downloads the installer.** This duplicates what Electrobun already does, without patches or applying the update in place.
3. **Electrobun Managed Deploys.** This moves hosting off GitHub, which goes against the request.

## Design

- `electrobun.config.ts`: `release.baseUrl = "https://github.com/hydrarguru/terraform/releases/latest/download"`.
- Bun side:
  - On launch, if the channel is not `dev`, run `checkForUpdate` and then `downloadUpdate`, and push "update ready" to the view.
  - Expose `checkForUpdates` and `applyUpdate` through `Api`.
  - `applyUpdate` saves through the close guard first.
- Settings dialog: a row with "Version 1.15.0" and a "Check for updates" button. The status reads Checking… / Up to date / Downloading… / Restart to update (a button) / Couldn't check: <reason>. In dev builds the button is disabled and says that updates are off in dev builds.
  - A manual check shows its errors; the background check only logs them.
- Release workflow: a GitHub Actions job on `v*` tags runs `hutch run build` and uploads the files from `artifacts/` to the tag's release.

## Calls I made (correct if wrong)

- **Windows only for now.** The only build so far is win-x64. Adding mac or Linux later is one more matrix entry in the workflow.

## Left to the builder

- Installing hutch in CI.
- Matching the exact artifact file names to the upload step.
- Confirming that patch generation can reach the previous release through `baseUrl`.
