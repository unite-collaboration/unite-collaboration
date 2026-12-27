import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import { moveWindowByTop } from "./lib/app";
import { followKeyboard } from "./lib/keyboard";
import { startRouting } from "./lib/route";
import "./index.css";

// Asks the browser not to evict unsynced work when the disk gets full.
void navigator.storage?.persist?.();

startRouting();
moveWindowByTop();
followKeyboard();

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
