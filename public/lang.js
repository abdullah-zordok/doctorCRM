// Runs before the first paint, so an English reader never sees the page flip.
try {
  if (localStorage.getItem("rifq-lang") === "en") {
    document.documentElement.lang = "en";
    document.documentElement.dir = "ltr";
  }
} catch {
  // Storage is blocked: the page opens in Arabic.
}
