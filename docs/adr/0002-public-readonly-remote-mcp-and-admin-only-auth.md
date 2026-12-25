# Public read-only Remote MCP at `/api/mcp` with Admin-only web authentication

> Amended by [ADR 0004](0004-token-protected-admin-mcp-records-matches.md): Matches can also be recorded over a second MCP server that requires a token.

All public reads and the Remote MCP server (stateless Streamable HTTP via `mcp-handler` at `/api/mcp`) operate without authentication; MCP exposes four read-only tools (`list_members`, `get_member_details`, `get_daily_lineup`, `prepare_team_split`) focused strictly on internal BPM LoL custom-match data (excluding Team Fund, archived Members, and external Riot solo-queue rank) so agents perform primary team-balance analysis using detailed Member Profiles with the Slot rule as a Reference Split. Authentication is strictly limited to Admin web mutations (editing Members, confirming Daily Lineups in `slots` or `custom` mode, recording Team Fund entries) via Supabase Auth (`Email + Password`, public signups disabled, `app_metadata.role = "admin"`) stored in `HttpOnly` cookies, with RLS blocking direct `anon`/`authenticated` writes.

## Considered Options

- **Authenticated MCP with a `confirm_daily_lineup` write tool**: Requires issuing and rotating separate agent credentials (Bearer tokens or OAuth) and risks an agent overwriting an official Daily Lineup.
- **Deterministic slot-only MCP**: Prevents agents from balancing teams using roles, champion pools, recent form, and post-match reviews.
- **Local stdio MCP CLI**: Forces every user or agent host to install Node and hold database credentials locally instead of connecting to one shared URL.
- **Single shared `ADMIN_PASSWORD` env var**: Avoids Supabase Auth but prevents per-admin accountability (`updated_by`) on fund and lineup mutations.

## Consequences

- Any AI agent (Claude, Cursor, Antigravity, group bots) connects to one URL with zero credential setup, receives rich internal Member Profiles plus a Reference Split, and never depends on external Riot solo-queue rank.
- Thursday exception: the server verifies the minimum score gap among all 126 partitions, breaking ties by fewest teammate pairs repeated from Tuesday. Admins select ten Members with official scores and confirm the result. The Daily Lineup includes a frozen score table.
- On other days, Admins can still apply an agent-recommended split on `/chia-team` by swapping Members between Blue and Red before confirming (`mode: "custom"`), keeping the confirmed Daily Lineup authoritative without distorting Slot labels.
- Admin writes remain strictly gated behind Supabase Auth + server-side validation + atomic Postgres RPCs (`revision` optimistic locking).
