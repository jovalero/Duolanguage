# Contenido A1: inglés para hispanohablantes

**Estado: A1 completo (MCER A1.1 + A1.2).**

## Qué incluye

| Archivo | Contenido | Cantidad | Tabla destino |
|---|---|---|---|
| `level.json` | Nivel A1, capacidades (`can_do`), nota de aprobación 80 | 1 | `levels` |
| `units.json` | Unidades (`u1` a `u12`) | 12 | `units` |
| `lessons.json` | Lecciones (60 de contenido + examen de nivel en `u12-l6`) con introducción y gramática enlazada | 61 | `lessons`, `lesson_grammar` |
| `grammar_points.json` | Puntos de gramática con explicación contrastiva y ejemplos (mínimo 15 ejercicios c/u) | 45 | `grammar_points` |
| `vocab.json` | Palabras agrupadas por lección temática (`u1-l1` a `u12-l4`), todas con ejemplo | 802 | `vocab_items`, `lesson_vocab` |
| `exercises_u1.json` a `exercises_u12.json` | Ejercicios por unidad (90 por unidad, 18 por lección, 100% con `explanation_md` en español) | 1080 | `exercises` |

Tipos de ejercicio usados: `translate_write` 293, `fill_blank` 280, `word_order` 124, `listen_choose` 121, `match_pairs` 101, `dictation` 79, `error_correction` 70, `reading_comprehension` 12.

El examen de nivel (`u12-l6`) no tiene ejercicios propios: la app lo arma mezclando ejercicios de todas las lecciones de las 12 unidades (muestreo equilibrado por unidad mediante `get_level_exam`).

## Mapa de unidades

1. **U1 · Hola, mucho gusto:** saludos, países/nacionalidades, pronombres sujeto, *to be* y respuestas cortas.
2. **U2 · Números, fechas y hora:** alfabeto, números `0–1000`, edad con *to be*, días, meses, ordinales y la hora.
3. **U3 · Personas y familia:** familia, posesivos (`my, his, her, 's`), artículos, plurales, demostrativos, adjetivos y *have got*.
4. **U4 · Mi casa y mis cosas:** partes de la casa, muebles, *there is / there are*, *some / any* y preposiciones de lugar.
5. **U5 · Mi rutina diaria:** presente simple (afirmativa, tercera persona `-s`, *don't / doesn't*, preguntas y frecuencia).
6. **U6 · Comida y compras:** contables e incontables, *how much / how many*, *a lot of*, restaurante (*would like*) y precios.
7. **U7 · La ciudad y el transporte:** lugares, direcciones en imperativo, transporte, *can / can't* y presente continuo.
8. **U8 · Gustos, trabajo y clima:** profesiones, *like / love / hate + -ing*, pronombres objeto, *it* para el clima y conectores básicos.
9. **U9 · Cuerpo, salud y cómo te sientes:** cuerpo humano, síntomas (*have a headache*, *hurt / hurts*), *want to / need to / have to* y emociones con modificadores (*very, really, quite, a bit*).
10. **U10 · Ayer y recuerdos:** pasado de *to be* (*was / were / wasn't / weren't*), *Where were you born?* y *there was / there were*.
11. **U11 · El fin de semana pasado:** pasado simple regular (`-ed`), verbos irregulares esenciales, expresiones con *last / ago* y *didn't / Did you...?*.
12. **U12 · Viajes, vida digital y planes:** aeropuerto y hotel, teléfono e internet, planes cercanos con *be going to*, invitaciones (*Let's...*, *Would you like to...?*) y examen final A1.

## Cómo se enlaza todo (por slug, no por UUID)

- `units.slug` ↔ `lessons.unit`
- `lessons.slug` ↔ claves de `vocab.json` y `exercises.lesson`
- `grammar_points.slug` ↔ `lessons.grammar[]` y `exercises.grammar`
- `vocab lemma` ↔ `exercises.vocab`

El script de seed convierte los slugs en UUID al insertar.

## Reglas para el script de seed

1. **Idempotente:** *upsert* por clave natural: nivel por (idioma, código), unidad por slug, lección por slug, gramática por slug, vocabulario por (nivel, lemma), ejercicio por (lección, posición).
2. `lessons.grammar[]` genera filas en `lesson_grammar`.
3. Cada palabra de `vocab.json` genera una fila en `vocab_items` y una en `lesson_vocab`.
4. Formato de palabra: `[lemma, traducción, tipo, ejemplo_en, ejemplo_es]`.
5. En los ejercicios, `accepted_answers`, `grammar` y `vocab` pueden venir vacíos o `null`; todos los ejercicios de A1 incluyen `explanation_md` en español.
6. Validar antes de cargar: referencias existentes, lemmas únicos y (lección, posición) únicos.

## Ejercicios: formato por tipo

Campos: `lesson`, `position`, `type`, `prompt`, `content`, `answer`, `accepted_answers`, `explanation_md`, `grammar`, `vocab`.

| Tipo | `content` | `answer` |
|---|---|---|
| `translate_write` | `{"direction":"es-en"}` | texto en inglés |
| `fill_blank` | `{"sentence":"I ___ a student.","hint":"...","options":[...]}` | texto del hueco |
| `word_order` | `{"words":[...]}` (desordenadas) | frase ordenada |
| `listen_choose` | `{"audio_text":"...","options":[...]}` | una de las opciones |
| `dictation` | `{"audio_text":"..."}` | texto escuchado |
| `error_correction` | `{"incorrect_sentence":"...","hint":"..."}` | frase corregida |
| `match_pairs` | `{"pairs":[["en","es"],...]}` | `null` |
| `reading_comprehension` | `{"passage_md":"...","questions":[{"prompt":"...","options":[...],"answer":"..."}]}` | `null` |

- **Audio:** mientras no haya archivos, se reproduce `audio_text` (y los ejemplos de vocabulario) con la voz del navegador.
- **Comparación de respuestas:** normalizar mayúsculas, espacios, puntuación final y el apóstrofo tipográfico (’ como '), y aceptar `accepted_answers`. Los datos usan apóstrofo recto.
- En `word_order` las fichas se muestran mezcladas y la comparación ignora mayúsculas y puntuación final.

## Notas de contenido

- Español neutro con algunas marcas rioplatenses donde ayudan (colectivo, subte, pollera, campera, talle, heladera). Ajusta lo que prefieras.
- *Vos*, *tú* y *usted* se traducen igual: *you*. Se aclara en la gramática.
- **Todo el contenido fue redactado con IA y debe revisarse a mano** (gramática, traducciones, ejemplos y respuestas alternativas) antes de publicarlo.

## Pendiente

1. Audio pregenerado (opcional, después del MVP).
2. Revisión humana de todo el contenido.
