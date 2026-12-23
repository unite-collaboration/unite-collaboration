/**
 * Decides the language before the app is there, because names of pages and fields are read only once.
 * Without a choice, it is the first language of the browser that unite speaks.
 */
{
  const known = ["en", "de"];
  const wanted = [localStorage.getItem("unite:language"), ...navigator.languages];
  const codes = wanted.map((language) => language?.slice(0, 2).toLowerCase());
  document.documentElement.lang = codes.find((code) => known.includes(code)) ?? "en";
}
