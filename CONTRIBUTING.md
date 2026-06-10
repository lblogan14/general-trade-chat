# Contributing

## Prerequisites

- Node 22 LTS (see `.nvmrc`) and pnpm 10+ (`corepack enable`).
- Docker (for Postgres) only when running in `live` mode or testing persistence.

## Setup

```bash
pnpm install
cp .env.example .env   # runs in stub mode by default
```

## Workflow

1. Branch off `main`.
2. Make changes. Keep the `shared/` Zod schemas as the single source of truth for any
   data crossing the API.
3. Before pushing:
   ```bash
   pnpm lint        # Biome (run pnpm lint:fix to auto-fix)
   pnpm typecheck
   pnpm test
   pnpm build
   ```
   CI runs exactly these.
4. Open a PR using the template. Fill in how to test and whether it needs keys/DB.

## Conventions

- **ESM + TypeScript** everywhere; relative imports use the `.js` extension in `backend/`
  and `shared/` (bundler-resolved to `.ts`).
- **Adding an agent**: implement `Agent` (`backend/src/agents/types.ts`), add it to
  `registry.ts`, and wire one node + START→node→synthesize edge pair in `graph.ts`. Do not
  modify the synthesis contract.
- **Database changes**: edit `backend/src/persistence/schema.ts`. For the skeleton,
  `pnpm db:migrate` bootstraps tables via raw DDL; once schemas stabilize, switch to
  generated drizzle-kit migrations (`pnpm db:generate`).
- Keep recommendations concise and **always retain the "not financial advice" disclaimer**.
