# Use `@supabase/supabase-js` and atomic Postgres RPCs without an ORM

Next.js Server Components, Route Handlers, and the `/api/mcp` server access Postgres exclusively through `@supabase/supabase-js` over HTTPS, with schema managed as plain SQL migrations under `supabase/migrations/` and concurrent writes serialized via three atomic Postgres RPCs (`update_player_profile`, `upsert_daily_lineup`, `append_fund_entry`). Direct `anon` and `authenticated` table access is blocked by RLS.

## Considered Options

- **Prisma or Drizzle over direct Postgres TCP**: Adds schema/migration tooling and requires managing Supavisor/PgBouncer connection pools across Vercel Serverless cold starts for a ~10-table internal app.
- **Direct browser PostgREST calls with fine-grained RLS write policies**: Duplicates Vietnamese validation rules and Unicode NFC normalization into PL/pgSQL and complicates unit testing.

## Consequences

- Zero TCP connection-pool exhaustion issues on Vercel Serverless and minimal runtime dependencies.
- Business validation stays in testable TypeScript modules (`src/lib/`), while Postgres RPCs guarantee atomic optimistic locking (`revision` → `409 Conflict`) replacing Python's in-process `threading.Lock()`.
