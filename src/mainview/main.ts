import "@fontsource-variable/epilogue";
import "@fontsource-variable/epilogue/wght-italic.css";
import "./app.css";
import App from "./App.svelte";
import { mount } from "svelte";

if (navigator.userAgent.includes("Macintosh")) document.documentElement.classList.add("mac");

const app = mount(App, {
  target: document.getElementById("app")!,
});

export default app;
