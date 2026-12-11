<script lang="ts">
  import { ENTRY_TYPES, type EntryType } from "../core/entry";

  let {
    onCreate,
    onCancel,
    initialName = "",
  }: {
    onCreate: (name: string, type: EntryType) => Promise<string | null>;
    onCancel: () => void;
    initialName?: string;
  } = $props();

  let name = $state(initialName);
  let type = $state<EntryType>("place");
  let error = $state<string | null>(null);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    error = await onCreate(name.trim(), type);
  }
</script>

<div class="backdrop" role="presentation">
  <form class="dialog" onsubmit={submit}>
    <h2>New entry</h2>
    <label>
      Name
      <!-- svelte-ignore a11y_autofocus -->
      <input bind:value={name} autofocus placeholder="Aldermere" />
    </label>
    <label>
      Type
      <select bind:value={type}>
        {#each ENTRY_TYPES as option (option)}
          <option value={option}>{option}</option>
        {/each}
      </select>
    </label>
    {#if error}<p class="error">{error}</p>{/if}
    <div class="row">
      <button type="button" onclick={onCancel}>Cancel</button>
      <button type="submit" class="primary" disabled={name.trim() === ""}>Create</button>
    </div>
  </form>
</div>
