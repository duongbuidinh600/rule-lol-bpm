const content = document.querySelector("#content");
const skipLink = document.querySelector(".skip");
const rules = document.querySelector("#rules-dialog");
const developmentDialog = document.querySelector("#development-dialog");
const games = window.BPM_HISTORY || [];
const runePreview = document.querySelector("#rune-preview");
const runeData = window.BPM_RUNE_DATA || { paths: {}, shardRows: [], icons: {} };

const locale = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const counts = new Intl.NumberFormat("vi-VN");
const roleNames = { TOP: "Top", JUNGLE: "Rừng", MID: "Mid", ADC: "ADC", SUPPORT: "Support" };
const sideNames = { blue: "Đội Xanh", red: "Đội Đỏ" };
const counterIcons = {
  kills: '<path d="m3.5 3.5 4.2.8 11 11-2.5 2.5L5.1 6.7l-1.6-3.2Zm11.8 15.7 3.9-3.9m-1.8 1.8 3.1 3.1M20.5 3.5l-.8 4.2-3.1 3.1M3.5 20.5l5.6-5.6m-1.6 4-2.6-2.6"/>',
  tower: '<path d="M4 21h16M7 21l1.5-9h7l1.5 9M6 4h3v3h2V4h2v3h2V4h3v5l-2.5 3h-7L6 9V4Zm6 13v4"/>',
  dragon: '<path d="M3.5 15 7 9l1-5 3.5 3 3-2 1 4 5 2-1 4-4 2-2 3-4-1-4 .5 1.5-3.5L3.5 15Z"/><path d="m12 10 1 .5m4 3 2-1"/>',
  baron: '<path d="m3 5 4.5 3L9 3l3 4 3-4 1.5 5L21 5l-2 8-3.5 6h-7L5 13 3 5Zm5 7 2 1m6-1-2 1m-4 3h4"/>',
  herald: '<path d="M2.5 12c2.8-4.4 6-6 9.5-6s6.7 1.6 9.5 6c-2.8 4.4-6 6-9.5 6s-6.7-1.6-9.5-6Z"/><path d="m12 8.5 2.5 3.5-2.5 3.5-2.5-3.5L12 8.5Z"/>',
  grubs: '<ellipse cx="12" cy="6.6" rx="3" ry="3.5"/><ellipse cx="6.2" cy="15.7" rx="3" ry="4"/><ellipse cx="17.8" cy="15.7" rx="3" ry="4"/>',
  elder: '<path d="M3 9 9 11l3-8 3 8 6-2-4 9H7L3 9Zm5 12h8"/>',
  gold: '<ellipse cx="11.5" cy="6.8" rx="7" ry="3.3"/><path d="M4.5 6.8v4.4c0 1.8 3.1 3.3 7 3.3s7-1.5 7-3.3V6.8M4.5 11.2v4.4c0 1.8 3.1 3.3 7 3.3s7-1.5 7-3.3v-4.4"/>',
  cs: '<path d="M12 21V4m0 9c-1.2-4.1-4.2-5.6-7-5.8.7 4.2 3.1 6.1 7 6.8m0 3c1.2-4.1 4.2-5.6 7-5.8-.7 4.2-3.1 6.1-7 6.8M12 9c1.3-3.3 3.3-4.5 5-5"/>',
  damage: '<path d="m13 2-8 11h6l-.5 9L19 10h-6l.5-8Z"/>',
  vision: '<path d="M2.5 12C5.4 7.9 8.7 6 12 6s6.6 1.9 9.5 6c-2.9 4.1-6.2 6-9.5 6S5.4 16.1 2.5 12Z"/><circle cx="12" cy="12" r="2.6"/>'
};
const objectiveCounters = [
  ["tru", "Trụ", "tower"], ["rong", "Rồng", "dragon"], ["baron", "Baron", "baron"],
  ["su_gia", "Sứ Giả", "herald"], ["bo_hu_khong", "Bọ Hư Không", "grubs"], ["rong_ngan_tuoi", "Rồng Ngàn Tuổi", "elder"]
];
const roleOrder = Object.values(roleNames).map(role => role.toLocaleLowerCase("vi"));
const displayRole = role => roleNames[role?.toUpperCase()] || role || "—";
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
));
const number = value => typeof value === "number" && Number.isFinite(value);
const signClass = value => value > 0 ? "positive" : value < 0 ? "negative" : "neutral";
const points = (value, sign = true) => number(value)
  ? `${value > 0 && sign ? "+" : ""}${locale.format(value).replace(/^-/, "−")}`
  : "—";
const dateLabel = value => /^\d{4}-\d{2}-\d{2}$/.test(value || "")
  ? value.split("-").reverse().join("/")
  : value || "Chưa rõ ngày";
const duration = value => number(value) ? `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}` : "—";
const overviewPath = "/tong-quan";
const statsPath = "/thong-ke";
const matchPrefix = "/tran/";
const gameLink = (id, tab = "overview") => `${matchPrefix}${encodeURIComponent(id)}${tab === "stats" ? statsPath : overviewPath}`;
const historyLink = date => date ? `#lich-su/${encodeURIComponent(date)}` : "#lich-su";
const inReverse = list => list.slice().reverse();

function status() {
  return games.length ? '<span class="status-tag official">Đang phát triển</span>'
      : '<span class="status-tag">Chờ chốt trận đầu</span>';
}

function formatName(name) {
  const [main, ...tag] = name.split("#");
  return { main, tag: tag.length ? `#${tag.join("#")}` : "" };
}

