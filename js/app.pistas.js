// js/app.pistas.js
// Pistas ampliadas (data/pistas/<letra>.json, generadas con scripts/pistas.js): para
// cada pregunta o caso, el apartado de los apuntes que lo explica, una pista que no
// desvela la respuesta y una explicación. Es opcional: si falta el fichero de un
// tema, sus preguntas se quedan con la norma como única pista.
(() => {
  window.App = window.App || {};
  const byLetter = {};

  const fetchJson = async (file) => {
    const r = await fetch(new URL(`data/pistas/${file}`, document.baseURI).toString());
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    return r.json();
  };

  // Se llama al arrancar sin esperar el resultado: las pistas solo hacen falta al pedirlas.
  const load = async () => {
    try {
      const letters = await fetchJson("index.json");
      await Promise.all(letters.map(async (l) => {
        try { byLetter[l] = await fetchJson(`${l}.json`); } catch (e) { console.warn("Pistas:", e); }
      }));
    } catch (e) { console.warn("Pistas:", e); }
  };

  // → { file, id, title, pista, exp } o null. pista/exp pueden venir vacías.
  const get = (q) => {
    if (!q || !q.code) return null;
    const data = byLetter[q.code[1]];
    const kind = Array.isArray(q.scenario) ? "caso" : "test";
    const it = data && data.items[App.scoring.itemKey(kind, q.code)];
    const sec = it && data.secciones[it.s];
    if (!sec) return null;
    return { file: sec.f, id: sec.id, title: sec.t, pista: it.p || "", exp: it.e || "" };
  };

  App.pistas = { load, get };
})();
