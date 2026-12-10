import type { ResolveResult } from "../core/index";

export function parseTags(text: string): string[] {
  const tags = text
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  return [...new Set(tags)];
}

export function createAutosave<T>(save: (value: T) => Promise<void>, delayMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { value: T } | undefined;
  let running: Promise<void> = Promise.resolve();

  const flush = async () => {
    clearTimeout(timer);
    if (pending) {
      const { value } = pending;
      pending = undefined;
      running = running.catch(() => {}).then(() => save(value));
    }
    await running;
  };

  return {
    schedule(value: T) {
      pending = { value };
      clearTimeout(timer);
      timer = setTimeout(flush, delayMs);
    },
    flush,
  };
}

export type LinkAction =
  | { kind: "open"; name: string }
  | { kind: "create"; name: string }
  | { kind: "choose"; names: string[] };

export function linkAction(resolve: (target: string) => ResolveResult, target: string): LinkAction {
  const result = resolve(target);
  if (result.status === "found") return { kind: "open", name: result.name };
  if (result.status === "ambiguous") return { kind: "choose", names: result.names };
  return { kind: "create", name: target };
}

const ERROR_MESSAGES: Record<string, string> = {
  exists: "An entry with that name already exists.",
  invalid: "That name can't be used (no slashes, colons or leading dot).",
  missing: "That entry no longer exists.",
};

export const describeError = (code: string): string => ERROR_MESSAGES[code] ?? code;