function playerName(person, { note = "", useFirstAccount = false, showChampion = false, showLevel = false, awardKind = "", setupIcons = "" } = {}) {
  const profile = window.bpmPlayers.get(person.memberId) ?? window.bpmPlayers.find(person.name);
  const displayName = useFirstAccount ? profile?.accounts[0] ?? person.name : person.name;
  const { main, tag } = formatName(displayName);
  const pending = person.pending && !profile;
  const owner = person.pending && profile ? profile.name : "";
  const memberTag = profile?.tag ? `<span class="member-tag">#${esc(profile.tag)}</span>` : "";
  const subtitle = memberTag ? note : [note || tag, owner].filter(Boolean).join(" · ");
  const initials = main.split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join("").toLocaleUpperCase("vi");
  const tone = Array.from(main).reduce((sum, c) => sum + c.codePointAt(0), 0) % 5;
  const portrait = showChampion && person.portrait;
  const level = showLevel && person.loadout?.level > 0 ? person.loadout.level : null;
  return `<span class="player">
    <span class="avatar${portrait ? " champion-portrait" : ""}" data-tone="${tone}" aria-hidden="true">${esc(initials)}${portrait ? `<img src="${esc(portrait)}" alt="" width="38" height="38">` : ""}${level ? `<small class="champion-level">${level}</small>` : ""}</span>
    ${setupIcons}
    <span><span class="player-name"${awardKind ? ` data-award="${awardKind}"` : ""}>${esc(main)}${awardKind ? ` ${awardBadge(awardKind, " player-award")}` : ""}</span>
    ${subtitle || pending || memberTag ? `<span class="player-sub">${esc(subtitle)}${pending ? ' <span class="pending">· Chờ xác minh</span>' : ""} ${memberTag}</span>` : ""}${level ? `<span class="visually-hidden">Cấp ${level}</span>` : ""}</span>
  </span>`;
}

function gradeLabel(value) {
  return value ? `<span class="grade" data-grade="${esc(value)}">${esc(value)}</span>` : "—";
}

function awarded(game, id) {
  return game.players.find(p => p.id === id);
}

function awardBadge(kind, extraClass = "") {
  return kind ? `<span class="award-badge${extraClass}" data-award="${kind}">${kind.toUpperCase()}</span>` : "";
}

function matchTally(game) {
  return number(game.kills?.blue) && number(game.kills?.red)
    ? `<strong class="score-pair">${game.kills.blue} <span class="score-dash" aria-hidden="true">–</span><span class="visually-hidden"> đến </span> ${game.kills.red}</strong>`
    : "";
}

function matchCard(game, label) {
  const mvp = awarded(game, game.mvp);
  const tally = matchTally(game);
  const score = tally
    ? `<span class="card-score card-scoreline">
         <span class="blue ${game.winner === "blue" ? "winning-label" : ""}">Xanh</span>
         ${tally}
         <span class="red ${game.winner === "red" ? "winning-label" : ""}">Đỏ</span>
       </span>`
    : `<span class="card-score">${esc(game.result || (sideNames[game.winner] ? `${sideNames[game.winner]} thắng` : "Xem kết quả"))}</span>`;
  return `<a class="match-card" href="${gameLink(game.id)}" aria-label="Xem chi tiết trận ${esc(game.id)}">
    <span class="card-meta">${label ? `<strong>${esc(label)}</strong>` : `<time>${esc(dateLabel(game.date))}</time>`}<span class="card-match-code">${esc(game.id)}</span></span>
    ${score}
    <span class="card-bottom"><span>${mvp ? `MVP · ${esc(formatName(mvp.name).main)}` : "Bảng điểm sau trận"}</span><b>Xem trận</b></span>
  </a>`;
}

function summaryItem(symbol, value, label, href) {
  const details = `<span aria-hidden="true" class="small-icon">${symbol}</span>
    <div><b>${esc(value)}</b><span>${esc(label)}</span></div>`;
  return href ? `<a class="summary-item" href="${href}" aria-label="Xem danh sách người chơi">${details}</a>`
    : `<div class="summary-item">${details}</div>`;
}

function roundScore(entry) {
  return entry ? `${gradeLabel(entry.grade)} <b class="${signClass(entry.delta)}">${points(entry.delta)}</b>` : "—";
}

function openingScoresFor(date) {
  const first = games.findIndex(game => game.date === date);
  if (first < 0) return new Map();
  const before = games.slice(0, first).findLast(game => game.standings.length);
  return new Map(before
    ? before.standings.map(person => [person.id, person.score])
    : games[first].standings.map(person => [person.id, person.scoreBefore]));
}

const sessionChange = (score, opening) => number(score) ? Math.round((score - opening) * 100) / 100 : null;

function rankingRows(rows, openingScores) {
  if (!rows.length) {
    return `<tr><td colspan="6"><div class="empty"><strong>Chưa có trận đã chốt</strong>
      Bảng sẽ cập nhật sau khi trận đầu được ghi vào sổ.</div></td></tr>`;
  }
  return rows.map(p => {
    const opening = number(p.score) ? openingScores.get(p.id) ?? 0 : null;
    const change = sessionChange(p.score, opening);
    const rankClass = ["", "first", "second", "third"][p.rank] || "";
    const movement = number(p.delta) && p.delta !== 0
      ? `<span class="movement ${signClass(p.delta)}" aria-label="${p.delta > 0 ? "Tăng" : "Giảm"} ${Math.abs(p.delta)} hạng">${p.delta > 0 ? "+" : "−"}${Math.abs(p.delta)}</span>`
      : "";
    return `<tr>
      <td class="place"><strong class="${rankClass}">${esc(p.rank ?? "—")}</strong>${movement}</td>
      <td class="name-cell">${playerName(p, { useFirstAccount: true, note: p.rank == null ? "Chưa xếp hạng" : "" })}</td>
      <td class="n">${esc(p.games ?? "—")}</td>
      <td class="n opening-score">${points(opening)}</td>
      <td class="n ${signClass(change)}">${points(change)}</td>
      <td class="n official-score">${points(p.score, false)}</td>
    </tr>`;
  }).join("");
}

