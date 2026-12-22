/* Which authored Session Review still applies to the Matches it was written for. */
import { derivePatch, getItemDataUrl } from "@/lib/riot-assets";
import type {
  ItemSource,
  Match,
  MatchPlayer,
  SessionMatchReview,
  SessionPlayerReview,
  SessionReview,
} from "../types";
import { sourceFingerprint } from "./fingerprint";
import type { AnalysisParticipant } from "./participants";

export type ReviewsInput =
  | SessionReview
  | Record<string, SessionReview>
  | null
  | undefined;

function isSessionReview(value: unknown): value is SessionReview {
  return (
    typeof value === "object" &&
    value !== null &&
    "date" in value &&
    typeof (value as SessionReview).date === "string" &&
    "players" in value &&
    typeof (value as SessionReview).players === "object"
  );
}

export function reviewForDate(
  reviews: ReviewsInput,
  date: string | undefined,
): SessionReview | null {
  if (!reviews || !date) return null;
  if (isSessionReview(reviews)) {
    return reviews.date === date ? reviews : null;
  }
  const found = reviews[date];
  return found && found.date === date ? found : null;
}

export function matchCommentary(
  match: Match,
  person: Pick<MatchPlayer, "id">,
  reviews?: ReviewsInput,
): SessionMatchReview | null {
  const data = reviewForDate(reviews, match.date);
  if (
    !data ||
    data.date !== match.date ||
    data.reviewedMatches?.[match.id] !== sourceFingerprint(match)
  ) {
    return null;
  }
  return data.players[person.id]?.matches[match.id] ?? null;
}

export function sessionCommentary(
  selected: Pick<AnalysisParticipant, "entries">,
  reviews?: ReviewsInput,
): SessionPlayerReview | null {
  const entries = selected.entries;
  if (
    !entries.length ||
    !entries.every((e) => matchCommentary(e.match, e.person, reviews))
  ) {
    return null;
  }
  const data = reviewForDate(reviews, entries[0].match.date);
  if (!data) return null;
  const author = data.players[entries[0].person.id];
  if (
    !author ||
    !entries.every(
      (e) =>
        e.match.date === data.date && data.players[e.person.id] === author,
    ) ||
    entries.length !== Object.keys(author.matches).length
  ) {
    return null;
  }
  return author;
}

export function resolveItemSource(
  match: Pick<Match, "version">,
  review?: SessionReview | null,
): ItemSource | null {
  if (review?.itemSource?.url && review.itemSource.patch) {
    return review.itemSource;
  }
  if (match.version && /^\d+\.\d+/.test(match.version)) {
    return getItemDataUrl(derivePatch(match.version));
  }
  return null;
}
