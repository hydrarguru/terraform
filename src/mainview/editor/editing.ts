import type { ResolveResult } from "../../core/entries/index";

const MAX_SUGGESTIONS = 8;

const sameTag = (a: string) => (b: string) => a.toLowerCase() === b.toLowerCase();

export function addTag(tags: string[], text: string, known: string[]): string[] {
  const next = [...tags];
  for (const raw of text.split(",")) {
    const typed = raw.trim();
    if (!typed || next.some(sameTag(typed))) continue;
    next.push(known.find(sameTag(typed)) ?? typed);
  }
  return next;
}

export function suggestTags(known: string[], text: string, current: string[]): string[] {
  const needle = text.trim().toLowerCase();
  if (!needle) return [];
  return known
    .filter((tag) => tag.toLowerCase().includes(needle) && !current.some(sameTag(tag)))
    .slice(0, MAX_SUGGESTIONS);
}

export function createAutosave<T>(
  save: (value: T) => Promise<void>,
  delayMs: number,
  onError: (error: unknown) => void = () => {},
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { value: T; version: number } | undefined;
  let version = 0;
  let running: Promise<void> = Promise.resolve();

  const flush = async () => {
    clearTimeout(timer);
    if (pending) {
      const failed = pending;
      pending = undefined;
      running = running
        .catch(() => {})
        .then(async () => {
          try {
            await save(failed.value);
          } catch (error) {
            if (failed.version === version && !pending) pending = failed;
            throw error;
          }
        });
    }
    await running;
  };

  return {
    schedule(value: T) {
      pending = { value, version: ++version };
      clearTimeout(timer);
      timer = setTimeout(() => flush().catch(onError), delayMs);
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

export async function runAfterFlush(
  flush: (() => Promise<void>) | undefined,
  action: () => void | Promise<void>,
): Promise<boolean> {
  try {
    await flush?.();
  } catch {
    return false;
  }
  await action();
  return true;
}
