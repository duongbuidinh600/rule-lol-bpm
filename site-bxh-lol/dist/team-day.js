const teamDay = (() => {
  const lineupsApi = "/api/team-lineups";
  const sessionApi = "/api/admin/session";
  const isLocal = ["127.0.0.1", "localhost"].includes(location.hostname);
  let admin = false;
  let onAdminChange = () => {};
  let refreshAdmin = () => {};
  const vietnamDate = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit"
  });

  function todayKey() {
    const { year, month, day } = Object.fromEntries(vietnamDate.formatToParts().map(part => [part.type, part.value]));
    return `${year}-${month}-${day}`;
  }

  async function request(url, options) {
    const response = await fetch(url, { cache: "no-store", ...options });
    if (!response.headers.get("content-type")?.includes("application/json")) {
      throw new Error("Chưa kết nối được máy chủ đội hình.");
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Thao tác chưa thành công. Hãy thử lại.");
    return data;
  }

  function sendJson(method, body) {
    return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  }

  function initializeAdmin() {
    if (!isLocal) return;
    const login = document.querySelector("[data-team-login]");
    const logout = document.querySelector("[data-team-logout]");
    const dialog = document.querySelector("#team-login-dialog");
    const form = dialog.querySelector(".team-login-form");

    function updateSession(isAdmin) {
      admin = isAdmin;
      login.hidden = admin;
      logout.hidden = !admin;
      window.bpmPlayers.setAdmin(admin);
      teamFund.setAdmin(admin);
      onAdminChange();
    }

    login.addEventListener("click", () => dialog.showModal());
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const message = form.querySelector(".form-error");
      const button = form.querySelector('[type="submit"]');
      message.textContent = "";
      button.disabled = true;
      try {
        await request(sessionApi, sendJson("POST", { password: form.elements.password.value }));
        form.reset();
        dialog.close();
        updateSession(true);
        logout.focus();
      } catch (error) {
        message.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    });
    logout.addEventListener("click", async () => {
      logout.disabled = true;
      try {
        await request(sessionApi, { method: "DELETE" });
        updateSession(false);
        login.focus();
      } catch (error) {
        window.alert(error.message);
      } finally {
        logout.disabled = false;
      }
    });
    refreshAdmin = () => request(sessionApi).then(session => updateSession(session.admin === true)).catch(() => updateSession(false));
    refreshAdmin();
  }

  function render(content, history, profiles) {
    content.innerHTML = `<div class="team-day">
      <section class="section-top team-day-heading">
        <div class="team-day-title">
          <button type="button" class="icon-control" data-close-team-editor aria-label="Về đội hình thi đấu" title="Về đội hình thi đấu" hidden>${teamBuilder.backIcon}</button>
          <h1 id="page-title" tabindex="-1">Chia team</h1>
        </div>
        <h2 class="team-day-date" tabindex="-1">Đội hình ngày <time></time></h2>
      </section>
      <section class="panel team-layout team-published" aria-labelledby="team-published-heading">
        <div class="panel-head">
          <div class="team-published-title">
            <h2 id="team-published-heading" tabindex="-1">Đội hình thi đấu</h2>
            <span class="team-published-badge" hidden>Đã chốt</span>
          </div>
          <div class="team-day-actions">
            <button type="button" class="button" data-team-edit hidden>Chia đội hôm nay</button>
            ${teamBuilder.rulesButton}
            <div class="team-copy-control" hidden>
              <button type="button" class="icon-control" data-copy-published aria-label="Sao chép đội hình" title="Sao chép đội hình">${teamBuilder.copyIcon}</button>
              <span class="team-copy-confirmation" role="status"></span>
            </div>
          </div>
        </div>
        <div class="team-published-result"></div>
      </section>
      <section class="team-day-editor" hidden>
        <div class="team-editor-content"></div>
      </section>
      ${teamBuilder.rulesDialog}
    </div>`;

    const view = content.querySelector(".team-day");
    const published = view.querySelector(".team-published");
    const editor = view.querySelector(".team-day-editor");
    const editorContent = editor.querySelector(".team-editor-content");
    const dateHeading = view.querySelector(".team-day-date");
    const dateDisplay = dateHeading.querySelector("time");
    const result = view.querySelector(".team-published-result");
    const badge = published.querySelector(".team-published-badge");
    const copyControl = published.querySelector(".team-copy-control");
    const status = copyControl.querySelector(".team-copy-confirmation");
    const edit = view.querySelector("[data-team-edit]");
    const closeEditor = view.querySelector("[data-close-team-editor]");
    const rules = view.querySelector("#team-rules");
    let shown;
    let loadId = 0;
    let copyTimer;

    function showDate(date) {
      dateDisplay.dateTime = date;
      dateDisplay.textContent = dateLabel(date);
    }

    showDate(todayKey());

    function updateActions() {
      edit.hidden = !admin;
      edit.disabled = !shown;
      edit.textContent = shown?.lineup ? "Chỉnh đội hình" : "Chia đội hôm nay";
    }

    function setEditorVisible(visible) {
      editor.hidden = !visible;
      published.hidden = visible;
      closeEditor.hidden = !visible;
    }

    function clearCopyStatus() {
      clearTimeout(copyTimer);
      status.textContent = "";
    }

    function showLineup(data) {
      shown = data;
      showDate(data.date);
      badge.hidden = !data.lineup;
      copyControl.hidden = !data.lineup;
      clearCopyStatus();
      result.innerHTML = data.lineup ? teamBuilder.publishedMarkup(data.lineup, history, profiles)
        : '<p class="empty" role="status">Chưa có đội hình hôm nay.</p>';
      updateActions();
    }

    async function loadLineup() {
      const id = ++loadId;
      shown = undefined;
      badge.hidden = true;
      copyControl.hidden = true;
      clearCopyStatus();
      result.innerHTML = '<p class="empty" role="status">Đang tải đội hình…</p>';
      updateActions();
      try {
        const data = await request(isLocal ? lineupsApi : "/team-lineup.json");
        if (!view.isConnected || id !== loadId) return;
        const today = todayKey();
        showLineup(isLocal || data.date === today ? data : { date: today, lineup: null });
      } catch (error) {
        if (view.isConnected && id === loadId) result.innerHTML = `<p class="empty" role="status">${esc(error.message)}</p>`;
      }
    }

    function openEditor({ restoreResult = false } = {}) {
      if (!admin || !shown) return;
      const { date, lineup } = shown;
      const revision = lineup?.revision ?? 0;
      setEditorVisible(true);
      teamBuilder.render(editorContent, history, profiles, {
        date,
        revision,
        lineup,
        restoreResult,
        async onConfirm(teams, currentRevision) {
          closeEditor.disabled = true;
          try {
            const saved = await request(lineupsApi, sendJson("PUT", { ...teams, date, revision: currentRevision }));
            if (view.isConnected) showLineup(saved);
            return saved;
          } finally {
            closeEditor.disabled = false;
          }
        }
      });
      if (!restoreResult) dateHeading.focus();
    }

    view.addEventListener("click", event => {
      if (event.target.closest("[data-team-rules]")) {
        teamBuilder.showRules(rules, editor.hidden ? shown?.lineup : null);
      }
    });
    edit.addEventListener("click", () => openEditor());
    closeEditor.addEventListener("click", () => {
      setEditorVisible(false);
      loadLineup();
      view.querySelector("#team-published-heading").focus();
    });
    view.querySelector("[data-copy-published]").addEventListener("click", async () => {
      const lineup = shown?.lineup;
      if (!lineup) return;
      let message = "Đã sao chép đội hình";
      try {
        await teamBuilder.copyPublished(lineup);
      } catch {
        message = "Chưa sao chép được";
      }
      if (shown?.lineup !== lineup) return;
      clearCopyStatus();
      status.textContent = message;
      copyTimer = setTimeout(clearCopyStatus, 2500);
    });

    function syncAdmin() {
      if (!view.isConnected) return;
      if (!admin && !editor.hidden) {
        editorContent.replaceChildren();
        setEditorVisible(false);
      }
      updateActions();
      if (admin && editor.hidden && shown && teamBuilder.hasProposal(shown.date, shown.lineup?.revision ?? 0)) {
        openEditor({ restoreResult: true });
      }
    }
    onAdminChange = syncAdmin;
    loadLineup().then(syncAdmin);
  }

  return { initializeAdmin, refreshAdmin: () => refreshAdmin(), render };
})();
