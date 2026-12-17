import { derivePatch, getItemDataUrl } from "@/lib/riot-assets";
import { formatVietnamDate } from "./time";
import type {
  ItemSource,
  Match,
  MatchPlayer,
  MatchScoreParts,
  Member,
  Roster,
  SessionMatchReview,
  SessionPlayerReview,
  SessionReview,
} from "./types";

export type ReviewsInput =
  | SessionReview
  | Record<string, SessionReview>
  | null
  | undefined;

export type ProfilesInput =
  | Roster
  | {
      members?: Member[];
      list?: () => Member[];
      get?: (id: string) => Member | undefined;
      find?: (name: string) => Member | undefined;
    }
  | Member[]
  | null
  | undefined;

export interface AnalysisParticipantEntry {
  game: Match;
  person: MatchPlayer;
  index: number;
}

export interface AnalysisParticipant {
  id: string;
  name: string;
  tag: string;
  entries: AnalysisParticipantEntry[];
  total: number | null;
}

export interface PlayerMetrics {
  kda: string;
  kp: number | null;
  gold: number | null;
  goldShare: number | null;
  cs: number | null;
  csPerMinute: number | null;
  damage: number | null;
  damagePerMinute: number | null;
  damageShare: number | null;
  vision: number | null;
}

export interface ScoreAudit {
  complete: boolean;
  calculated: number | null;
  matches: boolean | null;
  performance: number | null;
  parts: Partial<MatchScoreParts>;
}

export interface PlayerMatchReport {
  own: PlayerMetrics;
  other: PlayerMetrics | null;
  opponent: MatchPlayer | null;
  remarks: string[];
  missing: string[];
  rows: Array<[string, string, string]>;
  audit: ScoreAudit;
  goldDifference: number | null;
}

const valid = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const normalized = (value: unknown): string =>
  String(value ?? "")
    .normalize("NFC")
    .trim()
    .toLocaleLowerCase("vi");

const esc = (value: unknown): string =>
  String(value ?? "").replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[c] ?? c;
  });

const fmt = (value: number | null | undefined, digits = 0): string =>
  valid(value)
    ? value.toLocaleString("vi-VN", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })
    : "—";

const signed = (value: number | null | undefined): string =>
  valid(value)
    ? `${value > 0 ? "+" : ""}${fmt(value, 2)}`.replace(/^-/, "−")
    : "—";

const fraction = (
  value: number | null | undefined,
  total: number | null | undefined,
  scale = 1,
): number | null =>
  valid(value) && valid(total) && total > 0 ? (value / total) * scale : null;

const difference = (
  left: number | null | undefined,
  right: number | null | undefined,
): number | null => (valid(left) && valid(right) ? left - right : null);

const sum = (values: Array<number | null | undefined>): number | null =>
  values.length && values.every(valid)
    ? values.reduce((a, b) => a + b, 0)
    : null;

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

