export function createCloseGuard(saveOpenWork: () => Promise<boolean>, close: () => void) {
  let state: "open" | "saving" | "approved" = "open";
  let saveFailed = false;

  async function requestClose(finish: () => void | Promise<void> = close) {
    if (state !== "open") return;
    state = "saving";
    // A view that cannot answer has crashed or hung, so it has nothing left to save.
    const saved = await saveOpenWork().catch(() => true);
    // After one failure the user has seen the error, so asking again means close anyway.
    const closing = saved || saveFailed;
    saveFailed = !saved;
    state = closing ? "approved" : "open";
    if (!closing) return;
    try {
      await finish();
    } catch (error) {
      // The app is still running, so the next close must save again.
      state = "open";
      console.warn("Could not finish closing:", error);
    }
  }

  return {
    requestClose,
    onWillClose(event: { response?: { allow: boolean } }) {
      if (state === "approved") return;
      event.response = { allow: false };
      void requestClose();
    },
  };
}
