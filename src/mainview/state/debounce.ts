export function createDebouncedSaver(save: () => Promise<void>, delayMs: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> = Promise.resolve();

  const flush = async () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
      running = running.then(save, save);
    }
    await running;
  };

  return {
    schedule() {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => void flush().catch(() => {}), delayMs);
    },
    flush,
  };
}
