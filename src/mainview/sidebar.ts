type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

const OPEN_KEY = "terra.sidebar.open";

export const isSidebarOpen = (storage: KeyValueStorage): boolean =>
  storage.getItem(OPEN_KEY) !== "false";

export const setSidebarOpen = (storage: KeyValueStorage, open: boolean): void =>
  storage.setItem(OPEN_KEY, String(open));
