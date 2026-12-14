# Terraform v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A desktop lore editor that stores each entry as a Markdown file in a user-chosen folder, with typed entries, `[[links]]`, backlinks, tags, search and images.

**Architecture:** Pure TypeScript modules (`core/`) parse entries and build an in-memory index; a thin file module (`main/files.ts`) is the only code that touches the disk; the Electrobun main process exposes the file module and index to the webview over RPC; the webview renders the UI. Everything except the UI is unit-tested with `bun test` against temp folders.

**Tech Stack:** Electrobun, Bun, TypeScript, `yaml` (frontmatter), Svelte 5 for the webview (builder may swap if Electrobun's template makes another framework cheaper), `bun test`, oxlint, oxfmt.

**Spec:** `docs/superpowers/specs/2026-12-10-terra-editor-design.md`

## Global Constraints

- Shell is Electrobun (Bun main process, system webview); no Electron.
- Language is TypeScript throughout.
- World folder layout: `entries/<Name>.md` and `images/<file>`; the file name without `.md` is the entry name.
- Entry types, fixed: `place`, `character`, `faction`, `event`, `idea`.
- Frontmatter keys: `type`, `tags` (list of strings). Unknown keys are preserved on save.
- Links are `[[Entry name]]`, resolved by file name, case-insensitive.
- Image references are standard Markdown `![alt](../images/<file>)`.
- Writes go to a temp file, then rename over the target.
- Renaming an entry rewrites incoming `[[links]]`.
- Prompts live in the app, are never written to files, and hiding them persists per type.
- No Rust or Go code in v1; all disk access goes through `main/files.ts`.
- No code comments except a one-line "why"; docs live in `docs/`; no AI attribution anywhere.
- After code changes run `npx oxlint --fix` then `npx oxfmt`; before finishing run `npx oxlint --deny-warnings --format=agent`.

## Review Focus

1. Entry with no frontmatter, empty file, or malformed frontmatter: opens as an idea with the whole text as body; never crashes or drops text. (Task 2)
2. Link or entry name containing `/`, `..`, or characters illegal in file names: never reads or writes outside `entries/`. (Task 3)
3. Two entries whose names differ only by case: both are listed; links resolve case-insensitively to the exact match first, otherwise report the ambiguity instead of picking silently. (Task 4)
4. Rename to a name that already exists, or rename while other entries link to it: refused with no partial writes; successful renames leave no dangling links. (Task 4)
5. Pasted image whose file name already exists: stored under a new name, never overwriting. `[[links]]` inside code spans or fences are not treated as links. (Tasks 2, 3)

---

### Task 1: Scaffold project and tooling

**Files:**

- Create: project root files from the Electrobun starter (`package.json`, `electrobun.config.ts`, `src/`), `.gitignore`
- Create: `src/core/`, `src/main/`, `src/ui/` directories
- Test: `src/core/smoke.test.ts` (deleted at end of task)

**Interfaces:**

- Produces: layout `src/core` (pure logic), `src/main` (Bun process, disk, RPC), `src/ui` (webview); scripts `dev`, `test`, `lint`.

- [ ] **Step 1:** `git init`; create the project from Electrobun's starter in the repo root (check Electrobun's current docs for the init command and starter layout; adapt the starter's folders to the three above).
- [ ] **Step 2:** Add dependency `yaml`; add scripts `test` (`bun test`), `lint` (`oxlint --deny-warnings --format=agent`).
- [ ] **Step 3:** Write `smoke.test.ts` asserting `1 + 1 === 2`; run `bun test`; expected PASS; delete the file.
- [ ] **Step 4:** Run the starter app with the dev script; expected: a window opens.
- [ ] **Step 5:** Commit `chore: scaffold electrobun project`.

### Task 2: Entry parsing and serialization

**Files:**

- Create: `src/core/entry.ts`
- Test: `src/core/entry.test.ts`

**Interfaces:**

- Produces:
  - `type EntryType = "place" | "character" | "faction" | "event" | "idea"`
  - `type Entry = { name: string; type: EntryType; tags: string[]; body: string; extra: Record<string, unknown> }`
  - `parseEntry(name: string, text: string): Entry`
  - `serializeEntry(entry: Entry): string`
  - `extractLinks(body: string): string[]` (link targets, in order, skipping code spans and fenced blocks)
  - `ENTRY_TYPES: readonly EntryType[]`

- [ ] **Step 1: Write failing tests**
  - `parseEntry` reads `type`, `tags`, body from a full entry.
  - `parseEntry("X", "just text")` returns type `idea`, no tags, body `"just text"`.
  - `parseEntry("X", "")` returns type `idea`, empty body.
  - `parseEntry` with unterminated `---` frontmatter returns the whole text as body (nothing lost).
  - Unknown `type: dragon` falls back to `idea` and keeps the original value in `extra.type`.
  - `serializeEntry(parseEntry(n, t))` preserves unknown keys and the body byte-for-byte.
  - `extractLinks("[[A]] `[[B]]` [[C|x]]")` returns `["A", "C"]`; links inside a ``` fence are ignored; `[[C|x]]` yields target `C`.
- [ ] **Step 2:** Run `bun test src/core/entry.test.ts`; expected FAIL (module missing).
- [ ] **Step 3:** Implement with `yaml` for frontmatter parse and stringify; strip code fences and code spans before matching links with a regex.
- [ ] **Step 4:** Run tests; expected PASS.
- [ ] **Step 5:** Commit `feat: entry parsing and serialization`.

### Task 3: World file module

**Files:**

- Create: `src/main/files.ts`
- Test: `src/main/files.test.ts` (uses a temp directory per test)

**Interfaces:**

- Consumes: `Entry`, `parseEntry`, `serializeEntry` from Task 2.
- Produces:
  - `openWorld(root: string): Promise<World>` (creates `entries/` and `images/` if missing)
  - `World` with: `listEntries(): Promise<Entry[]>`, `readEntry(name: string): Promise<Entry>`, `writeEntry(entry: Entry): Promise<void>`, `deleteEntry(name: string): Promise<void>`, `renameFile(oldName: string, newName: string): Promise<void>`, `saveImage(fileName: string, data: Uint8Array): Promise<string>` (returns the stored file name)
  - `isValidEntryName(name: string): boolean`

- [ ] **Step 1: Write failing tests**
  - `openWorld` on an empty folder creates both subfolders; `listEntries` returns `[]`.
  - `writeEntry` then `readEntry` round-trips; a crash simulated by a leftover `.tmp` file is ignored by `listEntries`.
  - `readEntry("../secret")`, `writeEntry` with name `a/b`, and names with `\`, `:`, leading dot, or empty string reject and touch nothing outside `entries/`.
  - `saveImage("a.png", ...)` twice returns `a.png` then a different name; first file's bytes unchanged.
  - `renameFile` to an existing name rejects and changes nothing.
- [ ] **Step 2:** Run `bun test src/main/files.test.ts`; expected FAIL.
- [ ] **Step 3:** Implement using `node:fs/promises`; write to `<target>.tmp` then `rename`; `isValidEntryName` rejects empty, `/`, `\`, `..` segments, leading `.`, and control characters; image names are sanitized the same way.
- [ ] **Step 4:** Run tests; expected PASS.
- [ ] **Step 5:** Commit `feat: world file module`.

### Task 4: Index, backlinks, tags, search, rename

**Files:**

- Create: `src/core/index.ts`
- Test: `src/core/index.test.ts`

**Interfaces:**

- Consumes: `Entry`, `extractLinks` from Task 2.
- Produces:
  - `buildIndex(entries: Entry[]): WorldIndex`
  - `WorldIndex` with: `backlinks(name: string): string[]`, `unresolved(): { from: string; target: string }[]`, `tags(): { tag: string; count: number }[]`, `resolve(target: string): { status: "found"; name: string } | { status: "missing" } | { status: "ambiguous"; names: string[] }`, `search(query: string, filter?: { type?: EntryType; tag?: string }): string[]` (entry names)
  - `planRename(entries: Entry[], oldName: string, newName: string): Entry[] | { error: "exists" | "invalid" }` (returns the entries whose text changes, including the renamed one; no I/O)

- [ ] **Step 1: Write failing tests**
  - `backlinks("Aldermere")` lists entries linking to it, case-insensitively, without duplicates or self-links.
  - `unresolved()` reports links to names with no entry.
  - `resolve("aldermere")` with entries `Aldermere` and `ALDERMERE` and a link to the exact `Aldermere` returns that one; `resolve("aldermere")` matching two returns `ambiguous`.
  - `tags()` counts across entries; `search("harbour", { type: "place", tag: "coast" })` filters both ways and matches names and bodies case-insensitively.
  - `planRename` rewrites `[[Old]]` and `[[Old|alias]]` in other entries to the new name, leaves links in code fences untouched, returns `{ error: "exists" }` when the new name exists (any case), and `{ error: "invalid" }` for names failing `isValidEntryName`.
- [ ] **Step 2:** Run `bun test src/core/index.test.ts`; expected FAIL.
- [ ] **Step 3:** Implement as pure functions over arrays; rebuild the index on change (v1 worlds are small; no incremental updates).
- [ ] **Step 4:** Run tests; expected PASS.
- [ ] **Step 5:** Commit `feat: world index and rename planning`.

### Task 5: Main-process service and RPC bridge

**Files:**

- Create: `src/main/service.ts`, `src/main/rpc.ts`, `src/shared/api.ts`
- Modify: the starter's main entry to open a window, pick a folder, and register the RPC handlers
- Test: `src/main/service.test.ts`

**Interfaces:**

- Consumes: `World` (Task 3), `buildIndex`, `planRename` (Task 4).
- Produces: `Api` type in `src/shared/api.ts` with: `pickWorld(): Promise<string | null>`, `list(): Promise<EntrySummary[]>` (`{ name, type, tags }`), `read(name): Promise<Entry>`, `save(entry: Entry): Promise<void>`, `create(name: string, type: EntryType): Promise<Entry>`, `rename(oldName: string, newName: string): Promise<{ ok: true } | { error: string }>`, `remove(name): Promise<void>`, `backlinks(name): Promise<string[]>`, `unresolved(): Promise<{ from: string; target: string }[]>`, `tags(): Promise<{ tag: string; count: number }[]>`, `search(query, filter?): Promise<string[]>`, `addImage(fileName: string, data: Uint8Array): Promise<string>`. The last opened folder is remembered in the app's config.

- [ ] **Step 1: Write failing tests** against `createService(world)` (the logic behind `Api`, no RPC): `create` writes a file and `list` shows it; `create` of an existing name (any case) returns an error and keeps the original; `rename` updates links in other entries and the renamed file, and on `exists` writes nothing; `save` then `backlinks` reflects new links.
- [ ] **Step 2:** Run `bun test src/main/service.test.ts`; expected FAIL.
- [ ] **Step 3:** Implement `createService(world: World): Omit<Api, "pickWorld">`; apply `planRename` results by writing all changed entries, then removing the old file last so a failure leaves the old entry intact. Wire it to Electrobun's RPC (check its docs for the current main-to-webview RPC API) and to a native folder picker.
- [ ] **Step 4:** Run tests; expected PASS. Run the app; expected: choosing a folder returns its entries to the webview (log to console).
- [ ] **Step 5:** Commit `feat: service and rpc bridge`.

### Task 6: Entry list, search and filters

**Files:**

- Create: `src/ui/App.svelte`, `src/ui/EntryList.svelte`, `src/ui/api.ts` (typed client for `Api`)
- Test: `src/ui/EntryList.test.ts`

**Interfaces:**

- Consumes: `Api` (Task 5).
- Produces: `EntryList` props `{ entries: EntrySummary[]; selected: string | null; onSelect(name: string): void }`; app state `{ query: string; type?: EntryType; tag?: string }` driving `Api.search`.

- [ ] **Step 1: Write failing tests:** list shows all entry names; clicking a row calls `onSelect` with the name; with a type filter only that type is shown; empty folder shows an empty-state with a "New entry" button.
- [ ] **Step 2:** Run `bun test src/ui/EntryList.test.ts`; expected FAIL.
- [ ] **Step 3:** Implement the list, search box, type dropdown, and tag chips from `Api.tags`; first launch shows a "Choose world folder" screen.
- [ ] **Step 4:** Run tests; expected PASS; run the app and confirm filtering works on a sample folder.
- [ ] **Step 5:** Commit `feat: entry list with search and filters`.

### Task 7: Editor, preview, new entry and prompts

**Files:**

- Create: `src/ui/EntryEditor.svelte`, `src/ui/Preview.svelte`, `src/ui/prompts.ts`, `src/ui/NewEntryDialog.svelte`
- Test: `src/ui/prompts.test.ts`, `src/ui/EntryEditor.test.ts`

**Interfaces:**

- Consumes: `Api`, `Entry`, `ENTRY_TYPES`.
- Produces: `promptsFor(type: EntryType): string[]` (3 to 5 questions per type; e.g. place: "Who lives here?", "What is its history?", "What does it smell like?"); `renderMarkdown(body: string, resolve: (target: string) => ResolveResult): string` (HTML with `[[links]]` as links, unresolved ones marked).

- [ ] **Step 1: Write failing tests:** `promptsFor` returns a non-empty list for every type; `renderMarkdown("[[Aldermere]]", found)` yields an anchor with that target; a missing target yields an element with class `unresolved`; editing the body and pausing 500 ms calls `Api.save` once with the new body (autosave); the prompt panel hidden state persists per type across reloads.
- [ ] **Step 2:** Run the two test files; expected FAIL.
- [ ] **Step 3:** Implement a plain `<textarea>` editor with side preview, type selector and tag input, collapsible prompt panel, and a "New entry" dialog (name, type). Use a small Markdown library for rendering (builder picks one already common in the ecosystem).
- [ ] **Step 4:** Run tests; expected PASS; run the app, create an entry, type, reload; text persists.
- [ ] **Step 5:** Commit `feat: editor, preview, prompts`.

### Task 8: Links, backlinks panel, rename and delete

**Files:**

- Create: `src/ui/Backlinks.svelte`
- Modify: `src/ui/Preview.svelte`, `src/ui/EntryEditor.svelte`
- Test: `src/ui/Backlinks.test.ts`

**Interfaces:**

- Consumes: `Api.backlinks`, `Api.unresolved`, `Api.rename`, `Api.create`, `Api.remove`.

- [ ] **Step 1: Write failing tests:** the panel lists backlinks and clicking one navigates; clicking an unresolved link calls `Api.create(target, "idea")` then opens it; rename with an `error` shows the message and leaves the name unchanged; delete asks for confirmation before calling `Api.remove`.
- [ ] **Step 2:** Run `bun test src/ui/Backlinks.test.ts`; expected FAIL.
- [ ] **Step 3:** Implement; ambiguous links show a chooser listing the candidate names.
- [ ] **Step 4:** Run tests; expected PASS; in the app, rename an entry and confirm a linking entry's text updates.
- [ ] **Step 5:** Commit `feat: backlinks, rename, delete`.

### Task 9: Images

**Files:**

- Create: `src/ui/images.ts`
- Modify: `src/ui/EntryEditor.svelte`, `src/ui/Preview.svelte`
- Test: `src/ui/images.test.ts`

**Interfaces:**

- Consumes: `Api.addImage`.
- Produces: `insertImageMarkdown(body: string, caret: number, storedName: string, alt: string): { body: string; caret: number }`; the preview rewrites `../images/<file>` to a URL the webview can load (check Electrobun's docs for serving local files, for example a custom protocol or reading bytes via RPC into a blob URL).

- [ ] **Step 1: Write failing tests:** `insertImageMarkdown` inserts `![alt](../images/x.png)` at the caret and returns the caret after it; pasting an image file calls `Api.addImage` and inserts the stored name returned (not the original); non-image files are ignored.
- [ ] **Step 2:** Run `bun test src/ui/images.test.ts`; expected FAIL.
- [ ] **Step 3:** Implement paste and drop handlers on the editor; show images in the preview.
- [ ] **Step 4:** Run tests; expected PASS; in the app, paste a screenshot into an entry, see it in preview, restart, still there.
- [ ] **Step 5:** Commit `feat: image paste and preview`.

### Task 10: Finish

**Files:**

- Create: `README.md`
- Modify: whatever lint reports

- [ ] **Step 1:** Run `npx oxlint --fix`, `npx oxfmt`, then `npx oxlint --deny-warnings --format=agent`; expected: no findings.
- [ ] **Step 2:** Run `bun test`; expected: all PASS.
- [ ] **Step 3:** Manual pass on a fresh folder: create one entry per type, link three of them, tag two, paste an image, rename a linked entry, search, quit and reopen; everything persists and no link dangles.
- [ ] **Step 4:** Write `README.md` (what it is, run command, folder layout).
- [ ] **Step 5:** Commit `docs: readme`.
