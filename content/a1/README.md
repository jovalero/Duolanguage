# Contenido A1: inglés para hispanohablantes

**Estado: A1 completo.** A2, B1, B2 y C1 **no están escritos todavía** (ver "Pendiente").

## Qué incluye

| Archivo | Contenido | Cantidad | Tabla destino |
|---|---|---|---|
| `level.json` | Nivel A1, capacidades (`can_do`), nota de aprobación 80 | 1 | `levels` |
| `units.json` | Unidades | 8 | `units` |
| `lessons.json` | Lecciones (40 de contenido + examen de nivel) con introducción y gramática enlazada | 41 | `lessons`, `lesson_grammar` |
| `grammar_points.json` | Puntos de gramática con explicación y ejemplos | 30 | `grammar_points` |
| `vocab.json` | Palabras agrupadas por lección, todas con ejemplo | 528 | `vocab_items`, `lesson_vocab` |
| `exercises_u1.json` a `exercises_u8.json` | Ejercicios por unidad | 428 | `exercises` |

Tipos de ejercicio usados: `translate_write` 138, `fill_blank` 121, `listen_choose` 48, `match_pairs` 43, `word_order` 41, `dictation` 37.

El examen de nivel (`u8-l6`) no tiene ejercicios propios: la app lo arma mezclando ejercicios de todas las lecciones (muestreo equilibrado por unidad).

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
5. En los ejercicios, `accepted_answers`, `explanation_md`, `grammar` y `vocab` pueden venir vacíos o `null`.
6. Validar antes de cargar: referencias existentes, lemmas únicos y (lección, posición) únicos.

## Ejercicios: formato por tipo

Campos: `lesson`, `position`, `type`, `prompt`, `content`, `answer`, `accepted_answers`, `explanation_md`, `grammar`, `vocab`.

| Tipo | `content` | `answer` |
|---|---|---|
| `translate_write` | `{"direction":"es-en"}` | texto en inglés |
| `fill_blank` | `{"sentence":"I ___ a student.","hint":"..."}` | texto del hueco |
| `word_order` | `{"words":[...]}` (desordenadas) | frase ordenada |
| `listen_choose` | `{"audio_text":"...","options":[...]}` | una de las opciones |
| `dictation` | `{"audio_text":"..."}` | texto escuchado |
| `match_pairs` | `{"pairs":[["en","es"],...]}` | `null` |

- **Audio:** mientras no haya archivos, se reproduce `audio_text` (y los ejemplos de vocabulario) con la voz del navegador.
- **Comparación de respuestas:** normalizar mayúsculas, espacios, puntuación final y el apóstrofo tipográfico (’ como '), y aceptar `accepted_answers`. Los datos usan apóstrofo recto.
- En `word_order` las fichas se muestran mezcladas y la comparación ignora mayúsculas y puntuación final.

## Notas de contenido

- Español neutro con algunas marcas rioplatenses donde ayudan (colectivo, subte, pollera, campera, talle, heladera). Ajusta lo que prefieras.
- *Vos*, *tú* y *usted* se traducen igual: *you*. Se aclara en la gramática.
- **Todo el contenido fue redactado con IA y debe revisarse a mano** (gramática, traducciones, ejemplos y respuestas alternativas) antes de publicarlo.

## Pendiente

1. **A2, B1, B2 y C1:** sin escribir. Deben seguir el mismo formato y reglas de este documento.
2. Audio pregenerado (opcional, después del MVP).
3. Revisión humana de todo el contenido.
