export type Orientation = "vertical" | "horizontal";

const STEP_KEYS: Record<Orientation, { next: string; previous: string }> = {
  vertical: { next: "ArrowDown", previous: "ArrowUp" },
  horizontal: { next: "ArrowRight", previous: "ArrowLeft" },
};
const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
const OWNS_KEYS = '[role="dialog"], [role="menu"], [role="listbox"]';
const ACTIVATION_KEYS = [" ", "Enter"];
const TYPEAHEAD_RESET_MS = 700;

export function stepIndex(
  count: number,
  current: number,
  key: string,
  orientation: Orientation,
  wrap: boolean,
): number | null {
  if (count === 0) return null;
  const last = count - 1;
  if (key === "Home") return 0;
  if (key === "End") return last;
  const { next, previous } = STEP_KEYS[orientation];
  if (key !== next && key !== previous) return null;
  const step = key === next ? 1 : -1;
  if (current < 0) return step > 0 ? 0 : last;
  const moved = current + step;
  if (wrap) return (moved + count) % count;
  return Math.max(0, Math.min(last, moved));
}

export function tabTarget(count: number, current: number, shift: boolean): number | null {
  if (count === 0) return -1;
  if (current < 0) return shift ? count - 1 : 0;
  if (!shift && current === count - 1) return 0;
  if (shift && current === 0) return count - 1;
  return null;
}

export function findPrefixMatch(labels: string[], query: string, from: number): number {
  const needle = query.toLowerCase();
  for (let offset = 1; offset <= labels.length; offset++) {
    const index = (from + offset) % labels.length;
    if (labels[index]!.toLowerCase().startsWith(needle)) return index;
  }
  return -1;
}

export function ignoresGlobalShortcuts(
  target: {
    tagName: string;
    isContentEditable?: boolean;
    closest(selector: string): unknown;
  } | null,
  key: string,
): boolean {
  if (!target) return false;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName) || target.isContentEditable) return true;
  if (target.closest(OWNS_KEYS)) return true;
  return target.tagName === "BUTTON" && ACTIVATION_KEYS.includes(key);
}

export function createTypeahead(): (key: string) => string | null {
  let buffer = "";
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (key) => {
    if (key.length !== 1 || key === " ") return null;
    clearTimeout(timer);
    buffer += key;
    timer = setTimeout(() => (buffer = ""), TYPEAHEAD_RESET_MS);
    return [...buffer].every((character) => character === buffer[0]) ? key : buffer;
  };
}

function visibleFocusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) => element.getClientRects().length > 0,
  );
}

export function modal(node: HTMLElement) {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (!node.hasAttribute("tabindex")) node.tabIndex = -1;
  const preferred = node.querySelector<HTMLElement>("[data-autofocus]");
  const start =
    preferred && (preferred.matches(FOCUSABLE) ? preferred : visibleFocusables(preferred)[0]);
  (start ?? visibleFocusables(node)[0] ?? node).focus();

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== "Tab") return;
    const items = visibleFocusables(node);
    const target = tabTarget(
      items.length,
      items.indexOf(document.activeElement as HTMLElement),
      event.shiftKey,
    );
    if (target === null) return;
    event.preventDefault();
    (items[target] ?? node).focus();
  }

  node.addEventListener("keydown", onKeydown);
  return {
    destroy() {
      node.removeEventListener("keydown", onKeydown);
      if (opener?.isConnected) opener.focus();
    },
  };
}

export function arrowNav(
  node: HTMLElement,
  options: { selector: string; orientation: Orientation; wrap?: boolean },
) {
  function onKeydown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const items = [...node.querySelectorAll<HTMLElement>(options.selector)].filter(
      (element) => !(element as HTMLButtonElement).disabled,
    );
    const current = items.indexOf(document.activeElement as HTMLElement);
    if (current < 0) return;
    const next = stepIndex(
      items.length,
      current,
      event.key,
      options.orientation,
      options.wrap ?? false,
    );
    if (next === null) return;
    event.preventDefault();
    items[next]?.focus();
  }

  node.addEventListener("keydown", onKeydown);
  return {
    destroy() {
      node.removeEventListener("keydown", onKeydown);
    },
  };
}
