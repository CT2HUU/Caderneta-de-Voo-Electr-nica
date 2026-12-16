// Aplica o tema antes de desenhar (evita o "flash" claro/escuro). Ficheiro à parte para a CSP não precisar de scripts inline.
(function () {
  var t = localStorage.getItem('theme') || 'system';
  var dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
