<script lang="ts">
  let { names, onOpen }: { names: string[]; onOpen: (name: string) => void } = $props();
</script>

<section class="backlinks">
  <h2>Linked from</h2>
  {#if names.length === 0}
    <p class="hint">No other entry links here yet.</p>
  {:else}
    <ul>
      {#each names as name (name)}
        <li><button class="link" onclick={() => onOpen(name)}>{name}</button></li>
      {/each}
    </ul>
  {/if}
</section>
