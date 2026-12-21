<script lang="ts" module>
  import type { LucideIcon } from "@lucide/svelte";
  type MenuEntry = {
    label: string;
    icon: LucideIcon;
    hint?: string;
    disabled?: boolean;
    danger?: boolean;
    color?: string;
  };
  type Action = MenuEntry & { run: () => void; children?: never };
  export type MenuItem = Action | (MenuEntry & { children: Omit<Action, "icon">[] });
  export type MenuGroup = MenuItem[];
</script>

<script lang="ts">
  import { ChevronRight } from "@lucide/svelte";
  import { tick } from "svelte";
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

  let trigger = $state.raw<{ item: MenuItem; button: HTMLButtonElement } | null>(null);
  let submenu = $state<HTMLUListElement>();

  function positionSubmenu(node: HTMLUListElement) {
    const anchor = trigger!.button.getBoundingClientRect();
    const left = anchor.right + node.offsetWidth <= window.innerWidth - 4
      ? anchor.right
      : anchor.left - node.offsetWidth;
    node.style.left = `${Math.max(4, left)}px`;
    node.style.top = `${Math.max(4, Math.min(anchor.top, window.innerHeight - node.offsetHeight - 4))}px`;
  }

  async function choose(item: MenuItem, button: HTMLButtonElement) {
    if (item.children) {
      trigger = { item, button };
      await tick();
      submenu?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
      return;
    }
    onClose();
    item.run();
  }

  function onKeydown(event: KeyboardEvent) {
    if (trigger && (event.key === "ArrowLeft" || event.key === "Escape")) {
      event.preventDefault();
      event.stopPropagation();
      trigger.button.focus();
      trigger = null;
      return;
    }
    if (event.key === "ArrowRight" && document.activeElement instanceof HTMLButtonElement &&
        menu.contains(document.activeElement) && document.activeElement.hasAttribute("aria-haspopup")) {
      event.preventDefault();
      document.activeElement.click();
      return;
    }
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key === "Tab") {
      onClose();
      return;
    }
    const buttons = [...(submenu ?? menu).querySelectorAll<HTMLButtonElement>(":scope > li > button:not(:disabled)")];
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

<ul class="context-menu" role="menu" bind:this={menu} onscroll={() => (trigger = null)} style:left="{x}px" style:top="{y}px" style:cursor>
  {#each groups as group, groupIndex (groupIndex)}
    {#if groupIndex > 0}<li class="separator" role="separator"></li>{/if}
    {#each group as item, index (index)}
      {@const expanded = item.children && trigger?.item === item}
      <li role="none">
        <button
          role="menuitem"
          class:destructive={item.danger}
          disabled={item.disabled}
          aria-haspopup={item.children ? "menu" : undefined}
          aria-expanded={expanded}
          onpointerenter={(event) => (trigger = item.children && !item.disabled ? { item, button: event.currentTarget } : null)}
          onclick={(event) => choose(item, event.currentTarget)}
        >
          <span class="label">
            <item.icon class="button-icon" size={16} aria-hidden="true" />
            {#if item.color}<i class="dot" style:background={item.color}></i>{/if}{item.label}
          </span>
          {#if item.children}
            <ChevronRight size={16} aria-hidden="true" />
          {:else if item.hint}
            <kbd>{item.hint}</kbd>
          {/if}
        </button>
        {#if expanded && item.children}
          <ul class="context-menu" role="menu" aria-label={item.label} bind:this={submenu} use:positionSubmenu>
            {#each item.children as child}
              <li role="none">
                <button role="menuitem" disabled={child.disabled} onclick={() => { onClose(); child.run(); }}>
                  <span class="label">
                    {#if child.color}<i class="dot" style:background={child.color}></i>{/if}
                    {child.label}
                  </span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </li>
    {/each}
  {/each}
</ul>

<style>
  .context-menu {
    position: fixed;
    z-index: 300;
    box-sizing: border-box;
    min-width: min(200px, calc(100vw - 8px));
    max-width: min(360px, calc(100vw - 8px));
    max-height: calc(100vh - 8px);
    overflow-y: auto;
    overscroll-behavior: contain;
    overflow-wrap: anywhere;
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

  button[aria-expanded="true"],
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
