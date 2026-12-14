<script lang="ts" module>
  export type SelectOption<T> = { value: T; label: string };
</script>

<script lang="ts" generics="T extends string | number">
  import { Check, ChevronDown } from "@lucide/svelte";

  let {
    options,
    value = $bindable(),
    label,
    class: className = "",
  }: { options: SelectOption<T>[]; value: T; label: string; class?: string } = $props();

  let open = $state(false);
  let active = $state(0);
  let menuStyle = $state("");
  let trigger: HTMLButtonElement;
  const id = $props.id();

  const current = $derived(options.find((option) => option.value === value));

  function show() {
    const rect = trigger.getBoundingClientRect();
    const horizontal = `left:${rect.left}px;min-width:${rect.width}px`;
    menuStyle =
      rect.bottom > window.innerHeight / 2
        ? `${horizontal};bottom:${window.innerHeight - rect.top + 4}px`
        : `${horizontal};top:${rect.bottom + 4}px`;
    active = Math.max(0, options.findIndex((option) => option.value === value));
    open = true;
  }

  function choose(index: number) {
    value = options[index]!.value;
    open = false;
    trigger.focus();
  }

  function onKeydown(event: KeyboardEvent) {
    const last = options.length - 1;
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      open = false;
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) show();
      else active = Math.max(0, Math.min(last, active + (event.key === "ArrowDown" ? 1 : -1)));
    } else if (event.key === "Home" && open) {
      event.preventDefault();
      active = 0;
    } else if (event.key === "End" && open) {
      event.preventDefault();
      active = last;
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open) choose(active);
      else show();
    }
  }
</script>

<svelte:window
  onpointerdown={(event) => {
    if (open && !(event.target as Element).closest(`[data-select="${id}"]`)) open = false;
  }}
  onresize={() => (open = false)}
/>

<div class="select {className}" data-select={id}>
  <button
    bind:this={trigger}
    type="button"
    class="select-trigger"
    role="combobox"
    aria-label={label}
    aria-haspopup="listbox"
    aria-expanded={open}
    aria-controls="{id}-list"
    aria-activedescendant={open ? `${id}-${active}` : undefined}
    onclick={() => (open ? (open = false) : show())}
    onkeydown={onKeydown}
    onblur={() => (open = false)}
  >
    <span class="select-value">{current?.label ?? ""}</span>
    <ChevronDown size={16} aria-hidden="true" />
  </button>
  {#if open}
    <ul class="select-menu" id="{id}-list" role="listbox" aria-label={label} style={menuStyle}>
      {#each options as option, index (option.value)}
        <li role="presentation">
          <button
            type="button"
            id="{id}-{index}"
            role="option"
            tabindex="-1"
            aria-selected={option.value === value}
            class:active={index === active}
            onmousedown={(event) => event.preventDefault()}
            onpointerenter={() => (active = index)}
            onpointerup={() => choose(index)}
          >
            <span>{option.label}</span>
            {#if option.value === value}<Check size={14} aria-hidden="true" />{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .select {
    display: inline-flex;
    min-width: 0;
  }

  .select-trigger {
    flex: 1;
    justify-content: space-between;
    min-width: 0;
    text-align: left;
  }

  .select-value {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .select-menu {
    position: fixed;
    z-index: 300;
    max-height: 280px;
    margin: 0;
    padding: var(--space-2xs);
    overflow-y: auto;
    list-style: none;
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
    box-shadow: var(--shadow-card);
  }

  li {
    display: block;
  }

  .select-menu button {
    display: flex;
    width: 100%;
    min-height: 0;
    border-color: transparent;
    justify-content: space-between;
    text-align: left;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    padding: var(--space-xs) var(--space-sm);
    border-radius: calc(var(--radius-card) - 4px);
    font-size: var(--text-sm);
    color: var(--color-ink);
    white-space: nowrap;
  }

  .select-menu button.active {
    background: var(--color-accent-soft);
    color: var(--color-accent-soft-ink);
  }
</style>
