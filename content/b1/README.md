# Contenido B1: inglés para hispanohablantes

**Estado: B1 completo (MCER B1 / Cambridge B1 Preliminary — Threshold).**

Diseñado tomando como referencia las especificaciones oficiales de **Cambridge English B1 Preliminary (PET)**, **British Council LearnEnglish (B1–B2)**, el **Consejo de Europa (MCER B1 Threshold)** y el temario intermedio **Test-English B1**.

## Qué incluye

| Archivo | Contenido | Cantidad | Tabla destino |
|---|---|---|---|
| `level.json` | Nivel B1, capacidades (`can_do`), nota de aprobación 80 | 1 | `levels` |
| `units.json` | Unidades (`b1-u1` a `b1-u12`) | 12 | `units` |
| `lessons.json` | Lecciones (60 de contenido + examen final en `b1-u12-l6`) con introducción y gramática enlazada | 61 | `lessons`, `lesson_grammar` |
| `grammar_points.json` | Puntos de gramática con explicación contrastiva ES→EN y ejemplos (mínimo 9 ejercicios c/u) | 45 | `grammar_points` |
| `vocab.json` | Palabras, phrasal verbs y colocaciones B1 (10 por lección de contenido), todas con ejemplo en inglés y español | 600 | `vocab_items`, `lesson_vocab` |
| `exercises_u1.json` a `exercises_u12.json` | Ejercicios por unidad (75 por unidad, 15 por lección, 100% con `explanation_md` en español) | 900 | `exercises` |

Tipos de ejercicio usados: `fill_blank` 212, `translate_write` 127, `word_order` 120, `listen_choose` 120, `error_correction` 120, `dictation` 81, `match_pairs` 60, `rephrase` 48, `reading_comprehension` 12.

El examen de nivel (`b1-u12-l6`) no tiene ejercicios fijos: la app lo construye dinámicamente mezclando ejercicios de todas las lecciones de las 12 unidades (muestreo equilibrado por unidad mediante `get_level_exam`, aprobación con 80% o más).

## Mapa de las 12 unidades

1. **U1 · Experiencias de Vida, Procesos y Logros:** *Present Perfect* con *just, already, yet, for, since*, contraste con *Past Simple* e introducción y contraste con el *Present Perfect Continuous* (`have / has been + -ing`).
2. **U2 · Relatos de Viaje y Tiempos Narrativos:** *Past Continuous vs. Past Simple*, *Past Perfect Simple* (`had + participio`), distinción entre *during, for, while, by the time* y conectores narrativos (*at first, meanwhile, suddenly, in the end*).
3. **U3 · Antes y Ahora: Hábitos, Cambios y Relaciones:** costumbres pasadas con *used to* y *would*, adaptación con *be used to / get used to + -ing*, cambios de sentido en verbos estáticos/dinámicos (*think, have, see*) y pronombres reflexivos vs. *each other*.
4. **U4 · Trabajo, Carrera Profesional y Futuro:** contraste funcional entre *Present Continuous*, *be going to*, *will* y *Present Simple* de horarios, cláusulas temporales futuras (*as soon as, until, before*), *Future Continuous* (`will be + -ing`) y precaución con *in case vs. if*.
5. **U5 · Hipótesis, Dilemas, Consejos y Deseos:** *Second Conditional*, contraste con *First Conditional*, deseos sobre el presente con *I wish + Past Simple*, consejos fuertes y preferencias (*had better / would rather*) y conectores condicionales (*unless, as long as, provided that, even if*).
6. **U6 · Deducciones, Habilidad y Normas Cotidianas:** modales de deducción presente (*must, might/could, can't*), obligación/prohibición/consejo (*have to, mustn't, don't have to, ought to*), logros específicos con *be able to / managed to* y permisos con *be allowed to, let, make*.
7. **U7 · Voz Pasiva, Servicios, Ciencia y Medios:** voz pasiva en presente, pasado, *Present Perfect*, futuro y con modales, estructura causativa de servicios (*have / get something done*) y uso preciso de artículos (*a/an, the* y artículo cero en generalizaciones).
8. **U8 · Estilo Indirecto: Declaraciones, Preguntas y Verbos:** *Reported Speech* con *backshift* y *say vs. tell*, cambios de referencias de tiempo y lugar, preguntas indirectas reportadas (*if / whether*, orden afirmativo), pedidos (*ask / tell + to*) y *reporting verbs* (*suggest, warn, remind, offer, apologize*).
9. **U9 · Cláusulas Relativas, Colocaciones y Phrasal Verbs:** cláusulas relativas especificativas y explicativas (*who, which, that, whose, where*), omisión del pronombre relativo y comentarios con `, which`, phrasal verbs separables vs. inseparables y preposiciones dependientes tras adjetivos y verbos.
10. **U10 · Sostenibilidad, Viajes Responsables y Argumentación:** patrones verbales (`-ing` vs. `to + infinitivo`), verbos con cambio de significado (*remember, forget, stop, try*), conectores de contraste y propósito (*although, despite, however, in order to, so that*) y causa/resultado (*due to, because of, therefore, as a result*).
11. **U11 · Cultura, Salud, Matices y Énfasis Comparativo:** modificadores comparativos (*far/much/slightly*, *the more..., the more...*), estructuras de grado y consecuencia (*so ... that, such (a) ... that, too, enough*), adjetivos graduables vs. extremos (*very tired vs. absolutely exhausted*) y cuantificadores distributivos (*both, either, neither, all, none*).
12. **U12 · Comunicación Natural, Cortesía y Examen Final B1:** *question tags*, preguntas indirectas corteses (*Could you tell me...?, Do you know if...?*), acuerdos con auxiliares (*So do I / Neither do I*), repaso integrador de todo el nivel y Examen Final de Certificación B1 (`b1-u12-l6`).

## Validación y carga

- Validar todo el nivel: `npm run lint` (o `npx tsx scripts/lint-content.ts --level b1`)
- Sembrar de forma idempotente en Supabase: `npm run seed -- --level b1`
- **Nota de revisión:** todo el contenido fue redactado y validado con asistencia de IA y debe revisarse manualmente antes de considerarlo cerrado definitivamente.
