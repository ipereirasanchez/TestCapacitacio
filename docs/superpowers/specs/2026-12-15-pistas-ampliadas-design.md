# Pistas ampliadas con enlace a los apuntes

Fecha: 2026-12-15. Rama: `feat/pistas-apuntes`.

## Qué y por qué

La pista de cada pregunta era solo la cita legal (`norma`). Ahora que existen los apuntes, la pista orienta de verdad, la corrección explica por qué la respuesta es la que es y ambas llevan un botón que abre el apartado de los apuntes donde se trata, con vuelta a la pregunta.

## Decisiones

- **Opción elegida por el propietario: texto propio por pregunta** (no solo un extracto de los apuntes). Se descartó el extracto porque no responde a la pregunta concreta; se descartó generar todo con el modelo grande por coste.
- **Dos textos por elemento**: `p` (pista, no desvela la respuesta; se ve antes de responder) y `e` (explicación; se ve en la corrección). Una sola explicación habría destripado la pregunta al pedir la pista.
- **Datos aparte del banco**: `data/pistas/<letra>.json` + `index.json` con las letras hechas. `import_bank.py` regenera `data/*.json` y no los toca. Formato: `{secciones: [{f, id, t}], items: {"<kind>:<code>": {s, p?, e?}}}`.
- **Degradación**: sin fichero del tema, todo queda como antes; con apartado pero sin texto, solo aparece el enlace.
- **El enlace apunta a un `###`** de un "Bloque" (o de "Cómo resolver los casos prácticos"), nunca a las listas "Practica". El `id` es el que genera `App.markdown`.
- **Volver**: `App.apuntes.openAt` guarda qué había visible y el scroll; el botón fijo "← Volver a la pregunta / a la corrección" y la flecha lo reponen. El test no se interrumpe.
- **Modo examen**: sin pista ni corrección durante el test, así que el enlace solo aparece en la corrección final.

## Generación (reparto por modelo)

`scripts/pistas.js` no llama a ningún modelo: prepara tandas y valida y une resultados.

| Paso | Quién | Entrada → salida |
|---|---|---|
| `prepare <L> <dir>` | script | `secciones.json`, `map-in-NN.json` (80 por tanda) |
| Asignar apartado | agente **Haiku** por tanda | `map-out-NN.json` `{clave: n}` |
| `prepare2 <L> <dir>` | script | `txt-in-NN.json` (unas 50 por tanda, con el texto del apartado) |
| Redactar `p` y `e` | agente **Sonnet** por tanda | `txt-out-NN.json` `{clave: {p, e}}` |
| `merge <L> <dir>` | script | `data/pistas/<L>.json`; descarta textos que nombran una opción, copian la respuesta o se pasan de largo |
| Muestreo y revisión | modelo principal | lectura de una muestra y de los avisos |

Reglas dadas a los redactores: la respuesta del banco manda; solo datos presentes en la pregunta, la norma o el apartado de los apuntes; nada de cifras de memoria.

## Estado

- Tema H hecho como piloto (311 elementos): 4 agentes Haiku (unos 246.000 tokens) y 6 Sonnet (unos 402.000). Extrapolado al banco entero: unos 10-11 M.
- Lección del piloto: varias pistas orientaban demasiado ("sí admite prórroga", "es la intermedia"). En las siguientes tandas, añadir al encargo que la pista no puede afirmar ni negar lo que se pregunta ni descartar opciones concretas. Cuatro pistas de H se corrigieron a mano en las salidas antes de unir.
- Temas A a G hechos con dos workflows: 64 agentes Haiku (unos 4,1 M de tokens) para asignar apartados y 101 Sonnet (unos 7,5 M) para redactar. Los 5.134 elementos del banco tienen apartado, pista y explicación; la validación de `merge` no dio avisos.
- Las dudas que anotaron los redactores (banco frente a apuntes, datos que los apuntes no cubren) están en `2026-12-15-pistas-dudas-redactores.md`.
- Tras reimportar el banco o tocar encabezados de los apuntes: `node --test` dice qué tema regenerar.

## Fuera de alcance

Editar los apuntes, cambiar el banco, pistas para viajeros.
