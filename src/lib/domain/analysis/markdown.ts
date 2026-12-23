/* The Session analysis as a Markdown file to download. */
import { formatVietnamDate } from "../time";
import type { Match, SessionMatchReview, SessionPlayerReview } from "../types";
import { signed } from "./numbers";
import {
  participants,
  type AnalysisParticipant,
  type AnalysisParticipantEntry,
  type ProfilesInput,
} from "./participants";
import { report, type PlayerMatchReport } from "./report";
import { scoreExplanation, scoreRows } from "./scoring";
import {
  matchCommentary,
  resolveItemSource,
  reviewForDate,
  sessionCommentary,
  type ReviewsInput,
} from "./session-review";

const INTRODUCTION =
  "Nguồn: thống kê cuối trận và sổ điểm đã xác nhận. Các nhận xét mô tả đóng góp; không thay đổi điểm lịch sử. Thành phần chưa lưu không được coi là 0.";

const LIMITS = [
  "## Cách đọc và giới hạn",
  "",
  "Các chỉ số /phút dùng thời lượng toàn trận. CS gồm lính và quái rừng. Tham gia hạ gục tính trên số mạng của đội; tỷ trọng vàng và sát thương tính trong đội của từng người. Thiếu tử số hoặc tổng dữ liệu đội thì ghi —.",
  "",
  "So sánh là thống kê cuối trận, chưa xác định diễn biến đi đường. Cần replay để đánh giá mở giao tranh, bảo kê, quyết định mục tiêu và hoàn cảnh các lần chết. Mục tiêu đội chưa cho biết đóng góp của từng cá nhân. Hạng và điểm cũ cần phiên bản luật cùng dữ liệu gốc để kiểm chứng.",
  "",
];

/** Text that fits in one line and one table cell. */
const cell = (text: unknown) =>
  String(text ?? "")
    .replace(/\|/g, "\\|")
    .replace(/[\r\n]+/g, " ");

const tableRows = (rows: string[][]) =>
  rows.map((row) => `| ${row.map(cell).join(" | ")} |`);

function storyLines(story: SessionPlayerReview): string[] {
  return [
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
  ];
}

/** The written remarks about one Match, or the computed ones without a review. */
function remarkLines(
  match: Match,
  spoken: SessionMatchReview | null,
  computed: string[],
  reviews: ReviewsInput,
): string[] {
  if (!spoken) return [...computed.map((text) => `- ${text}`), ""];
  const lines = [`**${cell(spoken.title)}**`, "", cell(spoken.text), ""];
  if (!spoken.build) return lines;
  const source = resolveItemSource(match, reviewForDate(reviews, match.date));
  return [
    ...lines,
    `**Lên đồ — ${cell(spoken.build.status)}**`,
    "",
    cell(spoken.build.text),
    "",
    ...(source ? [`[Dữ liệu trang bị Riot ${source.patch}](${source.url})`, ""] : []),
  ];
}

function comparisonLines(r: PlayerMatchReport): string[] {
  const champion = r.opponent?.champion ? ` (${cell(r.opponent.champion)})` : "";
  return [
    `Đối thủ cùng vị trí: ${cell(r.opponent?.name ?? "Chưa xác định")}${champion}.`,
    "",
    "| Chỉ số | Người chơi | Đối thủ |",
    "|---|---:|---:|",
    ...tableRows(r.rows),
    "",
  ];
}

function matchLines(
  { match, person, index }: AnalysisParticipantEntry,
  reviews: ReviewsInput,
): string[] {
  const r = report(match, person);
  const spoken = matchCommentary(match, person, reviews);
  return [
    `### Trận ${index + 1} · ${cell(person.champion)} · ${cell(person.role)}`,
    "",
    `Mã trận: ${cell(match.id)}. Hạng đã chốt: **${cell(person.grade)}**. Điểm trận: **${signed(person.delta)}**.`,
    "",
    ...remarkLines(match, spoken, r.remarks, reviews),
    ...comparisonLines(r),
    "**Giải thích điểm**",
    "",
    "| Thành phần | Giá trị |",
    "|---|---:|",
    ...tableRows(scoreRows(person)),
    "",
    scoreExplanation(person),
    "",
    `Phiên bản chấm: ${cell(match.scoringRule || "Chưa lưu")}.`,
    "",
    ...r.missing.map((text) => `- Dữ liệu cần bổ sung: ${text}`),
    "",
  ];
}

function participantLines(
  p: AnalysisParticipant,
  reviews: ReviewsInput,
): string[] {
  const story = sessionCommentary(p, reviews);
  return [
    `## ${cell(p.name)}${p.tag ? ` · #${cell(p.tag)}` : ""}`,
    "",
    `Cộng/trừ buổi: **${signed(p.total)}** · ${p.entries.length} trận.`,
    "",
    ...(story ? storyLines(story) : []),
    ...p.entries.flatMap((entry) => matchLines(entry, reviews)),
  ];
}

export function markdown(
  matches: Match[],
  profiles?: ProfilesInput,
  reviews?: ReviewsInput,
): string {
  const date = matches[0]?.date;
  const overview = reviewForDate(reviews, date)?.overview;
  return [
    `# Phân tích cá nhân · ${formatVietnamDate(date)}`,
    "",
    INTRODUCTION,
    "",
    ...(overview
      ? ["## Tổng quan buổi đấu", "", ...overview.flatMap((text) => [text, ""])]
      : []),
    ...participants(matches, profiles).flatMap((p) => participantLines(p, reviews)),
    ...LIMITS,
  ].join("\n");
}
