# Duolanguage

Plataforma serverless de aprendizaje de inglés alineada al MCER (**Niveles A1 a C1**).

## Arquitectura

```text
duolanguage/
├── apps/
│   ├── mobile/          # App móvil React Native con Expo (TypeScript) — Fase 3
│   └── web/             # Next.js (App Router) en Vercel (API IA + Panel Admin) — Fase 5
├── packages/
│   └── shared/          # Tipos compartidos, esquemas JSON y normalizador checkAnswer()
├── content/
│   └── a1/              # Currículo relacional basado en slugs (A1 -> C1)
├── scripts/
│   ├── lint-content.ts  # Validador estricto de integridad referencial y apóstrofos
│   └── seed.ts          # Pipeline idempotente de upsert hacia Supabase
└── supabase/
    ├── config.toml      # Configuración del proyecto Supabase
    └── migrations/      # Esquema PostgreSQL, índices, políticas RLS y RPC get_level_exam
```

## Requisitos Previos

- **Node.js** `>= 20`
- Proyecto activo en **Supabase** (`Duolanguage`, región `sa-east-1`)

## Configuración

1. Instalar dependencias:
   ```bash
   npm install
   ```
2. Copiar `.env.example` a `.env` y completar `SUPABASE_SERVICE_ROLE_KEY` (desde *Supabase Dashboard → Project Settings → API Keys*) para ejecutar el seed de contenido.

## Comandos Principales

| Comando | Descripción |
| :--- | :--- |
| `npm run lint:content` | Valida todos los JSONs en `/content` (claves naturales, slugs, lemmas duplicados y apóstrofos rectos `'`). |
| `npm run seed:dry-run` | Ejecuta el linter y simula el plan de carga sin escribir en la base de datos. |
| `npm run seed` | Inserta/actualiza de forma idempotente `levels → units → grammar_points → vocab_items → lessons → lesson_grammar → lesson_vocab → exercises`. |
| `npm run typecheck` | Verifica tipos TypeScript en `scripts/` y `packages/shared`. |
| `npm test` | Ejecuta tests unitarios del motor `normalizeAnswer` / `checkAnswer`. |
