import { describe, expect, it } from "vitest";
import {
  confirmationRequest,
  publishedOrder,
  restoreDraft,
  serializeDraft,
  splitTeams,
  staleReason,
  startDraft,
  swapMembers,
  toggleMember,
  type LineupDraft,
} from "@/components/team-split/lineup-draft";
import type { RankedMember } from "@/lib/domain/types";

/** Twelve active Members in rank order: p1 is the highest. */
const ranked: RankedMember[] = Array.from({ length: 12 }, (_, index) => ({
  id: `p${index + 1}`,
  name: `Player ${index + 1}`,
  tag: "",
  rank: index + 1,
  estimated: false,
  score: null,
  games: 0,
}));

const tenIds = ranked.slice(0, 10).map((member) => member.id);

function draft(overrides: Partial<LineupDraft> = {}): LineupDraft {
  return {
    open: true,
    step: "arrange",
    selectedIds: tenIds,
    blueIds: null,
    seen: { date: "2026-12-22", revision: 0 },
    ...overrides,
  };
}

function sides(value: LineupDraft) {
  const teams = splitTeams(ranked, value)!;
  return {
    mode: teams.mode,
    blueSlots: teams.blueSlots,
    blue: teams.blue.map((player) => player.id),
    red: teams.red.map((player) => player.id),
  };
}

const slotSplit = {
  mode: "slots",
  blueSlots: [1, 3, 6, 8, 10],
  blue: ["p1", "p3", "p6", "p8", "p10"],
  red: ["p2", "p4", "p5", "p7", "p9"],
};

describe("splitTeams and swapMembers", () => {
  it("applies the Slot rule by rank, whatever order the Members were picked in", () => {
    expect(sides(draft({ selectedIds: [...tenIds].reverse() }))).toEqual(
      slotSplit,
    );
  });

  it("has no teams until ten Members are picked", () => {
    expect(splitTeams(ranked, draft({ selectedIds: tenIds.slice(1) }))).toBeNull();
  });

  it("becomes custom after a swap, keeping each team in rank order", () => {
    const swapped = swapMembers(ranked, draft(), "p1", "p9");

    expect(sides(swapped)).toEqual({
      mode: "custom",
      blueSlots: null,
      blue: ["p3", "p6", "p8", "p9", "p10"],
      red: ["p1", "p2", "p4", "p5", "p7"],
    });
  });

  it("is in slots mode again once swaps lead back to the Slot split", () => {
    // Two swaps away, then two swaps back through other pairs.
    const back = [
      ["p1", "p2"],
      ["p3", "p4"],
      ["p2", "p3"],
      ["p4", "p1"],
    ].reduce(
      (current, [first, second]) =>
        swapMembers(ranked, current, first, second),
      draft(),
    );

    expect(sides(back)).toEqual(slotSplit);
    expect(back.blueIds).toBeNull();
  });

  it("changes nothing when both Members are on the same team", () => {
    expect(sides(swapMembers(ranked, draft(), "p1", "p3"))).toEqual(slotSplit);
  });

  it("drops the swaps when the picked Members change", () => {
    const swapped = swapMembers(ranked, draft(), "p1", "p2");
    const changed = toggleMember(toggleMember(swapped, "p10"), "p11");

    expect(sides(changed)).toMatchObject({ mode: "slots" });
    expect(changed.selectedIds).toContain("p11");
  });

  it("does not take an eleventh Member", () => {
    expect(toggleMember(draft(), "p11").selectedIds).toEqual(tenIds);
  });
});

describe("confirmationRequest", () => {
  it("sends the date and revision the Admin saw with the Slot preset", () => {
    const seen = { date: "2026-12-22", revision: 4 };

    expect(confirmationRequest(ranked, draft({ seen }))).toEqual({
      date: "2026-12-22",
      revision: 4,
      mode: "slots",
      blueSlots: [1, 3, 6, 8, 10],
      blue: slotSplit.blue,
      red: slotSplit.red,
    });
  });

  it("sends no preset for a swapped split", () => {
    const swapped = swapMembers(ranked, draft(), "p1", "p2");

    expect(confirmationRequest(ranked, swapped)).toMatchObject({
      mode: "custom",
      blueSlots: null,
      blue: ["p2", "p3", "p6", "p8", "p10"],
    });
  });

  it("has nothing to send without ten Members", () => {
    expect(confirmationRequest(ranked, draft({ selectedIds: [] }))).toBeNull();
  });
});

