import type { ElectrobunConfig } from "electrobun";

export default {
  app: {
    name: "Terraform",
    identifier: "dev.terra.editor",
    version: "1.16.0",
  },
  release: {
    baseUrl: "https://github.com/hydrarguru/terraform/releases/latest/download",
  },
  build: {
    mainProcess: "bun",
    bun: {
      entrypoint: "src/bun/index.ts",
    },
    // Vite builds to dist/, we copy from there
    copy: {
      "dist/index.html": "views/mainview/index.html",
      "dist/assets": "views/mainview/assets",
    },
    // Ignore Vite output in watch mode — HMR handles view rebuilds separately
    watchIgnore: ["dist/**"],
    mac: {
      bundleCEF: false,
    },
    linux: {
      bundleCEF: false,
    },
    win: {
      bundleCEF: false,
    },
  },
} satisfies ElectrobunConfig;
