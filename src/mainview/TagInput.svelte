<script lang="ts">
  import { X } from "@lucide/svelte";
  import { addTag, suggestTags } from "./editing";
  import LinkSuggestions from "./LinkSuggestions.svelte";

  let {
    tags,
    known,
    onchange,
  }: {
    tags: string[];
    known: string[];
    onchange: (tags: string[]) => void;
  } = $props();

  const LIST_ID = "tag-suggestions";

  let draft = $state("");
  let selected = $state(-1);
  let open = $state(true);
  const suggestions = $derived(open ? suggestTags(known, draft, tags) : []);

  function edit(event: Event) {
    draft = (event.target as HTMLInputElement).value;
    selected = -1;
    open = true;
  }

  function commit(text: string) {
    const next = addTag(tags, text, known);
    if (next.length !== tags.length) onchange(next);
    draft = "";
    selected = -1;
  }

  function remove(tag: string) {
    onchange(tags.filter((t) => t !== tag));
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commit(selected >= 0 ? suggestions[selected] : draft);
    } else if (event.key === "ArrowDown" && suggestions.length > 0) {
      event.preventDefault();
      selected = Math.min(selected + 1, suggestions.length - 1);
    } else if (event.key === "ArrowUp" && suggestions.length > 0) {
      event.preventDefault();
      selected = Math.max(selected - 1, -1);
    } else if (event.key === "Escape") {
      open = false;
      selected = -1;
    } else if (event.key === "Backspace" && draft === "" && tags.length > 0) {
      remove(tags[tags.length - 1]);
    }
  }
</script>

{#each tags as tag (tag)}
  <span class="tag">
    {tag}
    <button type="button" class="tag-remove" aria-label="Remove tag {tag}" onclick={() => remove(tag)}>
      <X size={12} aria-hidden="true" />
    </button>
  </span>
{/each}
<span class="tag-field">
  <input
    aria-label="Add tag"
    role="combobox"
    aria-autocomplete="list"
    aria-expanded={suggestions.length > 0}
    aria-controls={suggestions.length > 0 ? LIST_ID : undefined}
    aria-activedescendant={selected >= 0 ? `${LIST_ID}-${selected}` : undefined}
    placeholder={tags.length === 0 ? "add a tag" : ""}
    value={draft}
    oninput={edit}
    {onkeydown}
    onblur={() => commit(draft)}
  />
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div onmousedown={(e) => e.preventDefault()}>
    <LinkSuggestions
      id={LIST_ID}
      label="Tag suggestions"
      names={suggestions}
      {selected}
      position={{ left: 0, top: 28 }}
      onAccept={commit}
    />
  </div>
</span>
