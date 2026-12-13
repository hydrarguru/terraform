export function createUndoStack(limit = 20) {
  const snapshots: Uint8Array[] = [];
  return {
    push(heights: Uint8Array) {
      snapshots.push(heights);
      if (snapshots.length > limit) snapshots.shift();
    },
    pop: () => snapshots.pop(),
    clear() {
      snapshots.length = 0;
    },
    get size() {
      return snapshots.length;
    },
  };
}

export function createDebouncedSaver(save: () => Promise<void>, delayMs: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = async () => {
    if (timer === null) return;
    clearTimeout(timer);
    timer = null;
    await save();
  };
  return {
    schedule() {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => void flush(), delayMs);
    },
    flush,
  };
}