function renderRanking() {
  const last = games.at(-1);
  const latestSnapshot = games.findLast(game => game.standings.length);
  const standings = window.bpmPlayers.ranking(latestSnapshot?.standings ?? []);
  const openingScores = openingScoresFor(latestSnapshot?.date);
  content.innerHTML = `<section class="hero" aria-labelledby="page-title">
    <div class="eyebrow">Custom 5v5</div>
    <h1 id="page-title" tabindex="-1">Bảng xếp hạng</h1>
    <div class="status-line">${status()}
      ${last ? `<span>Trận gần nhất · ${esc(dateLabel(last.date))}</span>` : ""}
    </div>
  </section>
  <section class="summary-grid" aria-label="Tổng quan">
    ${summaryItem("◈", window.bpmPlayers.count() ?? standings.length, "Người chơi", "#nguoi-choi")}
    ${summaryItem("▤", games.length, "Trận ghi nhận")}
    <button type="button" class="summary-item" id="team-fund" aria-haspopup="dialog" title="Xem lịch sử thu chi">
      <span class="small-icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
        <path d="M20 8V6H5a2 2 0 0 1-.4-4L17 1v5M3 4v15a2 2 0 0 0 2 2h15v-5M21 10h-5a3 3 0 0 0 0 6h5z"/><circle cx="16" cy="13" r=".7"/>
      </svg></span>
      <div><b aria-live="polite">Đang tải…</b><span>Quỹ team</span></div>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6L3 9m0-6v6h6m3-2v6l4 2"/></svg>
    </button>
  </section>
  <div class="dashboard">
    <section class="panel" aria-labelledby="standings-title">
      <div class="panel-head"><h2 id="standings-title">Thứ hạng hiện tại</h2></div>
      <div class="table-scroll"><table class="rank-table current-score-table">
        <thead><tr><th scope="col">Hạng</th><th scope="col">Người chơi</th><th scope="col" class="n">Trận</th>
          <th scope="col" class="n opening-score">Điểm trước buổi</th>
          <th scope="col" class="n">Cộng/trừ buổi</th>
          <th scope="col" class="n official-score">Điểm BXH</th></tr></thead>
        <tbody id="ranking-body">${rankingRows(standings, openingScores)}</tbody>
      </table></div>
    </section>
    <aside class="panel aside" aria-labelledby="recent-title">
      <div class="panel-head"><h2 id="recent-title">Trận gần đây</h2></div>
      <div class="match-list">${inReverse(games).slice(0, 3).map(game => matchCard(game)).join("") || '<p class="empty">Chờ chốt trận đầu.</p>'}</div>
      ${games.length ? '<a class="text-link aside-link" href="#lich-su">Xem toàn bộ lịch sử</a>' : ""}
    </aside>
  </div>`;
  teamFund.refresh();
}

function dayScoreRows(matches) {
  const scores = matches.map(game => new Map(game.players.map(person => [person.id, person])));
  const participants = new Map(matches.flatMap(game => game.players.map(person => [person.id, person])));
  const standings = new Map(matches.at(-1).standings.map(person => [person.id, person]));
  const openingScores = openingScoresFor(matches[0].date);
  const players = [...Array.from(standings.values()).filter(person => participants.has(person.id)),
    ...Array.from(participants.values()).filter(person => !standings.has(person.id))];

  return players.map(person => {
    const entries = scores.map(match => match.get(person.id));
    const change = sessionChange(standings.get(person.id)?.score, openingScores.get(person.id) ?? 0);
    return `<tr>
      <th scope="row"><a class="analysis-player-link" href="${window.BPMAnalysis.link(matches[0].date, (window.bpmPlayers.get(person.id) ?? window.bpmPlayers.find(person.name))?.id ?? person.id)}" aria-label="Phân tích ${esc(formatName(person.name).main)}">${playerName(person, { useFirstAccount: true })}<span>Xem phân tích</span></a></th>
      ${entries.map(entry => `<td class="n">${entry ? `<span class="day-score">${roundScore(entry)}</span>` : '<span class="neutral" aria-label="Không tham gia">—</span>'}</td>`).join("")}
      <td class="n point day-total ${signClass(change)}">${points(change)}</td>
    </tr>`;
  }).join("");
}

function historyDay(date, matches, open) {
  const label = dateLabel(date);
  const rows = dayScoreRows(matches);
  return `<details class="panel history-day"${open ? " open" : ""}>
    <summary class="history-day-heading">
      <time${date ? ` datetime="${esc(date)}"` : ""}>${esc(label)}</time>
      <span>${matches.length} trận</span>
    </summary>
    <div class="history-matches">${matches.map((game, i) => matchCard(game, `Trận ${i + 1}`)).join("")}</div>
    <div class="table-scroll">
      <table class="day-score-table" aria-label="Điểm từng người ngày ${esc(label)}">
        <thead><tr><th scope="col">Người chơi</th>
          ${matches.map((game, i) => `<th scope="col" class="n"><a href="${gameLink(game.id)}">Trận ${i + 1}<span class="day-match-code">${esc(game.id.replace(/^VN2-/, ""))}</span></a></th>`).join("")}
          <th scope="col" class="n day-total">Cộng/trừ buổi</th>
        </tr></thead>
        <tbody>${rows || `<tr><td class="empty" colspan="${matches.length + 2}">Chưa có điểm từng người trong sổ trận.</td></tr>`}</tbody>
      </table>
    </div>
    <div class="history-analysis-link"><div><strong>Mỗi người đã đóng góp thế nào?</strong><p>Xem từng trận và đối chiếu với người cùng vị trí.</p></div><a class="quiet-button" href="${window.BPMAnalysis.link(date)}">Phân tích cá nhân</a></div>
  </details>`;
}

