import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { selectPerson } from "@/components/analysis/select-person";
import { buildSessionView } from "@/components/analysis/session-view";
import { prepareSeedBundle } from "@/lib/cli/seed";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import type { Match, Roster, SessionReview } from "@/lib/domain/types";

const fixture = <T>(name: string): T =>
  JSON.parse(
    readFileSync(path.resolve(process.cwd(), "tests/fixtures", name), "utf8"),
  ) as T;

const games = fixture<Match[]>("legacy-history.json");
const roster = fixture<Roster>("legacy-players.json");
const reviews = fixture<Record<string, SessionReview>>("legacy-reviews.json");

/** A fresh copy of one Session, so that a test may edit it. */
const session = (date: string) =>
  structuredClone(games.filter((game) => game.date === date));

describe("Personal analysis view of a Session", () => {
  it("lists the Match results and every participant by Session total", () => {
    const view = buildSessionView(session("2026-12-10"), roster, null)!;

    expect(view.date).toBe("2026-12-10");
    expect(view.matches).toEqual([
      {
        id: "VN2-1667733540",
        number: 1,
        winner: "blue",
        killsBlue: 44,
        killsRed: 21,
        duration: 27 * 60 + 15,
      },
      {
        id: "VN2-1667767677",
        number: 2,
        winner: "red",
        killsBlue: 28,
        killsRed: 38,
        duration: 29 * 60 + 42,
      },
    ]);

    expect(view.people).toHaveLength(10);
    const totals = view.people.map((person) => person.total!);
    expect(totals).toEqual([...totals].sort((a, b) => b - a));
    expect(
      view.people.find((person) => person.name === "Dont Lie Me#vn2")?.total,
    ).toBe(-1.5);
  });

  it("merges the Riot IDs of one Member and tallies wins and losses", () => {
    const day = session("2026-12-10");
    const second = day[1].players.find((p) => p.name === "Dont Lie Me#vn2")!;
    second.id = "Second#vn2";
    second.name = "Second#vn2";
    const owner = roster.members.find((m) =>
      m.accounts.includes("Dont Lie Me#vn2"),
    )!;
    const linked: Roster = {
      ...roster,
      members: roster.members.map((m) =>
        m.id === owner.id
          ? { ...m, accounts: [...m.accounts, "Second#vn2"] }
          : m,
      ),
    };

    const view = buildSessionView(day, linked, null)!;
    expect(view.people).toHaveLength(10);
    const merged = view.people.find((person) => person.id === owner.id)!;
    expect(merged.refs).toEqual(["Dont Lie Me#vn2", "Second#vn2"]);
    expect(merged.matches.map((match) => match.matchId)).toEqual([
      "VN2-1667733540",
      "VN2-1667767677",
    ]);
    expect([merged.wins, merged.losses]).toEqual([0, 2]);
  });

  const personNamed = (date: string, name: string, day = session(date)) =>
    buildSessionView(day, roster, null)!.people.find(
      (person) => person.name === name,
    )!;

  it("compares each Match with the lane opponent", () => {
    const [first] = personNamed("2026-12-10", "Dont Lie Me#vn2").matches;

    expect(first).toMatchObject({
      number: 1,
      champion: "Viktor",
      role: "Mid",
      duration: 27 * 60 + 15,
      outcome: "loss",
      grade: "B",
      delta: -0.73,
      opponentName: "DOI LA BE KHO#9268",
    });
    expect(first.rows.map(([label]) => label)).toEqual([
      "K/D/A",
      "Tham gia hạ gục",
      "Vàng",
      "Tỷ trọng vàng",
      "CS",
      "CS/phút",
      "Sát thương tướng",
      "Sát thương/phút",
      "Tỷ trọng sát thương",
      "Điểm tầm nhìn",
    ]);
    expect(first.rows).toContainEqual(["Vàng", "11.202", "12.492"]);
    expect(first.observations).toContain(
      "Sát thương lên tướng cao nhất trận (37.663).",
    );
  });

  it("adds the utility metrics when the Match recorded them", () => {
    const [first] = personNamed("2026-12-15", "Dont Lie Me#vn2").matches;
    expect(first.rows.map(([label]) => label)).toContain("Hồi máu đồng đội");
  });

  it("keeps a missing stat blank instead of counting it as 0", () => {
    const day = session("2026-12-10");
    day[0].players.find((p) => p.name === "Dont Lie Me#vn2")!.stats!.damage =
      null;
    const [first] = personNamed("2026-12-10", "Dont Lie Me#vn2", day).matches;

    expect(first.rows.find(([label]) => label === "Sát thương tướng")?.[1]).toBe(
      "—",
    );
    expect(first.missing).toContain(
      "Một số chỉ số thiếu dữ liệu; ô trống được giữ là —.",
    );
  });

  it("reconciles the saved score parts with the finalized delta", () => {
    const unsaved = personNamed("2026-12-10", "Dont Lie Me#vn2");
    expect(unsaved.matches[0].audit.status).toBe("unverified");
    expect(unsaved.scoreDataComplete).toBe(false);

    const saved = personNamed("2026-12-17", "Dont Lie Me#vn2");
    expect(saved.matches[0].audit.status).toBe("match");
    expect(saved.matches[0].audit.rows).toContainEqual([
      "Điểm trận đã chốt",
      "+2,42",
    ]);
    expect(saved.matches[0].audit.explanation).toContain("Khớp điểm đã chốt.");
    expect(saved.scoreDataComplete).toBe(true);

    const day = session("2026-12-17");
    day[0].players.find((p) => p.name === "Dont Lie Me#vn2")!.delta = 1;
    const changed = personNamed("2026-12-17", "Dont Lie Me#vn2", day);
    expect(changed.matches[0].audit.status).toBe("mismatch");
  });

  const reviewed = (date: string, name: string, day = session(date)) => {
    const view = buildSessionView(day, roster, reviews[date])!;
    return {
      view,
      person: view.people.find((person) => person.name === name)!,
    };
  };

  it("shows the authored Session Review while every reviewed Match is unchanged", () => {
    const { view, person } = reviewed("2026-12-17", "Dont Lie Me#vn2");

    expect(view.overview).toEqual(reviews["2026-12-17"].overview);
    const authored = reviews["2026-12-17"].players["Dont Lie Me#vn2"];
    expect(person.story).toEqual({
      title: authored.title,
      summary: authored.summary,
      review: authored.review,
    });
    expect(person.matches[0].commentary).toEqual({
      title: authored.matches["VN2-1675163109"].title,
      text: authored.matches["VN2-1675163109"].text,
    });
  });

  it("finds the review of a Member by the participant reference", () => {
    const { person } = reviewed("2026-12-17", "Tiên kiếm Yone#VN22");

    expect(person.id).toBe("cad80700-5391-56f3-8e38-3e7a7a917552");
    expect(person.story?.title).toBe(
      reviews["2026-12-17"].players["Cao Minh (MinhNC)"].title,
    );
  });

  it("links a build review to the item data of its own Session", () => {
    const [first] = reviewed("2026-12-15", "Dont Lie Me#vn2").person.matches;

    expect(first.build?.text).toBe(
      reviews["2026-12-15"].players["Dont Lie Me#vn2"].matches["VN2-1673122202"]
        .build?.text,
    );
    expect(first.build?.source).toEqual({
      patch: "16.24.1",
      url: "https://ddragon.leagueoflegends.com/cdn/16.24.1/data/vi_VN/item.json",
    });
  });

  it("hides what a changed Match made stale and keeps the computed observations", () => {
    const day = session("2026-12-17");
    day[0].players.find((p) => p.name === "Dont Lie Me#vn2")!.stats!.damage = 1;
    const { view, person } = reviewed("2026-12-17", "Dont Lie Me#vn2", day);

    expect(view.overview).toEqual([]);
    expect(person.story).toBeNull();
    expect(person.matches[0].commentary).toBeNull();
    expect(person.matches[0].build).toBeNull();
    expect(person.matches[0].observations.length).toBeGreaterThan(0);
    // Each Match is bound to its own Source Fingerprint.
    expect(person.matches[1].commentary).not.toBeNull();
  });

  it("hides the Session overview when a reviewed Match is missing", () => {
    const day = session("2026-12-17").slice(0, 1);
    expect(
      buildSessionView(day, roster, reviews["2026-12-17"])!.overview,
    ).toEqual([]);
  });

  it("hides an overview that no Source Fingerprint vouches for", () => {
    const unbound = { ...reviews["2026-12-17"], reviewedMatches: {} };
    expect(
      buildSessionView(session("2026-12-17"), roster, unbound)!.overview,
    ).toEqual([]);
  });

  it("has nothing to show for a date without Matches", () => {
    expect(buildSessionView([], roster, null)).toBeNull();
  });
});

