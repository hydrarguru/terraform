# Tag chips

## Intent

Tagging an entry is a single comma-separated text box today: no suggestions, no way to remove one tag without editing text, and `Elves`/`elves` become two tags. Replace it with chips and autocomplete from tags the world already uses.

## Goals

- Each tag shows as a chip in the entry editor with an × button that removes it.
- Typing in the input shows a dropdown of existing tags that contain the text, most used first, excluding tags the entry already has.
- Enter or comma adds the typed text (or the highlighted suggestion); Backspace in an empty input removes the last chip; Arrow Up/Down move the highlight; Escape closes the dropdown.
- A new tag that matches an existing one ignoring case takes the existing spelling; adding a tag the entry already has (ignoring case) does nothing.
- Tags are saved as soon as they are added or removed.

## Non-goals

Renaming or merging tags across the world, nested tags, tag colours, normalising casing already saved in files, case-insensitive sidebar filtering.

## Constraints

- Frontmatter format is unchanged (`tags:` list in `entry.ts`).
- Suggestions come from the existing `api.tags` list (`index.ts` `tags()`); no new RPC.
- Keyboard and screen-reader usable: chips' remove buttons are buttons with labels, the input is a combobox with a listbox.

## Approaches

1. Keep the text box, add a `<datalist>`. Smallest, but datalist can't suggest per comma-separated segment and gives no chips.
2. A small `TagInput.svelte` component with chips and its own dropdown, plus pure helpers in `editing.ts` for matching and adding. **Chosen.**
3. A third-party tag-input library. A dependency for a few dozen lines.

## Design

- `editing.ts`: replace `parseTags` with `addTag(tags, text, known)` (trim, reuse known spelling ignoring case, skip duplicates) and `suggestTags(known, text, current)` (case-insensitive contains, excludes current, keeps count order).
- `TagInput.svelte`: props `tags`, `known`, `onchange(tags)`; renders chips, input and listbox.
- `EntryEditor.svelte` uses it in place of the text input; the known tags list is passed down from `App.svelte`, refreshed after a save so new tags appear as suggestions.

## Left to the builder

Chip and dropdown styling, following the existing `.tag` and select styles.