describe("saved draft", () => {
  const active = new Set(ranked.map((member) => member.id));

  it("survives a reload, swaps included", () => {
    const swapped = swapMembers(ranked, draft(), "p1", "p2");

    expect(restoreDraft(serializeDraft(swapped), active)).toEqual(swapped);
  });

  it("drops Members who were archived since it was saved", () => {
    const saved = serializeDraft(swapMembers(ranked, draft(), "p1", "p2"));
    const stillActive = new Set([...active].filter((id) => id !== "p3"));

    expect(restoreDraft(saved, stillActive)).toEqual(
      draft({
        step: "pick",
        selectedIds: tenIds.filter((id) => id !== "p3"),
        blueIds: null,
      }),
    );
  });

  it.each([
    ["nothing saved", null],
    ["broken JSON", "{"],
    ["another shape", JSON.stringify({ players: [] })],
    ["ids that are not text", JSON.stringify({ ...draft(), selectedIds: [1] })],
    ["no date", JSON.stringify({ ...draft(), seen: { revision: 0 } })],
  ])("is ignored when there is %s", (_case, saved) => {
    expect(restoreDraft(saved, active)).toBeNull();
  });
});

describe("staleReason", () => {
  const seen = { date: "2026-12-22", revision: 1 };

  it.each([
    ["nothing changed", { date: "2026-12-22", revision: 1 }, null],
    ["another Admin confirmed", { date: "2026-12-22", revision: 2 }, "new-lineup"],
    ["midnight passed", { date: "2026-12-23", revision: 0 }, "new-day"],
    ["midnight passed at the same revision", { date: "2026-12-23", revision: 1 }, "new-day"],
  ])("when %s", (_case, current, reason) => {
    expect(staleReason(seen, current)).toBe(reason);
  });
});

describe("startDraft", () => {
  const active = new Set(ranked.map((member) => member.id));
  const today = "2026-12-22";

  it("starts empty when today has no lineup", () => {
    expect(startDraft(null, today, active)).toEqual(
      draft({ step: "pick", selectedIds: [] }),
    );
  });

  const published = {
    blue: [],
    red: [],
    memberIds: ["p2", "p3", "p5", "p8", "p10", "p1", "p4", "p6", "p7", "p9"],
    revision: 2,
  };

  it("starts from today's custom lineup with its sides", () => {
    const started = startDraft(
      { ...published, mode: "custom", blueSlots: null },
      today,
      active,
    );

    expect(started.seen).toEqual({ date: today, revision: 2 });
    expect(sides(started)).toMatchObject({
      mode: "custom",
      blue: ["p2", "p3", "p5", "p8", "p10"],
    });
  });

  it("starts from a slots lineup with the Slot rule again", () => {
    const started = startDraft(
      { ...published, mode: "slots", blueSlots: [1, 4, 6, 7, 10] },
      today,
      active,
    );

    expect(started.selectedIds).toEqual(published.memberIds);
    expect(started.blueIds).toBeNull();
  });
});

describe("publishedOrder", () => {
  const lineup = {
    blue: ["A", "B", "C", "D", "E"],
    red: ["F", "G", "H", "I", "J"],
    memberIds: ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"],
    revision: 1,
  };

  it("puts a slots lineup back in Slot order using its own preset", () => {
    const order = publishedOrder({
      ...lineup,
      mode: "slots",
      blueSlots: [1, 4, 6, 7, 10],
    })!;

    expect(order.map((p) => p.slot)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(order.map((p) => p.name).join("")).toBe("AFGBHCDIJE");
    expect(order.slice(0, 2)).toEqual([
      { slot: 1, id: "a", name: "A", team: "blue" },
      { slot: 2, id: "f", name: "F", team: "red" },
    ]);
  });

  it("gives a custom lineup no Slot numbers", () => {
    expect(
      publishedOrder({ ...lineup, mode: "custom", blueSlots: null }),
    ).toBeNull();
  });
});
