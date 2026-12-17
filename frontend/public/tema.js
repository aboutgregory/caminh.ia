// aplica o tema antes do React montar, para não piscar (mesma regra do hook useTheme)
(function () {
  try {
    var q = new URLSearchParams(location.search).get("tema");
    var t = q === "escuro" ? "dark" : q === "claro" ? "light" : localStorage.getItem("caminhia-tema");
    if (t !== "light" && t !== "dark") {
      t = window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    }
    document.documentElement.dataset.theme = t;
    document.documentElement.classList.toggle("dark", t === "dark");
  } catch {
    document.documentElement.dataset.theme = "dark";
  }
})();
