# Handoff: UI adjustments (sidebar, locked type, single-pane editor, link suggestions)

Target version: `1.1.0` (new functionality, semver minor). Branch: `feat/ui-adjustments`.
Suggested model and effort: Sonnet, medium. Task 4 is the only one with real logic.

## Ground rules

- Follow `docs/superpowers/plans/2026-12-10-terra-editor-v1.md` "Global Constraints" (no comments except a one-line why, no AI attribution, docs in `docs/`).
- TDD for new logic: stub, prove failure on an assertion, minimum code to pass. Pure logic goes in `src/mainview/*.ts` with a colocated `*.test.ts`, like `prompts.ts` and `editing.ts`.
- After changes: `npx oxlint --fix`, `npx oxfmt`, `bun test`. Before finishing: `npx oxlint --deny-warnings --format=agent`.
- Tasks 2, 3 and 4 all edit `src/mainview/EntryEditor.svelte`. Do them in order, one commit each, to avoid conflicts. Task 1 touches `App.svelte` and `app.css` only.

## Task 1: Collapsible sidebar

Files: `src/mainview/App.svelte`, `src/mainview/app.css`, new `src/mainview/sidebar.ts` (+ test).

1. Add `sidebarOpen` state in `App.svelte`. Persist it in `localStorage`, following the `arePromptsHidden` / `setPromptsHidden` pattern in `src/mainview/prompts.ts` (storage passed in, so it is testable).
2. Render `<aside class="sidebar">` only when open. When closed, `.layout` gives the content the full width.
3. Toggle button always visible (top-left of `.content`), plus shortcut `Cmd/Ctrl+B` via a `keydown` listener on `window`.
4. The editor must stay mounted across toggles (it sits in `{#key selected}`; do not move it) so unsaved edits are untouched.

Done when: the toggle works by button and shortcut, state survives a restart, the open entry is unaffected.

## Task 2: Entry type is fixed after creation

Files: `src/mainview/EntryEditor.svelte`, `src/bun/service.ts` (+ `service.test.ts`).

1. Replace the type `<select>` in the editor header with a read-only badge (reuse the `type type-{entry.type}` classes from `EntryList.svelte`). Remove `changeType`.
2. Enforce it in `service.save`: if an entry with that name already exists on disk, write it with the stored type, not the incoming one. Test first: saving an entry with a different type leaves the stored type unchanged. (UI-only locking is not enough; the autosave payload carries `type`.)
3. Rename keeps the type already (`planRename`); confirm with a test if none exists.
4. Decision to make: `followLink` in the editor creates unresolved link targets as `idea`, and that is now permanent. Recommended: open `NewEntryDialog` with the name prefilled so the user picks the type. `NewEntryDialog` needs an optional `initialName` prop; `App.svelte` owns the dialog, so the editor needs an `onCreateRequested(name)` callback. If this is out of scope, leave the behavior and note it in the PR.

Done when: no UI path changes a type, and a forged `save` cannot change it.

## Task 3: Single editor pane with Write/Preview toggle

Files: `src/mainview/EntryEditor.svelte`, `src/mainview/app.css`.

1. Replace the `.panes` two-column layout with one pane. State `mode: "write" | "preview"`.
2. Button in the editor header shows the other mode ("Preview" / "Write"). Shortcut `Cmd/Ctrl+E`, handled in a `keydown` listener registered on mount and removed in `onDestroy`.
3. Initial mode: `write` when the body is empty, otherwise `preview`. Not persisted.
4. Render only the active pane. Check these still work:
   - Image loading: the `$effect` that calls `loadImage` depends on `html` and the bound `preview` element; it must re-run when preview is shown again.
   - Image paste and drop only apply in write mode (they live on the textarea).
   - Wikilink clicks (`followLink`) only apply in preview mode.
5. Keep the textarea cursor position when toggling back to write (store `selectionStart` before hiding, restore after mount) or at minimum do not jump to the start unexpectedly.

Done when: toggle works by button and shortcut, images render after switching, nothing is lost on toggle.

## Task 4: `[[` link suggestions

Files: new `src/mainview/wikilinks.ts` + `wikilinks.test.ts`, new `src/mainview/LinkSuggestions.svelte`, `src/mainview/EntryEditor.svelte`.

Pure functions (test these first):

1. `activeLinkQuery(body, caret)`: returns `{ start, query }` when the caret is inside an unclosed `[[...` on the current line, else `null`. Return `null` if the text after `[[` contains `]`, `|` or a newline.
2. `suggestNames(names, query, limit = 8)`: case-insensitive; prefix matches first, then substring matches, each group sorted alphabetically. Empty query returns the first `limit` names.
3. `applySuggestion(body, caret, start, name)`: replaces `body[start..caret]` with `name`, appends `]]` unless `]]` already follows the caret, and returns `{ body, caret }` with the caret after the `]]`.

UI:

4. In the editor, on `input` and `keyup`/`click`, compute `activeLinkQuery` from `textarea.selectionStart` and show `LinkSuggestions` below the textarea (a simple list under the field is enough; do not build caret-pixel positioning).
5. Keys while the list is open: `ArrowUp`/`ArrowDown` move, `Enter` or `Tab` accept, `Escape` closes. Intercept these only while the list is open so normal Enter still inserts a newline otherwise. Mouse click on an item also accepts.
6. After accepting, update `entry.body`, call `changed()`, restore focus and the caret from `applySuggestion`.
7. Exclude the current entry from the suggestions. Names come from the existing `names` prop.

Done when: typing `[[Ald` lists matching entries, accepting inserts `[[Aldermere]]` with the caret after it, and Enter inserts a newline when no list is showing.

## Open decisions for the owner

- Task 2 step 4: prompt for a type on link-created entries (recommended) or keep `idea`.
- Task 3 step 3: initial mode rule (empty means write, otherwise preview) is a proposal; change if you prefer always-preview or remembering the last mode.

## Out of scope

Changing type by editing the frontmatter on disk is still possible and is not blocked. Fuzzy ranking, alias (`|`) suggestions, and heading links are not part of this work.
