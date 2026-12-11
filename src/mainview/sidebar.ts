type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

const openKey = "terra.sidebar.open";

export const isSidebarOpen = (storage: KeyValueStorage): boolean =>
  storage.getItem(openKey) !== "false";

export const setSidebarOpen = (storage: KeyValueStorage, open: boolean): void =>
  storage.setItem(openKey, String(open));
