const teamBuilder = (() => {
  const selected = new Set();
  const blueSlots = [1, 3, 5, 8, 10];
  const remainingSlots = blue => Array.from({ length: 10 }, (_, i) => i + 1).filter(slot => !blue.includes(slot));
  const redSlots = remainingSlots(blueSlots);
  // Older lineups stored the two teams without their original slot numbers.
  const publishedSlots = lineup => lineup.blueSlots ?? [1, 4, 6, 7, 10];
  const required = blueSlots.length + redSlots.length;
  const proposalKey = `bpm-team-proposal:${blueSlots.join("-")}`;
  const backIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true" focusable="false">
    <path d="m12 6-6 6 6 6M6 12h12"/>
  </svg>`;
  const copyIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <rect x="8" y="8" width="12" height="12" rx="2"/><path d="M15 4H6a2 2 0 0 0-2 2v9"/>
  </svg>`;
  const rulesButton = `<button type="button" class="icon-control" data-team-rules aria-label="Luật chia đội" title="Luật chia đội" aria-haspopup="dialog" aria-controls="team-rules">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9"/>
      <path d="M12 11v5m0-8h.01"/>
    </svg>
  </button>`;
  const rulesDialog = `<dialog id="team-rules" aria-labelledby="team-rules-title">
    <div class="dialog-top">
      <h2 id="team-rules-title">Luật chia đội</h2>
      <form method="dialog"><button class="quiet-button close-button" aria-label="Đóng">×</button></form>
    </div>
    <p>10 người đã chọn được xếp theo hạng từ cao xuống thấp và nhận suất từ 1 đến 10.</p>
    <ul class="rules-summary">
      <li><strong>Đội Xanh</strong> lấy suất <span data-blue-slots>${blueSlots.join(" · ")}</span>.</li>
      <li><strong>Đội Đỏ</strong> lấy suất <span data-red-slots>${redSlots.join(" · ")}</span>.</li>
      <li>Nếu trùng hạng, hạng đã chốt đứng trước hạng dự kiến. Người cùng hạng đã chốt giữ thứ tự trên BXH. Người cùng hạng dự kiến xếp theo tên.</li>
      <li>Người chưa có hạng đứng cuối, theo thứ tự tên.</li>
    </ul>
  </dialog>`;

  function showRules(dialog, lineup) {
    const blue = lineup ? publishedSlots(lineup) : blueSlots;
    dialog.querySelector("[data-blue-slots]").textContent = blue.join(" · ");
    dialog.querySelector("[data-red-slots]").textContent = remainingSlots(blue).join(" · ");
    dialog.showModal();
  }
  let proposal = readProposal();

  function readProposal() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(proposalKey));
      if (typeof saved?.date === "string" && Array.isArray(saved.players) && saved.players.length === required
        && saved.players.every(player => typeof player?.id === "string" && typeof player.name === "string")
        && new Set(saved.players.map(player => player.id)).size === required) return saved;
    } catch {
      // The picker also works when browser storage is unavailable.
    }
    return null;
  }

  function saveProposal(next) {
    proposal = next;
    try {
      if (next) sessionStorage.setItem(proposalKey, JSON.stringify(next));
      else sessionStorage.removeItem(proposalKey);
    } catch {
      // Keep the proposal in memory for navigation within this page.
    }
  }

  function rankLabel(player) {
    return player.rank == null ? "Chưa xếp hạng" : `${player.estimated ? "Dự kiến " : "Hạng "}${esc(player.rank)}`;
  }

  function playerChoice(player) {
    const checked = selected.has(player.id);
    return `<label class="team-choice">
      <input type="checkbox" name="player" value="${esc(player.id)}" ${checked ? "checked" : ""}>
      <span class="team-choice-label"><strong>${esc(player.name)}</strong>${player.tag ? ` <small>#${esc(player.tag)}</small>` : ""}</span>
      <span class="team-choice-rank">${rankLabel(player)}</span>
    </label>`;
  }

  function resultMarkup(rows, showSlots = true) {
    const playerCell = ({ name, slot }) => `<td><strong>${esc(name)}</strong>${showSlots ? `<span class="team-result-slot">Suất ${slot}</span>` : ""}</td>`;
    return `<table class="team-result-table">
        <thead><tr><th scope="col" class="team-result-blue">Đội Xanh</th>
        <th scope="col" class="team-result-red">Đội Đỏ</th></tr></thead>
        <tbody>${rows.map(row => `<tr>${row.map(playerCell).join("")}</tr>`).join("")}</tbody>
      </table>`;
  }

  function orderMarkup(players, rankHeading = "Hạng", blueOrder = blueSlots) {
    return `<table class="team-result-table team-order-table">
      <thead><tr><th scope="col">Suất</th><th scope="col">Thành viên</th><th scope="col">${rankHeading}</th><th scope="col">Đội</th></tr></thead>
      <tbody>${players.map((player, index) => {
        const slot = index + 1;
        const blue = blueOrder.includes(slot);
        return `<tr><th scope="row">${slot}</th><td>${esc(player.name)}</td><td>${rankLabel(player)}</td>
          <td class="${blue ? "team-result-blue" : "team-result-red"}">${blue ? "Xanh" : "Đỏ"}</td></tr>`;
      }).join("")}</tbody>
    </table>`;
  }

  function orderDetails(markup = "") {
    return `<details class="team-order">
      <summary>Xem thứ tự 10 người đã chọn</summary>
      <div class="team-order-content">${markup}</div>
    </details>`;
  }

  function clipboardTable(rows) {
    const names = rows.map(row => row.map(({ name }) => name.replace(/[\\|]/g, "\\$&").replace(/[\r\n]+/g, " ")));
    const header = ["Đội Xanh", "Đội Đỏ"];
    const widths = header.map((label, index) => Math.max(label.length, ...names.map(row => row[index].length)));
    const divider = widths.map(width => "-".repeat(width));
    return {
      html: resultMarkup(rows, false),
      text: [header, divider, ...names].map(row => `| ${row.map((cell, index) => cell.padEnd(widths[index])).join(" | ")} |`).join("\n")
    };
  }

  async function writeClipboard(table) {
    const clipboard = navigator.clipboard;
    if (clipboard?.write && typeof ClipboardItem === "function") {
      try {
        await clipboard.write([new ClipboardItem({
          "text/html": new Blob([table.html], { type: "text/html" }),
          "text/plain": new Blob([table.text], { type: "text/plain" })
        })]);
        return;
      } catch {
        // Try the plain text clipboard when rich content is unavailable.
      }
    }
    await clipboard.writeText(table.text);
  }

  function publishedRows(lineup) {
    const { blue, red, memberIds = [] } = lineup;
    const blueOrder = publishedSlots(lineup);
    const redOrder = remainingSlots(blueOrder);
    return blue.map((name, index) => [
      { name, slot: blueOrder[index], id: memberIds[index] },
      { name: red[index], slot: redOrder[index], id: memberIds[blue.length + index] }
    ]);
  }

  function ranking(history, profiles) {
    const standings = history.findLast(game => game.standings.length)?.standings ?? [];
    return profiles.ranking(standings, { includeEstimates: true });
  }

  function publishedMarkup(lineup, history, profiles) {
    const rows = publishedRows(lineup);
    const ranks = new Map(ranking(history, profiles).filter(row => row.memberId).map(row => [row.memberId, row]));
    const players = rows.flat().sort((left, right) => left.slot - right.slot).map(({ name, id }) => ({
      ...ranks.get(id ?? profiles.find(name)?.id),
      name
    }));
    return resultMarkup(rows, false) + orderDetails(orderMarkup(players, "Hạng hiện tại", publishedSlots(lineup)));
  }

  function hasProposal(date, revision) {
    return proposal?.date === date && (proposal.revision == null || proposal.revision === revision);
  }

  function render(content, history, profiles, { date, revision, lineup: confirmedLineup, restoreResult, onConfirm }) {
    const members = profiles.list();
    if (!members) {
      content.innerHTML = '<p class="panel empty" role="status">Đang tải danh sách người chơi…</p>';
      return;
    }

    const rosterById = new Map();
    for (const row of ranking(history, profiles)) {
      const member = profiles.get(row.memberId);
      if (member && !rosterById.has(member.id)) {
        rosterById.set(member.id, { id: member.id, name: member.name, tag: member.tag, rank: row.rank, estimated: row.estimated });
      }
    }
    const roster = [...rosterById.values()];
    const ids = new Set(rosterById.keys());
    for (const id of selected) if (!ids.has(id)) selected.delete(id);
    const savedProposal = hasProposal(date, revision) && proposal.players.every(player => ids.has(player.id)) ? proposal : null;
    if (savedProposal && (restoreResult || !confirmedLineup || savedProposal.revision === revision)) {
      selected.clear();
      for (const player of savedProposal.players) selected.add(player.id);
    } else if (confirmedLineup) {
      const confirmedIds = confirmedLineup.memberIds ?? [...confirmedLineup.blue, ...confirmedLineup.red].flatMap(name => {
        const matches = roster.filter(player => player.name === name);
        return matches.length === 1 ? [matches[0].id] : [];
      });
      selected.clear();
      for (const id of confirmedIds) if (ids.has(id)) selected.add(id);
    }
    const lastMatchIds = (history.at(-1)?.players ?? []).map(player => profiles.find(player.name)?.id ?? player.id);
    const canReuseLastMatch = lastMatchIds.length === required && new Set(lastMatchIds).size === required
      && lastMatchIds.every(id => ids.has(id));

    content.innerHTML = `<div class="panel team-layout">
      <form class="team-picker" aria-labelledby="team-picker-heading">
        <div class="panel-head"><h2 id="team-picker-heading" tabindex="-1">Thành viên nhóm</h2>
          <div class="team-picker-tools">
            <span class="team-count" role="status"></span>
            ${canReuseLastMatch ? '<button type="button" class="team-reuse" data-select-last-match>Chọn từ trận trước</button>' : ""}
          </div>
        </div>
        ${roster.length ? `<div class="team-choice-grid">${roster.map(playerChoice).join("")}</div>` : '<p class="empty">Danh sách thành viên trống.</p>'}
        <div class="team-picker-actions">
          <p class="form-error team-confirm-status" role="alert"></p>
          <button type="reset" class="quiet-button">Bỏ chọn</button>
          <button type="submit" class="button">Chia đội</button>
        </div>
      </form>
      <section class="team-result" aria-labelledby="team-result-heading" hidden>
        <div class="panel-head">
          <div class="team-result-title">
            <button type="button" class="icon-control" data-back-to-members aria-label="Quay lại chọn thành viên" title="Quay lại chọn thành viên">
              ${backIcon}
            </button>
            <h2 id="team-result-heading" tabindex="-1">Đội hình thi đấu</h2>
            <span class="team-published-badge">Đã chốt</span>
          </div>
          <div class="team-result-tools">
            ${rulesButton}
            <div class="team-copy-control">
              <button type="button" class="icon-control" data-copy-teams aria-label="Sao chép đội hình" title="Sao chép đội hình">
                ${copyIcon}
              </button>
              <span class="team-copy-confirmation" role="status"></span>
            </div>
          </div>
        </div>
        <div class="team-result-content"></div>
        <p class="team-copy-status" role="status"></p>
        <textarea class="team-copy-text" aria-label="Đội hình để sao chép" readonly hidden></textarea>
        ${orderDetails()}
      </section>
    </div>`;

    const layout = content.querySelector(".team-layout");
    const form = content.querySelector(".team-picker");
    const controls = [...form.querySelectorAll('input[name="player"]')];
    const count = form.querySelector(".team-count");
    const submit = form.querySelector('[type="submit"]');
    const reset = form.querySelector('[type="reset"]');
    const reuse = form.querySelector("[data-select-last-match]");
    const confirmStatus = form.querySelector(".team-confirm-status");
    const resultsPanel = content.querySelector(".team-result");
    const result = resultsPanel.querySelector(".team-result-content");
    const order = resultsPanel.querySelector(".team-order-content");
    const back = resultsPanel.querySelector("[data-back-to-members]");
    const copy = content.querySelector("[data-copy-teams]");
    const copyConfirmation = content.querySelector(".team-copy-confirmation");
    const copyStatus = content.querySelector(".team-copy-status");
    const copyText = content.querySelector(".team-copy-text");
    let lineup;
    let confirmationTimer;
    let saving = false;
    let currentRevision = revision;

    function clearCopyConfirmation() {
      clearTimeout(confirmationTimer);
      copyConfirmation.textContent = "";
    }

    function updateSelection() {
      count.textContent = `Đã chọn ${selected.size}/${required}`;
      submit.disabled = saving || selected.size !== required;
      submit.textContent = saving ? "Đang chốt…" : "Chia đội";
      reset.disabled = saving || selected.size === 0;
      if (reuse) reuse.disabled = saving;
      for (const input of controls) input.disabled = saving || (!input.checked && selected.size >= required);
    }

    function replaceSelection(ids) {
      selected.clear();
      for (const id of ids) selected.add(id);
      for (const input of controls) input.checked = selected.has(input.value);
      updateSelection();
    }

    function showConfirmedLineup(players) {
      const rows = blueSlots.map((blueSlot, index) => [blueSlot, redSlots[index]].map(slot => ({ name: players[slot - 1].name, slot })));
      result.innerHTML = resultMarkup(rows);
      order.innerHTML = orderMarkup(players);
      lineup = clipboardTable(rows);
      copyStatus.textContent = "";
      confirmStatus.textContent = "";
      copyText.hidden = true;
      form.hidden = true;
      resultsPanel.hidden = false;
    }

    reuse?.addEventListener("click", () => replaceSelection(lastMatchIds));
    form.addEventListener("change", event => {
      const input = event.target;
      if (input.checked) selected.add(input.value);
      else selected.delete(input.value);
      updateSelection();
    });
    form.addEventListener("reset", event => {
      event.preventDefault();
      replaceSelection([]);
      controls[0]?.focus();
    });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (saving || selected.size !== required) return;
      const players = roster.filter(player => selected.has(player.id));
      const idsAt = slots => slots.map(slot => players[slot - 1].id);
      saveProposal({ date, players });
      confirmStatus.textContent = "";
      saving = true;
      updateSelection();
      try {
        const saved = await onConfirm({ blue: idsAt(blueSlots), red: idsAt(redSlots), blueSlots }, currentRevision);
        currentRevision = saved.lineup.revision;
        saveProposal({ date, players, revision: currentRevision });
        if (layout.isConnected) {
          layout.dataset.slide = "result";
          showConfirmedLineup(players);
          content.querySelector("#team-result-heading").focus();
        }
      } catch (error) {
        confirmStatus.textContent = error.message;
      } finally {
        saving = false;
        if (layout.isConnected) updateSelection();
      }
    });
    back.addEventListener("click", () => {
      saveProposal(null);
      lineup = undefined;
      clearCopyConfirmation();
      layout.dataset.slide = "members";
      resultsPanel.hidden = true;
      form.hidden = false;
      content.querySelector("#team-picker-heading").focus();
    });
    copy.addEventListener("click", async () => {
      const table = lineup;
      if (!table) return;
      try {
        await writeClipboard(table);
        if (table !== lineup || resultsPanel.hidden) return;
        clearCopyConfirmation();
        copyText.hidden = true;
        copyStatus.textContent = "";
        copyConfirmation.textContent = "Đã sao chép đội hình";
        confirmationTimer = setTimeout(clearCopyConfirmation, 2500);
      } catch {
        if (table !== lineup || resultsPanel.hidden) return;
        clearCopyConfirmation();
        copyStatus.textContent = "Bạn có thể sao chép thủ công từ ô bên dưới.";
        copyText.value = table.text;
        copyText.hidden = false;
        copyText.focus();
        copyText.select();
      }
    });
    updateSelection();
    if (restoreResult && savedProposal?.revision != null) showConfirmedLineup(savedProposal.players);
  }

  return {
    render,
    backIcon,
    copyIcon,
    rulesButton,
    rulesDialog,
    showRules,
    hasProposal,
    publishedMarkup,
    copyPublished: lineup => writeClipboard(clipboardTable(publishedRows(lineup)))
  };
})();
