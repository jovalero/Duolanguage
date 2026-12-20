# Contenido C1: inglés para hispanohablantes

**Estado: C1 completo (MCER C1 / Cambridge C1 Advanced — Effective Operational Proficiency).**

Diseñado tomando como referencia las especificaciones oficiales de **Cambridge English C1 Advanced (CAE)**, **British Council LearnEnglish (C1)**, el **Consejo de Europa (MCER C1 Effective Operational Proficiency)** y el temario avanzado **Test-English C1**.

## Qué incluye

| Archivo | Contenido | Cantidad | Tabla destino |
|---|---|---|---|
| `level.json` | Nivel C1, capacidades (`can_do`), nota de aprobación 80 | 1 | `levels` |
| `units.json` | Unidades (`c1-u1` a `c1-u12`) | 12 | `units` |
| `lessons.json` | Lecciones (60 de contenido + examen final en `c1-u12-l6`) con introducción y gramática enlazada | 61 | `lessons`, `lesson_grammar` |
| `grammar_points.json` | Puntos de gramática con explicación contrastiva ES→EN y ejemplos (mínimo 9 ejercicios c/u) | 45 | `grammar_points` |
| `vocab.json` | Léxico avanzado, locuciones, binomios y *phrasal verbs* C1 (10 por lección de contenido), todos con ejemplo en inglés y español | 600 | `vocab_items`, `lesson_vocab` |
| `exercises_u1.json` a `exercises_u12.json` | Ejercicios por unidad (75 por unidad, 15 por lección, 100% con `explanation_md` en español) | 900 | `exercises` |

El examen de nivel (`c1-u12-l6`) no tiene ejercicios fijos: la app lo construye dinámicamente mezclando ejercicios de todas las lecciones de las 12 unidades (muestreo equilibrado por unidad mediante `get_level_exam`, aprobación con 80% o más).

## Mapa de las 12 unidades

1. **U1 · Inversión Negativa, Restrictiva y Locativa:** *Never / Seldom / Under no circumstances*, *Only after / No sooner... than / Scarcely... when*, inversión aditiva (*Not only... but also / Neither / Nor*) e inversión locativa (*At the core lies...*).
2. **U2 · Inversión Condicional y Alternativas Formales:** *Had we known / Had it not been for*, *Should you require / Were they to agree*, elipsis condicional (*If so / Assuming / Without so much as*) y condicionales modales corteses o enfáticos (*If you would... / If investors will...*).
3. **U3 · Subjuntivo Mandativo, Lest y Fórmulas Fosilizadas:** subjuntivo institucional (*insist that he be / not be*), cláusulas preventivas con *lest*, urgencia contrafactual (*It is high time...*) y concesión formulaica (*Be it... / Come what may*).
4. **U4 · Atenuación Académica y Modalidad Epistémica:** dispositivos de *hedging*, probabilidad graduada (*liable / bound / apt*), deducciones epistémicas con *will / would* y matices (*could well have / may yet*).
5. **U5 · Nominalización, Aposición y Cohesión Textual:** densidad nominal académica, adverbios cohesivos (*whereby, thereby, hitherto, henceforth*), *shell nouns* en aposición (*the contention that...*) y anáfora (*the former... the latter*).
6. **U6 · Oraciones Hendidas, Anteposición y Extraposición:** *Wh-clefts* / *It*-clefts inferenciales, anteposición con *Such / So*, tematización de objeto (*This flaw they ignored*) y marcos preparatorios con *It / There*.
7. **U7 · Participios Compuestos, Absolutos y Alineación de Sujeto:** participios perfectos y pasivos (*Having + V3*), construcciones absolutas nominativas y con *with*, conjunción + participio (*Once calibrated*) y corrección de *dangling participles*.
8. **U8 · Elipsis, Sustitución y Referencia Comparativa:** sustitución (*do so, so, not*), infinitivos reducidos y elipsis situacional, *gapping* y *auxiliary stranding*, y proformas comparativas (*that of, those wishing, such as to*).
9. **U9 · Concesión, Paradoja y Matiz Dialéctico:** *albeit, notwithstanding, whereas*, concesivas invertidas (*Much as / Adj + as*), *However / No matter how* y refutación precisa (*on the contrary* vs. *conversely*).
10. **U10 · Phrasal Verbs Metafóricos, Modismos y Binomios:** verbos frasales analíticos (*stem from, hinge on, boil down to*), modismos estratégicos y binomios fijos (*by and large, in tandem with, to no avail*).
11. **U11 · Distanciamiento Evidencial y Adverbios de Postura:** pasivas reportativas con infinitivos perfectos, adverbios evidenciales (*allegedly, purportedly, ostensibly*) y adverbios de postura (*paradoxically, tellingly, to all intents and purposes*).
12. **U12 · Retórica, Modulación de Registro y Examen Final C1:** paralelismo, antítesis y *do* enfático, lítote y tacto diplomático, relativas formales con cuantificadores (*most of whom, the extent to which, whereby*) y Examen Final de Certificación C1 (`c1-u12-l6`).

## Validación y carga

- Validar todo el nivel: `npm run lint` (o `npx tsx scripts/lint-content.ts --level c1`)
- Sembrar de forma idempotente en Supabase: `npm run seed -- --level c1`
- **Nota de revisión:** todo el contenido fue redactado y validado con asistencia de IA y debe revisarse manualmente antes de considerarlo cerrado definitivamente.