describe("Choosing the participant from ?player=", () => {
  const { people } = buildSessionView(session("2026-12-17"), roster, null)!;
  const yone = people.find((person) => person.name === "Tiên kiếm Yone#VN22")!;

  it("starts with the highest Session total when nobody is asked for", () => {
    expect(selectPerson(people, null)).toBe(people[0]);
    expect(selectPerson(people, "")).toBe(people[0]);
  });

  it("finds a Member by ID, or by the participant reference of an old link", () => {
    expect(selectPerson(people, "cad80700-5391-56f3-8e38-3e7a7a917552")).toBe(
      yone,
    );
    expect(selectPerson(people, "Cao Minh (MinhNC)")).toBe(yone);
  });

  it("does not guess an unknown participant", () => {
    expect(selectPerson(people, "nobody#000")).toBeNull();
  });
});

describe("The three historical Sessions as they are imported and seeded", () => {
  it.each([
    ["2026-12-10", "unverified"],
    ["2026-12-15", "match"],
    ["2026-12-17", "match"],
  ])("%s has a complete personal review for everyone", async (date, audit) => {
    const bundle = await prepareSeedBundle();
    const { matches } = parseLedgerMarkdown(
      readFileSync(
        path.resolve(process.cwd(), "lich-su-bang-xep-hang-lol.md"),
        "utf8",
      ),
    );
    const day = matches.filter((game) => game.date === date);
    const view = buildSessionView(
      day,
      bundle.roster,
      bundle.sessionReviews.find((review) => review.date === date)!,
    )!;
    const standings = day.at(-1)!.standings;

    expect(view.people).toHaveLength(10);
    for (const person of view.people) {
      expect(person.story, person.name).not.toBeNull();
      expect(person.matches).toHaveLength(2);
      for (const match of person.matches) {
        expect(match.commentary, person.name).not.toBeNull();
        // 10/12 was recorded without score parts, so only its totals can be checked.
        expect(match.audit.status, person.name).toBe(audit);
      }
      const standing = standings.find((row) => person.refs.includes(row.id))!;
      expect(Math.round(person.total! * 100), person.name).toBe(
        Math.round(standing.score! * 100) -
          Math.round(standing.scoreBefore! * 100),
      );
    }
  });
});