function renderHistory(openDate) {
  const byDate = new Map();
  for (const game of games) {
    const date = game.date || "";
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(game);
  }
  const days = Array.from(byDate.keys()).sort((a, b) => b.localeCompare(a));
  const activeDay = byDate.has(openDate) ? openDate : days[0];
  content.innerHTML = `<section class="section-top">
    <h1 id="page-title" tabindex="-1">Lịch sử trận</h1>
  </section>
  <section class="history-days" aria-label="Lịch sử theo ngày">
    ${days.map(date => historyDay(date, byDate.get(date), date === activeDay)).join("") || '<div class="panel empty"><strong>Chưa có trận đã chốt</strong>Kết quả sẽ xuất hiện ở đây sau khi được ghi vào sổ.</div>'}
  </section>`;
}

function renderAnalysis(date, playerId) {
  const matches = games.filter(game => game.date === date);
  content.innerHTML = `<a class="text-link back-link" href="${historyLink(date)}">Về lịch sử ngày ${esc(dateLabel(date))}</a>`
    + (matches.length ? window.BPMAnalysis.render(matches, playerId, window.bpmPlayers)
      : '<section class="panel empty"><h1 id="page-title" tabindex="-1">Chưa có dữ liệu phân tích</h1><p>Chọn ngày có trận đã chốt trong lịch sử.</p></section>');
}

