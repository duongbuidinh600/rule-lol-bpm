# Token-protected Admin MCP at `/api/mcp/admin` that records Matches

An agent may now add Matches and close a Session, which updates the Leaderboard. It does so on a second MCP server, `/api/mcp/admin`, that requires `Authorization: Bearer <MCP_ADMIN_TOKEN>`. The public server of [ADR 0002](0002-public-readonly-remote-mcp-and-admin-only-auth.md) stays read-only and open. This ADR replaces the part of ADR 0002 that rejected any write over MCP, for Matches only: the Daily Lineup, Members, and Team Fund still change only on the website.

The agent sends the raw end-of-game statistics of a replay. The server alone works out performance, grades, points, and ranks, from `luat-cham-diem-lol.md`. Each result is written as a ledger entry and read back through the existing ledger parser, scoring validators, and score audit before it is stored.

[ADR 0001](0001-supabase-postgres-with-markdown-import.md) stays in force: the Markdown ledger is the auditable source. A Match recorded over MCP keeps its ledger entry in `matches.ledger_entry` until it reaches the file. `npm run export-ledger` adds the missing Matches of closed Sessions and never overwrites a Match that is already there, because a person may have corrected it. The history import refuses to run while an entry is missing from the ledger, even with `--allow-removal`, and clears the entries once they are in it.

## Considered Options

- **Write tools on the public server, shown only with a token**: One address, but a mistake in the check would open writes to everyone, and public clients would see an unstable tool list.
- **OAuth through Supabase Auth**: Says who recorded a Match and works with clients that cannot send a header. Needs an authorization server and consent pages for a handful of Admins.
- **The agent sends grades or points**: Simple, but a language model would then apply the rules.
- **The agent only drafts, and an Admin approves on the website**: Safest, but needs a new page. The preview code only proves that nothing changed since the preview. That a person agreed rests on the approval prompt of their MCP client.
- **The server commits to the GitHub repository**: Keeps the ledger current by itself, but needs a GitHub credential on the server, and every push to `main` deploys the old website.

## Consequences

- Whoever has the token can add Matches, remove Matches of the open Session, and close a Session. It is one shared secret: changing it on Vercel and deploying again locks everyone out, and the database does not say who recorded a Match.
- Recording a Match and closing a Session need the code of a preview, which stands for the exact input and the history it was scored with. Removing a Match needs no code. `save_session_match` and `remove_session_match` check the history version again under the import's lock.
- A closed Session cannot be changed over MCP. Corrections, Matches of earlier days, and ties in the bottom three (section 7 of the rules) go through the Markdown ledger. For a tie, `npm run export-ledger -- --include-open` hands the open Session to the ledger.
- The scoring rules now exist twice: in `luat-cham-diem-lol.md` for people and in `src/lib/domain/scoring/` for the server. A rule change must update both.
- The scoring is tested against the real replays of 15/12, 17/12, and 22/12/2026. All 60 grades agree with the ledger.
