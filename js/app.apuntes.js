// js/app.apuntes.js
// Pantalla "Apuntes": lista de temas (docs/apuntes/index.json) y lector de cada
// fichero Markdown, convertido con App.markdown. Los ficheros se piden una vez y
// se guardan en memoria; el service worker los precachea para uso sin conexión.
(() => {
  window.App = window.App || {};
  const { byId, setHidden } = App.dom;

  const DIR = "docs/apuntes/";
  const cache = {};
  let index = null;

  const getText = (file) => {
    if (!cache[file]) {
      cache[file] = fetch(DIR + file).then((r) => {
        if (!r.ok) throw new Error(`${file}: ${r.status}`);
        return r.text();
      }).catch((e) => { delete cache[file]; throw e; });
    }
    return cache[file];
  };

  // Índice lateral: abierto por defecto solo si cabe al lado del texto sin taparlo.
  const TOC_WIDE = 1480;
  const isWide = () => window.innerWidth >= TOC_WIDE;
  const setTocOpen = (open) => {
    byId("apuntesToc").classList.toggle("open", open);
    byId("apuntesTocToggle").setAttribute("aria-expanded", String(open));
  };

  // Marca en el índice la sección que se está leyendo.
  let spyQueued = false;
  const updateSpy = () => {
    spyQueued = false;
    if (byId("apuntesToc").classList.contains("hidden")) return;
    const links = Array.from(byId("apuntesTocLinks").children);
    let current = 0;
    links.forEach((a, i) => {
      const h = document.getElementById(a.getAttribute("href").slice(1));
      if (h && h.getBoundingClientRect().top <= 140) current = i;
    });
    links.forEach((a, i) => a.classList.toggle("active", i === current));
    // Mantiene visible la entrada activa moviendo solo el panel (no la página).
    const panel = byId("apuntesTocPanel");
    const a = links[current];
    if (a && (a.offsetTop < panel.scrollTop || a.offsetTop + a.offsetHeight > panel.scrollTop + panel.clientHeight)) {
      panel.scrollTop = a.offsetTop - panel.clientHeight / 2;
    }
  };
  const queueSpy = () => {
    if (spyQueued) return;
    spyQueued = true;
    requestAnimationFrame(updateSpy);
  };

  const showList = () => {
    byId("apuntesTitle").textContent = "Apuntes";
    setHidden(byId("apuntesDoc"), true);
    setHidden(byId("apuntesToc"), true);
    setHidden(byId("apuntesList"), false);
    window.scrollTo(0, 0);
  };

  const renderList = () => {
    const list = byId("apuntesList");
    list.innerHTML = "";
    index.forEach((entry) => {
      const b = document.createElement("button");
      b.className = "apuntes-item";
      const tag = document.createElement("span");
      tag.className = "apuntes-tag";
      tag.textContent = entry.tag;
      const title = document.createElement("span");
      title.textContent = entry.title;
      b.append(tag, title);
      b.onclick = () => openDoc(entry.file);
      list.appendChild(b);
    });
  };

  const open = async () => {
    setHidden(byId("screen-home"), true);
    setHidden(byId("screen-apuntes"), false);
    setHidden(byId("homeLink"), false);
    showList();
    if (index) return;
    const list = byId("apuntesList");
    list.innerHTML = '<p class="muted">Cargando…</p>';
    try {
      index = JSON.parse(await getText("index.json"));
      renderList();
    } catch (e) {
      console.error(e);
      list.innerHTML = '<p class="muted">No se han podido cargar los apuntes.</p>';
    }
  };

  const openDoc = async (file) => {
    const entry = (index || []).find((x) => x.file === file);
    if (!entry) return;
    const body = byId("apuntesBody");
    byId("apuntesTitle").textContent = `Apuntes · ${entry.tag}`;
    setHidden(byId("apuntesList"), true);
    setHidden(byId("apuntesDoc"), false);
    setHidden(byId("apuntesToc"), true);
    body.innerHTML = '<p class="muted">Cargando…</p>';
    window.scrollTo(0, 0);
    let text;
    try { text = await getText(file); }
    catch (e) {
      console.error(e);
      body.innerHTML = '<p class="muted">No se ha podido cargar este tema.</p>';
      return;
    }
    const { html, toc } = App.markdown.render(text);
    body.innerHTML = html;

    const links = byId("apuntesTocLinks");
    links.innerHTML = "";
    toc.forEach((t) => {
      const a = document.createElement("a");
      a.href = `#${t.id}`;
      a.textContent = t.text;
      links.appendChild(a);
    });
    setHidden(byId("apuntesToc"), toc.length < 2);
    setTocOpen(isWide());
    updateSpy();
  };

  // Enlaces internos: anclas del índice y saltos entre ficheros de apuntes.
  const onLinkClick = (e) => {
    const a = e.target.closest("a");
    if (!a) return;
    const href = a.getAttribute("href") || "";
    if (href.startsWith("#")) {
      e.preventDefault();
      const target = document.getElementById(href.slice(1));
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      if (!isWide()) setTocOpen(false);
    } else if (/^[\w.-]+\.md$/.test(href)) {
      e.preventDefault();
      openDoc(href);
    }
  };

  // Atrás: del tema a la lista; de la lista al inicio.
  const back = () => {
    if (!byId("apuntesDoc").classList.contains("hidden")) showList();
    else App.actions.initDashboard();
  };

  const bind = () => {
    byId("btnDashApuntes")?.addEventListener("click", () => open());
    byId("apuntesBackBtn")?.addEventListener("click", () => back());
    byId("apuntesTopBtn")?.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    byId("apuntesDoc")?.addEventListener("click", onLinkClick);
    byId("apuntesTocLinks")?.addEventListener("click", onLinkClick);
    byId("apuntesTocToggle")?.addEventListener("click", () => setTocOpen(!byId("apuntesToc").classList.contains("open")));
    window.addEventListener("scroll", queueSpy, { passive: true });
  };

  App.apuntes = { open, openDoc, back, bind };
})();
