import { z } from "zod";
import type { Match, MatchPlayer } from "@/lib/domain/types";
import { isValidIsoDate } from "@/lib/domain/time";

/*
 * The shape and the rules of an authored `session-reviews/<date>.json`: a Session Review
 * without `reviewedMatches` and `itemSource`, which the import fills in.
 */

const text = z.string();

const matchReview = z.strictObject({
  title: text,
  text,
  build: z.strictObject({ status: text, text }).optional(),
});

const playerReview = z.strictObject({
  title: text,
  summary: text,
  review: text,
  matches: z.record(z.string(), matchReview),
});

const reviewFile = z.strictObject({
  date: z.string().refine(isValidIsoDate, "not a date written YYYY-MM-DD"),
  basis: text.optional(),
  overview: z.array(text).optional(),
  players: z.record(z.string(), playerReview),
});

export type ReviewFile = z.infer<typeof reviewFile>;

const problemList = (problems: string[]): Error =>
  new Error(
    `The Session Review was not imported:\n${problems.map((p) => `  - ${p}`).join("\n")}`,
  );

export function parseReviewFile(source: string): ReviewFile {
  let raw: unknown;
  try {
    raw = JSON.parse(source);
  } catch (error) {
    throw problemList([`not valid JSON (${(error as Error).message})`]);
  }
  const parsed = reviewFile.safeParse(raw);
  if (!parsed.success) {
    throw problemList(
      parsed.error.issues.map(
        (issue) => `${issue.path.join(" > ") || "file"}: ${issue.message}`,
      ),
    );
  }
  return parsed.data;
}

/** The participants of a Session, keyed as the ledger names them, with their Match IDs. */
export function participantMatches(matches: Match[]): Map<string, string[]> {
  const played = (ref: string) =>
    matches
      .filter((m) => m.players.some((p: MatchPlayer) => p.id === ref))
      .map((m) => m.id);
  const refs = new Set(matches.flatMap((m) => m.players.map((p) => p.id)));
  return new Map([...refs].map((ref) => [ref, played(ref)]));
}

function participantProblems(
  ref: string,
  reviewed: string[],
  played: string[] | undefined,
  sessionIds: string[],
): string[] {
  if (!played) return [`${ref}: not a participant of this Session`];
  const wrong = reviewed
    .filter((id) => !played.includes(id))
    .map((id) =>
      sessionIds.includes(id)
        ? `${ref}: did not play ${id}`
        : `${ref}: ${id} is not a Match of this Session`,
    );
  // The site shows the Session summary only when every played Match has its review.
  const missing = played
    .filter((id) => !reviewed.includes(id))
    .map((id) => `${ref}: no review of ${id}`);
  return [...wrong, ...missing];
}

/** Where the file holds an empty text. */
function blankTexts(value: unknown, path: string[]): string[] {
  if (typeof value === "string") {
    return value.trim() ? [] : [`${path.join(" > ")}: missing text`];
  }
  return Object.entries(value ?? {}).flatMap(([key, child]) =>
    blankTexts(child, [...path, key]),
  );
}

/** Every way the file disagrees with the Matches of its date, all at once. */
export function assertFitsSession(file: ReviewFile, matches: Match[]): void {
  if (!matches.length) {
    throw problemList([`${file.date}: no Match was played on this date`]);
  }
  const sessionIds = matches.map((m) => m.id);
  const played = participantMatches(matches);
  const problems = [
    ...blankTexts(file, []),
    ...Object.entries(file.players).flatMap(([ref, review]) =>
      participantProblems(ref, Object.keys(review.matches), played.get(ref), sessionIds),
    ),
  ];
  if (problems.length) throw problemList(problems);
}
