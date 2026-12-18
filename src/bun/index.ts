import { ApplicationMenu, BrowserView, BrowserWindow, Updater, Utils } from "electrobun/main";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Api } from "../shared/api";
import type { TerraRPC } from "../shared/rpc";
import { createCloseGuard } from "./closeGuard";
import { createPatchMaterials } from "./patchMaterials";
import { openWorld } from "./files";
import { createService } from "./service";
import { createUpdates } from "./updates";

const DEV_SERVER_URL = "http://localhost:5173";
const CONFIG_PATH = join(Utils.paths.userData, "config.json");

async function getMainViewUrl(): Promise<string> {
  if ((await Updater.localInfo.channel()) === "dev") {
    try {
      await fetch(DEV_SERVER_URL, { method: "HEAD" });
      return DEV_SERVER_URL;
    } catch {
      console.log("Vite dev server not running. Run 'hutch run dev:hmr' for HMR support.");
    }
  }
  return "views://mainview/index.html";
}

async function loadLastWorld(): Promise<string | null> {
  try {
    return JSON.parse(await readFile(CONFIG_PATH, "utf8")).lastWorld ?? null;
  } catch {
    return null;
  }
}

async function rememberWorld(path: string): Promise<void> {
  await mkdir(Utils.paths.userData, { recursive: true });
  await writeFile(CONFIG_PATH, JSON.stringify({ lastWorld: path }));
}

let worldPath: string | null = null;
let materials: ReturnType<typeof createPatchMaterials> | null = null;
let service: ReturnType<typeof createService> | null = null;

async function useWorld(path: string): Promise<void> {
  service = createService(await openWorld(path));
  materials = createPatchMaterials(join(path, "maps", "materials"));
  worldPath = path;
}

const lastWorld = await loadLastWorld();
if (lastWorld) await useWorld(lastWorld).catch(() => {});

const requireService = () => {
  if (!service) throw new Error("No world open");
  return service;
};

const requireMaterials = () => {
  if (!materials) throw new Error("No world open");
  return materials;
};

const handlers: Api = {
  currentWorld: async () => worldPath,
  async pickWorld() {
    const [chosen] = await Utils.openFileDialog({
      canChooseFiles: false,
      canChooseDirectory: true,
      allowsMultipleSelection: false,
    });
    if (!chosen) return null;
    await useWorld(chosen);
    await rememberWorld(chosen);
    return chosen;
  },
  list: (p) => requireService().list(p),
  read: (p) => requireService().read(p),
  save: (p) => requireService().save(p),
  create: (p) => requireService().create(p),
  rename: (p) => requireService().rename(p),
  remove: (p) => requireService().remove(p),
  backlinks: (p) => requireService().backlinks(p),
  unresolved: (p) => requireService().unresolved(p),
  readMapSvg: (p) => requireService().readMapSvg(p),
  writeMapSvg: (p) => requireService().writeMapSvg(p),
  searchPatchMaterials: ({ query, cursor }) => requireMaterials().search(query, cursor),
  listPatchMaterials: () => requireMaterials().list(),
  readPatchMaterial: ({ id }) => requireMaterials().readSaved(id),
  deletePatchMaterial: ({ id }) => requireMaterials().remove(id),
  async downloadPatchMaterial({ id }) {
    const { title, credit } = await requireMaterials().download(id);
    return { id, title, credit };
  },
  tags: (p) => requireService().tags(p),
  search: (p) => requireService().search(p),
  addImage: (p) => requireService().addImage(p),
  readImage: (p) => requireService().readImage(p),
  setZoom: async ({ level }) => mainWindow.webview.setPageZoom(level),
  minimizeWindow: async () => mainWindow.minimize(),
  toggleMaximizeWindow: async () =>
    mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize(),
  closeWindow: async () => void closeGuard.requestClose(),
  appVersion: () => updates.appVersion(),
  checkForUpdate: () => updates.check(),
  downloadUpdate: () => updates.download(),
  applyUpdate: () =>
    closeGuard.requestClose(async () => {
      await Updater.applyUpdate();
      const { error } = Updater.updateInfo();
      if (error) throw new Error(error);
    }),
};

const rpc = BrowserView.defineRPC<TerraRPC>({
  maxRequestTime: 30000,
  handlers: { requests: handlers, messages: {} },
});

const updates = createUpdates(Updater, (version) => rpc.send.updateReady({ version }));

const closeGuard = createCloseGuard(
  () => rpc.request.saveBeforeClose({}),
  () => mainWindow.close(),
);

if (process.platform === "darwin")
  ApplicationMenu.setApplicationMenu([
    {
      submenu: [
        { role: "about" },
        { type: "divider" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "showAll" },
        { type: "divider" },
        { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "divider" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "pasteAndMatchStyle" },
        { role: "delete" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [{ role: "toggleFullScreen" }],
    },
    {
      label: "Window",
      submenu: [
        { role: "minimize" },
        { role: "zoom" },
        { type: "divider" },
        { role: "bringAllToFront" },
      ],
    },
  ]);

const mainWindow = new BrowserWindow({
  title: "Terraform",
  titleBarStyle:
    process.platform === "darwin" || process.platform === "win32" ? "hiddenInset" : "default",
  url: await getMainViewUrl(),
  rpc,
  frame: { width: 1200, height: 800, x: 120, y: 80 },
});

void updates.checkInBackground();

mainWindow.on("will-close", (event) =>
  closeGuard.onWillClose(event as { response?: { allow: boolean } }),
);
