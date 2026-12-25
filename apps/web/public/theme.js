/**
 * Decides between light and dark before anything is shown, so that nothing flashes. That is why it is a
 * file of its own: scripts inside the page are refused.
 */
const prefersDark = matchMedia("(prefers-color-scheme: dark)");
const isNarrow = matchMedia("(width < 64rem)");

function applyTheme() {
  const theme = localStorage.getItem("unite:theme");
  const isDark = theme === "dark" || (theme !== "light" && prefersDark.matches);
  document.documentElement.classList.toggle("dark", isDark);
  // The bar of the browser or of the window around the app looks like the sidebar next to it, and where there is none like the page.
  const [light, dark] = isNarrow.matches ? ["#ffffff", "#0a0a0a"] : ["#fafafa", "#171717"];
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", isDark ? dark : light);
}

/**
 * How large text is on this iPhone or iPad. Only a font of the system knows. Up to twice the usual size, because beyond that,
 * hardly a word would fit next to another.
 */
function applyTextSize() {
  if (!CSS.supports("font", "-apple-system-body")) return;
  document.head.style.font = "-apple-system-body";
  const size = Number.parseFloat(getComputedStyle(document.head).fontSize);
  if (size) {
    document.documentElement.style.setProperty(
      "--system-text",
      `${Math.min(34, Math.max(14, size))}px`,
    );
  }
}

applyTextSize();
// Whoever changes it does so in the settings of the device, and comes back.
addEventListener("focus", applyTextSize);
document.addEventListener("visibilitychange", applyTextSize);

applyTheme();
prefersDark.addEventListener("change", applyTheme);
isNarrow.addEventListener("change", applyTheme);
// Another tab, and this one.
addEventListener("storage", applyTheme);
addEventListener("unite:theme", applyTheme);
