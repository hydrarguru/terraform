# Terraform: v1 design

## Intent

A desktop app for a novelist whose world exists mostly in their head. It gives them a place to put the world into words and let it grow. v1 is a lore editor. A map editor comes later.

Success: the author can capture a half-formed idea in seconds, connect it to other ideas, and find it again.

## Goals

1. Each place, character, faction, event or idea is one entry with a type.
2. Entries link to each other with `[[Entry name]]`; each entry shows its backlinks.
3. Optional per-type prompts help when starting from nothing. A blank page is always one click away.
4. Entries carry tags; the list filters by type and tag, and searches text.
5. Entries embed images.
6. All data is plain files in a folder the author picks. Nothing is locked in.

## Non-goals

Maps, timeline view, graph view, sync, collaboration, plugins, Rust or Go code.

## Anti-goals

- Data that cannot be read without the app.
- Forced structure: prompts must never block writing.
- Losing work on crash or rename.

## Constraints

- Shell: Electrobun (Bun main process, system webview), chosen by the author. It is early-stage; expect API churn.
- Language: TypeScript.
- Native heavy lifting (future rendering) in Rust or Go via Bun FFI or a helper process. The builder must confirm the supported path in Electrobun's docs before the map work, not now.

## Approaches considered

|     | Approach                                           | Trade-off                                                 |
| --- | -------------------------------------------------- | --------------------------------------------------------- |
| A   | Browser-only, data in browser storage              | Least work; data can be lost with site data; rejected     |
| B   | Browser UI plus local Node server writing Markdown | Small, durable files; needs terminal to run               |
| C   | Desktop app writing Markdown files                 | Same files as B, double-click launch, more packaging work |

Chosen: **C**, with Electrobun in place of Electron (author's decision).

## Design

### Data

World folder:

```
my-world/
  entries/
    Aldermere.md
  images/
    aldermere-1.png
```

An entry file:

```
---
type: place
tags: [coast, trade]
---
Body in Markdown. Links look like [[Captain Venn]].
Images look like ![harbour](../images/aldermere-1.png).
```

- Types: place, character, faction, event, idea. Fixed list in v1.
- The file name is the entry name. `[[Name]]` resolves by file name, case-insensitive.
- Backlinks and the tag index are built in memory by scanning the folder on open and updating on save.

### Behaviors

- New entry: choose a type, get a file. The prompt panel for that type is shown; it can be hidden, and the choice persists per type. Prompts live in the app, never in the file.
- Images: pasting or dropping an image copies it into `images/` and inserts the Markdown reference.
- Search: full-text over entry bodies, filter by type and tag.
- Unresolved `[[links]]` are shown as such and can create the missing entry in one click.

### Structure

- File access sits behind one small module (read, write, list, rename, copy image). The UI never touches the file system directly. This is where native code can plug in later.
- UI in the webview; file module in the Bun main process.

## Calls made by the designer (not discussed with the author)

- Fixed type list in v1.
- Renaming an entry rewrites `[[links]]` that point to it, so no link breaks silently.
- Writes go to a temporary file and are renamed over the target, to avoid corrupt files on crash.
- Prompts are hints in the UI, not text inserted into the file.
- Markdown editing is a plain text editor with rendered preview; a rich editor is out of scope.

## Left to the builder

UI framework, editor component, test setup, Electrobun project layout, exact prompt wording per type, handling of duplicate names across case.
