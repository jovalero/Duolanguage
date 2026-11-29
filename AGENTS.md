# AGENTS.md: Duolanguage (plataforma de inglés por niveles CEFR)

Instrucciones permanentes para la IA de programación. Léelas antes de cada tarea.

## Qué es el proyecto

Web app (PWA instalable en el celular, sin app nativa) para aprender **inglés siendo hispanohablante**, por niveles del MCER (A1, A2, B1, B2, C1). Diferencias frente a Duolingo:

- Ruta ordenada por nivel con examen final (se aprueba con 80% o más).
- Sección **Mi gramática**: qué puntos domina el usuario, cuáles está aprendiendo y cuáles le faltan.
- Práctica con recuperación activa (el usuario escribe), con feedback que explica el error.
- Tarjetas tipo Anki con repetición espaciada (FSRS) para vocabulario y gramática.
- Audio para escuchar el idioma.

La interfaz y las explicaciones están en **español**.

## Estado del contenido (importante)

- **A1 está completo** en `content/a1/` (ver `content/a1/README.md`): 8 unidades, 41 lecciones, 30 puntos de gramática, 528 palabras con ejemplo y 428 ejercicios.
- **A2, B1, B2 y C1 NO están escritos todavía en este paquete de contenido.** No inventes contenido de esos niveles. Cuando se escriban, seguirán el mismo formato JSON que A1.
- La estructura (base de datos, selector de nivel, motor de ejercicios, examen de nivel) debe soportar los 5 niveles aunque hoy solo A1 tenga contenido. Un nivel sin contenido se muestra como "Próximamente".
- No generes contenido pedagógico sin que se te pida. Todo el contenido debe ser revisado por una persona.

## Stack

- Next.js (App Router) con TypeScript estricto y Tailwind CSS.
- Supabase: Postgres con RLS, Auth y Storage.
- Despliegue en Vercel.
- `ts-fsrs` para la repetición espaciada.
- Vitest para pruebas unitarias y Playwright para el flujo principal.

## Reglas

1. TypeScript estricto. La lógica reutilizable va en funciones puras dentro de `src/lib/` (o `packages/shared` si el repo es monorepo), con pruebas.
2. Nunca expongas `SUPABASE_SERVICE_ROLE_KEY` en el navegador ni con prefijo `NEXT_PUBLIC_`. Solo se usa en scripts locales y en rutas de servidor.
3. Todas las tablas de usuario tienen RLS (`user_id = auth.uid()`). No saltes RLS desde el cliente. Las funciones `security definer` deben respetar el nivel de acceso del usuario.
4. Diseño **mobile-first** (desde 360 px), botones táctiles de al menos 44 px, accesibilidad básica (contraste AA, etiquetas).
5. Antes de añadir una dependencia, di cuál es y por qué.
6. Los textos visibles van en español y en archivos aparte (preparados para traducir).
7. Migraciones de base de datos versionadas; nunca edites una migración ya aplicada.
8. Rutas que llamen a modelos de IA: requieren sesión, límite de uso y tope de costo, y la clave vive solo en el servidor.

## Datos y contenido

- El contenido vive en JSON en `content/<nivel>/` y se carga con un script de seed **idempotente** (upsert por clave natural: slug o lemma).
- Los JSON enlazan por **slug** (no por UUID). El seed convierte los slugs en UUID.
- Valida antes de cargar: referencias existentes, lemmas únicos por nivel, (lección, posición) único.
- Los datos usan apóstrofo recto (`'`). `checkAnswer` debe normalizar mayúsculas, espacios, puntuación final y el apóstrofo tipográfico, y aceptar `accepted_answers`.
- El examen de nivel no tiene ejercicios propios: se arma mezclando ejercicios de las lecciones del nivel con muestreo equilibrado por unidad.

## Reglas de negocio de partida

- Lección completada: sesión terminada con 70% o más de aciertos. Al completarla se desbloquea la siguiente.
- Punto de gramática **dominado**: al menos 5 aciertos y 80% o más de precisión. Con menos, **aprendiendo**. Sin intentos, **nuevo**. Se recalcula en cada intento.
- Nivel completado: 80% de la gramática dominada, 80% del vocabulario objetivo con buena retención y examen aprobado.
- Tarjetas nuevas por día: 15 por defecto (configurable de 5 a 50). Calificaciones FSRS: 1 Otra vez, 2 Difícil, 3 Bien, 4 Fácil.
- Una tarjeta única por usuario y por palabra o ejercicio. Se crean al completar una lección.

## Cómo trabajar

- Una fase o tarea por vez; no mezcles cambios no relacionados.
- Antes de terminar, ejecuta `lint`, `build` y las pruebas, y corrige los errores.
- Explica brevemente qué archivos creaste o cambiaste.
- Probar en un celular real: audio, instalación de la PWA y repaso sin conexión (en iPhone hay restricciones).
- No hagas commits con secretos. Usa `.env.local` y mantén `.env.example` actualizado.

## Fuera de alcance por ahora

App nativa, contenido de A2 a C1, pagos, pronunciación con reconocimiento de voz y tutor conversacional.
