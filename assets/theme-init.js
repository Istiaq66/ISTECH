/* Apply the saved theme before first paint to avoid a light/dark flash.
   Loaded synchronously in <head>; keep it tiny. */
try {
  var t = localStorage.getItem("istech-theme");
  if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t);
} catch (e) {}
