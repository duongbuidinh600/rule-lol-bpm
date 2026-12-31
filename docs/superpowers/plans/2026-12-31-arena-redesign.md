# Arena redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Give every page the "Đấu trường" look and the new phone-first layouts.

**Architecture:** Swap tokens and fonts first, then rebuild each page's markup. Domain logic, data,
API and URLs stay as they are; the little new view logic is pure and tested.

**Tech Stack:** Next.js 15, React 19, Tailwind 4, Radix, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-31-arena-redesign-design.md`

## Global Constraints

- Colours: `#0b0e17` / `#141929` / `#1c2338` / `#2a3147`, text `#eef1f8` / `#9aa3bb`, accent and gain
  `#c8ff3d`, loss and Red `#ff6b7f`, Blue `#45d7ff`.
- Barlow Condensed 600/700 for headings, ranks, scores; Be Vietnam Pro for text; via `next/font`.
- No scoring, data, API, MCP, database or URL change; no new UI library; names shown as today.
- Every existing piece of information and action stays reachable.
- No horizontal scroll at 320px; touch targets at least 44px; contrast 4.5:1; skip link and focus ring.
- `npm run typecheck`, `npm test`, `npm run build` pass.

## Review Focus

- Fewer than 3 ranked players: no podium, ordinary rows.
- A Match with missing or repeated roles, or uneven teams: nobody disappears from the lane pairs.
- A statistic that is null or zero on both sides: no `NaN` width, value shows as missing.
- Long Riot IDs at 320px: truncated, no overflow.
- A Session not yet finalized: history still shows matches and marks it pending.

## Tasks

Each task ends with typecheck + tests green and one commit.

### Task 1: View helpers
- Create `src/lib/domain/arena-view.ts`, test `tests/domain/arena-view.test.ts`.
- `splitPodium<T>(rows: T[]): { podium: T[]; rest: T[] }`
- `lanePairs(match: Match): Array<{ role: string; blue?: MatchPlayer; red?: MatchPlayer }>`
- `versusShare(blue: number | null | undefined, red: number | null | undefined): { blue: number; red: number }`
- [ ] Failing tests for the Review Focus cases, implement, commit.

### Task 2: Theme, fonts, shell
- [ ] `globals.css`, `layout.tsx` (fonts, theme colour), drop background images and `.hero-arena`.
- [ ] Rename token `esports-violet` to `esports-accent`.
- [ ] `app-shell.tsx`: bottom navigation below 768px replaces the menu button; safe area; toast above it.
- [ ] Delete `dev-notice-dialog.tsx`; both sentences move to the foot of the Leaderboard.
- [ ] `ui/` primitives: 44px targets, pill buttons, flat cards. 404 and `pages/500.tsx`.

### Task 3: Leaderboard
- [ ] `components/leaderboard/podium.tsx`, `standings.tsx` (rows expand with `aria-expanded` on phones,
  full columns on wide screens); `app/page.tsx` in the spec's order; `SessionStandings` reuses them.

### Task 4: Match history
- [ ] Session selector (`?date=` keeps working), two match cards, star of the Session, +/- chart with
  grades linking to each person's analysis, downloads, pending badge.

### Task 5: Match detail
- [ ] Split score header; overview as lane pairs plus team comparison bars, with builds, spells, runes
  and all statistics on tap; statistics as lane duel cards with the score breakdown on tap.

### Task 6: Analysis, team split, players
- [ ] Player rail/strip and report; facing team cards with totals and gap (editor keeps its flow);
  rank card grid with unranked below, admin edit and assignment kept.

### Task 7: Rules dialog and verification
- [ ] Rules as step cards, full text unchanged.
- [ ] `npm run typecheck && npm test && npm run build`; screenshots of every page at 320, 390, 1440;
  check for horizontal overflow; push.
