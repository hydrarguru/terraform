# Terra Editor

A desktop editor for building a fictional world. Each entry (place, character, faction, event or idea) is a Markdown file in a folder you choose, so your writing stays readable and portable.

## Features

- Typed entries with tags and optional per-type writing prompts; the type is fixed once created
- `[[Entry name]]` links with backlinks, suggestions while typing, and creation of missing entries
- One editor pane with a Write/Preview toggle (`Cmd/Ctrl+E`)
- Collapsible sidebar (`Cmd/Ctrl+B`) on top of search and filters by type and tag
- Images pasted or dropped into an entry, stored in the world's `images/` folder
- Renaming an entry rewrites the links that point to it

## Run

```bash
hutch run start
```

Pick a world folder on first launch. Layout:

```
my-world/
  entries/Aldermere.md
  images/aldermere-1.png
```

## Develop

```bash
bun test
npx oxlint --deny-warnings --format=agent
```

- `src/core`: parsing, links and search (pure, no I/O)
- `src/bun`: Electrobun main process, file access and RPC handlers
- `src/mainview`: Svelte UI
- `src/shared`: types shared by both sides

Design and plan: `docs/superpowers/`.
