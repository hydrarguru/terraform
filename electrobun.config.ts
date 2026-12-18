import type { ElectrobunConfig } from "electrobun";

const iconset = "assets/icon.iconset";
const iconPng = `${iconset}/icon_512x512@2x.png`;

export default {
  app: {
    name: "Terraform",
    identifier: "dev.terra.editor",
    version: "1.21.0",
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
      icons: iconset,
    },
    linux: {
      bundleCEF: false,
      icon: iconPng,
    },
    win: {
      bundleCEF: false,
      // Windows .ico entries are capped at 256 px.
      icon: `${iconset}/icon_256x256.png`,
    },
  },
} satisfies ElectrobunConfig;
