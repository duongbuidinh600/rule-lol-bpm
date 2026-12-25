# BPM LoL

Internal 5v5 Summoner's Rift custom-match ranking, post-match analysis, team-splitting, and team-fund domain for the BPM LoL group.

## Language

### People & Identity

**Member**:
A real person in the BPM LoL group with one canonical profile, optional group tag, preferred roles, and zero or more linked Riot IDs.
_Avoid_: User, account, player profile

**Riot ID**:
A League of Legends in-game identifier in `GameName#TAG` format linked to at most one active Member.
_Avoid_: Account, summoner name, handle

**Unassigned Account**:
A Riot ID recorded from match history or detached from a Member that is waiting for an admin to link it to an active Member.
_Avoid_: Orphan account, pending player

**Admin**:
An authenticated group organizer permitted to edit Members, confirm the Daily Lineup, record Team Fund entries, and record Matches.
_Avoid_: Moderator, operator, superuser

### Matches & Ranking

**Session**:
A single match day in Vietnam time (`Asia/Ho_Chi_Minh`) during which all matches share the same opening Leaderboard snapshot and ranks update once at the end.
_Avoid_: Day, event, round

**Match**:
One recorded 5v5 custom game identified by a unique match code (such as `VN2-1675188370`) with ten participants, team objectives, and per-player scores.
_Avoid_: Game, round

**Open Session**:
The latest Session while it has recorded Matches but no closing Leaderboard; its Matches can still be corrected, and ranks have not moved yet.
_Avoid_: Pending session, draft session

**Ledger Entry**:
The Markdown block of one Match in `lich-su-bang-xep-hang-lol.md`. A Match recorded over MCP keeps its entry in the database until it is exported to that file.
_Avoid_: Match log, record

**Leaderboard**:
The continuous, non-resetting group ranking ordered by final score after the current attendance penalty. Each closing carries the raw cumulative score forward and recalculates the penalty once. The reference is the rounded mean match count of Members who played at least 80% of all finalized Matches.
_Avoid_: Standings table, rank list

**Official Rank**:
A Member's confirmed internal position on the latest finalized BPM LoL Leaderboard; used for scoring, matchup adjustments, bottom-three priority, and reference team splitting. Never refers to external Riot solo-queue rank.
_Avoid_: Confirmed rank, real rank, solo-queue rank

**Estimated Rank**:
An admin-assigned positive integer internal rank for a Member who has no Official Rank yet; used only for team splitting and never for match scoring or priority.
_Avoid_: Provisional rank, temporary rank, elo

**Member Profile**:
A Member's aggregated internal custom-match record—including preferred roles, internal Leaderboard standing, win rate, recent grade form, per-role/champion averages, recent Matches, and latest Session Review—used by AI agents to analyze team balance without referencing external Riot solo-queue rank.
_Avoid_: Player dossier, scouting report

**Bottom-Three Priority**:
The score adjustment applied from 17/12/2026 to the bottom three Members of the full opening Leaderboard (including absent Members), removing the `+2.50` upper cap while keeping the `−2.50` floor.
_Avoid_: Underdog bonus, comeback boost

**Session Review**:
Authored Vietnamese performance and build commentary for a Session, bound to each Match's statistics via its Source Fingerprint.
_Avoid_: Commentary, analysis note

**Source Fingerprint**:
The deterministic FNV-1a hash of a Match's core stats and loadouts used to hide stale Session Reviews whenever underlying match statistics change.
_Avoid_: Checksum, stats hash

### Team Splitting & Fund

**Slot**:
A rank-ordered position from `1` to `10` assigned among the ten chosen Members for a match day (`Blue`: `1·3·6·8·10`, `Red`: `2·4·5·7·9`, with `1·3·5·8·10` and `1·4·6·7·10` preserved for historical display).
_Avoid_: Seed, pick

**Reference Split**:
The deterministic 5v5 assignment produced on Thursdays by score balance, otherwise by the Slot rule (`1·3·6·8·10` vs `2·4·5·7·9`), returned alongside Member Profiles in MCP as a baseline for agent analysis.
_Avoid_: Hard split, auto team

**Team Proposal**:
A non-persisted 5v5 split computed for ten chosen Members—by the Thursday score rule or, on other days, the Slot rule or analysis of Member Profiles—before an Admin confirms a Daily Lineup.
_Avoid_: Draft lineup, preview team

**Daily Lineup**:
The single admin-confirmed 5v5 split persisted for a specific Session date (`Asia/Ho_Chi_Minh`) and publicly visible to the group, recorded as either `slots` mode (Slot rule) or `custom` mode (a Thursday score split with a frozen `balance` snapshot, or a manual swap on other days).
_Avoid_: Published team, saved roster

**Team Fund**:
The group's shared VND balance tracked as an append-only ledger of Fund Entries with non-negative balance enforcement.
_Avoid_: Group wallet, treasury

**Fund Entry**:
An immutable income, expense, or balance-set record on the Team Fund ledger carrying a monotonic revision, delta, resulting balance, and reason.
_Avoid_: Transaction, fund log
