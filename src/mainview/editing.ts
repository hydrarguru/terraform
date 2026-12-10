import type { ResolveResult } from "../core/index";

export function parseTags(text: string): string[] {
  const tags = text
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  return [...new Set(tags)];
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