function counterIcon(icon) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${counterIcons[icon]}</svg>`;
}

function teamCounter(icon, label, value) {
  if (!number(value)) return "";
  const count = counts.format(value);
  return `<span class="team-counter" data-stat="${icon}" title="${label}: ${count}">
    ${counterIcon(icon)}
    <span><span class="visually-hidden">${label}: </span>${count}</span>
  </span>`;
}

function renderObjectives(game, side) {
  return objectiveCounters.map(([key, label, icon]) => {
    if (key === "rong_ngan_tuoi" && !Object.values(game.objectives ?? {}).some(team => team[key] > 0)) return "";
    return teamCounter(icon, label, game.objectives?.[side]?.[key]);
  }).join("");
}

function detailScore(person) {
  const score = `<span class="match-score-value">${roundScore(person)}</span>`;
  const parts = person.scoreParts;
  if (!parts) return score;
  const items = [
    ["Điểm cơ sở", parts.base],
    ["Thắng/thua", parts.result],
    ["Đối đầu", parts.matchup],
    ["Hệ số vị trí", parts.multiplier, true]
  ].filter(([, value]) => number(value));
  if (!items.length) return score;
  return `<details class="score-breakdown"><summary>${score}<span class="visually-hidden">Xem cách tính</span></summary>
    <dl>${items.map(([label, value, multiplier]) => `<dt>${label}</dt><dd>${multiplier ? `×${points(value, false)}` : points(value)}</dd>`).join("")}</dl></details>`;
}

function detailRows(game, players) {
  return players.map(person => {
    const opponent = person.opponent ? formatName(person.opponent).main : "—";
    const kda = number(person.kills) ? `${person.kills}/${person.deaths}/${person.assists}` : "—";
    const awardKind = person.id === game.mvp ? "mvp" : person.id === game.ace ? "ace" : "";
    return `<tr>
      <td>${playerName(person, { note: person.champion, showChampion: true, awardKind })}</td>
      <td data-label="Vị trí">${esc(displayRole(person.role))}</td><td class="n" data-label="K/D/A">${esc(kda)}</td>
      <td data-label="Đối thủ">${esc(opponent)}</td>
      <td class="n ${signClass(person.matchup)}" data-label="Đối đầu">${points(person.matchup)}</td>
      <td class="n match-points" data-label="Điểm trận">${detailScore(person)}</td>
    </tr>`;
  }).join("");
}

function matchTeamGroups(game) {
  const teams = new Map([["blue", []], ["red", []], ["unknown", []]]);
  for (const person of game.players) (teams.get(person.team) ?? teams.get("unknown")).push(person);
  const position = role => {
    const index = roleOrder.indexOf(displayRole(role).toLocaleLowerCase("vi"));
    return index < 0 ? roleOrder.length : index;
  };
  return Array.from(teams).filter(([, players]) => players.length).map(([side, players]) =>
    [side, players.sort((a, b) => position(a.role) - position(b.role))]);
}

function matchTeamName(game, side, players) {
  const kills = sideNames[side] ? game.kills?.[side] ?? teamSum(players, person => person.kills) : null;
  return `<span class="team-name-line">${sideNames[side] || "Chưa rõ đội"}
    ${teamCounter("kills", "Mạng hạ gục", kills)}${side === game.winner ? '<span class="winner-badge">Thắng</span>' : ""}</span>`;
}

function matchTeams(game, columnCount, renderRows) {
  return matchTeamGroups(game).map(([side, players]) => {
    const overviewCounters = renderObjectives(game, side) + teamCounter("gold", "Vàng", teamSum(players, person => person.stats?.gold));
    return `<tbody class="team-group" data-side="${side}">
      <tr class="team-heading-row"><th scope="rowgroup" colspan="${columnCount}" class="team-heading ${side}">
        <span class="team-heading-content">${matchTeamName(game, side, players)}
        ${overviewCounters ? `<span class="team-objectives">${overviewCounters}</span>` : ""}</span>
      </th></tr>
      ${renderRows(players)}
    </tbody>`;
  }).join("");
}

function snapshots(game) {
  return (game.standings || []).map(p => {
    const entry = game.players.find(r => r.id === p.id);
    const old = entry?.before;
    const rankBefore = old?.rank ?? p.rankBefore ?? "—";
    const scoreBefore = old?.score ?? p.scoreBefore ?? (entry ? null : p.score);
    return `<tr><td class="place"><strong>${esc(p.rank)}</strong></td><td>${playerName(p)}</td><td class="n">${esc(rankBefore)}</td><td class="n">${esc(p.games ?? "—")}</td>
      <td class="n ${signClass(scoreBefore)}">${points(scoreBefore)}</td>
      <td class="n point ${signClass(p.score)}">${points(p.score)}</td></tr>`;
  }).join("");
}

function renderMatchOverview(game) {
  return `<section class="panel detail-section">
      <div class="table-scroll"><table class="detail-table" aria-label="Điểm từng người">
        <thead><tr><th scope="col">Người chơi</th><th scope="col">Vị trí</th><th scope="col" class="n">K/D/A</th><th scope="col">Đối thủ cùng vị trí</th><th scope="col" class="n">Đối đầu</th><th scope="col" class="n match-points">Hạng / Điểm trận</th></tr></thead>
        ${matchTeams(game, 6, players => detailRows(game, players)) || '<tbody><tr><td colspan="6" class="empty">Chưa có điểm từng người trong sổ trận.</td></tr></tbody>'}
      </table></div>
    </section>
    ${game.standings.length ? `<section class="panel detail-section">
      <div class="panel-head"><h2>Bảng xếp hạng ${game.sessionStandings ? "cuối buổi" : "sau trận"}</h2></div>
      <div class="table-scroll"><table class="rank-table snapshot-table">
        <thead><tr><th scope="col">Hạng sau</th><th scope="col">Người chơi</th><th scope="col" class="n">Hạng trước</th><th scope="col" class="n">Trận</th><th scope="col" class="n">${game.sessionStandings ? "Điểm trước buổi" : "Điểm trước"}</th><th scope="col" class="n">Điểm sau</th></tr></thead>
        <tbody>${snapshots(game)}</tbody>
      </table></div>
    </section>` : ""}`;
}

const missingStat = '<span class="stat-missing" aria-label="Chưa đủ dữ liệu">—</span>';
const hasItems = person => person.loadout?.items?.length || person.loadout?.roleItem;

function maxStat(game, key) {
  const values = game.players.map(person => person.stats?.[key]).filter(number);
  return values.length ? Math.max(...values) : null;
}

function gearIcon(asset, extraClass = "") {
  const image = asset.src ? `<img src="${esc(asset.src)}" alt="" width="22" height="22">` : "";
  return `<span class="gear-icon${extraClass}" role="img" aria-label="${esc(asset.name)}" title="${esc(asset.name)}">${image}</span>`;
}

function renderEquipment(person) {
  const { items = [], roleItem } = person.loadout ?? {};
  const gear = [...items, ...(roleItem ? [roleItem] : [])].map(item => gearIcon(item)).join("");
  return gear ? `<div class="gear-line" role="group" aria-label="Trang bị cuối trận">${gear}</div>` : missingStat;
}

function statsPlayer(person, awardKind, game) {
  const { spells = [], runes = [] } = person.loadout ?? {};
  const spellsMarkup = spells.map(spell => gearIcon(spell)).join("");
  const keystone = runes.length ? `<button class="rune-trigger" type="button" data-rune-match="${esc(game.id)}" data-rune-player="${game.players.indexOf(person)}" aria-label="Xem bảng ngọc của ${esc(formatName(person.name).main)}" aria-controls="rune-preview" aria-expanded="false">${gearIcon(runes[0], " keystone-icon")}</button>` : "";
  const setupIcons = spellsMarkup || keystone
    ? `<span class="player-setup" role="group" aria-label="Phép bổ trợ và ngọc chính">${spellsMarkup}${keystone}</span>` : "";
  return playerName(person, { note: person.champion, showChampion: true, showLevel: true, awardKind, setupIcons });
}

function runeRow(options, selected) {
  return `<ul class="rune-row">${options.map(asset => {
    const chosen = selected.has(asset.id);
    const label = `${asset.name}${chosen ? " · Đã chọn" : ""}`;
    return `<li class="rune-choice${chosen ? " selected" : ""}" title="${esc(label)}">
      ${asset.src ? `<img src="${esc(asset.src)}" alt="" width="32" height="32">` : ""}<span class="visually-hidden">${esc(label)}</span>
    </li>`;
  }).join("")}</ul>`;
}

function renderRunePath(pathId, label, picks, secondary = false) {
  if (!picks.length) return "";
  const paths = runeData.paths;
  const resolvedId = pathId ?? Object.keys(paths).find(id => paths[id].flat().includes(picks[0].id));
  const path = runeData.icons[resolvedId];
  const rows = (paths[resolvedId] ?? []).slice(secondary ? 1 : 0);
  const known = new Set(rows.flat());
  const selected = new Set(picks.map(rune => rune.id));
  const extras = picks.filter(rune => !known.has(rune.id));
  return `<section class="rune-path ${secondary ? "rune-secondary" : "rune-primary"}">
    <h3>${path?.src ? `<img src="${esc(path.src)}" alt="" width="23" height="23">` : ""}<span>${label}${path ? `<strong>${esc(path.name)}</strong>` : ""}</span></h3>
    ${rows.map(row => runeRow(row.map(id => ({ id, ...runeData.icons[id] })).filter(asset => asset.name), selected)).join("")}
    ${extras.length ? runeRow(extras, selected) : ""}
  </section>`;
}

function runePage(person) {
  const { runes, primaryPath, secondaryPath, shards = [] } = person.loadout;
  const groups = ["Tấn công", "Linh hoạt", "Phòng thủ"];
  const shardColumns = groups.map((label, index) => {
    const id = shards[index];
    if (!id) return "";
    const options = [...new Set([...(runeData.shardRows[index] ?? []), id])];
    return `<div><span>${label}</span>${runeRow(options.map(runeId => ({ id: runeId, ...runeData.icons[runeId] })).filter(asset => asset.name), new Set([id]))}</div>`;
  }).join("");
  return `<header class="rune-preview-heading"><h2>Bảng ngọc</h2><span>${esc(formatName(person.name).main)}</span></header>
    <div class="rune-paths">${renderRunePath(primaryPath, "Nhánh chính", runes.slice(0, 4))}${renderRunePath(secondaryPath, "Nhánh phụ", runes.slice(4), true)}</div>
    ${shardColumns ? `<section class="rune-shards"><h3>Mảnh chỉ số</h3><div class="rune-shard-slots">${shardColumns}</div></section>` : ""}`;
}

function kdaLine({ kills, deaths, assists }) {
  return [kills, deaths, assists].every(number) ? `${kills} / ${deaths} / ${assists}` : "";
}

function combatStats(person, teamKills) {
  const kda = kdaLine(person);
  if (!kda) return missingStat;
  const takedowns = person.kills + person.assists;
  const ratio = takedowns / Math.max(1, person.deaths);
  const tier = ratio >= 5 ? "high" : ratio >= 3 ? "strong" : ratio < 1 ? "low" : "standard";
  const kp = number(teamKills) && teamKills > 0 && takedowns <= teamKills ? ` · KP ${Math.round(takedowns / teamKills * 100)}%` : "";
  return `<span class="combat-line">${kda}<small><span class="kda-ratio" data-kda="${tier}">KDA ${locale.format(ratio)}</span>${kp}</small></span>`;
}

function teamSum(players, getValue) {
  const values = players.map(getValue);
  return values.every(number) ? values.reduce((sum, value) => sum + value, 0) : null;
}

function statValue(value, { max, unit = "", bar = false, icon = "" } = {}) {
  const available = number(value);
  const meter = bar && available && max > 0 ? `<span class="damage-meter" style="--fill: ${value / max * 100}%" aria-hidden="true"></span>` : "";
  const symbol = icon ? `<span class="stat-symbol" title="${esc(unit)}">${counterIcon(icon)}<span class="visually-hidden">${esc(unit)}: </span></span>` : "";
  const suffix = unit && !icon ? ` <small>${esc(unit)}</small>` : "";
  return `<span class="stat-value${available && value === max && max > 0 ? " stat-max" : ""}"><span${icon ? ' class="stat-icon-value"' : ""}>${symbol}${available ? counts.format(value) : missingStat}${suffix}</span>${meter}</span>`;
}

function renderMatchStats(game) {
  const gold = maxStat(game, "gold"), cs = maxStat(game, "cs"), damage = maxStat(game, "damage"), vision = maxStat(game, "vision");
  const showBuild = Object.keys(game.objectives ?? {}).length || game.players.some(hasItems);
  const economy = person => `<span class="economy-values">
    ${number(gold) ? statValue(person.stats?.gold, { max: gold, unit: "Vàng", icon: "gold" }) : ""}
    ${number(cs) ? statValue(person.stats?.cs, { max: cs, unit: "CS" }) : ""}
  </span>`;
  const columns = [
    showBuild && {
      label: "Trang bị", teamLabel: "Mục tiêu", type: "build", individual: renderEquipment,
      total: (_players, side) => {
        const objectives = renderObjectives(game, side);
        return objectives ? `<span class="team-objectives">${objectives}</span>` : missingStat;
      }
    },
    game.players.some(kdaLine) && {
      label: "Giao tranh", type: "combat", individual: person => combatStats(person, game.kills?.[person.team]),
      total: players => kdaLine(Object.fromEntries(["kills", "deaths", "assists"].map(key => [key, teamSum(players, person => person[key])]))) || missingStat
    },
    (number(gold) || number(cs)) && {
      label: number(gold) && number(cs) ? "Vàng / CS" : number(gold) ? "Vàng" : "CS", type: "economy",
      individual: economy,
      total: players => `<span class="team-economy">
        ${number(gold) ? teamCounter("gold", "Vàng", teamSum(players, person => person.stats?.gold)) || missingStat : ""}
        ${number(cs) ? teamCounter("cs", "CS", teamSum(players, person => person.stats?.cs)) || missingStat : ""}
      </span>`
    },
    number(damage) && {
      label: "Sát thương tướng", type: "damage", individual: person => statValue(person.stats?.damage, { max: damage, unit: "DMG", bar: true }),
      total: players => teamCounter("damage", "Sát thương tướng", teamSum(players, person => person.stats?.damage)) || missingStat
    },
    number(vision) && {
      label: "Tầm nhìn", type: "vision", individual: person => statValue(person.stats?.vision, { max: vision, unit: "Tầm nhìn", icon: "vision" }),
      total: players => teamCounter("vision", "Điểm tầm nhìn", teamSum(players, person => person.stats?.vision)) || missingStat
    }
  ].filter(Boolean);
  const rows = players => players.map(person => {
    const awardKind = person.id === game.mvp ? "mvp" : person.id === game.ace ? "ace" : "";
    return `<tr><td>${statsPlayer(person, awardKind, game)}</td>
      ${columns.map(column => `<td class="${column.type === "build" ? "" : "n "}stat-${column.type}" data-label="${column.label}">${column.individual(person)}</td>`).join("")}
    </tr>`;
  }).join("");
  const totals = (players, side) => columns.map(column => `<td class="team-total ${column.type === "build" ? "" : "n "}stat-${column.type}" data-label="${column.teamLabel ?? column.label}">${column.total(players, side)}</td>`).join("");

  if (!columns.length || !game.players.length) return '<p class="panel empty">Chưa có thống kê cho trận này.</p>';

  const columnLayout = `<colgroup><col>${columns.map(({ type }) => `<col class="stat-${type}">`).join("")}</colgroup>`;
  const columnHeaders = `<thead class="visually-hidden"><tr><th scope="col">Người chơi</th>${columns.map(({ label }) => `<th scope="col">${label}</th>`).join("")}</tr></thead>`;
  const cards = matchTeamGroups(game).map(([side, players]) => `<div class="panel match-team-card" data-side="${side}">
    <table class="detail-table match-stats-table" aria-label="Thống kê cuối trận · ${sideNames[side] || "Chưa rõ đội"}">
      ${columnLayout}${columnHeaders}
      <tbody><tr class="team-heading-row team-totals-row"><th scope="rowgroup" class="team-heading">${matchTeamName(game, side, players)}</th>${totals(players, side)}</tr>
        ${rows(players)}
      </tbody>
    </table>
  </div>`).join("");
  return `<section class="match-stats-panel" aria-label="Thống kê hai đội"><div class="match-stats-cards">${cards}</div></section>`;
}

function renderBans(bans) {
  const groups = Object.entries(sideNames).map(([side, label]) => {
    const champions = bans?.[side];
    if (!champions?.length) return "";
    return `<div class="ban-group ${side}"><span>${label}</span><ul aria-label="Tướng bị cấm của ${label}">
      ${champions.map(({ name, portrait }) => `<li class="ban-portrait" title="${esc(name)}" aria-label="${esc(name)}">
        <span aria-hidden="true">${esc(name.slice(0, 2).toLocaleUpperCase("vi"))}</span>
        ${portrait ? `<img src="${esc(portrait)}" alt="" width="29" height="29">` : ""}
      </li>`).join("")}
    </ul></div>`;
  }).join("");
  return groups ? `<section class="panel match-bans" aria-labelledby="match-bans-title">
    <h2 id="match-bans-title">Cấm tướng</h2>${groups}
  </section>` : "";
}

function renderDetail(game, showOverview) {
  const matchNumber = games.filter(match => match.date === game.date).indexOf(game) + 1;
  const meta = [dateLabel(game.date), number(game.duration) ? duration(game.duration) : "", game.version ? `Bản ${game.version}` : ""];
  const hasTeamScores = Object.values(game.kills ?? {}).some(number) || game.players.some(person => number(person.kills));
  content.innerHTML = `<a class="text-link back-link" href="${historyLink(game.date)}">Về lịch sử trận</a>
    <section class="panel detail-head" aria-labelledby="page-title">
      <div class="detail-heading">
        <h1 id="page-title" tabindex="-1">Trận ${matchNumber}</h1>
        <p class="detail-meta">${esc(meta.filter(Boolean).join(" · "))}<span class="detail-match-code">${esc(game.id)}</span></p>
      </div>
      ${!hasTeamScores && game.result ? `<p class="detail-result">${esc(game.result)}</p>` : ""}
    </section>
    ${renderBans(game.bans)}
    <nav class="match-nav" aria-label="Nội dung chi tiết trận">
      <a href="${gameLink(game.id)}"${showOverview ? ' aria-current="page"' : ""}>Tổng quan</a>
      <a href="${gameLink(game.id, "stats")}"${showOverview ? "" : ' aria-current="page"'}>Thống kê</a>
    </nav>
    ${showOverview ? renderMatchStats(game) : renderMatchOverview(game)}`;
}

function readRoute() {
  const hash = location.hash.slice(1);
  const path = location.pathname.startsWith(matchPrefix) ? location.pathname : `/${hash}`;
  if (path.startsWith(matchPrefix)) {
    const matchPath = path.slice(matchPrefix.length).replace(/\/$/, "");
    const showOverview = !matchPath.endsWith(statsPath);
    const tabPath = showOverview ? overviewPath : statsPath;
    const id = matchPath.endsWith(tabPath) ? matchPath.slice(0, -tabPath.length) : matchPath;
    try { return { view: "match", id: decodeURIComponent(id), showOverview }; }
    catch { return { view: "match", id: "" }; }
  }
  if (hash === "lich-su") return { view: "history" };
  if (hash === "chia-team") return { view: "teams" };
  if (hash.startsWith("phan-tich/")) {
    try {
      const [date, playerId] = hash.slice(10).split("/").map(decodeURIComponent);
      return { view: "analysis", date, playerId };
    } catch { return { view: "analysis" }; }
  }
  if (hash.startsWith("lich-su/")) {
    try { return { view: "history", date: decodeURIComponent(hash.slice(8)) }; }
    catch { return { view: "history" }; }
  }
  return { view: hash === "nguoi-choi" ? "players" : "ranking" };
}

let renderedMatchId;
let renderedUrl;

function render({ focus = false } = {}) {
  closeRunePreview();
  if (location.hash === "#content" && focus) {
    renderedUrl = location.href;
    content.focus();
    return;
  }
  const route = readRoute();
  if (route.view === "match" && route.id && !location.pathname.startsWith(matchPrefix)) {
    history.replaceState(null, "", gameLink(route.id, route.showOverview ? "overview" : "stats"));
  }
  renderedUrl = location.href;
  skipLink.href = `${location.pathname}${location.search}#content`;
  const sameMatch = route.view === "match" && route.id === renderedMatchId;
  renderedMatchId = route.view === "match" ? route.id : undefined;
  for (const tab of document.querySelectorAll("[data-section]")) {
    const section = ["history", "match", "analysis"].includes(route.view) ? "history" : route.view === "teams" ? "teams" : "ranking";
    if (tab.dataset.section === section) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }
  if (route.view === "history") renderHistory(route.date);
  else if (route.view === "analysis") renderAnalysis(route.date, route.playerId);
  else if (route.view === "teams") teamDay.render(content, games, window.bpmPlayers);
  else if (route.view === "ranking") renderRanking();
  else if (route.view === "players") content.innerHTML = window.bpmPlayers.render();
  else {
    const match = games.find(game => game.id === route.id);
    if (match) renderDetail(match, route.showOverview);
    else content.innerHTML = '<div class="panel empty"><h1 id="page-title" tabindex="-1">Không tìm thấy trận</h1><a class="text-link" href="#lich-su">Về lịch sử trận</a></div>';
  }
  const heading = document.querySelector("#page-title");
  document.title = `${heading?.textContent || "BPM LoL"} · BPM LoL`;
  if (focus) {
    if (sameMatch) {
      document.querySelector('.match-nav [aria-current="page"]')?.focus({ preventScroll: true });
      return;
    }
    window.scrollTo(0, 0);
    heading?.focus({ preventScroll: true });
  }
}