function reviewForDate(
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

export function analysisLink(date: string, id = ""): string {
  const base = `/phan-tich/${encodeURIComponent(date)}`;
  return id ? `${base}?player=${encodeURIComponent(id)}` : base;
}

/**
 * Deterministic FNV-1a Source Fingerprint tying authored Session Reviews
 * to the exact underlying Match stats and loadouts.
 * Kept 100% verbatim in field order and serialization to legacy analysis.js.
 */
export function sourceFingerprint(game: Match): string {
  const source = JSON.stringify([
    game.id,
    game.date,
    game.version,
    game.winner,
    game.duration,
    game.kills?.blue,
    game.kills?.red,
    game.scoringRule,
    (game.players ?? [])
      .map((p) => [
        p.id,
        p.name,
        p.team,
        p.role,
        p.champion,
        p.kills,
        p.deaths,
        p.assists,
        p.opponent,
        p.grade,
        p.delta,
        p.stats?.gold,
        p.stats?.cs,
        p.stats?.damage,
        p.stats?.vision,
        p.loadout?.items?.map((item) => [item.name, item.src]),
        p.loadout?.roleItem
          ? [p.loadout.roleItem.name, p.loadout.roleItem.src]
          : null,
      ])
      .sort((a, b) =>
        String(a[0]) < String(b[0])
          ? -1
          : String(a[0]) > String(b[0])
            ? 1
            : 0,
      ),
  ]);
  let hash = 2166136261;
  for (let i = 0; i < source.length; i++) {
    hash = Math.imul(hash ^ source.charCodeAt(i), 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function matchCommentary(
  game: Match,
  person: Pick<MatchPlayer, "id">,
  reviews?: ReviewsInput,
): SessionMatchReview | null {
  const data = reviewForDate(reviews, game.date);
  if (
    !data ||
    data.date !== game.date ||
    data.reviewedMatches?.[game.id] !== sourceFingerprint(game)
  ) {
    return null;
  }
  return data.players[person.id]?.matches[game.id] ?? null;
}

export function sessionCommentary(
  selected: Pick<AnalysisParticipant, "entries">,
  reviews?: ReviewsInput,
): SessionPlayerReview | null {
  const entries = selected.entries;
  if (
    !entries.length ||
    !entries.every((e) => matchCommentary(e.game, e.person, reviews))
  ) {
    return null;
  }
  const data = reviewForDate(reviews, entries[0].game.date);
  if (!data) return null;
  const author = data.players[entries[0].person.id];
  if (
    !author ||
    !entries.every(
      (e) =>
        e.game.date === data.date && data.players[e.person.id] === author,
    ) ||
    entries.length !== Object.keys(author.matches).length
  ) {
    return null;
  }
  return author;
}

export function resolveItemSource(
  game: Pick<Match, "version">,
  review?: SessionReview | null,
): ItemSource | null {
  if (review?.itemSource?.url && review.itemSource.patch) {
    return review.itemSource;
  }
  if (game.version && /^\d+\.\d+/.test(game.version)) {
    return getItemDataUrl(derivePatch(game.version));
  }
  return null;
}

function resolveMember(
  person: Pick<MatchPlayer, "id" | "name" | "playerId">,
  profiles?: ProfilesInput,
): Member | undefined {
  if (!profiles) return undefined;
  if (Array.isArray(profiles)) {
    const targetName = normalized(person.name);
    const targetId = normalized(person.id);
    return profiles.find(
      (p) =>
        !p.archived &&
        (p.id === person.playerId ||
          p.id === person.id ||
          [p.sourceName, ...p.accounts].some(
            (name) => normalized(name) === targetName || normalized(name) === targetId,
          )),
    );
  }
  const profileObj = profiles as {
    members?: Member[];
    list?: () => Member[];
    get?: (id: string) => Member | undefined;
    find?: (name: string) => Member | undefined;
  };
  const members = profileObj.members ?? profileObj.list?.() ?? [];
  const byGet =
    (person.playerId ? profileObj.get?.(person.playerId) : undefined) ??
    profileObj.get?.(person.id);
  if (byGet) return byGet;
  const byFind = profileObj.find?.(person.name);
  if (byFind) return byFind;
  const targetName = normalized(person.name);
  return members.find(
    (p) =>
      !p.archived &&
      (p.id === person.playerId ||
        p.id === person.id ||
        [p.sourceName, ...p.accounts].some(
          (name) => normalized(name) === targetName,
        )),
  );
}

export function participants(
  matches: Match[],
  profiles?: ProfilesInput,
): AnalysisParticipant[] {
  const people = new Map<string, Omit<AnalysisParticipant, "total">>();
  for (const [index, game] of matches.entries()) {
    for (const person of game.players) {
      const profile = resolveMember(person, profiles);
      const id = profile?.id ?? person.id;
      if (!people.has(id)) {
        people.set(id, {
          id,
          name: profile?.accounts[0] ?? person.name,
          tag: profile?.tag ?? "",
          entries: [],
        });
      }
      people.get(id)!.entries.push({ game, person, index });
    }
  }
  return [...people.values()]
    .map((p) => ({ ...p, total: sum(p.entries.map((e) => e.person.delta)) }))
    .sort(
      (a, b) =>
        (b.total ?? -Infinity) - (a.total ?? -Infinity) ||
        a.name.localeCompare(b.name, "vi"),
    );
}

export function metrics(game: Match, person: MatchPlayer): PlayerMetrics {
  const team = game.players.filter((p) => p.team === person.team);
  const minutes = valid(game.duration) && game.duration > 0 ? game.duration / 60 : null;
  const involvement =
    valid(person.kills) && valid(person.assists)
      ? person.kills + person.assists
      : null;
  const teamKills = person.team ? game.kills?.[person.team] : null;
  return {
    kda: [person.kills, person.deaths, person.assists].every(valid)
      ? `${person.kills}/${person.deaths}/${person.assists}`
      : "—",
    kp: fraction(involvement, teamKills, 100),
    gold: person.stats?.gold ?? null,
    goldShare: fraction(
      person.stats?.gold,
      sum(team.map((p) => p.stats?.gold)),
      100,
    ),
    cs: person.stats?.cs ?? null,
    csPerMinute: fraction(person.stats?.cs, minutes),
    damage: person.stats?.damage ?? null,
    damagePerMinute: fraction(person.stats?.damage, minutes),
    damageShare: fraction(
      person.stats?.damage,
      sum(team.map((p) => p.stats?.damage)),
      100,
    ),
    vision: person.stats?.vision ?? null,
  };
}

export function audit(
  person: Pick<MatchPlayer, "scoreParts"> & { delta?: number | null },
): ScoreAudit {
  const parts: Partial<MatchScoreParts> = person.scoreParts ?? {};
  const complete = [
    parts.base,
    parts.result,
    parts.matchup,
    parts.multiplier,
  ].every(valid);
  const subtotal = complete
    ? (parts.base as number) + (parts.result as number) + (parts.matchup as number)
    : null;
  const adjusted =
    complete && subtotal !== null
      ? subtotal * (subtotal > 0 ? (parts.multiplier as number) : 1)
      : null;
  const afterPriority =
    complete && adjusted !== null ? adjusted + (parts.priority ?? 0) : null;
  const bounded =
    complete && afterPriority !== null
      ? Math.max(
          -2.5,
          parts.noUpperCap ? afterPriority : Math.min(2.5, afterPriority),
        )
      : null;
  const calculated =
    complete && bounded !== null
      ? parts.priority === undefined
        ? Math.round(bounded * 100) / 100
        : (Math.sign(bounded) * Math.round(Math.abs(bounded) * 100 + 1e-9)) / 100
      : null;
  const matches =
    complete && calculated !== null && valid(person.delta)
      ? Math.abs(calculated - person.delta) < 0.005
      : null;
  return {
    complete,
    calculated,
    matches,
    performance: valid(parts.performance) ? parts.performance : null,
    parts,
  };
}

export function report(game: Match, person: MatchPlayer): PlayerMatchReport {
  const opposing = game.players.filter(
    (p) => p.team !== person.team && normalized(p.role) === normalized(person.role),
  );
  const opponent =
    opposing.find(
      (p) => p.id === person.opponent || p.name === person.opponent,
    ) ?? (opposing.length === 1 ? opposing[0] : null);
  const own = metrics(game, person);
  const other = opponent ? metrics(game, opponent) : null;
  const remarks: string[] = [];

  if (
    valid(own.damage) &&
    game.players.every((p) => valid(p.stats?.damage)) &&
    own.damage ===
      Math.max(...game.players.map((p) => p.stats!.damage as number))
  ) {
    remarks.push(`Sát thương lên tướng cao nhất trận (${fmt(own.damage)}).`);
  } else if (valid(own.damageShare)) {
    remarks.push(
      `Đóng góp ${fmt(own.damageShare, 1)}% sát thương lên tướng của đội.`,
    );
  }
  if (valid(own.kp)) {
    remarks.push(`Tham gia ${fmt(own.kp, 1)}% số mạng hạ gục của đội.`);
  }
  if (opponent && valid(own.gold) && valid(other?.gold)) {
    const gap = own.gold - other.gold;
    remarks.push(
      gap === 0
        ? "Vàng cuối trận bằng đối thủ cùng vị trí."
        : `${gap > 0 ? "Nhiều" : "Ít"} hơn đối thủ cùng vị trí ${fmt(Math.abs(gap))} vàng ở cuối trận.`,
    );
  }

  const role = normalized(person.role);
  const missing: string[] = [];
  if (!opponent) {
    missing.push("Chưa xác định được đối thủ cùng vị trí.");
  }
  if (!person.utility && ["support", "rừng", "jungle"].includes(role)) {
    missing.push(
      "Chưa lưu khống chế, hồi máu, tạo khiên, thời gian nằm xuống và đóng góp mục tiêu cá nhân để phân tích đủ theo vị trí.",
    );
  }
  if (Object.values(own).some((value) => value === null || value === "—")) {
    missing.push("Một số chỉ số thiếu dữ liệu; ô trống được giữ là —.");
  }

  const rows: Array<[string, string, string]> = [
    ["K/D/A", own.kda, other?.kda ?? "—"],
    [
      "Tham gia hạ gục",
      valid(own.kp) ? `${fmt(own.kp, 1)}%` : "—",
      valid(other?.kp) ? `${fmt(other.kp, 1)}%` : "—",
    ],
    ["Vàng", fmt(own.gold), fmt(other?.gold)],
    [
      "Tỷ trọng vàng",
      valid(own.goldShare) ? `${fmt(own.goldShare, 1)}%` : "—",
      valid(other?.goldShare) ? `${fmt(other.goldShare, 1)}%` : "—",
    ],
    ["CS", fmt(own.cs), fmt(other?.cs)],
    ["CS/phút", fmt(own.csPerMinute, 2), fmt(other?.csPerMinute, 2)],
    ["Sát thương tướng", fmt(own.damage), fmt(other?.damage)],
    ["Sát thương/phút", fmt(own.damagePerMinute), fmt(other?.damagePerMinute)],
    [
      "Tỷ trọng sát thương",
      valid(own.damageShare) ? `${fmt(own.damageShare, 1)}%` : "—",
      valid(other?.damageShare) ? `${fmt(other.damageShare, 1)}%` : "—",
    ],
    ["Điểm tầm nhìn", fmt(own.vision), fmt(other?.vision)],
  ];

  if (person.utility) {
    const utilityLabels: Array<[keyof NonNullable<MatchPlayer["utility"]>, string]> = [
      ["cc", "Khống chế tướng (giây)"],
      ["heal", "Hồi máu đồng đội"],
      ["shield", "Tạo khiên cho đồng đội"],
      ["dead", "Nằm xuống (giây)"],
      ["epicDamage", "Sát thương lên quái sử thi"],
      ["epic", "Tham gia hạ quái sử thi"],
    ];
    for (const [key, label] of utilityLabels) {
      rows.push([
        label,
        fmt(person.utility[key]),
        fmt(opponent?.utility?.[key]),
      ]);
    }
  }

  return {
    own,
    other,
    opponent,
    remarks,
    missing,
    rows,
    audit: audit(person),
    goldDifference: difference(own.gold, other?.gold),
  };
}

export function scoreRows(person: MatchPlayer): Array<[string, string]> {
  const p = person.scoreParts ?? ({} as Partial<MatchScoreParts>);
  const rows: Array<[string, string]> = [
    [
      "Điểm hiệu suất",
      valid(p.performance)
        ? fmt(p.performance, 4) +
          (["Rừng", "Support"].includes(person.role) ? "/100" : "/10")
        : "Chưa lưu",
    ],
    ["Hạng đã chốt", person.grade || "Chưa lưu"],
    ["Điểm cơ sở", valid(p.base) ? signed(p.base) : "Chưa lưu"],
    ["Điểm thắng/thua", valid(p.result) ? signed(p.result) : "Chưa lưu"],
    ["Điểm đối đầu", valid(p.matchup) ? signed(p.matchup) : "Chưa lưu"],
    [
      "Hệ số vị trí",
      valid(p.multiplier) ? `×${fmt(p.multiplier, 2)}` : "Chưa lưu",
    ],
  ];
  if (p.priority) {
    rows.push(["Ưu tiên cuối BXH", signed(p.priority)]);
  }
  rows.push(["Điểm trận đã chốt", signed(person.delta)]);
  return rows;
}

export function scoreExplanation(person: MatchPlayer): string {
  const check = audit(person);
  if (!check.complete) {
    return "Chưa có đủ thành phần tính điểm gốc để kiểm chứng mức cộng/trừ. Chưa lưu không có nghĩa là 0; báo cáo giữ nguyên điểm đã chốt.";
  }
  const formula = `Cộng điểm cơ sở, thắng/thua và đối đầu. Nhân hệ số vị trí khi tổng dương${check.parts.priority ? ", rồi điều chỉnh theo ưu tiên cuối BXH" : ""}. Giới hạn ${check.parts.noUpperCap ? "điểm trừ ở −2,50" : "từ −2,50 đến +2,50"} và làm tròn hai chữ số.`;
  const status =
    check.matches === true
      ? "Khớp điểm đã chốt."
      : check.matches === false
        ? "Chênh lệch với điểm đã chốt, cần đối soát."
        : "Chưa có điểm đã chốt để đối soát.";
  return `Tính lại từ thành phần đã lưu: ${signed(check.calculated)}. ${status} Công thức: ${formula}${check.performance === null ? " Chưa lưu điểm hiệu suất để kiểm chứng hạng chữ." : ""}`;
}

export function markdown(
  matches: Match[],
  profiles?: ProfilesInput,
  reviews?: ReviewsInput,
): string {
  const cell = (text: unknown) =>
    String(text ?? "")
      .replace(/\|/g, "\\|")
      .replace(/[\r\n]+/g, " ");
  const date = matches[0]?.date;
  const activeReview = reviewForDate(reviews, date);
  const lines = [
    `# Phân tích cá nhân · ${formatVietnamDate(date)}`,
    "",
    "Nguồn: thống kê cuối trận và sổ điểm đã xác nhận. Các nhận xét mô tả đóng góp; không thay đổi điểm lịch sử. Thành phần chưa lưu không được coi là 0.",
    "",
  ];
  const overview = activeReview?.overview;
  if (overview) {
    lines.push(
      "## Tổng quan hai ván",
      "",
      ...overview.flatMap((paragraph) => [paragraph, ""]),
    );
  }
  for (const p of participants(matches, profiles)) {
    lines.push(
      `## ${cell(p.name)}${p.tag ? ` · #${cell(p.tag)}` : ""}`,
      "",
      `Cộng/trừ buổi: **${signed(p.total)}** · ${p.entries.length} trận.`,
      "",
    );
    const story = sessionCommentary(p, reviews);
    if (story) {
      lines.push(
        `**Nhìn lại cả buổi — ${cell(story.title)}**`,
        "",
        cell(story.summary),
        "",
        "**Điểm nên xem lại**",
        "",
        cell(story.review),
        "",
        "Nhận xét dựa trên thống kê cuối trận. Chưa xem diễn biến replay.",
        "",
      );
    }
    for (const { game, person, index } of p.entries) {
      const r = report(game, person);
      const spoken = matchCommentary(game, person, reviews);
      const gameReview = reviewForDate(reviews, game.date);
      const itemSource = resolveItemSource(game, gameReview);

      lines.push(
        `### Trận ${index + 1} · ${cell(person.champion)} · ${cell(person.role)}`,
        "",
        `Mã trận: ${cell(game.id)}. Hạng đã chốt: **${cell(person.grade)}**. Điểm trận: **${signed(person.delta)}**.`,
        "",
      );
      if (spoken) {
        lines.push(`**${cell(spoken.title)}**`, "", cell(spoken.text), "");
      } else {
        lines.push(...r.remarks.map((text) => `- ${text}`), "");
      }
      if (spoken?.build) {
        lines.push(
          `**Lên đồ — ${cell(spoken.build.status)}**`,
          "",
          cell(spoken.build.text),
          "",
        );
        if (itemSource) {
          lines.push(
            `[Dữ liệu trang bị Riot ${itemSource.patch}](${itemSource.url})`,
            "",
          );
        }
      }
      lines.push(
        `Đối thủ cùng vị trí: ${cell(r.opponent?.name ?? "Chưa xác định")}${r.opponent?.champion ? ` (${cell(r.opponent.champion)})` : ""}.`,
        "",
        "| Chỉ số | Người chơi | Đối thủ |",
        "|---|---:|---:|",
        ...r.rows.map((row) => `| ${row.map(cell).join(" | ")} |`),
        "",
        "**Giải thích điểm**",
        "",
        "| Thành phần | Giá trị |",
        "|---|---:|",
        ...scoreRows(person).map((row) => `| ${row.map(cell).join(" | ")} |`),
        "",
        scoreExplanation(person),
        "",
        `Phiên bản chấm: ${cell(game.scoringRule || "Chưa lưu")}.`,
        "",
        ...r.missing.map((text) => `- Dữ liệu cần bổ sung: ${text}`),
        "",
      );
    }
  }
  lines.push(
    "## Cách đọc và giới hạn",
    "",
    "Các chỉ số /phút dùng thời lượng toàn trận. CS gồm lính và quái rừng. Tham gia hạ gục tính trên số mạng của đội; tỷ trọng vàng và sát thương tính trong đội của từng người. Thiếu tử số hoặc tổng dữ liệu đội thì ghi —.",
    "",
    "So sánh là thống kê cuối trận, chưa xác định diễn biến đi đường. Cần replay để đánh giá mở giao tranh, bảo kê, quyết định mục tiêu và hoàn cảnh các lần chết. Mục tiêu đội chưa cho biết đóng góp của từng cá nhân. Hạng và điểm cũ cần phiên bản luật cùng dữ liệu gốc để kiểm chứng.",
    "",
  );
  return lines.join("\n");
}

function matchMarkup(
  entry: AnalysisParticipantEntry,
  reviews?: ReviewsInput,
): string {
  const { game, person, index } = entry;
  const r = report(game, person);
  const spoken = matchCommentary(game, person, reviews);
  const gameReview = reviewForDate(reviews, game.date);
  const itemSource = resolveItemSource(game, gameReview);
  const outcome =
    game.winner && person.team
      ? game.winner === person.team
        ? "Thắng"
        : "Thua"
      : "Chưa rõ kết quả";
  const opponentName = r.opponent?.name.split("#")[0] ?? "Chưa xác định";
  const deltaClass =
    (person.delta ?? 0) > 0
      ? "positive"
      : (person.delta ?? 0) < 0
        ? "negative"
        : "neutral";

  return `<article class="panel analysis-match">
      <header class="analysis-match-header">
        <div><a class="text-link" href="/tran/${encodeURIComponent(game.id)}/tong-quan">Trận ${index + 1}</a><span class="analysis-match-id">${esc(game.id)}</span></div>
        <span class="analysis-outcome ${outcome === "Thắng" ? "positive" : outcome === "Thua" ? "negative" : "neutral"}">${outcome}</span>
      </header>
      <div class="analysis-champion">
        ${person.portrait ? `<img src="${esc(person.portrait)}" alt="" width="44" height="44">` : ""}
        <div><h2>${esc(person.champion || "Chưa rõ tướng")}</h2><p>${esc(person.role || "Chưa rõ vị trí")} · ${valid(game.duration) ? `${Math.floor(game.duration / 60)}:${String(game.duration % 60).padStart(2, "0")}` : "Chưa rõ thời lượng"}</p></div>
        <div class="analysis-match-score"><span class="grade" data-grade="${esc(person.grade)}">${esc(person.grade || "—")}</span><strong class="${deltaClass}">${signed(person.delta)}</strong></div>
      </div>
      ${
        spoken
          ? `<section class="analysis-spoken"><h3>${esc(spoken.title)}</h3><p>${esc(spoken.text)}</p></section>`
          : `<ul class="analysis-observations">${r.remarks.map((text) => `<li>${esc(text)}</li>`).join("") || "<li>Chưa đủ thống kê để nhận xét màn trình diễn.</li>"}</ul>`
      }
      ${
        spoken?.build
          ? `<section class="analysis-build-review"><h3>Lên đồ <span>${esc(spoken.build.status)}</span></h3><p>${esc(spoken.build.text)}</p>${itemSource ? `<a href="${esc(itemSource.url)}" target="_blank" rel="noopener noreferrer">Đối chiếu dữ liệu Riot · ${esc(itemSource.patch)}</a>` : ""}</section>`
          : ""
      }
      <details class="analysis-stats-details"${spoken ? "" : " open"}><summary>Xem chỉ số đối chiếu<span>Bạn và ${esc(opponentName)}</span></summary>
      <div class="table-scroll"><table class="analysis-table" aria-label="So sánh cùng vị trí trận ${index + 1}">
        <thead><tr><th scope="col">Chỉ số</th><th scope="col" class="n">Bạn</th><th scope="col" class="n">${esc(opponentName)}<small>${esc(r.opponent?.champion || "Đối thủ")}</small></th></tr></thead>
        <tbody>${r.rows.map(([label, left, right]) => `<tr><th scope="row">${label}</th><td class="n">${left}</td><td class="n">${right}</td></tr>`).join("")}</tbody>
      </table></div></details>
      <details class="analysis-score-details"><summary>Giải thích điểm <span>${r.audit.complete ? "Đối soát phép tính" : "Thiếu bảng tính gốc"}</span></summary>
        <dl>${scoreRows(person).map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>
        <p>${esc(scoreExplanation(person))}</p><p class="analysis-rule">Phiên bản chấm: ${esc(game.scoringRule || "Chưa lưu")}</p>
      </details>
      ${r.missing.length ? `<div class="analysis-missing"><strong>Dữ liệu cần bổ sung</strong><ul>${r.missing.map((text) => `<li>${esc(text)}</li>`).join("")}</ul></div>` : ""}
    </article>`;
}

export function renderAnalysisHtml(
  matches: Match[],
  selectedId?: string | null,
  profiles?: ProfilesInput,
  reviews?: ReviewsInput,
): string {
  const people = participants(matches, profiles);
  const selected = selectedId
    ? people.find((p) => p.id === selectedId)
    : people[0];
  const date = matches[0]?.date;
  if (!selected) {
    return `<section class="panel empty"><h1 id="page-title" tabindex="-1">Chưa có báo cáo cho người chơi này</h1><a class="text-link" href="${analysisLink(date ?? "")}">Về danh sách phân tích</a></section>`;
  }
  const wins = selected.entries.filter(
    (e) => e.game.winner && e.game.winner === e.person.team,
  ).length;
  const losses = selected.entries.filter(
    (e) => e.game.winner && e.game.winner !== e.person.team,
  ).length;
  const story = sessionCommentary(selected, reviews);
  const overview = reviewForDate(reviews, date)?.overview;
  const complete = selected.entries.every((e) => {
    const check = audit(e.person);
    return check.complete && check.performance !== null;
  });
  const totalClass =
    (selected.total ?? 0) > 0
      ? "positive"
      : (selected.total ?? 0) < 0
        ? "negative"
        : "neutral";

  return `<section class="section-top"><div><h1 id="page-title" tabindex="-1">Phân tích cá nhân</h1><p>${formatVietnamDate(date)} · ${matches.length} trận · ${people.length} người chơi</p></div></section>
      ${overview ? `<details class="panel analysis-method"><summary>Diễn biến và chênh lệch hai đội</summary>${overview.map((paragraph) => `<p>${esc(paragraph)}</p>`).join("")}</details>` : ""}
      <div class="panel analysis-selector"><label for="analysis-player">Người chơi</label><select id="analysis-player">${people.map((p) => `<option value="${esc(p.id)}"${p.id === selected.id ? " selected" : ""}>${esc(p.name.split("#")[0])}${p.tag ? ` · #${esc(p.tag)}` : ""} · ${signed(p.total)}</option>`).join("")}</select></div>
      <section class="analysis-summary" aria-label="Tổng kết cá nhân"><div><h2>${esc(selected.name.split("#")[0])}${selected.tag ? ` <span>#${esc(selected.tag)}</span>` : ""}</h2><p>${selected.entries.length} trận tham gia · ${wins} thắng${selected.entries.length - wins ? ` · ${losses} thua` : ""}</p></div><div class="analysis-total"><span>Cộng/trừ buổi</span><strong class="${totalClass}">${signed(selected.total)}</strong></div></section>
      ${story ? `<section class="panel analysis-story" aria-labelledby="analysis-story-title"><p class="analysis-story-label">Nhìn lại cả buổi</p><h2 id="analysis-story-title">${esc(story.title)}</h2><p class="analysis-story-text">${esc(story.summary)}</p><div class="analysis-review"><h3>Điểm nên xem lại</h3><p>${esc(story.review)}</p></div><p class="analysis-editor-note">Nhận xét từ thống kê cuối trận · Chưa xem diễn biến replay.</p></section>` : ""}
      ${!complete ? `<aside class="analysis-notice"><strong>Điểm đã chốt · Chưa đủ dữ liệu kiểm chứng</strong><p>Sổ trận chưa lưu đủ thành phần tính điểm gốc. Thống kê dưới đây mô tả đóng góp; chưa xác định được chính xác lý do của từng mức cộng/trừ.</p></aside>` : ""}
      <div class="analysis-matches">${selected.entries.map((entry) => matchMarkup(entry, reviews)).join("")}</div>`;
}
