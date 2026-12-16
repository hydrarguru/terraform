import "@fontsource-variable/epilogue";
import "@fontsource-variable/epilogue/wght-italic.css";
import "@fontsource-variable/inter";
import "@fontsource-variable/inter/wght-italic.css";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/jetbrains-mono/wght-italic.css";
import "@fontsource-variable/literata";
import "@fontsource-variable/literata/wght-italic.css";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import "./app.css";
import App from "./App.svelte";
import { mount } from "svelte";
import { IS_MAC, IS_WINDOWS } from "./state/shortcuts";

if (IS_MAC) document.documentElement.classList.add("mac");
if (IS_WINDOWS) document.documentElement.classList.add("win");

const app = mount(App, {
  target: document.getElementById("app")!,
});

export default app;