let activeRuneTrigger;
let runeCloseTimer;

function closeRunePreview() {
  clearTimeout(runeCloseTimer);
  if (!activeRuneTrigger) return;
  activeRuneTrigger.setAttribute("aria-expanded", "false");
  activeRuneTrigger = undefined;
  runePreview.hidden = true;
}

function positionRunePreview() {
  if (!activeRuneTrigger) return;
  const edge = 10, gap = 8;
  const trigger = activeRuneTrigger.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = runePreview;
  if (trigger.bottom < 0 || trigger.top > window.innerHeight) {
    closeRunePreview();
    return;
  }

  let left = trigger.left - 32;
  let top = trigger.bottom + gap;
  if (top + height > window.innerHeight - edge) {
    const above = trigger.top - gap - height;
    if (above >= edge) top = above;
    else if (trigger.right + gap + width <= window.innerWidth - edge) {
      left = trigger.right + gap;
      top = trigger.top - height / 2;
    }
  }
  runePreview.style.left = `${Math.max(edge, Math.min(left, window.innerWidth - width - edge))}px`;
  runePreview.style.top = `${Math.max(edge, Math.min(top, window.innerHeight - height - edge))}px`;
}

function showRunePreview(trigger) {
  clearTimeout(runeCloseTimer);
  if (activeRuneTrigger === trigger) return;
  const game = games.find(match => match.id === trigger.dataset.runeMatch);
  const person = game?.players[Number(trigger.dataset.runePlayer)];
  if (!person?.loadout?.runes.length) return;
  closeRunePreview();
  runePreview.innerHTML = runePage(person);
  activeRuneTrigger = trigger;
  activeRuneTrigger.setAttribute("aria-expanded", "true");
  runePreview.hidden = false;
  positionRunePreview();
}

