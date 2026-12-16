window.bpmPlayers = (() => {
  const dialog = document.querySelector("#player-editor");
  const form = document.querySelector("#player-editor-form");
  const formError = document.querySelector("#player-editor-error");
  const status = document.querySelector("#player-save-status");
  let canEdit = false;
  let roster;
  let rerender;
  let editing;
  let editingRevision;
  let loadError = false;

  const identity = value => value.normalize("NFC").trim().toLocaleLowerCase("vi");
  const escape = value => String(value ?? "").replace(/[&<>"']/g, ch =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const playerInitials = name => name.split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join("").toLocaleUpperCase("vi");
  const roles = { TOP: "Top", JUNGLE: "Rừng", MID: "Mid", ADC: "ADC", SUPPORT: "Support" };
  const active = () => roster?.members.filter(member => !member.archived) ?? [];
  const player = id => active().find(member => member.id === id);

  function find(name) {
    const id = identity(name);
    const assigned = active().find(member => member.accounts.some(account => identity(account) === id));
    if (assigned || id.includes("#")) return assigned;
    return active().find(member => [member.name, member.sourceName].some(value => identity(value) === id));
  }

  const memberForEntry = entry => player(entry.id) ?? find(entry.name);

  function ranking(standings, { includeEstimates = false } = {}) {
    const confirmedMembers = new Set();
    const rows = standings.map(entry => {
      const member = memberForEntry(entry);
      if (member) confirmedMembers.add(member.id);
      return { ...entry, memberId: member?.id };
    });
    for (const member of active()) {
      if (confirmedMembers.has(member.id)) continue;
      const rank = includeEstimates && Number.isSafeInteger(member.estimatedRank) && member.estimatedRank > 0
        ? member.estimatedRank : null;
      rows.push({ id: member.id, memberId: member.id, name: member.name, rank, estimated: rank != null, games: 0 });
    }
    return rows.sort((left, right) => (left.rank ?? Infinity) - (right.rank ?? Infinity)
      || Number(!!left.estimated) - Number(!!right.estimated)
      || (left.estimated || left.rank == null ? left.name.localeCompare(right.name, "vi") : 0));
  }

  function renderCards() {
    return active().map(member => {
      const nameId = `member-name-${escape(member.id)}`;
      const identityMarkup = `<span class="avatar" aria-hidden="true">${escape(playerInitials(member.name))}</span>
        <span class="member-identity"><span class="member-name" id="${nameId}">${escape(member.name)}</span>${member.tag ? `<span class="member-tag">#${escape(member.tag)}</span>` : ""}</span>`;
      const header = canEdit
        ? `<button class="member-top" type="button" data-edit-player="${escape(member.id)}" aria-label="Chỉnh sửa ${escape(member.name)}" title="Chỉnh sửa hồ sơ">${identityMarkup}</button>`
        : `<span class="member-top">${identityMarkup}</span>`;
      return `<article class="panel member-card">
        <h2 aria-labelledby="${nameId}">${header}</h2>
        <ul class="account-list" aria-label="Riot ID của ${escape(member.name)}">
          ${member.accounts.length ? member.accounts.map(account => `<li>${escape(account)}</li>`).join("") : '<li class="account-empty">Chưa gắn Riot ID</li>'}
        </ul>
        ${member.roles.length ? `<p class="member-roles">${[...member.roles].map(role => escape(roles[role] || role)).join(" · ")}</p>` : ""}
      </article>`;
    }).join("");
  }

  function unassignedPanel() {
    if (!roster.unassigned.length) return "";
    if (!canEdit) return `<section class="panel unassigned-panel" aria-labelledby="unassigned-title">
      <h2 id="unassigned-title">Tài khoản chờ gán</h2>
      <ul class="account-list">${roster.unassigned.map(account => `<li>${escape(account)}</li>`).join("")}</ul>
    </section>`;
    const options = active().map(member => `<option value="${escape(member.id)}">${escape(member.name)}</option>`).join("");
    return `<section class="panel unassigned-panel" aria-labelledby="unassigned-title">
      <h2 id="unassigned-title">Tài khoản chờ gán</h2>
      ${roster.unassigned.map(account => `<form class="unassigned-row" data-assign-account="${escape(account)}">
        <strong>${escape(account)}</strong>
        <label><span class="visually-hidden">Chọn người chơi cho ${escape(account)}</span><select name="member" required>
          <option value="">Chọn người chơi</option>${options}
        </select></label>
        <button class="button" type="submit" aria-label="Gán ${escape(account)}">Gán</button>
        <p class="form-error" role="alert"></p>
      </form>`).join("")}
    </section>`;
  }

  function render() {
    const archived = roster?.members.filter(member => member.archived) ?? [];
    return `<section class="section-top directory-heading" aria-labelledby="page-title">
        <a href="#bang-xep-hang" class="icon-control directory-back" aria-label="Về bảng xếp hạng" title="Về bảng xếp hạng">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true" focusable="false">
            <path d="m12 6-6 6 6 6M6 12h12"/>
          </svg>
        </a>
        <h1 id="page-title" tabindex="-1">Danh sách người chơi</h1>
        ${roster ? `<p><span>${active().length} người chơi</span> <span class="count-separator" aria-hidden="true">·</span> <span>${active().reduce((total, member) => total + member.accounts.length, 0)} Riot ID đã gán</span></p>` : ""}
      </section>
      ${roster ? `${unassignedPanel()}<section class="member-grid" aria-label="Người chơi trong nhóm">${renderCards()}</section>
        ${archived.length ? `<details class="panel archived-members"><summary>Hồ sơ cũ đã thay thế (${archived.length})</summary>
          <ul>${archived.map(member => `<li>${escape(member.name)}</li>`).join("")}</ul></details>` : ""}`
        : `<p class="panel empty">${loadError ? "Chưa tải được danh sách. Hãy tải lại trang." : "Đang tải danh sách…"}</p>`}`;
  }

  async function load(onChange) {
    rerender = onChange;
    try {
      const response = await fetch("players.json", { cache: "no-store" });
      if (!response.ok) throw new Error("Danh sách không tải được.");
      roster = await response.json();
    } catch {
      loadError = true;
    }
    rerender();
  }

  function setAdmin(admin) {
    if (canEdit === admin) return;
    canEdit = admin;
    if (!admin && dialog.open) dialog.close();
    if (content.querySelector(".directory-heading")) rerender?.();
  }

  function openEditor(id) {
    if (!canEdit) return;
    editing = player(id);
    if (!editing) return;
    editingRevision = roster.revision;
    formError.textContent = "";
    document.querySelector("#player-editor-avatar").textContent = playerInitials(editing.name);
    document.querySelector("#player-editor-name").textContent = editing.name;
    form.elements.namedItem("tag").value = editing.tag;
    form.elements.namedItem("accounts").value = editing.accounts.join("\n");
    const standings = window.BPM_HISTORY?.findLast(game => game.standings.length)?.standings ?? [];
    const hasConfirmedRank = standings.some(entry => memberForEntry(entry)?.id === id);
    const estimatedRank = form.elements.namedItem("estimatedRank");
    estimatedRank.value = editing.estimatedRank ?? "";
    estimatedRank.disabled = hasConfirmedRank;
    document.querySelector("#player-estimated-rank").hidden = hasConfirmedRank;
    dialog.showModal();
  }

  async function save(member, tag, accounts, { revision = roster.revision, estimatedRank } = {}) {
    const response = await fetch("/api/players", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: member.id, revision, tag, accounts, estimatedRank })
    });
    if (response.status === 401) {
      teamDay.refreshAdmin();
      window.alert("Phiên quản trị đã hết hạn. Hãy đăng nhập lại để chỉnh sửa hồ sơ.");
      throw new Error("Phiên quản trị đã hết hạn.");
    }
    if (response.status === 405 || response.status === 501 || response.status === 404) {
      throw new Error("Chưa kết nối được dịch vụ lưu hồ sơ. Hãy tải lại trang.");
    }
    const payload = await response.json();
    if (!response.ok) {
      if (payload.roster) roster = payload.roster;
      throw new Error(payload.error || "Chưa lưu được thay đổi.");
    }
    roster = payload;
    status.textContent = `Đã lưu hồ sơ ${member.name}.`;
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const member = editing;
    if (!member) return;
    const button = form.querySelector('button[type="submit"]');
    const estimatedRank = form.elements.namedItem("estimatedRank");
    button.disabled = true;
    formError.textContent = "";
    try {
      await save(member, form.elements.namedItem("tag").value,
        form.elements.namedItem("accounts").value.split(/\r?\n/).map(account => account.trim()).filter(Boolean), {
          revision: editingRevision,
          estimatedRank: estimatedRank.disabled ? undefined : estimatedRank.value === "" ? null : estimatedRank.valueAsNumber
        });
      dialog.close();
      rerender();
      document.querySelector(`[data-edit-player="${CSS.escape(member.id)}"]`)?.focus();
    } catch (error) {
      formError.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  function isEditorBackdrop(event) {
    if (event.target !== dialog) return false;
    const { left, top, right, bottom } = dialog.getBoundingClientRect();
    return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
  }

  let backdropPressed = false;
  dialog.addEventListener("pointerdown", event => {
    backdropPressed = isEditorBackdrop(event);
  });
  dialog.addEventListener("click", event => {
    if (backdropPressed && isEditorBackdrop(event)) dialog.close();
    backdropPressed = false;
  });

  const content = document.querySelector("#content");
  content.addEventListener("click", event => {
    const trigger = event.target.closest("[data-edit-player]");
    if (trigger) openEditor(trigger.dataset.editPlayer);
  });
  content.addEventListener("submit", async event => {
    const assignment = event.target.closest("form[data-assign-account]");
    if (!assignment || !canEdit) return;
    event.preventDefault();
    const member = player(assignment.elements.namedItem("member").value);
    if (!member) return;
    const button = assignment.querySelector("button");
    const errorNode = assignment.querySelector(".form-error");
    errorNode.textContent = "";
    button.disabled = true;
    try {
      await save(member, member.tag, [...member.accounts, assignment.dataset.assignAccount]);
      rerender();
      document.querySelector(`[data-edit-player="${CSS.escape(member.id)}"]`)?.focus();
    } catch (error) {
      errorNode.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  const list = () => roster || loadError ? active() : null;
  return { render, find, load, setAdmin, list, ranking, get: player, count: () => list()?.length ?? null };
})();
