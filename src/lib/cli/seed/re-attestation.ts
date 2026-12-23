import { sourceFingerprint } from "@/lib/domain/analysis";
import type { Match, MatchPlayer, SessionReview } from "@/lib/domain/types";
import { derivePatch, getItemDataUrl } from "@/lib/riot-assets";
import type { SkippedReview } from "./types";

const DDRAGON_ITEM_URL_REGEX =
  /^https:\/\/ddragon\.leagueoflegends\.com\/cdn\/\d+\.\d+\.\d+\/img\/item\/.+\.png$/;

/** The ledger no longer holds the Matches that the legacy review was written for. */
class LedgerCorrectedError extends Error {}

function nonSrcFingerprintPayload(match: Match): string {
  return JSON.stringify([
    match.id,
    match.date,
    match.version,
    match.winner ?? null,
    match.duration ?? null,
    match.kills?.blue ?? null,
    match.kills?.red ?? null,
    match.scoringRule,
    (match.players ?? [])
      .map((p) => [
        p.id,
        p.name,
        p.team ?? null,
        p.role,
        p.champion,
        p.kills ?? null,
        p.deaths ?? null,
        p.assists ?? null,
        p.opponent ?? null,
        p.grade,
        p.delta ?? null,
        p.stats?.gold ?? null,
        p.stats?.cs ?? null,
        p.stats?.damage ?? null,
        p.stats?.vision ?? null,
        p.loadout?.items?.map((item) => item.name) ?? null,
        p.loadout?.roleItem ? p.loadout.roleItem.name : null,
      ])
      .sort((a, b) =>
        String(a[0]) < String(b[0]) ? -1 : String(a[0]) > String(b[0]) ? 1 : 0,
      ),
  ]);
}

function hasAnyBuildReview(review: SessionReview): boolean {
  for (const playerReview of Object.values(review.players ?? {})) {
    for (const matchReview of Object.values(playerReview.matches ?? {})) {
      if (matchReview.build) return true;
    }
  }
  return false;
}

/** Refuses an item image that does not come from the Data Dragon CDN. */
function assertCdnItems(player: MatchPlayer, matchId: string): void {
  const items = (player.loadout?.items ?? []).map((item) => ({
    label: "item",
    src: item.src,
  }));
  const roleItem = player.loadout?.roleItem;
  const all = roleItem
    ? [...items, { label: "roleItem", src: roleItem.src }]
    : items;
  for (const { label, src } of all) {
    if (!src || !DDRAGON_ITEM_URL_REGEX.test(src)) {
      throw new Error(
        `Re-attestation failed: non-CDN ${label} URL "${src ?? ""}" in ${matchId}.`,
      );
    }
  }
}

/** The parsed Match, once it is proven to be the Match that was reviewed. */
function verifyReviewedMatch(
  matchId: string,
  expectedLegacyHash: string,
  legacyMatch: Match | undefined,
  parsedMatch: Match | undefined,
  date: string,
): Match {
  if (!legacyMatch) {
    throw new Error(
      `Re-attestation failed: legacy history missing match ${matchId} referenced by review ${date}.`,
    );
  }
  const actualLegacyHash = sourceFingerprint(legacyMatch);
  if (actualLegacyHash !== expectedLegacyHash) {
    throw new Error(
      `Re-attestation failed: legacy fingerprint mismatch for ${matchId} (expected ${expectedLegacyHash}, got ${actualLegacyHash}).`,
    );
  }
  if (!parsedMatch) {
    throw new LedgerCorrectedError(
      `Re-attestation failed: parsed Markdown ledger missing match ${matchId}.`,
    );
  }
  if (
    nonSrcFingerprintPayload(legacyMatch) !==
    nonSrcFingerprintPayload(parsedMatch)
  ) {
    throw new LedgerCorrectedError(
      `Re-attestation failed: non-src fields diverged between legacy history and parsed Markdown for ${matchId}.`,
    );
  }
  for (const player of parsedMatch.players) assertCdnItems(player, matchId);
  return parsedMatch;
}

function reAttestReview(
  date: string,
  review: SessionReview,
  legacyById: ReadonlyMap<string, Match>,
  parsedById: ReadonlyMap<string, Match>,
): SessionReview {
  const verified = Object.entries(review.reviewedMatches ?? {}).map(
    ([matchId, expectedLegacyHash]) =>
      verifyReviewedMatch(
        matchId,
        expectedLegacyHash,
        legacyById.get(matchId),
        parsedById.get(matchId),
        date,
      ),
  );
  const reAttested: SessionReview = {
    ...structuredClone(review),
    date: review.date || date,
    reviewedMatches: Object.fromEntries(
      verified.map((match) => [match.id, sourceFingerprint(match)]),
    ),
  };
  if (reAttested.itemSource || !hasAnyBuildReview(reAttested)) {
    return reAttested;
  }
  const version = verified.find((match) => match.version)?.version ?? "";
  return {
    ...reAttested,
    itemSource: getItemDataUrl(derivePatch(version)),
  };
}

/**
 * Re-attests the legacy Session Reviews against the parsed ledger:
 * 1. Verifies each legacy Match's sourceFingerprint matches the legacy review hash.
 * 2. Verifies every non-`src` field of the parsed Markdown Match equals the legacy Match.
 * 3. Verifies every parsed loadout item/roleItem URL points to Riot Data Dragon CDN.
 * 4. Computes and stores the all-CDN sourceFingerprint in `reviewedMatches` and
 *    populates missing `itemSource` on sessions containing build reviews (e.g. 2026-12-15).
 */
export function reAttestSessionReviews(
  legacyReviews: Record<string, SessionReview>,
  legacyHistory: Match[],
  parsedLedgerMatches: Match[],
): SessionReview[] {
  const legacyById = new Map(legacyHistory.map((m) => [m.id, m]));
  const parsedById = new Map(parsedLedgerMatches.map((m) => [m.id, m]));
  return Object.keys(legacyReviews)
    .sort()
    .map((date) =>
      reAttestReview(date, legacyReviews[date], legacyById, parsedById),
    );
}

/**
 * Re-attests date by date: a corrected ledger leaves out the review it no longer
 * matches, instead of stopping the seed of everything else.
 */
export function reAttestWhatStillFits(
  legacyReviews: Record<string, SessionReview>,
  legacyHistory: Match[],
  parsedLedgerMatches: Match[],
): { sessionReviews: SessionReview[]; skippedReviews: SkippedReview[] } {
  const results = Object.keys(legacyReviews)
    .sort()
    .map((date) => {
      try {
        const [review] = reAttestSessionReviews(
          { [date]: legacyReviews[date] },
          legacyHistory,
          parsedLedgerMatches,
        );
        return { review };
      } catch (error) {
        if (!(error instanceof LedgerCorrectedError)) throw error;
        return { skipped: { date, reason: error.message } };
      }
    });
  return {
    sessionReviews: results.flatMap((result) => result.review ?? []),
    skippedReviews: results.flatMap((result) => result.skipped ?? []),
  };
}
