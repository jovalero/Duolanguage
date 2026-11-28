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
│   └── a1/              # Currículo MCER A1 completo (8 unidades, 34 lecciones, 198 ejercicios)
├── scripts/
│   ├── lint-content.ts  # Validador estricto de integridad referencial, fichas y apóstrofos
│   └── seed.ts          # Pipeline idempotente de upsert hacia Supabase (--dry-run / --emit-sql)
└── supabase/
    ├── config.toml      # Configuración del proyecto Supabase
    └── migrations/      # Esquema PostgreSQL, índices, políticas RLS, Storage y RPC get_level_exam
```

## Cómo instalar como App en el celular (PWA)

- **Android (Chrome / Edge):** Abrir la web y tocar el banner **Instalar** (o menú `⋮` → *Instalar aplicación*).
- **iPhone / iPad (Safari):** Tocar **Compartir** (`⬆️`) → **Agregar a inicio**. Se ejecuta a pantalla completa (`display: standalone`) con ícono propio y sin barras del navegador.

## Comandos Principales

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia la aplicación web/PWA en `http://localhost:3000`. |
| `npm run build` | Compila la build de producción de Next.js. |
| `npm run typecheck` | Verifica tipos TypeScript en `scripts/`, `packages/shared` y `apps/web`. |
| `npm run lint:content` | Valida todos los JSONs en `/content`. |
| `npm run seed` | Sincroniza de forma idempotente `/content` hacia Supabase. |
| `npm test` | Ejecuta tests unitarios del motor `normalizeAnswer` / `checkAnswer`. |
