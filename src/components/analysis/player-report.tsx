import { formatPoints, splitRiotId } from "@/lib/domain/format";
import { cn } from "@/lib/utils";
import { MatchCard } from "./match-card";
import { scoreTone } from "@/components/ui/score-tone";
import type { PersonView } from "./session-view";

function Story({ story }: { story: NonNullable<PersonView["story"]> }) {
  return (
    <section
      aria-labelledby="analysis-story-title"
      className="rounded-xl border border-esports-accent/30 bg-esports-accent/10 p-4 sm:p-6"
    >
      <p className="text-xs font-bold uppercase tracking-wider text-esports-accent">
        Nhìn lại cả buổi
      </p>
      <h3
        id="analysis-story-title"
        className="mt-2 text-lg font-semibold leading-snug"
      >
        {story.title}
      </h3>
      <p className="mt-3 max-w-3xl leading-7">{story.summary}</p>
      <div className="mt-4 border-t border-esports-accent/25 pt-4">
        <h4 className="text-sm font-semibold text-esports-accent">
          Điểm nên xem lại
        </h4>
        <p className="mt-2 max-w-3xl leading-7 text-esports-muted">
          {story.review}
        </p>
      </div>
      <p className="mt-4 text-xs text-esports-muted">
        Nhận xét từ thống kê cuối trận · Chưa xem diễn biến replay.
      </p>
    </section>
  );
}

/** One participant's Session: tally, authored review, then each Match. */
export function PlayerReport({ person }: { person: PersonView }) {
  const { main, tag } = splitRiotId(person.name);
  return (
    <div className="space-y-4">
      <section
        aria-label="Tổng kết cá nhân"
        className="flex items-center justify-between gap-4 rounded-2xl bg-[linear-gradient(105deg,color-mix(in_srgb,var(--color-esports-accent)_16%,var(--color-esports-panel)),var(--color-esports-panel)_75%)] p-4"
      >
        <div className="min-w-0">
          <h2 className="break-words font-display text-3xl font-bold uppercase leading-tight">
            {main}{" "}
            <span className="font-sans text-sm font-medium normal-case text-esports-accent">
              {person.tag ? `#${person.tag}` : tag}
            </span>
          </h2>
          <p className="mt-1 text-sm text-esports-muted">
            {person.matches.length} trận tham gia · {person.wins} thắng ·{" "}
            {person.losses} thua
          </p>
        </div>
        <p className="shrink-0 text-right">
          <span className="block text-xs text-esports-muted">
            Cộng/trừ buổi
          </span>
          <strong
            className={cn("font-display text-5xl tabular-nums", scoreTone(person.total))}
          >
            {formatPoints(person.total, { signed: true })}
          </strong>
        </p>
      </section>

      {person.story ? <Story story={person.story} /> : null}

      {!person.scoreDataComplete ? (
        <aside className="rounded-xl border border-esports-gold/30 bg-esports-gold/10 p-4 text-sm">
          <strong className="text-esports-gold">
            Điểm đã chốt · Chưa đủ dữ liệu kiểm chứng
          </strong>
          <p className="mt-1 leading-6 text-esports-muted">
            Sổ trận chưa lưu đủ thành phần tính điểm gốc. Thống kê dưới đây mô
            tả đóng góp; chưa xác định được chính xác lý do của từng mức
            cộng/trừ.
          </p>
        </aside>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-2">
        {person.matches.map((match) => (
          <MatchCard key={match.matchId} match={match} />
        ))}
      </div>
    </div>
  );
}
