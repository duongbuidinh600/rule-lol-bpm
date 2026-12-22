import { z } from "zod";

/** Also bounds the work fuzzy suggestions can cost on a public endpoint. */
const identifierSchema = z
  .string()
  .max(100, "each player identifier must be at most 100 characters");

export const IDENTIFIER_HELP =
  "Each entry identifies one Member by id, name, tag, or Riot ID (GameName#TAG). " +
  "Matching is exact apart from letter case and a leading '#'; Vietnamese accents must be right. " +
  "Anything that does not match exactly one Member comes back with candidates, so pass what the user wrote instead of correcting it yourself.";

export function identifierListSchema(rangeMessage: string, min: number) {
  return z.array(identifierSchema).min(min, rangeMessage).max(20, rangeMessage);
}

const RECENT_MATCHES_MESSAGE =
  "recentMatches must be a whole number from 1 to 10";

export const recentMatchesSchema = z
  .number()
  .int(RECENT_MATCHES_MESSAGE)
  .min(1, RECENT_MATCHES_MESSAGE)
  .max(10, RECENT_MATCHES_MESSAGE)
  .optional()
  .describe(
    "How many of each Member's latest Matches to include, 1 to 10 (default 6).",
  );
