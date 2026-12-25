/* What the Matches of one Session must add up to, and what carries over between them. */
import type { Match, SessionStanding } from "../types";
import { invalid } from "./markdown";
import { FINAL_STANDINGS, PENDING_STANDINGS } from "./match-block";

export interface Tally {
  /** The standings the current Session opened with, by participant reference. */
  opening: Map<string, SessionStanding>;
  /** Points of the current Session so far, in hundredths, by participant. */
  points: Map<string, number>;
  games: Map<string, number>;
  /** Every grade so far, oldest first, by participant. */
  forms: Map<string, string[]>;
}

export const emptyTally = (): Tally => ({
  opening: new Map(),
  points: new Map(),
  games: new Map(),
  forms: new Map(),
});

/** Checks the order of the Match, and opens a new Session when its date changes. */
export function openSession(
  tally: Tally,
  match: Match,
  last: Match | undefined,
  standingsStatus: string,
): Tally {
  const { id, date } = match;
  if (last && date < last.date) {
    throw new Error(`${id} nằm sai thứ tự ngày thi đấu`);
  }
  const isNewSession = date !== last?.date;
  if (isNewSession && last && !last.sessionStandings) {
    throw new Error(`Chưa chốt BXH cuối buổi ${last.date}`);
  }
  if (!isNewSession && last?.sessionStandings) {
    throw new Error(`${id} · Chỉ được chốt BXH ở trận cuối buổi ${date}`);
  }
  if (match.standings.length && standingsStatus !== FINAL_STANDINGS) {
    throw new Error(`${id} · Không ghi BXH giữa buổi`);
  }
  if (!isNewSession) return tally;
  return {
    ...tally,
    opening: new Map(last?.standings.map((p) => [p.id, p]) ?? []),
    points: new Map(),
  };
}

/** Adds the points and grades of the Match's participants. */
export function addPoints(tally: Tally, match: Match): Tally {
  const points = new Map(tally.points);
  const games = new Map(tally.games);
  const forms = new Map(tally.forms);
  for (const p of match.players) {
    if (p.delta == null) {
      throw new Error(`${match.id} · Thiếu điểm trận của ${p.name}`);
    }
    games.set(p.id, (games.get(p.id) ?? 0) + 1);
    points.set(p.id, (points.get(p.id) ?? 0) + Math.round(p.delta * 100));
    if (invalid(p.grade)) continue;
    forms.set(p.id, [...(forms.get(p.id) ?? []), p.grade]);
  }
  return { ...tally, points, forms, games };
}

/** The closing standings with rank movement and form, once they add up. */
export function closeStandings(tally: Tally, match: Match): SessionStanding[] {
  return match.standings
    .map((p) => {
      const before = tally.opening.get(p.id);
      if (p.attendance && p.games !== tally.games.get(p.id)) {
        throw new Error(`${match.id} · Sai số trận của ${p.name}`);
      }
      if (
        p.rankBefore !== (before?.rank ?? null) ||
        p.scoreBefore == null ||
        (before && p.scoreBefore !== before.score)
      ) {
        throw new Error(`${match.id} · Sai mốc đầu buổi của ${p.name}`);
      }
      const total =
        Math.round(p.scoreBefore * 100) + (tally.points.get(p.id) ?? 0);
      if (Math.round(p.score! * 100) !== total) {
        throw new Error(
          `${match.id} · Điểm cuối buổi của ${p.name} phải là ${total / 100}`,
        );
      }
      return {
        ...p,
        delta: p.rankBefore == null ? null : p.rankBefore - p.rank!,
        form: [...(tally.forms.get(p.id) ?? [])],
      };
    })
    .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
}

/** The tally after a stored history, whose Matches were checked when they were recorded. */
export function tallyHistory(matches: Match[]): Tally {
  return matches.reduce(
    (tally, match, i) =>
      addPoints(
        openSession(
          tally,
          match,
          matches[i - 1],
          match.sessionStandings ? FINAL_STANDINGS : PENDING_STANDINGS,
        ),
        match,
      ),
    emptyTally(),
  );
}
