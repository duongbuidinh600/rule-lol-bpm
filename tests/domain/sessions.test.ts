import { describe, expect, it } from "vitest";
import { groupSessions, sessionScores } from "@/lib/domain/sessions";
import { ledgerMatches, ledgerRoster } from "./real-ledger";

describe("Match history Sessions", () => {
  const sessions = groupSessions(ledgerMatches());

  it("groups Matches by Session date, newest first, in the order they were played", () => {
    expect(
      sessions.map((session) => [session.date, session.matches.map((m) => m.id)]),
    ).toEqual([
      ["2026-12-17", ["VN2-1675163109", "VN2-1675188370"]],
      ["2026-12-15", ["VN2-1673122202", "VN2-1673146530"]],
      ["2026-12-10", ["VN2-1667733540", "VN2-1667767677"]],
    ]);
  });

  it("marks a Session without closing standings as not finalized", () => {
    expect(groupSessions(ledgerMatches().slice(0, 3))[0]).toMatchObject({
      date: "2026-12-15",
      finalized: false,
    });
    expect(sessions.map((session) => session.finalized)).toEqual([true, true, true]);
  });

  it("gives each participant one grade and score per Match and a Session total", () => {
    const scores = sessionScores(sessions[0], ledgerRoster());
    const byName = new Map(scores.map((row) => [row.name, row]));

    expect(scores).toHaveLength(10);
    expect(byName.get("duongdayroyy#1838")).toEqual({
      id: "82ccf9ad-5ae3-5446-b38b-826148683dd4",
      name: "duongdayroyy#1838",
      tag: "duongbd",
      results: [
        expect.objectContaining({ matchId: "VN2-1675163109" }),
        expect.objectContaining({ matchId: "VN2-1675188370" }),
      ],
      total: 4.44,
    });
    // Totals equal the change of the ledger standings across the Session.
    expect(byName.get("Dont Lie Me#vn2")?.total).toBe(4.92);
    expect(byName.get("penaldo#haild")?.total).toBe(-4.4);
    expect(byName.has("HAShinichi#9193")).toBe(false);
  });

  it("orders participants by Session total", () => {
    const totals = sessionScores(sessions[0], ledgerRoster()).map((row) => row.total!);
    expect(totals).toEqual([...totals].sort((a, b) => b - a));
  });

  it("merges the Riot IDs of one Member into a single row", () => {
    const rows = sessionScores(sessions[2], ledgerRoster()).filter(
      (row) => row.tag === "minhnc",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].results.every((result) => result !== null)).toBe(true);
    expect(rows[0].total).toBe(-4.75);
  });

  it("leaves a gap for a Match the participant did not play", () => {
    const [first, second] = sessions[0].matches;
    const session = {
      ...sessions[0],
      matches: [{ ...first, players: first.players.slice(1) }, second],
    };
    const missing = first.players[0];
    const row = sessionScores(session, ledgerRoster()).find((candidate) =>
      candidate.results.some((result) => result === null),
    );
    expect(row?.results[0]).toBeNull();
    expect(row?.results[1]).toMatchObject({ matchId: second.id });
    expect(row?.name).toBe(missing.name);
  });
});
