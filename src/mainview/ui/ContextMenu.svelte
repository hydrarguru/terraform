<script lang="ts" module>
  import type { LucideIcon } from "@lucide/svelte";
  export type MenuItem = {
    label: string;
    icon: LucideIcon;
    hint?: string;
    disabled?: boolean;
    danger?: boolean;
    color?: string;
    run: () => void;
  };
  export type MenuGroup = MenuItem[];
</script>

<script lang="ts">
  import { stepIndex } from "./keyboard";

  let {
    x,
    y,
    groups,
    cursor,
    onClose,
  }: { x: number; y: number; groups: MenuGroup[]; cursor?: string; onClose: () => void } = $props();

  let menu: HTMLUListElement;

  $effect(() => {
    const rect = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - rect.width - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - rect.height - 4))}px`;
  });

  function choose(item: MenuItem) {
    onClose();
    item.run();
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key === "Tab") {
      onClose();
      return;
    }
    const buttons = [...menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const next = stepIndex(
      buttons.length,
      buttons.indexOf(document.activeElement as HTMLButtonElement),
      event.key,
      "vertical",
      true,
    );
    if (next === null) return;
    event.preventDefault();
    buttons[next]?.focus();
  }
</script>

<svelte:window
  onpointerdown={(event) => !menu.contains(event.target as Node) && onClose()}
  onblur={onClose}
  onresize={onClose}
  onkeydowncapture={onKeydown}
/>

<ul class="context-menu" role="menu" bind:this={menu} style:left="{x}px" style:top="{y}px" style:cursor>
  {#each groups as group, groupIndex (groupIndex)}
    {#if groupIndex > 0}<li class="separator" role="separator"></li>{/if}
    {#each group as item, index (index)}
      <li role="none">
        <button
          role="menuitem"
          class:destructive={item.danger}
          disabled={item.disabled}
          onclick={() => choose(item)}
        >
          <span class="label">
            <item.icon class="button-icon" size={16} aria-hidden="true" />
            {#if item.color}<i class="dot" style:background={item.color}></i>{/if}{item.label}
          </span>
          {#if item.hint}<kbd>{item.hint}</kbd>{/if}
        </button>
      </li>
    {/each}
  {/each}
</ul>

<style>
  .context-menu {
    position: fixed;
    z-index: 300;
    min-width: 200px;
    margin: 0;
    padding: var(--space-2xs);
    list-style: none;
    border: var(--rule-hair) solid var(--color-rule);
    border-radius: var(--radius-card);
    background: var(--color-paper);
    box-shadow: var(--shadow-card);
  }

  .separator {
    height: 0;
    margin: var(--space-2xs) 0;
    border-top: var(--rule-hair) solid var(--color-rule);
  }

  button {
    cursor: inherit;
    width: 100%;
    justify-content: space-between;
    min-height: 32px;
    padding: 0 var(--space-sm);
    border-color: transparent;
    border-radius: calc(var(--radius-card) - 4px);
  }

  button:focus-visible {
    background: var(--color-accent-soft);
    color: var(--color-accent-soft-ink);
  }

  .label {
    display: inline-flex;
    align-items: center;
    gap: var(--space-xs);
  }

  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }

  .destructive {
    color: var(--color-error);
  }

  kbd {
    font: inherit;
    font-size: var(--text-xs);
    color: var(--color-muted);
  }
</style>
