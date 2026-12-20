# Contenido B2: inglés para hispanohablantes

**Estado: B2 completo (MCER B2 / Cambridge B2 First — Vantage).**

Diseñado tomando como referencia las especificaciones oficiales de **Cambridge English B2 First (FCE)**, **British Council LearnEnglish (B2)**, el **Consejo de Europa (MCER B2 Vantage)** y el temario intermedio-alto **Test-English B2**.

## Qué incluye

| Archivo | Contenido | Cantidad | Tabla destino |
|---|---|---|---|
| `level.json` | Nivel B2, capacidades (`can_do`), nota de aprobación 80 | 1 | `levels` |
| `units.json` | Unidades (`b2-u1` a `b2-u12`) | 12 | `units` |
| `lessons.json` | Lecciones (60 de contenido + examen final en `b2-u12-l6`) con introducción y gramática enlazada | 61 | `lessons`, `lesson_grammar` |
| `grammar_points.json` | Puntos de gramática con explicación contrastiva ES→EN y ejemplos (mínimo 9 ejercicios c/u) | 45 | `grammar_points` |
| `vocab.json` | Palabras, phrasal verbs y colocaciones B2 (10 por lección de contenido), todas con ejemplo en inglés y español | 600 | `vocab_items`, `lesson_vocab` |
| `exercises_u1.json` a `exercises_u12.json` | Ejercicios por unidad (75 por unidad, 15 por lección, 100% con `explanation_md` en español) | 900 | `exercises` |

Tipos de ejercicio usados: `fill_blank` 123, `word_order` 120, `listen_choose` 120, `error_correction` 120, `translate_write` 119, `dictation` 110, `rephrase` 106, `match_pairs` 60, `reading_comprehension` 22.

El examen de nivel (`b2-u12-l6`) no tiene ejercicios fijos: la app lo construye dinámicamente mezclando ejercicios de todas las lecciones de las 12 unidades (muestreo equilibrado por unidad mediante `get_level_exam`, aprobación con 80% o más).

## Mapa de las 12 unidades

1. **U1 · Ritmo Actual: Procesos y Verbos de Estado:** *Present Perfect Simple vs. Continuous*, cambios de significado estático/dinámico (*think, have, see*), tendencias con *Present Continuous* y verbos de percepción (`do` vs. `-ing`).
2. **U2 · Crónicas e Historias: Tiempos Narrativos:** *Past Simple / Continuous / Perfect*, *Past Perfect Continuous*, contraste *used to / would / Past Simple* y *Future in the Past* (*was about to, was due to*).
3. **U3 · Puntos de Inflexión: Condicionales 3 y Mixtos:** *Third Conditional*, condicionales mixtos, conectores de condición (*provided that, on condition that, in case*) y alternativas (*unless, otherwise, if it hadn't been for*).
4. **U4 · Deseos, Quejas y Arrepentimientos:** *wish / if only* en presente y pasado, *wish + would / it's high time*, *would rather / would sooner* con otro sujeto y *as if / as though*.
5. **U5 · Deducciones y Críticas en el Pasado:** modales de deducción pasada (*must / can't / might have*), crítica (*should have*), distinción *needn't have vs. didn't need to* y grados de probabilidad (*bound to, may well, might as well*).
6. **U6 · Prensa, Rumores y Estructura Causativa:** pasiva impersonal y personal, causativa (*have / get something done*), pasivas con *phrasal verbs* / doble objeto y patrones avanzados de reporte (*accuse of, deny -ing, urge to*).
7. **U7 · Proyecciones y Metas: Futuro Continuo y Perfecto:** *Future Continuous*, *Future Perfect Simple & Continuous*, futuro cercano programado (*be due to, be about to, on the verge of*) y cláusulas temporales con *Present Perfect*.
8. **U8 · Matices Verbales y Cláusulas de Participio:** gerundio vs. infinitivo con cambio radical (*remember, stop, try, regret*), cláusulas de participio (`-ing`, `V3`, *having done*), gerundios/infinitivos pasivos y preposición + `-ing`.
9. **U9 · Retórica y Énfasis: Oraciones Hendidas:** *It-clefts*, *Wh-clefts* y *do* enfático, relativas formales con preposición (*in which, by whom, , which*) y modificadores comparativos/graduables (*nowhere near, considerably*).
10. **U10 · Argumentación, Concesión, Causa y Propósito:** *although / even though* vs. *despite / in spite of*, marcadores de contraste (*whereas, nevertheless*), cláusulas de propósito/resultado (*so as not to, in order that, thereby*) y causa (*owing to, given that*).
11. **U11 · Precisión Nominal, Cuantificación y Phrasal Verbs:** incontables abstractos y partitivos (*advice, research, equipment*), concordancia (*a number of vs. the number of*) y *phrasal verbs* inseparables de tres partículas (*live up to, come up with, cut down on*).
12. **U12 · Registro Académico, Cortesía y Examen Final B2:** artículo cero en referencia genérica e institucional, comparativos proporcionales (*The more..., the less...*), repaso integrador B2 y Examen Final de Certificación B2 (`b2-u12-l6`).

## Validación y carga

- Validar todo el nivel: `npm run lint` (o `npx tsx scripts/lint-content.ts --level b2`)
- Sembrar de forma idempotente en Supabase: `npm run seed -- --level b2`
- **Nota de revisión:** todo el contenido fue redactado y validado con asistencia de IA y debe revisarse manualmente antes de considerarlo cerrado definitivamente.