function delayRuneClose(relatedTarget) {
  if (activeRuneTrigger?.contains(relatedTarget) || runePreview.contains(relatedTarget)) return;
  clearTimeout(runeCloseTimer);
  runeCloseTimer = setTimeout(closeRunePreview, 160);
}

content.tabIndex = -1;
content.addEventListener("pointerover", event => {
  const trigger = event.target.closest(".rune-trigger");
  if (trigger && event.pointerType !== "touch") showRunePreview(trigger);
});
content.addEventListener("pointerout", event => {
  if (activeRuneTrigger?.contains(event.target) && event.pointerType !== "touch") delayRuneClose(event.relatedTarget);
});
content.addEventListener("focusin", event => {
  if (event.target.matches(".rune-trigger")) showRunePreview(event.target);
});
content.addEventListener("focusout", event => {
  if (event.target === activeRuneTrigger) delayRuneClose(event.relatedTarget);
});
content.addEventListener("click", event => {
  const trigger = event.target.closest(".rune-trigger");
  if (trigger) showRunePreview(trigger);
});
content.addEventListener("change", event => {
  if (event.target.id !== "analysis-player") return;
  const route = readRoute();
  if (route.view === "analysis") location.href = window.BPMAnalysis.link(route.date, event.target.value);
});
runePreview.addEventListener("pointerenter", () => clearTimeout(runeCloseTimer));
runePreview.addEventListener("pointerleave", event => delayRuneClose(event.relatedTarget));
document.addEventListener("pointerdown", event => {
  if (activeRuneTrigger && !activeRuneTrigger.contains(event.target) && !runePreview.contains(event.target)) closeRunePreview();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeRunePreview();
});
window.addEventListener("resize", positionRunePreview);
window.addEventListener("scroll", positionRunePreview, { passive: true, capture: true });
content.addEventListener("error", event => {
  if (event.target.matches(".champion-portrait img, .gear-icon img, .ban-portrait img")) event.target.hidden = true;
}, true);
document.querySelector("#open-rules").addEventListener("click", () => rules.showModal());
for (const dialog of [rules, developmentDialog]) {
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const { top, bottom, left, right } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  });
}
function renderNavigation() {
  if (location.href !== renderedUrl) render({ focus: true });
}

document.addEventListener("click", event => {
  const link = event.target.closest("a[href]");
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link.origin !== location.origin || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
  const isMatchLink = link.pathname.startsWith(matchPrefix) && !link.hash;
  const isReturnLink = location.pathname.startsWith(matchPrefix) && link.pathname === "/" && link.hash && link.hash !== "#content";
  if (!isMatchLink && !isReturnLink) return;
  event.preventDefault();
  if (link.href === location.href) return;
  history.pushState(null, "", link.href);
  renderNavigation();
});
window.addEventListener("hashchange", renderNavigation);
window.addEventListener("popstate", renderNavigation);
teamDay.initializeAdmin();
render();
window.bpmPlayers.load(render);
developmentDialog.showModal();
