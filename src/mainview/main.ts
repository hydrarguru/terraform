import "@fontsource-variable/epilogue";
import "@fontsource-variable/epilogue/wght-italic.css";
import "./app.css";
import App from "./App.svelte";
import { mount } from "svelte";
import { IS_MAC } from "./shortcuts";

if (IS_MAC) document.documentElement.classList.add("mac");

const app = mount(App, {
  target: document.getElementById("app")!,
});

export default app;
