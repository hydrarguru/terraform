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
      timer = setTimeout(() => void flush().catch(() => {}), delayMs);
    },
    flush,
  };
}
