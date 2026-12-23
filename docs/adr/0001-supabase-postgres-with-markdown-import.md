# Supabase Postgres as single source of truth with Markdown CLI import

We store all mutable data (Members, Riot IDs, Daily Lineups, Team Fund) and finalized match data (Matches, Leaderboard snapshots, Session Reviews) in Supabase Postgres, while keeping `lich-su-bang-xep-hang-lol.md` as the auditable source imported via a CLI script that runs the existing `matchup` and `priority` validators.

## Considered Options

- **Keep match history as static JS built from Markdown, put only mutable tables in Postgres**: Leaves a growing JS payload (~208 KB for 6 matches) on every page load, requires a redeploy for every new Session, and forces the MCP server to read from two separate sources.
- **Move everything into Postgres with a full web match-entry UI**: Out of scope and duplicates an existing auditable Markdown workflow that already verifies complex scoring rules.

## Consequences

- Next.js Server Components and the `/api/mcp` server read from one consistent database (`ap-southeast-1`, paired with Vercel Hobby single-region `sin1`).
- Recording a new Session only requires updating the Markdown ledger and running the idempotent CLI import—no redeploy needed.
- `players.id` must be `TEXT` (not `UUID`) because legacy records include `manual-*` identifiers.
- Designed strictly for **Vercel Hobby (Free)** + **Supabase Free**: single region (`["sin1"]`), stateless Streamable HTTP MCP (no Redis/KV), direct browser loading for Riot Data Dragon icons (bypassing Vercel Image Optimization quota), short server caching (`revalidate`) on public read pages, and a `/api/health` Cron job (`0 3 */3 * *`, within Hobby's ≤1/day cron rule) to prevent 7-day Supabase Free pause.
