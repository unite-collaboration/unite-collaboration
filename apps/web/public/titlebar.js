/**
 * Whether the page goes up to the top of its window, for `index.css`. The app for macOS has said so already. A file of its
 * own like `theme.js`: scripts inside the page are refused.
 */
const overlay = matchMedia("(display-mode: window-controls-overlay)");

function applyTitlebar() {
  const root = document.documentElement;
  if (root.dataset.titlebar === "app") return;
  if (overlay.matches) root.dataset.titlebar = "browser";
  else delete root.dataset.titlebar;
}

applyTitlebar();
overlay.addEventListener("change", applyTitlebar);
