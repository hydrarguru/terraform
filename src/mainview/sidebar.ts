type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;
type Panel = "sidebar" | "rail";

const openKey = (panel: Panel) => `terra.${panel}.open`;

export const isSidebarOpen = (storage: KeyValueStorage, panel: Panel = "sidebar"): boolean =>
  storage.getItem(openKey(panel)) !== "false";

export const setSidebarOpen = (
  storage: KeyValueStorage,
  open: boolean,
  panel: Panel = "sidebar",
): void => storage.setItem(openKey(panel), String(open));
