# Contenido A2: inglés para hispanohablantes

**Estado: A2 completo (MCER A2 / Cambridge A2 Key — Waystage).**

Diseñado tomando como referencia las especificaciones oficiales de **Cambridge English A2 Key (KET)**, **British Council LearnEnglish (A1–A2)**, el **Consejo de Europa (MCER A2)** y el temario preintermedio **Test-English A2**.

## Qué incluye

| Archivo | Contenido | Cantidad | Tabla destino |
|---|---|---|---|
| `level.json` | Nivel A2, capacidades (`can_do`), nota de aprobación 80 | 1 | `levels` |
| `units.json` | Unidades (`a2-u1` a `a2-u12`) | 12 | `units` |
| `lessons.json` | Lecciones (60 de contenido + examen final en `a2-u12-l6`) con introducción y gramática enlazada | 61 | `lessons`, `lesson_grammar` |
| `grammar_points.json` | Puntos de gramática con explicación contrastiva ES→EN y ejemplos (mínimo 9 ejercicios c/u) | 45 | `grammar_points` |
| `vocab.json` | Palabras y colocaciones A2 (10 por lección de contenido), todas con ejemplo en inglés y español | 600 | `vocab_items`, `lesson_vocab` |
| `exercises_u1.json` a `exercises_u12.json` | Ejercicios por unidad (75 por unidad, 15 por lección, 100% con `explanation_md` en español) | 900 | `exercises` |

Tipos de ejercicio usados: `fill_blank` 240, `translate_write` 173, `word_order` 120, `listen_choose` 120, `error_correction` 100, `dictation` 72, `match_pairs` 60, `reading_comprehension` 12, `rephrase` 3.

El examen de nivel (`a2-u12-l6`) no tiene ejercicios propios: la app lo arma dinámicamente mezclando ejercicios de todas las lecciones de las 12 unidades (muestreo equilibrado por unidad mediante `get_level_exam`, aprobación con 80% o más).

## Mapa de unidades

1. **U1 · Recuerdos, Viajes y Experiencias Pasadas:** Past Simple regular (`-ed`) e irregular, negaciones y preguntas con *did*, *ago*, *could / couldn't* (habilidad pasada y pedidos amables) y cláusulas temporales con *before, after, when*.
2. **U2 · Vida Urbana, Barrios y Comparaciones:** comparativos (`-er than`, `more ... than`, irregulares), igualdad con *as ... as*, superlativos (`the -est / the most`), preposiciones de movimiento (*across, along, through, into, out of, past, towards*) y descripciones con *What is / was ... like?*.
3. **U3 · Salud, Bienestar y Obligaciones:** síntomas y consultorio, consejos con *should / shouldn't*, obligación vs. opcionalidad vs. prohibición (*have to, don't have to, mustn't*), pronombres reflexivos (*myself, yourself...*) y *Zero Conditional* para hábitos saludables.
4. **U4 · Experiencias de Vida y Noticias Recientes:** *Present Perfect* con *ever / never*, contraste *Present Perfect vs. Past Simple*, novedades con *just, already, yet* y diferencia entre *have been to* y *have gone to*.
5. **U5 · Consumo, Dinero, Posesión y Cantidades:** contables e incontables (*a lot of, much, many, a few, a little*), exceso y suficiencia (*too, too much/many, enough*), pronombres posesivos (*mine, yours, hers...* y *Whose...?*) y pronombres indefinidos (*someone, anything, nothing, everywhere...*).
6. **U6 · Trabajo, Estudio, Planes y Predicciones:** *will / won't* (promesas, decisiones espontáneas, predicciones), contraste con *be going to* y *Present Continuous* futuro, *Present Simple vs. Continuous* con verbos de estado (*know, believe, understand, prefer*) y colocaciones *do vs. make*.
7. **U7 · Anécdotas, Hábitos Pasados e Imprevistos:** *Past Continuous* (`was / were + -ing`), interrupciones con *when* y *while*, adverbios de manera (*slowly, carefully, well, fast, hard*) y costumbres pasadas con *used to / didn't use to*.
8. **U8 · Tecnología, Phrasal Verbs y Medio Ambiente:** infinitivo de propósito (`to + verbo`), posibilidad con *might*, *First Conditional*, phrasal verbs digitales y cotidianos (*turn on/off, plug in, log in, look up, pick up, find out, give up*) y patrones verbales (`-ing` vs. `to + infinitivo`).
9. **U9 · Cocina, Restaurantes, Hogar y Servicios:** verbos de cocina y conectores de secuencia (*First, Next, Then, Finally*), pedidos amables en restaurantes y alquileres (*Shall I...?, Could I have...?, Would you mind + -ing?*), tareas del hogar y verbos con doble objeto (*send / give / buy + person + thing*).
10. **U10 · Personas, Emociones (-ed/-ing) y Entretenimiento:** contraste `-ed` vs. `-ing` (*bored/boring, excited/exciting*), apariencia y personalidad, cláusulas relativas definitorias (*who, which, that, where*), orden básico de adjetivos y respuestas cortas de acuerdo (*So / Neither / Me too*).
11. **U11 · Inventos, Cultura, Voz Pasiva y el Verbo 'Get':** introducción a la voz pasiva presente y pasada (*is made of, was built in, was invented by*), usos clave de *get* (*get home, get dark, get a ticket, get on/off*), preguntas de sujeto vs. objeto y duración/distancia (*How long / How far / How often?*).
12. **U12 · Mundo Real, Mensajes y Examen Final A2:** carteles y avisos públicos, correos e invitaciones, conectores (*because, so, although, however, instead, despite*), recados con *say / tell* + solicitudes indirectas, simulacro integral y Examen Final de Certificación A2 (`a2-u12-l6`).

## Validación y carga

- Validar todo el nivel: `npm run lint` (o `npx tsx scripts/lint-content.ts --level a2`)
- Sembrar de forma idempotente en Supabase: `npm run seed -- --level a2`
- **Nota de revisión:** todo el contenido fue redactado y validado con asistencia de IA y debe revisarse manualmente antes de considerarlo cerrado definitivamente.
