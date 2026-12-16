const teamFund = (() => {
  const api = "/api/team-fund";
  const dialog = document.querySelector("#fund-editor");
  const get = selector => dialog.querySelector(selector);
  const form = get("form");
  const list = get(".fund-list");
  const submit = get('[type="submit"]');
  const error = get(".form-error");
  const add = get("[data-add]");
  const fmt = new Intl.NumberFormat("vi-VN");
  const money = v => v == null ? "Chưa cập nhật" : fmt.format(v) + " ₫";
  const date = new Intl.DateTimeFormat("vi-VN", { timeZone:"Asia/Ho_Chi_Minh", dateStyle:"short", timeStyle:"short" });
  let admin = false, state, editing, failed = false;

  function paint() {
    const value = document.querySelector("#team-fund b");
    const label = failed ? "Chưa tải được" : state ? money(state.balance) : "Đang tải…";
    if (value) value.textContent = label;
    get("strong").textContent = label;
    add.hidden = !admin || !form.hidden || !state?.entries || failed;
    get("[data-retry]").hidden = !failed;
  }

  function row(entry) {
    const item = document.createElement("li");
    const incoming = entry.delta > 0;
    const kind = !entry.delta ? "Mốc" : incoming ? "Thu" : "Chi";
    item.className = !entry.delta ? "opening" : incoming ? "income" : "expense";
    item.innerHTML = "<span></span><div><b></b><small></small></div><div><b></b><small></small></div>";
    const [badge, info, amount] = item.children;
    badge.textContent = kind;
    info.firstChild.textContent = entry.reason;
    info.lastChild.textContent = date.format(new Date(entry.updatedAt));
    amount.firstChild.textContent = (entry.delta ? incoming ? "+" : "−" : "") + money(Math.abs(entry.delta || entry.balance));
    amount.lastChild.textContent = "Còn " + money(entry.balance);
    return item;
  }

  async function refresh(history = dialog.open) {
    paint();
    try {
      const response = await fetch(api + (history ? "?history=1" : ""), { cache: "no-store" });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!state || data.revision > state.revision || (data.revision === state.revision && history)) state = data;
      failed = false;
      if (history && state.entries) {
        list.replaceChildren(...state.entries.map(row));
        if (!state.entries.length) list.textContent = "Chưa có khoản thu chi nào.";
      }
    } catch {
      failed = true;
      list.textContent = "Chưa tải được lịch sử quỹ.";
    }
    paint();
  }

  function closeForm() {
    form.hidden = true;
    error.textContent = "";
    paint();
  }
  function setAdmin(enabled) {
    admin = enabled;
    if (!admin) closeForm();
    paint();
  }
  document.querySelector("#content").addEventListener("click", event => {
    if (!event.target.closest("#team-fund")) return;
    dialog.showModal();
    list.textContent = "Đang tải lịch sử…";
    refresh(true);
  });
  get("[data-retry]").onclick = () => refresh(true);
  get("[data-close]").onclick = () => dialog.close();
  dialog.addEventListener("close", closeForm);
  dialog.addEventListener("click", event => {
    if (event.target !== dialog || submit.disabled) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  });
  add.onclick = () => {
    if (!admin || !state) return;
    editing = state.revision;
    form.reset();
    form.hidden = false;
    paint();
    form.elements.amount.focus();
  };
  get("[data-cancel]").onclick = closeForm;
  form.onchange = () => {
    get("[data-amount]").textContent = form.elements.kind.value === "balance" ? "Số dư mới (VNĐ)" : "Số tiền (VNĐ)";
  };
  form.addEventListener("reset", () => { get("[data-amount]").textContent = "Số tiền (VNĐ)"; });
  form.onsubmit = async event => {
    event.preventDefault();
    if (!admin || submit.disabled) return;
    const raw = form.elements.amount.value.trim();
    const amount = Number(raw.replaceAll(".", ""));
    const reason = form.elements.reason.value.trim();
    const kind = form.elements.kind.value;
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(raw) || !Number.isSafeInteger(amount) || (!amount && kind !== "balance")) {
      error.textContent = "Nhập số tiền hợp lệ, ví dụ 500.000.";
      return;
    }
    if (!reason) { error.textContent = "Hãy nhập lý do."; return; }
    submit.disabled = true;
    try {
      const response = await fetch(api, { method:"PUT", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ kind, amount, reason, revision:editing }) });
      const data = await response.json();
      if (response.status === 401) {
        setAdmin(false);
        teamDay.refreshAdmin();
        window.alert("Phiên quản trị đã hết hạn. Hãy đăng nhập lại.");
        return;
      }
      if (!response.ok) {
        if (response.status === 409) { await refresh(true); closeForm(); window.alert(data.error); }
        else error.textContent = data.error;
        return;
      }
      state = data;
      closeForm();
      await refresh(true);
    } catch {
      error.textContent = "Hãy kiểm tra lại lịch sử trước khi thử lưu lại.";
    } finally { submit.disabled = false; }
  };
  return { refresh, setAdmin };
})();
