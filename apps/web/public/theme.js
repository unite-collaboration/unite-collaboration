/**
 * Decides between light and dark before anything is shown, so that nothing flashes. That is why it is a
 * file of its own: scripts inside the page are refused.
 */
const prefersDark = matchMedia("(prefers-color-scheme: dark)");
const isNarrow = matchMedia("(width < 48rem)");

function applyTheme() {
  const theme = localStorage.getItem("unite:theme");
  const isDark = theme === "dark" || (theme !== "light" && prefersDark.matches);
  document.documentElement.classList.toggle("dark", isDark);
  // The bar of the browser or of the window around the app looks like the sidebar next to it, and on a phone like the page.
  const [light, dark] = isNarrow.matches ? ["#ffffff", "#0a0a0a"] : ["#fafafa", "#171717"];
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", isDark ? dark : light);
}

applyTheme();
prefersDark.addEventListener("change", applyTheme);
isNarrow.addEventListener("change", applyTheme);
// Another tab, and this one.
addEventListener("storage", applyTheme);
addEventListener("unite:theme", applyTheme);
