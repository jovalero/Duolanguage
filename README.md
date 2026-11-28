# Duolanguage

Plataforma web e **instalable como App móvil (PWA)** de aprendizaje de inglés alineada al MCER (**Niveles A1 a C1**).

## Arquitectura (100% Web + PWA Serverless)

```text
duolanguage/
├── apps/
│   └── web/             # Next.js 16 (App Router) + PWA instalable (Android/iOS) + API en Vercel
├── packages/
│   └── shared/          # Tipos compartidos, database.types.ts y normalizador checkAnswer()
├── content/
│   ├── a1/              # 8 unidades · 34 lecciones · 22 guías · 162 lemmas · 198 ejercicios
│   ├── a2/              # 8 unidades · 25 lecciones · 16 guías · 120 lemmas · 144 ejercicios
│   ├── b1/              # 10 unidades · 31 lecciones · 20 guías · 130 lemmas · 150 ejercicios
│   ├── b2/              # 10 unidades · 31 lecciones · 20 guías · 130 lemmas · 150 ejercicios
│   └── c1/              # 12 unidades · 37 lecciones · 24 guías · 150 lemmas · 180 ejercicios
├── scripts/
│   ├── lint-content.ts  # Validador estricto de integridad referencial, fichas y apóstrofos
│   └── seed.ts          # Pipeline idempotente de upsert hacia Supabase (--dry-run / --emit-sql)
└── supabase/
    ├── config.toml      # Configuración del proyecto Supabase
    └── migrations/      # Esquema PostgreSQL, índices, políticas RLS, Storage y RPC get_level_exam
```

**Totales curriculares en base de datos:** `5` niveles MCER · `48` unidades · `158` lecciones · `102` guías gramaticales · `692` términos de vocabulario · `822` ejercicios interactivos (`10` formatos).

## Cómo instalar como App en el celular (PWA)

- **Android (Chrome / Edge):** Abrir la web y tocar el banner **Instalar** (o menú `⋮` → *Instalar aplicación*).
- **iPhone / iPad (Safari):** Tocar **Compartir** (`⬆️`) → **Agregar a inicio**. Se ejecuta a pantalla completa (`display: standalone`) con ícono propio y sin barras del navegador.

## Comandos Principales

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia la aplicación web/PWA en `http://localhost:3000`. |
| `npm run build` | Compila la build de producción de Next.js. |
| `npm run typecheck` | Verifica tipos TypeScript en `scripts/`, `packages/shared` y `apps/web`. |
| `npm run lint:content` | Valida todos los JSONs en `/content` (`a1` a `c1`). |
| `npm run seed` | Sincroniza de forma idempotente `/content` hacia Supabase. |
| `npm test` | Ejecuta tests unitarios del motor `normalizeAnswer` / `checkAnswer`. |
