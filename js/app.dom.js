// js/app.dom.js
(() => {
  window.App = window.App || {};

  const byId = (id) => document.getElementById(id);

  const setHidden = (el, hidden) => {
    if (!el) return;
    el.classList.toggle("hidden", hidden);
  };

  const show = (screenId) => {
    const screens = ["screen-setup", "screen-question", "screen-feedback", "screen-summary", "screen-apuntes"];
    screens.forEach((s) => {
      const el = byId(s);
      if (el) el.classList.add("hidden");
    });
    // Si se estaba leyendo un apartado de los apuntes abierto desde una pista, sus piezas fijas se van con él.
    ["apuntesToc", "apuntesReturnBtn"].forEach((s) => setHidden(byId(s), true));
    const target = byId(screenId);
    if (target) {
      target.classList.remove("hidden");
      target.classList.add("fade-in");
      // Forzar reinicio de animación si ya estaba
      target.style.animation = 'none';
      target.offsetHeight; /* trigger reflow */
      target.style.animation = null;
    }
  };

  App.dom = { byId, setHidden, show };
})();
