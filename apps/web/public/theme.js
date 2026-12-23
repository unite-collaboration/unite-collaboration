/**
 * Decides between light and dark before anything is shown, so that nothing flashes. That is why it is a
 * file of its own: scripts inside the page are refused.
 */
const prefersDark = matchMedia("(prefers-color-scheme: dark)");

function applyTheme() {
  const theme = localStorage.getItem("unite:theme");
  const isDark = theme === "dark" || (theme !== "light" && prefersDark.matches);
  document.documentElement.classList.toggle("dark", isDark);
  // The bar of the browser or of the window around the app looks like the sidebar next to it.
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", isDark ? "#171717" : "#fafafa");
}

applyTheme();
prefersDark.addEventListener("change", applyTheme);
// Another tab, and this one.
addEventListener("storage", applyTheme);
addEventListener("unite:theme", applyTheme);
