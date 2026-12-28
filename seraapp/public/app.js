const app = document.getElementById("app");

const state = {
  authed: false,
  needsSetup: false,
  activeSeason: null,
  page: "loading", // loading|setup|login|home
};

const TABS = [
  { key: "pano", label: "Pano" },
  { key: "alim", label: "Alım" },
  { key: "hareket", label: "Hareket" },
  { key: "satis", label: "Piyasa" },
  { key: "ortak", label: "Ortak" },
  { key: "notlar", label: "Notlar" },
];

state.activeTab = state.activeTab || "pano";
state.alimSubTab = state.alimSubTab || "fidan";
state.hareketSubTab = state.hareketSubTab || "ilac";
state.satisSubTab = state.satisSubTab || "piyasa";
state.notlarCategoryFilter = state.notlarCategoryFilter || "";
state.settingsOpen = state.settingsOpen || false;
state.settingsTab = state.settingsTab || "seasons";

async function apiCall(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { "content-type": "application/json", ...(opts.headers || {}) },
    credentials: "same-origin",
  });
  if (res.status === 401) {
    state.authed = false;
    if (state.page !== "setup") state.page = "login";
    render();
    throw new Error("unauthorized");
  }
  if (!res.ok && res.status !== 204) {
    let msg = "Beklenmedik hata";
    try { msg = (await res.json()).error || msg; } catch {}
    toast(msg, "error");
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

function toast(message, kind = "") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function openModal({ title, body, onSave, saveLabel = "Kaydet" }) {
  // body: HTML string with form fields (inputs should have ids)
  // onSave: async (modalRoot) => Promise<boolean> — return true to close
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `
    <div class="modal-card">
      <h2>${escape(title)}</h2>
      ${body}
      <div class="modal-actions">
        <button class="secondary" id="modal_cancel">İptal</button>
        <button class="primary" id="modal_save">${escape(saveLabel)}</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  document.getElementById("modal_cancel").onclick = close;
  document.getElementById("modal_save").onclick = async () => {
    const btn = document.getElementById("modal_save");
    btn.disabled = true;
    try {
      const ok = await onSave(overlay);
      if (ok !== false) close();
    } finally {
      btn.disabled = false;
    }
  };
}

function showDetailModal(title, rows) {
  // rows: [{ label, value }] — value already a display string; null/"" rows skipped
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `
    <div class="modal-card">
      <h2>${escape(title)}</h2>
      ${rows.filter(r => r.value !== null && r.value !== undefined && r.value !== "").map(r => `
        <div class="list-item">
          <div class="meta">${escape(r.label)}</div>
          <div style="text-align:right;">${escape(String(r.value))}</div>
        </div>`).join("")}
      <div class="modal-actions">
        <button class="secondary" id="detail_close">Kapat</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  document.getElementById("detail_close").onclick = close;
}

function html(strings, ...values) {
  // basit template helper; XSS önlemiyor — tüm dinamik metinler textContent ile yazılır
  return strings.reduce((acc, s, i) => acc + s + (values[i] ?? ""), "");
}

// --- Sayfalar ---

function renderLoading() {
  app.innerHTML = `<div class="empty">Yükleniyor…</div>`;
}

function renderSetup() {
  app.innerHTML = `
    <main>
      <img src="/logo.svg" alt="SerApp" style="display:block; margin:40px auto 12px; width:80px; height:80px;" />
      <h1 style="text-align:center; margin:0;">SerApp</h1>
      <p style="text-align:center; color:var(--muted);">İlk kurulum: parola belirle.</p>
      <div class="card" style="margin-top:24px;">
        <label>Parola</label>
        <input id="pw" type="password" autocomplete="new-password" />
        <div style="height:16px;"></div>
        <button class="primary" id="submit">Kur</button>
      </div>
    </main>
  `;
  document.getElementById("submit").onclick = async () => {
    const pw = document.getElementById("pw").value;
    if (!pw) return toast("Parola gerekli", "error");
    try {
      await apiCall("/api/setup", { method: "POST", body: JSON.stringify({ password: pw }) });
      toast("Kurulum tamam. Giriş yapabilirsin.");
      state.needsSetup = false;
      state.page = "login";
      render();
    } catch {}
  };
}

function renderLogin() {
  app.innerHTML = `
    <main>
      <img src="/logo.svg" alt="SerApp" style="display:block; margin:40px auto 12px; width:80px; height:80px;" />
      <h1 style="text-align:center; margin:0;">SerApp</h1>
      <div class="card" style="margin-top:24px;">
        <label>Parola</label>
        <input id="pw" type="password" autocomplete="current-password" />
        <div style="height:16px;"></div>
        <button class="primary" id="submit">Giriş</button>
      </div>
    </main>
  `;
  document.getElementById("submit").onclick = async () => {
    const pw = document.getElementById("pw").value;
    try {
      await apiCall("/api/auth/login", { method: "POST", body: JSON.stringify({ password: pw }) });
      state.authed = true;
      state.page = "home";
      await bootstrap();
    } catch {}
  };
}

function renderHome() {
  app.innerHTML = `
    <header class="season-bar">
      <div class="row" style="gap:10px; align-items:center; min-width:0;">
        <img src="/logo.svg" alt="" style="width:32px; height:32px; flex-shrink:0;" />
        <div style="min-width:0;">
          <div class="value" style="line-height:1.1;">SerApp</div>
          <div class="label" id="seasonName" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${state.activeSeason ? escape(state.activeSeason.name) : "Sezon yok"}</div>
        </div>
      </div>
      <div class="row" style="gap:4px;">
        <button class="settings" id="themeToggle" aria-label="Tema değiştir" title="Tema değiştir">◐</button>
        <button class="settings" id="openSettings" aria-label="Ayarlar">⚙</button>
      </div>
    </header>
    <main id="content"></main>
    <nav class="bottom">
      ${TABS.map(t => `<button data-tab="${t.key}" class="${state.activeTab === t.key ? "active" : ""}">${t.label}</button>`).join("")}
    </nav>
  `;
  document.querySelectorAll("nav.bottom button").forEach(b => {
    b.onclick = () => { state.activeTab = b.dataset.tab; renderHome(); };
  });
  document.getElementById("openSettings").onclick = () => { state.settingsOpen = true; renderSettings(); };
  document.getElementById("themeToggle").onclick = toggleTheme;
  renderTabContent();
}

function renderTabContent() {
  const c = document.getElementById("content");
  // Notes are season-independent; everything else needs an active season
  if (!state.activeSeason && state.activeTab !== "pano" && state.activeTab !== "notlar") {
    c.innerHTML = `<div class="card"><div class="empty">Önce ⚙ Ayarlar > Sezonlar'dan bir sezon oluşturup "Aktif et" deyin.</div></div>`;
    return;
  }
  if (state.activeTab === "pano") {
    renderPano(c);
  } else if (state.activeTab === "alim") {
    renderAlimTab(c);
  } else if (state.activeTab === "hareket") {
    renderHareketTab(c);
  } else if (state.activeTab === "satis") {
    renderSatisTab(c);
  } else if (state.activeTab === "ortak") {
    renderOrtakTab(c);
  } else if (state.activeTab === "notlar") {
    renderNotlarTab(c);
  } else {
    c.innerHTML = `<div class="card"><h2>${escape(TABS.find(t=>t.key===state.activeTab).label)}</h2><div class="empty">Bu modül sonraki fazlarda gelecek.</div></div>`;
  }
}

function renderAlimTab(container) {
  const SUBS = [
    { key: "fidan", label: "Fidan" },
    { key: "sarf", label: "Sarf" },
    { key: "ilac", label: "İlaç" },
  ];
  container.innerHTML = `
    <div class="tabs-pill">
      ${SUBS.map(s =>
        `<button class="${state.alimSubTab===s.key?"active":""}" data-sub="${s.key}">${s.label}</button>`
      ).join("")}
    </div>
    <div id="alimBody"></div>
  `;
  container.querySelectorAll("[data-sub]").forEach(b => {
    b.onclick = () => { state.alimSubTab = b.dataset.sub; renderTabContent(); };
  });
  const body = document.getElementById("alimBody");
  if (state.alimSubTab === "fidan") renderFidanAlim(body);
  else if (state.alimSubTab === "sarf") renderSarfAlim(body);
  else if (state.alimSubTab === "ilac") renderIlacAlim(body);
}

async function renderFidanAlim(body) {
  body.innerHTML = `<div class="card"><div class="empty">Yükleniyor…</div></div>`;
  const seasonId = state.activeSeason.id;
  const [types, varieties, list] = await Promise.all([
    apiCall("/api/master/crop-types"),
    apiCall("/api/master/crop-varieties"),
    apiCall(`/api/seedlings?season_id=${seasonId}`),
  ]);
  const today = new Date().toISOString().slice(0,10);

  // Stock = aggregate this season's seedling purchases by (type, variety)
  const stockMap = new Map();
  for (const r of list) {
    const key = `${r.crop_type_id}:${r.crop_variety_id}`;
    stockMap.set(key, (stockMap.get(key) ?? 0) + r.quantity);
  }
  const stockRows = [...stockMap.entries()]
    .map(([key, qty]) => {
      const [tid, vid] = key.split(":").map(Number);
      const t = types.find(x => x.id === tid);
      const v = varieties.find(x => x.id === vid);
      return { name: `${t?.name ?? "?"} · ${v?.name ?? "?"}`, qty };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));

  body.innerHTML = `
    <div class="card">
      <h2>Stok durumu (bu sezon)</h2>
      ${stockRows.length === 0 ? `<div class="empty">Henüz fidan alımı yok.</div>` :
        stockRows.map(s => `<div class="list-item">
          <div>${escape(s.name)}</div>
          <div class="meta">${s.qty} adet</div>
        </div>`).join("")}
    </div>
    <div class="card">
      <h2>Yeni fidan alımı</h2>
      <label>Tarih</label><input id="f_date" type="date" value="${today}" />
      <label>Tür</label>
      <select id="f_type">${types.map(t => `<option value="${t.id}">${escape(t.name)}</option>`).join("")}</select>
      <label>Cins</label>
      <select id="f_variety"></select>
      <label>Adet</label><input id="f_qty" type="number" inputmode="numeric" min="1" />
      <label>Birim maliyet (TL)</label><input id="f_unit" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Toplam (TL)</label><input id="f_total" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Tedarikçi (ops.)</label><input id="f_supplier" />
      <label>Notlar (ops.)</label><input id="f_notes" />
      <div style="height:12px;"></div>
      <button class="primary" id="f_create">Kaydet</button>
    </div>
    <div class="card">
      <h2>Bu sezonun fidan alımları</h2>
      ${list.length === 0 ? `<div class="empty">Bu sezonda henüz alım kaydı yok. Yukarıdaki formdan ekleyebilirsin.</div>` :
        list.map(r => {
          const t = types.find(x => x.id === r.crop_type_id);
          const v = varieties.find(x => x.id === r.crop_variety_id);
          return `<div class="list-item">
            <div class="clickable" data-detail="${r.id}">
              <div>${escape((t?.name ?? "?"))} · ${escape((v?.name ?? "?"))}</div>
              <div class="meta">${r.purchase_date} · ${r.quantity} adet × ₺${r.unit_cost.toFixed(2)} = ₺${r.total_cost.toFixed(2)}${r.supplier ? ` · ${escape(r.supplier)}` : ""}</div>
            </div>
            <button class="danger" data-del="${r.id}">Sil</button>
          </div>`;
        }).join("")
      }
    </div>
  `;

  body.querySelectorAll("[data-detail]").forEach(el => {
    el.onclick = () => {
      const r = list.find(x => x.id === Number(el.dataset.detail));
      if (!r) return;
      const t = types.find(x => x.id === r.crop_type_id);
      const v = varieties.find(x => x.id === r.crop_variety_id);
      showDetailModal("Fidan alımı detayı", [
        { label: "Tarih", value: r.purchase_date },
        { label: "Tür", value: t?.name ?? "?" },
        { label: "Cins", value: v?.name ?? "?" },
        { label: "Adet", value: `${r.quantity} adet` },
        { label: "Birim maliyet", value: `₺${r.unit_cost.toFixed(2)}` },
        { label: "Toplam", value: `₺${r.total_cost.toFixed(2)}` },
        { label: "Tedarikçi", value: r.supplier },
        { label: "Notlar", value: r.notes },
        { label: "Kayıt tarihi", value: (r.created_at || "").slice(0, 16).replace("T", " ") },
      ]);
    };
  });

  function refreshVarietyOptions() {
    const sel = document.getElementById("f_variety");
    const tid = Number(document.getElementById("f_type").value);
    const matches = varieties.filter(v => v.crop_type_id === tid);
    sel.innerHTML = matches.length
      ? matches.map(v => `<option value="${v.id}">${escape(v.name)}</option>`).join("")
      : `<option value="">— Bu tür için cins yok —</option>`;
  }
  refreshVarietyOptions();
  document.getElementById("f_type").onchange = refreshVarietyOptions;

  const qty = document.getElementById("f_qty");
  const unit = document.getElementById("f_unit");
  const total = document.getElementById("f_total");
  function recalc() {
    const q = Number(qty.value), u = Number(unit.value);
    if (q > 0 && u >= 0) total.value = (q * u).toFixed(2);
  }
  qty.oninput = recalc; unit.oninput = recalc;

  document.getElementById("f_create").onclick = async () => {
    const varietyVal = document.getElementById("f_variety").value;
    if (!varietyVal) return toast("Önce bir cins ekle", "error");
    const payload = {
      season_id: seasonId,
      purchase_date: document.getElementById("f_date").value,
      crop_type_id: Number(document.getElementById("f_type").value),
      crop_variety_id: Number(varietyVal),
      quantity: Number(qty.value),
      unit_cost: Number(unit.value),
      total_cost: Number(total.value),
      supplier: document.getElementById("f_supplier").value.trim() || undefined,
      notes: document.getElementById("f_notes").value.trim() || undefined,
    };
    if (!payload.purchase_date || !(payload.quantity > 0) || !(payload.unit_cost >= 0)) {
      return toast("Eksik veya geçersiz alan", "error");
    }
    try {
      await apiCall("/api/seedlings", { method: "POST", body: JSON.stringify(payload) });
      toast("Eklendi");
      renderFidanAlim(body);
    } catch {}
  };

  body.querySelectorAll("[data-del]").forEach(btn => {
    btn.onclick = async () => {
      if (!confirm("Silinsin mi?")) return;
      await apiCall(`/api/seedlings/${btn.dataset.del}`, { method: "DELETE" });
      renderFidanAlim(body);
    };
  });
}
async function renderSarfAlim(body) {
  body.innerHTML = `<div class="card"><div class="empty">Yükleniyor…</div></div>`;
  const seasonId = state.activeSeason.id;
  const [cats, list, stock] = await Promise.all([
    apiCall("/api/master/supplies"),
    apiCall(`/api/supply-purchases?season_id=${seasonId}`),
    apiCall("/api/stock/supplies"),
  ]);
  const today = new Date().toISOString().slice(0,10);

  body.innerHTML = `
    <div class="card">
      <h2>Stok durumu</h2>
      ${stock.length === 0 ? `<div class="empty">Henüz stok hareketi yok.</div>` :
        stock.map(s => `<div class="list-item">
          <div>${escape(s.name)}</div>
          <div class="meta">${s.balance} ${escape(s.unit)}</div>
        </div>`).join("")}
    </div>
    <div class="card">
      <h2>Yeni sarf alımı</h2>
      <label>Tarih</label><input id="sp_date" type="date" value="${today}" />
      <label>Kategori</label>
      <select id="sp_cat">${cats.map(c => `<option value="${c.id}" data-unit="${escape(c.unit)}">${escape(c.name)} (${escape(c.unit)})</option>`).join("")}</select>
      <label>Miktar</label><input id="sp_qty" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Birim (otomatik)</label><input id="sp_unit" readonly />
      <label>Birim maliyet (TL)</label><input id="sp_uc" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Toplam (TL)</label><input id="sp_tc" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Tedarikçi (ops.)</label><input id="sp_supplier" />
      <label>Notlar (ops.)</label><input id="sp_notes" />
      <div style="height:12px;"></div>
      <button class="primary" id="sp_create">Kaydet</button>
    </div>
    <div class="card">
      <h2>Bu sezonun sarf alımları</h2>
      ${list.length === 0 ? `<div class="empty">Bu sezonda henüz alım kaydı yok. Yukarıdaki formdan ekleyebilirsin.</div>` :
        list.map(r => {
          const cat = cats.find(c => c.id === r.supply_category_id);
          return `<div class="list-item">
            <div class="clickable" data-detail="${r.id}">
              <div>${escape(cat?.name ?? "?")}</div>
              <div class="meta">${r.purchase_date} · ${r.quantity} ${escape(r.unit)} × ₺${r.unit_cost.toFixed(2)} = ₺${r.total_cost.toFixed(2)}</div>
            </div>
            <button class="danger" data-del="${r.id}">Sil</button>
          </div>`;
        }).join("")}
    </div>
  `;

  body.querySelectorAll("[data-detail]").forEach(el => {
    el.onclick = () => {
      const r = list.find(x => x.id === Number(el.dataset.detail));
      if (!r) return;
      const cat = cats.find(c => c.id === r.supply_category_id);
      showDetailModal("Sarf alımı detayı", [
        { label: "Tarih", value: r.purchase_date },
        { label: "Kategori", value: cat?.name ?? "?" },
        { label: "Miktar", value: `${r.quantity} ${r.unit}` },
        { label: "Birim maliyet", value: `₺${r.unit_cost.toFixed(2)}` },
        { label: "Toplam", value: `₺${r.total_cost.toFixed(2)}` },
        { label: "Tedarikçi", value: r.supplier },
        { label: "Notlar", value: r.notes },
        { label: "Kayıt tarihi", value: (r.created_at || "").slice(0, 16).replace("T", " ") },
      ]);
    };
  });

  function syncUnit() {
    const sel = document.getElementById("sp_cat");
    document.getElementById("sp_unit").value = sel.options[sel.selectedIndex]?.dataset.unit ?? "";
  }
  syncUnit();
  document.getElementById("sp_cat").onchange = syncUnit;

  const qty = document.getElementById("sp_qty"), uc = document.getElementById("sp_uc"), tc = document.getElementById("sp_tc");
  function recalc() {
    const q = Number(qty.value), u = Number(uc.value);
    if (q > 0 && u >= 0) tc.value = (q * u).toFixed(2);
  }
  qty.oninput = recalc; uc.oninput = recalc;

  document.getElementById("sp_create").onclick = async () => {
    const payload = {
      season_id: seasonId,
      purchase_date: document.getElementById("sp_date").value,
      supply_category_id: Number(document.getElementById("sp_cat").value),
      quantity: Number(qty.value),
      unit: document.getElementById("sp_unit").value,
      unit_cost: Number(uc.value),
      total_cost: Number(tc.value),
      supplier: document.getElementById("sp_supplier").value.trim() || undefined,
      notes: document.getElementById("sp_notes").value.trim() || undefined,
    };
    if (!payload.purchase_date || !(payload.quantity > 0) || !payload.unit) {
      return toast("Eksik veya geçersiz alan", "error");
    }
    try {
      await apiCall("/api/supply-purchases", { method: "POST", body: JSON.stringify(payload) });
      toast("Eklendi");
      renderSarfAlim(body);
    } catch {}
  };

  body.querySelectorAll("[data-del]").forEach(btn => {
    btn.onclick = async () => {
      if (!confirm("Silinsin mi?")) return;
      await apiCall(`/api/supply-purchases/${btn.dataset.del}`, { method: "DELETE" });
      renderSarfAlim(body);
    };
  });
}
async function renderIlacAlim(body) {
  body.innerHTML = `<div class="card"><div class="empty">Yükleniyor…</div></div>`;
  const seasonId = state.activeSeason.id;
  const [meds, list, stock] = await Promise.all([
    apiCall("/api/master/medicines"),
    apiCall(`/api/medicine-purchases?season_id=${seasonId}`),
    apiCall("/api/stock/medicines"),
  ]);
  const today = new Date().toISOString().slice(0,10);

  body.innerHTML = `
    <div class="card">
      <h2>Stok durumu</h2>
      ${stock.length === 0 ? `<div class="empty">Henüz stok hareketi yok.</div>` :
        stock.map(s => `<div class="list-item">
          <div>${escape(s.name)}</div>
          <div class="meta">${s.balance} ${escape(s.unit)}</div>
        </div>`).join("")}
    </div>
    <div class="card">
      <h2>Yeni ilaç alımı</h2>
      <label>Tarih</label><input id="mp_date" type="date" value="${today}" />
      <label>İlaç</label>
      <select id="mp_med">${meds.map(m => `<option value="${m.id}" data-unit="${escape(m.unit)}">${escape(m.name)} (${escape(m.unit)})</option>`).join("")}</select>
      <label>Miktar</label><input id="mp_qty" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Birim (otomatik)</label><input id="mp_unit" readonly />
      <label>Birim maliyet (TL)</label><input id="mp_uc" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Toplam (TL)</label><input id="mp_tc" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Tedarikçi (ops.)</label><input id="mp_supplier" />
      <label>Notlar (ops.)</label><input id="mp_notes" />
      <div style="height:12px;"></div>
      <button class="primary" id="mp_create">Kaydet</button>
    </div>
    <div class="card">
      <h2>Bu sezonun ilaç alımları</h2>
      ${list.length === 0 ? `<div class="empty">Bu sezonda henüz alım kaydı yok. Yukarıdaki formdan ekleyebilirsin.</div>` :
        list.map(r => {
          const m = meds.find(x => x.id === r.medicine_id);
          return `<div class="list-item">
            <div class="clickable" data-detail="${r.id}">
              <div>${escape(m?.name ?? "?")}</div>
              <div class="meta">${r.purchase_date} · ${r.quantity} ${escape(r.unit)} × ₺${r.unit_cost.toFixed(2)} = ₺${r.total_cost.toFixed(2)}</div>
            </div>
            <button class="danger" data-del="${r.id}">Sil</button>
          </div>`;
        }).join("")}
    </div>
  `;

  body.querySelectorAll("[data-detail]").forEach(el => {
    el.onclick = () => {
      const r = list.find(x => x.id === Number(el.dataset.detail));
      if (!r) return;
      const m = meds.find(x => x.id === r.medicine_id);
      showDetailModal("İlaç alımı detayı", [
        { label: "Tarih", value: r.purchase_date },
        { label: "İlaç", value: m?.name ?? "?" },
        { label: "Etken madde", value: m?.active_ingredient },
        { label: "Miktar", value: `${r.quantity} ${r.unit}` },
        { label: "Birim maliyet", value: `₺${r.unit_cost.toFixed(2)}` },
        { label: "Toplam", value: `₺${r.total_cost.toFixed(2)}` },
        { label: "Tedarikçi", value: r.supplier },
        { label: "Notlar", value: r.notes },
        { label: "Kayıt tarihi", value: (r.created_at || "").slice(0, 16).replace("T", " ") },
      ]);
    };
  });

  function syncUnit() {
    const sel = document.getElementById("mp_med");
    document.getElementById("mp_unit").value = sel.options[sel.selectedIndex]?.dataset.unit ?? "";
  }
  syncUnit();
  document.getElementById("mp_med").onchange = syncUnit;

  const qty = document.getElementById("mp_qty"), uc = document.getElementById("mp_uc"), tc = document.getElementById("mp_tc");
  function recalc() {
    const q = Number(qty.value), u = Number(uc.value);
    if (q > 0 && u >= 0) tc.value = (q * u).toFixed(2);
  }
  qty.oninput = recalc; uc.oninput = recalc;

  document.getElementById("mp_create").onclick = async () => {
    const payload = {
      season_id: seasonId,
      purchase_date: document.getElementById("mp_date").value,
      medicine_id: Number(document.getElementById("mp_med").value),
      quantity: Number(qty.value),
      unit: document.getElementById("mp_unit").value,
      unit_cost: Number(uc.value),
      total_cost: Number(tc.value),
      supplier: document.getElementById("mp_supplier").value.trim() || undefined,
      notes: document.getElementById("mp_notes").value.trim() || undefined,
    };
    if (!payload.purchase_date || !(payload.quantity > 0) || !payload.unit) {
      return toast("Eksik veya geçersiz alan", "error");
    }
    try {
      await apiCall("/api/medicine-purchases", { method: "POST", body: JSON.stringify(payload) });
      toast("Eklendi");
      renderIlacAlim(body);
    } catch {}
  };

  body.querySelectorAll("[data-del]").forEach(btn => {
    btn.onclick = async () => {
      if (!confirm("Silinsin mi?")) return;
      await apiCall(`/api/medicine-purchases/${btn.dataset.del}`, { method: "DELETE" });
      renderIlacAlim(body);
    };
  });
}
async function renderHareketTab(container) {
  const SUBS = [
    { key: "ilac", label: "İlaç uygulaması" },
    { key: "tuketim", label: "Tüketim" },
  ];
  container.innerHTML = `
    <div class="tabs-pill">
      ${SUBS.map(s =>
        `<button class="${state.hareketSubTab===s.key?"active":""}" data-sub="${s.key}">${s.label}</button>`
      ).join("")}
    </div>
    <div id="hareketBody"></div>
  `;
  container.querySelectorAll("[data-sub]").forEach(b => {
    b.onclick = () => { state.hareketSubTab = b.dataset.sub; renderTabContent(); };
  });
  const body = document.getElementById("hareketBody");
  if (state.hareketSubTab === "ilac") await renderIlacUygulama(body);
  else if (state.hareketSubTab === "tuketim") await renderTuketim(body);
}

async function renderTuketim(body) {
  body.innerHTML = `<div class="card"><div class="empty">Yükleniyor…</div></div>`;
  const seasonId = state.activeSeason.id;
  const [supplies, utilities, list, monthly] = await Promise.all([
    apiCall("/api/master/supplies"),
    apiCall("/api/master/utilities"),
    apiCall(`/api/consumption?season_id=${seasonId}`),
    apiCall(`/api/reports/monthly-consumption?season_id=${seasonId}`),
  ]);
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;

  const monthlyTotals = {};
  for (const r of monthly) {
    monthlyTotals[r.period_month] = (monthlyTotals[r.period_month] || 0) + (r.total_cost || 0);
  }
  const monthsSorted = Object.keys(monthlyTotals).sort().reverse();

  body.innerHTML = `
    <div class="card">
      <h2>Aylık tüketim özeti</h2>
      ${monthsSorted.length === 0 ? `<div class="empty">Henüz kayıt yok.</div>` :
        monthsSorted.map(m => `<div class="list-item">
          <div>${m}</div>
          <div class="meta">₺${monthlyTotals[m].toFixed(2)}</div>
        </div>`).join("")}
    </div>
    <div class="card">
      <h2>Yeni tüketim kaydı</h2>
      <label>Tür</label>
      <select id="t_type">
        <option value="supply">Sarf (stoklu)</option>
        <option value="utility">Tüketim kalemi (elektrik/su...)</option>
      </select>
      <label>Kalem</label>
      <select id="t_ref"></select>
      <label>Dönem (ay)</label><input id="t_month" type="month" value="${currentMonth}" />
      <div id="t_qty_wrap">
        <label>Miktar (stoktan düşülecek)</label><input id="t_qty" type="number" inputmode="decimal" min="0" step="0.01" />
        <label>Birim (otomatik)</label><input id="t_unit" readonly />
      </div>
      <label>Fatura bedeli (TL)</label><input id="t_tc" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Notlar (ops.)</label><input id="t_notes" />
      <div style="height:12px;"></div>
      <button class="primary" id="t_create">Kaydet</button>
    </div>
    <div class="card">
      <h2>Bu sezonun kayıtları</h2>
      ${list.length === 0 ? `<div class="empty">Bu sezonda henüz tüketim kaydı yok. Yukarıdaki formdan ekleyebilirsin.</div>` :
        list.map(r => {
          const pool = r.item_type === "supply" ? supplies : utilities;
          const it = pool.find(x => x.id === r.ref_id);
          const cost = r.total_cost != null ? ` · ₺${r.total_cost.toFixed(2)}` : "";
          const qtyPart = r.item_type === "supply" ? ` · ${r.quantity} ${escape(r.unit)}` : "";
          return `<div class="list-item">
            <div class="clickable" data-detail="${r.id}">
              <div>${escape(it?.name ?? "?")} <span class="meta">[${r.item_type}]</span></div>
              <div class="meta">${r.period_month}${qtyPart}${cost}</div>
            </div>
            <button class="danger" data-del="${r.id}">Sil</button>
          </div>`;
        }).join("")}
    </div>
  `;

  body.querySelectorAll("[data-detail]").forEach(el => {
    el.onclick = () => {
      const r = list.find(x => x.id === Number(el.dataset.detail));
      if (!r) return;
      const pool = r.item_type === "supply" ? supplies : utilities;
      const it = pool.find(x => x.id === r.ref_id);
      showDetailModal("Tüketim kaydı detayı", [
        { label: "Dönem", value: r.period_month },
        { label: "Tür", value: r.item_type === "supply" ? "Sarf (stoklu)" : "Tüketim kalemi" },
        { label: "Kalem", value: it?.name ?? "?" },
        { label: "Miktar", value: r.item_type === "supply" ? `${r.quantity} ${r.unit}` : null },
        { label: "Fatura bedeli", value: r.total_cost != null ? `₺${r.total_cost.toFixed(2)}` : null },
        { label: "Notlar", value: r.notes },
        { label: "Kayıt tarihi", value: (r.created_at || "").slice(0, 16).replace("T", " ") },
      ]);
    };
  });

  function refreshRefOptions() {
    const type = document.getElementById("t_type").value;
    const pool = type === "supply" ? supplies : utilities;
    const sel = document.getElementById("t_ref");
    sel.innerHTML = pool.length
      ? pool.map(p => `<option value="${p.id}" data-unit="${escape(p.unit)}">${escape(p.name)} (${escape(p.unit)})</option>`).join("")
      : `<option value="">— Bu tür için kalem yok —</option>`;
    // Miktar sadece stoklu (sarf) tüketimde gerekli — stok düşüşü onunla yapılır.
    // Stoksuz kalemlerde (elektrik/su/…) yalnızca fatura bedeli girilir.
    document.getElementById("t_qty_wrap").style.display = type === "supply" ? "" : "none";
    syncUnit();
  }
  function syncUnit() {
    const sel = document.getElementById("t_ref");
    document.getElementById("t_unit").value = sel.options[sel.selectedIndex]?.dataset.unit ?? "";
  }
  refreshRefOptions();
  document.getElementById("t_type").onchange = refreshRefOptions;
  document.getElementById("t_ref").onchange = syncUnit;

  document.getElementById("t_create").onclick = async () => {
    const refVal = document.getElementById("t_ref").value;
    if (!refVal) return toast("Kalem seç", "error");
    const type = document.getElementById("t_type").value;
    const tcVal = document.getElementById("t_tc").value;
    const payload = {
      season_id: seasonId,
      period_month: document.getElementById("t_month").value,
      item_type: type,
      ref_id: Number(refVal),
      // Utility records don't track amounts; store a fixed 1 so the
      // NOT NULL quantity column stays satisfied without a schema change.
      quantity: type === "supply" ? Number(document.getElementById("t_qty").value) : 1,
      unit: document.getElementById("t_unit").value,
      total_cost: tcVal ? Number(tcVal) : undefined,
      notes: document.getElementById("t_notes").value.trim() || undefined,
    };
    if (!payload.period_month || !payload.unit) {
      return toast("Eksik veya geçersiz alan", "error");
    }
    if (type === "supply" && !(payload.quantity > 0)) {
      return toast("Miktar zorunlu (stoktan düşülecek)", "error");
    }
    if (type === "utility" && !(payload.total_cost > 0)) {
      return toast("Fatura bedeli zorunlu", "error");
    }
    try {
      await apiCall("/api/consumption", { method: "POST", body: JSON.stringify(payload) });
      toast("Eklendi");
      renderTuketim(body);
    } catch {}
  };

  body.querySelectorAll("[data-del]").forEach(btn => {
    btn.onclick = async () => {
      if (!confirm("Silinsin mi?")) return;
      await apiCall(`/api/consumption/${btn.dataset.del}`, { method: "DELETE" });
      renderTuketim(body);
    };
  });
}

function renderSatisTab(container) {
  const SUBS = [
    { key: "piyasa", label: "Piyasa fiyatları" },
    { key: "satislar", label: "Satışlar" },
  ];
  container.innerHTML = `
    <div class="tabs-pill">
      ${SUBS.map(s =>
        `<button class="${state.satisSubTab===s.key?"active":""}" data-sub="${s.key}">${s.label}</button>`
      ).join("")}
    </div>
    <div id="satisBody"></div>
  `;
  container.querySelectorAll("[data-sub]").forEach(b => {
    b.onclick = () => { state.satisSubTab = b.dataset.sub; renderTabContent(); };
  });
  const body = document.getElementById("satisBody");
  if (state.satisSubTab === "satislar") renderSatislar(body);
  else if (state.satisSubTab === "piyasa") renderPiyasaFiyatlari(body);
}

async function renderSatislar(body) {
  body.innerHTML = `<div class="card"><div class="empty">Yükleniyor…</div></div>`;
  const seasonId = state.activeSeason.id;
  const [types, varieties, list] = await Promise.all([
    apiCall("/api/master/crop-types"),
    apiCall("/api/master/crop-varieties"),
    apiCall(`/api/sales?season_id=${seasonId}`),
  ]);
  const today = new Date().toISOString().slice(0,10);

  body.innerHTML = `
    <div class="card">
      <h2>Yeni satış</h2>
      <label>Satış günü</label><input id="sale_date" type="date" value="${today}" />
      <label>Tahsil günü (ops.)</label><input id="sale_collected" type="date" />
      <label>Tür</label>
      <select id="sale_type">${types.map(t => `<option value="${t.id}">${escape(t.name)}</option>`).join("")}</select>
      <label>Cins</label>
      <select id="sale_var"></select>
      <label>Miktar (kg)</label><input id="sale_qty" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Birim fiyat (TL/kg)</label><input id="sale_up" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Toplam ciro (TL)</label><input id="sale_tr" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Alıcı (ops.)</label><input id="sale_buyer" />
      <label>Notlar (ops.)</label><input id="sale_notes" />
      <div style="height:12px;"></div>
      <button class="primary" id="sale_create">Kaydet</button>
    </div>
    <div class="card">
      <h2>Bu sezonun satışları</h2>
      ${list.length === 0 ? `<div class="empty">Bu sezonda henüz satış kaydı yok. Yukarıdaki formdan ekleyebilirsin.</div>` :
        list.map(r => {
          const t = types.find(x => x.id === r.crop_type_id);
          const v = varieties.find(x => x.id === r.crop_variety_id);
          return `<div class="list-item">
            <div>
              <div>${escape(t?.name ?? "?")} · ${escape(v?.name ?? "?")}${r.buyer ? ` → ${escape(r.buyer)}` : ""}</div>
              <div class="meta">${r.sale_date} · ${r.quantity} kg × ₺${r.unit_price.toFixed(2)} = ₺${r.total_revenue.toFixed(2)}</div>
              <div class="meta">${r.collection_date ? `Tahsil: ${r.collection_date}` : "Tahsil günü girilmedi"}</div>
            </div>
            <div class="row">
              <button class="secondary" data-edit="${r.id}">Düzenle</button>
              <button class="danger" data-del="${r.id}">Sil</button>
            </div>
          </div>`;
        }).join("")}
    </div>
  `;

  function refreshVar() {
    const sel = document.getElementById("sale_var");
    const tid = Number(document.getElementById("sale_type").value);
    const matches = varieties.filter(v => v.crop_type_id === tid);
    sel.innerHTML = matches.length
      ? matches.map(v => `<option value="${v.id}">${escape(v.name)}</option>`).join("")
      : `<option value="">— Bu tür için cins yok —</option>`;
  }
  refreshVar();
  document.getElementById("sale_type").onchange = refreshVar;

  const qty = document.getElementById("sale_qty");
  const up = document.getElementById("sale_up");
  const tr = document.getElementById("sale_tr");
  function recalcRev() {
    const q = Number(qty.value), p = Number(up.value);
    if (q > 0 && p >= 0) tr.value = (q * p).toFixed(2);
  }
  qty.oninput = recalcRev;
  up.oninput = recalcRev;

  document.getElementById("sale_create").onclick = async () => {
    const varVal = document.getElementById("sale_var").value;
    if (!varVal) return toast("Önce bir cins ekle", "error");
    const payload = {
      season_id: seasonId,
      sale_date: document.getElementById("sale_date").value,
      collection_date: document.getElementById("sale_collected").value || null,
      crop_type_id: Number(document.getElementById("sale_type").value),
      crop_variety_id: Number(varVal),
      quantity: Number(qty.value),
      unit_price: Number(up.value),
      total_revenue: Number(tr.value),
      buyer: document.getElementById("sale_buyer").value.trim() || undefined,
      notes: document.getElementById("sale_notes").value.trim() || undefined,
    };
    if (!payload.sale_date || !(payload.quantity > 0) || !(payload.unit_price >= 0) || !(payload.total_revenue >= 0)) {
      return toast("Eksik veya geçersiz alan", "error");
    }
    try {
      await apiCall("/api/sales", { method: "POST", body: JSON.stringify(payload) });
      toast("Eklendi");
      renderSatislar(body);
    } catch {}
  };

  body.querySelectorAll("[data-del]").forEach(btn => {
    btn.onclick = async () => {
      if (!confirm("Silinsin mi?")) return;
      await apiCall(`/api/sales/${btn.dataset.del}`, { method: "DELETE" });
      renderSatislar(body);
    };
  });

  body.querySelectorAll("[data-edit]").forEach(btn => {
    btn.onclick = () => {
      const id = Number(btn.dataset.edit);
      const r = list.find(x => x.id === id);
      if (!r) return;
      openModal({
        title: "Satış düzenle",
        body: `
          <label>Satış günü</label><input id="em_date" type="date" value="${r.sale_date}" />
          <label>Tahsil günü (ops.)</label><input id="em_collected" type="date" value="${r.collection_date ?? ''}" />
          <label>Miktar (kg)</label><input id="em_qty" type="number" inputmode="decimal" min="0" step="0.01" value="${r.quantity}" />
          <label>Birim fiyat (TL/kg)</label><input id="em_up" type="number" inputmode="decimal" min="0" step="0.01" value="${r.unit_price}" />
          <label>Toplam ciro (TL)</label><input id="em_tr" type="number" inputmode="decimal" min="0" step="0.01" value="${r.total_revenue}" />
          <label>Alıcı (ops.)</label><input id="em_buyer" value="${escape(r.buyer ?? '')}" />
          <label>Notlar (ops.)</label><input id="em_notes" value="${escape(r.notes ?? '')}" />
        `,
        onSave: async () => {
          const payload = {
            sale_date: document.getElementById("em_date").value,
            collection_date: document.getElementById("em_collected").value || null,
            quantity: Number(document.getElementById("em_qty").value),
            unit_price: Number(document.getElementById("em_up").value),
            total_revenue: Number(document.getElementById("em_tr").value),
            buyer: document.getElementById("em_buyer").value.trim(),
            notes: document.getElementById("em_notes").value.trim(),
          };
          if (!(payload.quantity > 0) || !(payload.unit_price >= 0)) {
            toast("Geçersiz miktar/fiyat", "error");
            return false;
          }
          try {
            await apiCall(`/api/sales/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
            toast("Güncellendi");
            renderSatislar(body);
            return true;
          } catch {
            return false;
          }
        },
      });
    };
  });
}

async function renderPiyasaFiyatlari(body) {
  body.innerHTML = `<div class="card"><div class="empty">Yükleniyor…</div></div>`;
  const [types, varieties, list] = await Promise.all([
    apiCall("/api/master/crop-types"),
    apiCall("/api/master/crop-varieties"),
    apiCall("/api/market-prices"),
  ]);
  const today = new Date().toISOString().slice(0,10);

  // Group prices by `type · variety`; build series for line chart
  const priceSeries = {};
  for (const p of list) {
    const t = types.find(x => x.id === p.crop_type_id);
    const v = varieties.find(x => x.id === p.crop_variety_id);
    const key = `${t?.name ?? "?"} · ${v?.name ?? "?"}`;
    (priceSeries[key] = priceSeries[key] || []).push({ x: p.snapshot_date, y: p.market_price });
  }
  for (const key of Object.keys(priceSeries)) {
    priceSeries[key].sort((a, b) => a.x.localeCompare(b.x));
  }
  const allDates = [...new Set(list.map(p => p.snapshot_date))].sort();

  body.innerHTML = `
    <div class="card">
      <h2>Zaman / fiyat grafiği (TL/kg)</h2>
      ${allDates.length === 0 ? `<div class="empty">Grafiğin dolması için fiyat kaydı gerekiyor.</div>` : `<div class="chart-wrap"><canvas id="mp_chart"></canvas></div>`}
    </div>
    <div class="card">
      <h2>Yeni piyasa fiyatı kaydı</h2>
      <label>Tarih</label><input id="mp_date" type="date" value="${today}" />
      <label>Tür</label>
      <select id="mp_type">${types.map(t => `<option value="${t.id}">${escape(t.name)}</option>`).join("")}</select>
      <label>Cins</label>
      <select id="mp_var"></select>
      <label>Piyasa fiyatı (TL/kg)</label><input id="mp_price" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Kaynak (ops.)</label><input id="mp_source" placeholder="Antalya hali" />
      <label>Notlar (ops.)</label><input id="mp_notes" />
      <div style="height:12px;"></div>
      <button class="primary" id="mp_create">Kaydet</button>
    </div>
    <div class="card">
      <h2>Son piyasa fiyatları</h2>
      ${list.length === 0 ? `<div class="empty">Henüz piyasa fiyatı kaydı yok. Yukarıdaki formdan ekleyebilirsin.</div>` :
        list.map(r => {
          const t = types.find(x => x.id === r.crop_type_id);
          const v = varieties.find(x => x.id === r.crop_variety_id);
          return `<div class="list-item">
            <div>
              <div>${escape(t?.name ?? "?")} · ${escape(v?.name ?? "?")}</div>
              <div class="meta">${r.snapshot_date} · ₺${r.market_price.toFixed(2)}/kg${r.source ? ` · ${escape(r.source)}` : ""}</div>
            </div>
            <button class="danger" data-del="${r.id}">Sil</button>
          </div>`;
        }).join("")}
    </div>
  `;

  if (allDates.length > 0 && typeof Chart !== "undefined") {
    const palette = ["#4ad28f","#ffb454","#ff5d6c","#7aa2f7","#bb9af7","#9ece6a","#f7768e","#e0af68"];
    const datasets = Object.keys(priceSeries).map((key, i) => ({
      label: key,
      data: priceSeries[key],
      borderColor: palette[i % palette.length],
      backgroundColor: palette[i % palette.length],
      tension: 0.2,
      borderWidth: 2,
    }));
    const cc = chartColors();
    new Chart(document.getElementById("mp_chart"), {
      type: "line",
      data: { datasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        parsing: { xAxisKey: "x", yAxisKey: "y" },
        plugins: { legend: { labels: { color: cc.text } } },
        scales: {
          x: { type: "category", labels: allDates, ticks: { color: cc.muted }, grid: { color: cc.line } },
          y: { ticks: { color: cc.muted }, grid: { color: cc.line }, beginAtZero: true },
        },
      },
    });
  }

  function refreshVar() {
    const sel = document.getElementById("mp_var");
    const tid = Number(document.getElementById("mp_type").value);
    const matches = varieties.filter(v => v.crop_type_id === tid);
    sel.innerHTML = matches.length
      ? matches.map(v => `<option value="${v.id}">${escape(v.name)}</option>`).join("")
      : `<option value="">— Bu tür için cins yok —</option>`;
  }
  refreshVar();
  document.getElementById("mp_type").onchange = refreshVar;

  document.getElementById("mp_create").onclick = async () => {
    const varVal = document.getElementById("mp_var").value;
    if (!varVal) return toast("Önce bir cins ekle", "error");
    const payload = {
      snapshot_date: document.getElementById("mp_date").value,
      crop_type_id: Number(document.getElementById("mp_type").value),
      crop_variety_id: Number(varVal),
      market_price: Number(document.getElementById("mp_price").value),
      source: document.getElementById("mp_source").value.trim() || undefined,
      notes: document.getElementById("mp_notes").value.trim() || undefined,
    };
    if (!payload.snapshot_date || !(payload.market_price >= 0)) {
      return toast("Eksik veya geçersiz alan", "error");
    }
    try {
      await apiCall("/api/market-prices", { method: "POST", body: JSON.stringify(payload) });
      toast("Eklendi");
      renderPiyasaFiyatlari(body);
    } catch {}
  };

  body.querySelectorAll("[data-del]").forEach(btn => {
    btn.onclick = async () => {
      if (!confirm("Silinsin mi?")) return;
      await apiCall(`/api/market-prices/${btn.dataset.del}`, { method: "DELETE" });
      renderPiyasaFiyatlari(body);
    };
  });
}

async function renderOrtakTab(container) {
  container.innerHTML = `<div class="card"><div class="empty">Yükleniyor…</div></div>`;
  const seasonId = state.activeSeason.id;
  const today = new Date().toISOString().slice(0,10);
  const recon = await apiCall(`/api/reports/reconciliation?season_id=${seasonId}`);
  const payouts = recon.payouts || [];

  const balanceLabel = recon.partner_balance > 0 ? "borç" : (recon.partner_balance < 0 ? "fazla ödenmiş" : "denk");
  const balanceColor = recon.partner_balance > 0 ? "var(--danger)" : (recon.partner_balance < 0 ? "var(--warn)" : "var(--accent)");

  container.innerHTML = `
    <div class="card">
      <h2>Sezon mutabakatı</h2>
      <div class="list-item">
        <div>Brüt ciro</div>
        <div class="meta">₺${recon.total_revenue.toFixed(2)}</div>
      </div>
      <div class="list-item">
        <div>Ortak payı (%${recon.season.partner_share_pct})</div>
        <div class="meta">₺${recon.partner_share.toFixed(2)}</div>
      </div>
      <div class="list-item">
        <div>Ödenen</div>
        <div class="meta">₺${recon.partner_paid.toFixed(2)}</div>
      </div>
      <div class="list-item">
        <div><strong>Bakiye</strong></div>
        <div style="color:${balanceColor};font-weight:600;">₺${Math.abs(recon.partner_balance).toFixed(2)} ${balanceLabel}</div>
      </div>
    </div>
    <div class="card">
      <h2>Yeni ödeme</h2>
      <label>Tarih</label><input id="p_date" type="date" value="${today}" />
      <label>Tutar (TL)</label><input id="p_amount" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Yöntem</label>
      <select id="p_method">
        <option value="nakit">Nakit</option>
        <option value="havale">Havale</option>
        <option value="diğer">Diğer</option>
      </select>
      <label>Notlar (ops.)</label><input id="p_notes" />
      <div style="height:12px;"></div>
      <button class="primary" id="p_create">Kaydet</button>
    </div>
    <div class="card">
      <h2>Bu sezonun ödemeleri</h2>
      ${payouts.length === 0 ? `<div class="empty">Bu sezonda henüz ödeme yok. Yukarıdaki formdan ortak ödemesi kaydet.</div>` :
        payouts.map(p => `<div class="list-item">
          <div>
            <div>₺${p.amount.toFixed(2)} <span class="meta">[${p.method}]</span></div>
            <div class="meta">${p.payout_date}${p.notes ? ` · ${escape(p.notes)}` : ""}</div>
          </div>
          <button class="danger" data-del="${p.id}">Sil</button>
        </div>`).join("")}
    </div>
  `;

  document.getElementById("p_create").onclick = async () => {
    const payload = {
      season_id: seasonId,
      payout_date: document.getElementById("p_date").value,
      amount: Number(document.getElementById("p_amount").value),
      method: document.getElementById("p_method").value,
      notes: document.getElementById("p_notes").value.trim() || undefined,
    };
    if (!payload.payout_date || !(payload.amount >= 0)) {
      return toast("Eksik veya geçersiz alan", "error");
    }
    try {
      await apiCall("/api/payouts", { method: "POST", body: JSON.stringify(payload) });
      toast("Ödeme kaydedildi");
      renderOrtakTab(container);
    } catch {}
  };

  container.querySelectorAll("[data-del]").forEach(btn => {
    btn.onclick = async () => {
      if (!confirm("Silinsin mi?")) return;
      await apiCall(`/api/payouts/${btn.dataset.del}`, { method: "DELETE" });
      renderOrtakTab(container);
    };
  });
}

async function renderNotlarTab(container) {
  container.innerHTML = `<div class="card"><div class="empty">Yükleniyor…</div></div>`;
  const [categories, allNotes] = await Promise.all([
    apiCall("/api/master/note-categories"),
    apiCall("/api/notes"),
  ]);
  const filterId = state.notlarCategoryFilter;
  const filteredNotes = filterId ? allNotes.filter(n => String(n.category_id) === String(filterId)) : allNotes;

  container.innerHTML = `
    <div class="card">
      <h2>Yeni not</h2>
      ${categories.length === 0 ? `
        <div class="empty">Önce ⚙ Ayarlar > Not'tan bir kategori ekle.</div>
      ` : `
        <label>Kategori</label>
        <select id="n_cat">${categories.map(c => `<option value="${c.id}">${escape(c.name)}</option>`).join("")}</select>
        <label>Başlık</label><input id="n_title" placeholder="Kısa başlık" />
        <label>İçerik</label><textarea id="n_body" rows="5" placeholder="Öğrendiğin bilgiyi yaz..."></textarea>
        <div style="height:12px;"></div>
        <button class="primary" id="n_create">Kaydet</button>
      `}
    </div>
    <div class="card">
      <h2>Notlar</h2>
      <label>Kategori filtresi</label>
      <select id="n_filter">
        <option value="">Tümü</option>
        ${categories.map(c => `<option value="${c.id}" ${String(c.id) === String(filterId) ? "selected" : ""}>${escape(c.name)}</option>`).join("")}
      </select>
      <div style="height:12px;"></div>
      ${filteredNotes.length === 0 ? `<div class="empty">${filterId ? "Bu kategoride not yok." : "Henüz not yok. Yukarıdaki formla ilk notu ekleyebilirsin."}</div>` :
        filteredNotes.map(n => {
          const cat = categories.find(c => c.id === n.category_id);
          const dateStr = (n.created_at || "").slice(0, 10);
          return `<div class="list-item" style="flex-direction:column; align-items:stretch; gap:6px;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
              <div>
                <div style="font-weight:600;">${escape(n.title)}</div>
                <div class="meta">${escape(cat?.name ?? "?")} · ${dateStr}</div>
              </div>
              <div class="row">
                <button class="secondary" data-edit="${n.id}">Düzenle</button>
                <button class="danger" data-del="${n.id}">Sil</button>
              </div>
            </div>
            ${n.body ? `<div style="white-space:pre-wrap; color:var(--text); font-size:14px;">${escape(n.body)}</div>` : ""}
          </div>`;
        }).join("")}
    </div>
  `;

  document.getElementById("n_filter").onchange = (e) => {
    state.notlarCategoryFilter = e.target.value;
    renderNotlarTab(container);
  };

  const createBtn = document.getElementById("n_create");
  if (createBtn) {
    createBtn.onclick = async () => {
      const payload = {
        category_id: Number(document.getElementById("n_cat").value),
        title: document.getElementById("n_title").value.trim(),
        body: document.getElementById("n_body").value.trim(),
      };
      if (!payload.title) return toast("Başlık zorunlu", "error");
      try {
        await apiCall("/api/notes", { method: "POST", body: JSON.stringify(payload) });
        toast("Not kaydedildi");
        renderNotlarTab(container);
      } catch {}
    };
  }

  container.querySelectorAll("[data-edit]").forEach(btn => {
    btn.onclick = () => {
      const id = Number(btn.dataset.edit);
      const n = allNotes.find(x => x.id === id);
      if (!n) return;
      openModal({
        title: "Notu düzenle",
        body: `
          <label>Kategori</label>
          <select id="en_cat">${categories.map(c => `<option value="${c.id}" ${c.id === n.category_id ? "selected" : ""}>${escape(c.name)}</option>`).join("")}</select>
          <label>Başlık</label><input id="en_title" value="${escape(n.title)}" />
          <label>İçerik</label><textarea id="en_body" rows="6">${escape(n.body ?? "")}</textarea>
        `,
        onSave: async () => {
          const payload = {
            category_id: Number(document.getElementById("en_cat").value),
            title: document.getElementById("en_title").value.trim(),
            body: document.getElementById("en_body").value.trim(),
          };
          if (!payload.title) {
            toast("Başlık zorunlu", "error");
            return false;
          }
          try {
            await apiCall(`/api/notes/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
            toast("Güncellendi");
            renderNotlarTab(container);
            return true;
          } catch {
            return false;
          }
        },
      });
    };
  });

  container.querySelectorAll("[data-del]").forEach(btn => {
    btn.onclick = async () => {
      if (!confirm("Silinsin mi?")) return;
      await apiCall(`/api/notes/${btn.dataset.del}`, { method: "DELETE" });
      renderNotlarTab(container);
    };
  });
}

async function renderPano(container) {
  if (!state.activeSeason) {
    container.innerHTML = `<div class="card"><h2>Pano</h2><div class="empty">Önce ⚙ Ayarlar > Sezonlar'dan bir sezon oluşturup "Aktif et" deyin.</div></div>`;
    return;
  }
  container.innerHTML = `<div class="card"><div class="empty">Yükleniyor…</div></div>`;
  const seasonId = state.activeSeason.id;
  const [summary, sales, payouts, monthly, prices, types, varieties] = await Promise.all([
    apiCall(`/api/reports/season-summary?season_id=${seasonId}`),
    apiCall(`/api/sales?season_id=${seasonId}`),
    apiCall(`/api/payouts?season_id=${seasonId}`),
    apiCall(`/api/reports/monthly-consumption?season_id=${seasonId}`),
    apiCall(`/api/market-prices`),
    apiCall(`/api/master/crop-types`),
    apiCall(`/api/master/crop-varieties`),
  ]);

  const balanceLabel = summary.partner_balance > 0 ? "borç" : (summary.partner_balance < 0 ? "fazla" : "denk");
  const balanceColor = summary.partner_balance > 0 ? "var(--danger)" : (summary.partner_balance < 0 ? "var(--warn)" : "var(--accent)");
  const netColor = summary.net_estimated > 0 ? "var(--accent)" : (summary.net_estimated < 0 ? "var(--danger)" : "var(--text)");
  const totalExpenses = (summary.seedling_cost ?? 0) + (summary.supply_cost ?? 0) + (summary.medicine_cost ?? 0) + (summary.utility_cost ?? 0) + (summary.partner_paid ?? 0);

  const recent = [];
  for (const s of sales.slice(0, 5)) {
    recent.push({ date: s.sale_date, label: `Satış: ${s.quantity} kg ₺${s.total_revenue.toFixed(2)}` });
  }
  for (const p of payouts.slice(0, 5)) {
    recent.push({ date: p.payout_date, label: `Ortak ödeme: ₺${p.amount.toFixed(2)} [${p.method}]` });
  }
  recent.sort((a, b) => b.date.localeCompare(a.date));
  const top5 = recent.slice(0, 5);

  // Monthly chart: only elektrik & su consumption, grouped per item.
  // Matches any item whose name contains "elektrik" or has "su" as a
  // standalone word ("sera elektrik", "ortak su", …); other consumption
  // items (traktör sürme, kömür, …) stay out of this chart.
  const isElektrikSu = (name) => {
    const n = (name ?? "").toLocaleLowerCase("tr");
    return n.includes("elektrik") || /(^|\s)su($|\s)/.test(n);
  };
  const itemTotals = {}; // item name → { month → cost }
  const dataMonths = new Set();
  for (const r of monthly) {
    if (!isElektrikSu(r.name)) continue;
    dataMonths.add(r.period_month);
    const key = r.name ?? "?";
    (itemTotals[key] = itemTotals[key] || {})[r.period_month] =
      (itemTotals[key][r.period_month] || 0) + (r.total_cost || 0);
  }
  const monthLabels = [...new Set([
    ...seasonMonths(state.activeSeason.start_date, state.activeSeason.end_date),
    ...dataMonths,
  ])].sort();
  const itemNames = Object.keys(itemTotals).sort((a, b) => a.localeCompare(b, "tr"));
  const hasConsumption = itemNames.length > 0;

  // Price series: group by `type · variety`, map date → market_price
  const priceSeries = {};
  for (const p of prices) {
    const t = types.find(x => x.id === p.crop_type_id);
    const v = varieties.find(x => x.id === p.crop_variety_id);
    const key = `${t?.name ?? "?"} · ${v?.name ?? "?"}`;
    (priceSeries[key] = priceSeries[key] || []).push({ x: p.snapshot_date, y: p.market_price });
  }
  // Sort each series by date asc
  for (const key of Object.keys(priceSeries)) {
    priceSeries[key].sort((a, b) => a.x.localeCompare(b.x));
  }
  const allDates = [...new Set(prices.map(p => p.snapshot_date))].sort();

  container.innerHTML = `
    <div class="card">
      <h2>Piyasa fiyatları (TL/kg)</h2>
      ${allDates.length === 0 ? `<div class="empty">Henüz piyasa fiyatı kaydı yok.</div>` : `<div class="chart-wrap"><canvas id="chart_prices"></canvas></div>`}
    </div>

    <div class="card">
      <h2>${escape(state.activeSeason.name)}</h2>
      <div class="list-item"><div>Brüt ciro <span class="meta">(Gelir)</span></div><div class="meta" style="font-size:16px;color:var(--text);">₺${summary.total_revenue.toFixed(2)}</div></div>
      <details class="expense-group">
        <summary class="list-item">
          <div><span class="caret">▸</span> Gider</div>
          <div class="meta" style="font-size:16px;color:var(--danger);">− ₺${totalExpenses.toFixed(2)}</div>
        </summary>
        <div class="list-item sub"><div>Fidan alımı</div><div class="meta" style="color:var(--danger);">− ₺${(summary.seedling_cost ?? 0).toFixed(2)}</div></div>
        <div class="list-item sub"><div>Sarf alımı</div><div class="meta" style="color:var(--danger);">− ₺${(summary.supply_cost ?? 0).toFixed(2)}</div></div>
        <div class="list-item sub"><div>İlaç alımı</div><div class="meta" style="color:var(--danger);">− ₺${(summary.medicine_cost ?? 0).toFixed(2)}</div></div>
        <div class="list-item sub"><div>Tüketim (stoksuz)</div><div class="meta" style="color:var(--danger);">− ₺${(summary.utility_cost ?? 0).toFixed(2)}</div></div>
        <div class="list-item sub"><div>Ortağa ödenen</div><div class="meta" style="color:var(--danger);">− ₺${summary.partner_paid.toFixed(2)}</div></div>
      </details>
      <div class="list-item"><div><strong>Net tahmini</strong></div><div class="meta" style="font-size:16px;font-weight:600;color:${netColor};">₺${summary.net_estimated.toFixed(2)}</div></div>
      <div class="list-item"><div>Ortak payı (%${summary.partner_share_pct})</div><div class="meta">₺${summary.partner_share.toFixed(2)}</div></div>
      <div class="list-item"><div><strong>Bakiye</strong></div><div style="color:${balanceColor};font-weight:600;">₺${Math.abs(summary.partner_balance).toFixed(2)} ${balanceLabel}</div></div>
    </div>

    <div class="card">
      <h2>Elektrik & Su tüketimi (TL)</h2>
      ${!hasConsumption ? `<div class="empty">Henüz elektrik/su tüketim kaydı yok.</div>` : `<div class="chart-wrap"><canvas id="chart_monthly"></canvas></div>`}
    </div>

    <div class="card">
      <h2>Son hareketler</h2>
      ${top5.length === 0 ? `<div class="empty">Henüz satış veya ortak ödemesi yok.</div>` :
        top5.map(r => `<div class="list-item"><div>${escape(r.label)}</div><div class="meta">${r.date}</div></div>`).join("")}
    </div>
  `;

  // Charts
  const cc = chartColors();
  if (hasConsumption && typeof Chart !== "undefined") {
    const barPalette = ["#4ad28f","#ffb454","#ff5d6c","#7aa2f7","#bb9af7","#9ece6a","#f7768e","#e0af68"];
    const barDatasets = itemNames.map((name, i) => ({
      label: name,
      data: monthLabels.map(m => itemTotals[name][m] ?? 0),
      backgroundColor: barPalette[i % barPalette.length] + "99",
      borderColor: barPalette[i % barPalette.length],
      borderWidth: 1,
    }));
    new Chart(document.getElementById("chart_monthly"), {
      type: "bar",
      data: { labels: monthLabels, datasets: barDatasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: cc.text } } },
        scales: {
          x: { ticks: { color: cc.muted }, grid: { color: cc.line } },
          y: { ticks: { color: cc.muted }, grid: { color: cc.line }, beginAtZero: true },
        },
      },
    });
  }

  if (allDates.length > 0 && typeof Chart !== "undefined") {
    const palette = ["#4ad28f","#ffb454","#ff5d6c","#7aa2f7","#bb9af7","#9ece6a","#f7768e","#e0af68"];
    const datasets = Object.keys(priceSeries).map((key, i) => ({
      label: key,
      data: priceSeries[key],
      borderColor: palette[i % palette.length],
      backgroundColor: palette[i % palette.length],
      tension: 0.2,
      borderWidth: 2,
    }));
    new Chart(document.getElementById("chart_prices"), {
      type: "line",
      data: { datasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        parsing: { xAxisKey: "x", yAxisKey: "y" },
        plugins: { legend: { labels: { color: cc.text } } },
        scales: {
          x: { type: "category", labels: allDates, ticks: { color: cc.muted }, grid: { color: cc.line } },
          y: { ticks: { color: cc.muted }, grid: { color: cc.line }, beginAtZero: true },
        },
      },
    });
  }
}

async function renderIlacUygulama(body) {
  body.innerHTML = `<div class="card"><div class="empty">Yükleniyor…</div></div>`;
  const seasonId = state.activeSeason.id;
  const [meds, diseases, mapping, list, stock] = await Promise.all([
    apiCall("/api/master/medicines"),
    apiCall("/api/master/diseases"),
    apiCall("/api/master/disease-medicine-map"),
    apiCall(`/api/medicine-applications?season_id=${seasonId}`),
    apiCall("/api/stock/medicines"),
  ]);
  const today = new Date().toISOString().slice(0,10);

  body.innerHTML = `
    <div class="card">
      <h2>İlaç stok durumu</h2>
      ${stock.length === 0 ? `<div class="empty">Stok hareketi yok.</div>` :
        stock.map(s => `<div class="list-item">
          <div>${escape(s.name)}</div>
          <div class="meta">${s.balance} ${escape(s.unit)}</div>
        </div>`).join("")}
    </div>
    <div class="card">
      <h2>Yeni ilaç uygulaması</h2>
      <label>Tarih</label><input id="ma_date" type="date" value="${today}" />
      <label>Hastalık</label>
      <select id="ma_disease">${diseases.map(d => `<option value="${d.id}">${escape(d.name)}</option>`).join("")}</select>
      <label>İlaç</label>
      <select id="ma_med"></select>
      <label>Kullanılan miktar</label><input id="ma_qty" type="number" inputmode="decimal" min="0" step="0.01" />
      <label>Hedef/Notlar (ops.)</label><input id="ma_target" placeholder="kuzey blok" />
      <div style="height:12px;"></div>
      <button class="primary" id="ma_create">Kaydet</button>
    </div>
    <div class="card">
      <h2>Bu sezonun uygulamaları</h2>
      ${list.length === 0 ? `<div class="empty">Henüz ilaç uygulaması yok. Bir hastalık seçip eşli ilacı uygula.</div>` :
        list.map(r => {
          const m = meds.find(x => x.id === r.medicine_id);
          const d = diseases.find(x => x.id === r.disease_id);
          return `<div class="list-item">
            <div class="clickable" data-detail="${r.id}">
              <div>${escape(d?.name ?? "?")} → ${escape(m?.name ?? "?")}</div>
              <div class="meta">${r.application_date} · ${r.quantity_used}${r.target ? ` · ${escape(r.target)}` : ""}</div>
            </div>
            <button class="danger" data-del="${r.id}">Sil</button>
          </div>`;
        }).join("")}
    </div>
  `;

  body.querySelectorAll("[data-detail]").forEach(el => {
    el.onclick = () => {
      const r = list.find(x => x.id === Number(el.dataset.detail));
      if (!r) return;
      const m = meds.find(x => x.id === r.medicine_id);
      const d = diseases.find(x => x.id === r.disease_id);
      showDetailModal("İlaç uygulaması detayı", [
        { label: "Tarih", value: r.application_date },
        { label: "Hastalık", value: d?.name ?? "?" },
        { label: "İlaç", value: m?.name ?? "?" },
        { label: "Etken madde", value: m?.active_ingredient },
        { label: "Kullanılan miktar", value: `${r.quantity_used} ${m?.unit ?? ""}`.trim() },
        { label: "Hedef", value: r.target },
        { label: "Notlar", value: r.notes },
        { label: "Kayıt tarihi", value: (r.created_at || "").slice(0, 16).replace("T", " ") },
      ]);
    };
  });

  function refreshMedOptions() {
    const did = Number(document.getElementById("ma_disease").value);
    const allowedIds = new Set(mapping.filter(x => x.disease_id === did).map(x => x.medicine_id));
    const sel = document.getElementById("ma_med");
    const matches = meds.filter(m => allowedIds.has(m.id));
    sel.innerHTML = matches.length
      ? matches.map(m => `<option value="${m.id}">${escape(m.name)}</option>`).join("")
      : `<option value="">— Bu hastalık için ilaç eşlemesi yok —</option>`;
  }
  refreshMedOptions();
  document.getElementById("ma_disease").onchange = refreshMedOptions;

  document.getElementById("ma_create").onclick = async () => {
    const medVal = document.getElementById("ma_med").value;
    if (!medVal) return toast("Önce bu hastalığa ilaç eşle", "error");
    const payload = {
      season_id: seasonId,
      application_date: document.getElementById("ma_date").value,
      medicine_id: Number(medVal),
      disease_id: Number(document.getElementById("ma_disease").value),
      quantity_used: Number(document.getElementById("ma_qty").value),
      target: document.getElementById("ma_target").value.trim() || undefined,
    };
    if (!payload.application_date || !(payload.quantity_used > 0)) {
      return toast("Eksik veya geçersiz alan", "error");
    }
    try {
      await apiCall("/api/medicine-applications", { method: "POST", body: JSON.stringify(payload) });
      toast("Eklendi");
      renderIlacUygulama(body);
    } catch {}
  };

  body.querySelectorAll("[data-del]").forEach(btn => {
    btn.onclick = async () => {
      if (!confirm("Silinsin mi?")) return;
      await apiCall(`/api/medicine-applications/${btn.dataset.del}`, { method: "DELETE" });
      renderIlacUygulama(body);
    };
  });
}

function renderSettings() {
  app.innerHTML = `
    <header class="season-bar">
      <button class="settings" id="back" aria-label="Geri">←</button>
      <div class="value">Ayarlar</div>
      <div class="row" style="gap:4px;">
        <button class="settings" id="themeToggle" aria-label="Tema değiştir" title="Tema değiştir">◐</button>
        <button class="settings" id="logout" aria-label="Çıkış">⎋</button>
      </div>
    </header>
    <main>
      <div class="tabs-pill">
        ${["seasons","types","supplies","medicines","notes","password"].map(k =>
          `<button class="${state.settingsTab===k?"active":""}" data-stab="${k}">${({seasons:"Sezon",types:"Tür",supplies:"Sarf",medicines:"İlaç",notes:"Not",password:"Parola"})[k]}</button>`
        ).join("")}
      </div>
      <div id="settingsBody"></div>
    </main>
  `;
  document.getElementById("back").onclick = () => { state.settingsOpen = false; renderHome(); };
  document.getElementById("themeToggle").onclick = toggleTheme;
  document.getElementById("logout").onclick = async () => {
    await apiCall("/api/auth/logout", { method: "POST" }).catch(()=>{});
    state.authed = false; state.page = "login"; render();
  };
  document.querySelectorAll("[data-stab]").forEach(b => {
    b.onclick = () => { state.settingsTab = b.dataset.stab; renderSettings(); };
  });
  const body = document.getElementById("settingsBody");
  if (state.settingsTab === "seasons") renderSeasonsSettings(body);
  else if (state.settingsTab === "types") renderTypesSettings(body);
  else if (state.settingsTab === "supplies") renderSuppliesSettings(body);
  else if (state.settingsTab === "medicines") renderMedicinesSettings(body);
  else if (state.settingsTab === "notes") renderNotesCategoriesSettings(body);
  else if (state.settingsTab === "password") renderPasswordSettings(body);
}

async function renderNotesCategoriesSettings(body) {
  body.innerHTML = `<div class="card"><div class="empty">Yükleniyor…</div></div>`;
  await renderMasterCRUD(body, {
    title: "kategori",
    endpoint: "/api/master/note-categories",
    fields: [{ key: "name", label: "Ad", type: "text" }],
    display: (r) => r.name,
  });
}

async function renderSeasonsSettings(body) {
  body.innerHTML = `<div class="card"><div class="empty">Yükleniyor…</div></div>`;
  const seasons = await apiCall("/api/seasons");
  const today = new Date().toISOString().slice(0,10);
  body.innerHTML = `
    <div class="card">
      <h2>Yeni sezon</h2>
      <label>Ad</label><input id="s_name" placeholder="2025–2026 sezonu" />
      <label>Başlangıç</label><input id="s_start" type="date" value="${today}" />
      <label>Bitiş</label><input id="s_end" type="date" value="${today}" />
      <label>Ortak payı (%)</label><input id="s_pct" type="number" inputmode="decimal" value="25" />
      <div style="height:12px;"></div>
      <button class="primary" id="s_create">Kaydet</button>
    </div>
    <div class="card">
      <h2>Sezonlar</h2>
      ${seasons.length === 0 ? `<div class="empty">Henüz sezon yok. Yukarıdaki formla ilk sezonu ekleyin, sonra "Aktif et" deyin.</div>` :
        seasons.map(s => `
          <div class="list-item">
            <div>
              <div>${escape(s.name)} ${s.is_active ? "🟢" : ""}</div>
              <div class="meta">${s.start_date} → ${s.end_date} · ortak %${s.partner_share_pct}</div>
            </div>
            <div class="row">
              ${s.is_active ? "" : `<button class="secondary" data-act="${s.id}">Aktif et</button>`}
              <button class="danger" data-del="${s.id}">Sil</button>
            </div>
          </div>
        `).join("")
      }
    </div>
  `;
  document.getElementById("s_create").onclick = async () => {
    const payload = {
      name: document.getElementById("s_name").value.trim(),
      start_date: document.getElementById("s_start").value,
      end_date: document.getElementById("s_end").value,
      partner_share_pct: Number(document.getElementById("s_pct").value),
    };
    if (!payload.name) return toast("Ad zorunlu", "error");
    try {
      await apiCall("/api/seasons", { method: "POST", body: JSON.stringify(payload) });
      toast("Sezon eklendi");
      renderSeasonsSettings(body);
    } catch {}
  };
  body.querySelectorAll("[data-act]").forEach(btn => {
    btn.onclick = async () => {
      await apiCall(`/api/seasons/${btn.dataset.act}/activate`, { method: "POST" });
      const seasons = await apiCall("/api/seasons");
      state.activeSeason = seasons.find(s => s.is_active) ?? null;
      toast("Aktif edildi");
      renderSeasonsSettings(body);
    };
  });
  body.querySelectorAll("[data-del]").forEach(btn => {
    btn.onclick = async () => {
      if (!confirm("Silinsin mi?")) return;
      await apiCall(`/api/seasons/${btn.dataset.del}`, { method: "DELETE" });
      const seasons = await apiCall("/api/seasons");
      state.activeSeason = seasons.find(s => s.is_active) ?? null;
      renderSeasonsSettings(body);
    };
  });
}

async function renderMasterCRUD(body, opts) {
  // opts: { title, endpoint, fields: [{key,label,type,options?}], display(row) -> string }
  const rows = await apiCall(opts.endpoint);
  body.innerHTML = `
    <div class="card">
      <h2>Yeni ${escape(opts.title)}</h2>
      ${opts.fields.map(f => `
        <label>${escape(f.label)}</label>
        ${f.type === "select"
          ? `<select data-k="${f.key}">${f.options.map(o => `<option value="${o.value}">${escape(o.label)}</option>`).join("")}</select>`
          : `<input data-k="${f.key}" type="${f.type === "number" ? "number" : "text"}" ${f.type === "number" ? 'inputmode="decimal"' : ""} />`
        }
      `).join("")}
      <div style="height:12px;"></div>
      <button class="primary" id="m_create">Kaydet</button>
    </div>
    <div class="card">
      <h2>${escape(opts.title)} listesi</h2>
      ${rows.length === 0 ? `<div class="empty">Henüz kayıt yok.</div>` :
        rows.map(r => `
          <div class="list-item">
            <div>${escape(opts.display(r))}</div>
            <button class="danger" data-del="${r.id}">Sil</button>
          </div>`).join("")
      }
    </div>
  `;
  body.querySelector("#m_create").onclick = async () => {
    const payload = {};
    for (const f of opts.fields) {
      const el = body.querySelector(`[data-k="${f.key}"]`);
      let v = el.value;
      if (f.type === "number") v = v === "" ? undefined : Number(v);
      if (f.type === "select") v = Number(v);
      payload[f.key] = v;
    }
    try {
      await apiCall(opts.endpoint, { method: "POST", body: JSON.stringify(payload) });
      toast("Eklendi");
      renderMasterCRUD(body, opts);
    } catch {}
  };
  body.querySelectorAll("[data-del]").forEach(btn => {
    btn.onclick = async () => {
      if (!confirm("Silinsin mi?")) return;
      await apiCall(`${opts.endpoint}/${btn.dataset.del}`, { method: "DELETE" });
      renderMasterCRUD(body, opts);
    };
  });
}

async function renderTypesSettings(body) {
  body.innerHTML = `<div class="card"><div class="empty">Yükleniyor…</div></div>`;
  await renderMasterCRUD(body, {
    title: "tür",
    endpoint: "/api/master/crop-types",
    fields: [{ key: "name", label: "Ad", type: "text" }],
    display: (r) => r.name,
  });
  // altına varieties:
  const types = await apiCall("/api/master/crop-types");
  const extra = document.createElement("div");
  body.appendChild(extra);
  await renderMasterCRUD(extra, {
    title: "cins",
    endpoint: "/api/master/crop-varieties",
    fields: [
      { key: "crop_type_id", label: "Tür", type: "select",
        options: types.map(t => ({ value: t.id, label: t.name })) },
      { key: "name", label: "Cins adı", type: "text" },
    ],
    display: (r) => {
      const t = types.find(x => x.id === r.crop_type_id);
      return `${t ? t.name + " · " : ""}${r.name}`;
    },
  });
}

async function renderSuppliesSettings(body) {
  body.innerHTML = "";
  const sup = document.createElement("div"); body.appendChild(sup);
  await renderMasterCRUD(sup, {
    title: "sarf",
    endpoint: "/api/master/supplies",
    fields: [
      { key: "name", label: "Ad", type: "text" },
      { key: "unit", label: "Birim (kg/m2/...)", type: "text" },
    ],
    display: (r) => `${r.name} (${r.unit})`,
  });
  const ut = document.createElement("div"); body.appendChild(ut);
  await renderMasterCRUD(ut, {
    title: "tüketim kalemi",
    endpoint: "/api/master/utilities",
    fields: [
      { key: "name", label: "Ad", type: "text" },
      { key: "unit", label: "Birim (kWh/m3/...)", type: "text" },
    ],
    display: (r) => `${r.name} (${r.unit})`,
  });
}

async function renderMedicinesSettings(body) {
  body.innerHTML = "";
  const dis = document.createElement("div"); body.appendChild(dis);
  await renderMasterCRUD(dis, {
    title: "hastalık",
    endpoint: "/api/master/diseases",
    fields: [{ key: "name", label: "Ad", type: "text" }],
    display: (r) => r.name,
  });
  const med = document.createElement("div"); body.appendChild(med);
  await renderMasterCRUD(med, {
    title: "ilaç",
    endpoint: "/api/master/medicines",
    fields: [
      { key: "name", label: "Ad", type: "text" },
      { key: "active_ingredient", label: "Etken madde (ops.)", type: "text" },
      { key: "unit", label: "Birim (ml/g/...)", type: "text" },
    ],
    display: (r) => `${r.name}${r.active_ingredient ? ` · ${r.active_ingredient}` : ""} (${r.unit})`,
  });

  // disease-medicine map UI: select x select + listele
  const diseases = await apiCall("/api/master/diseases");
  const medicines = await apiCall("/api/master/medicines");
  const map = await apiCall("/api/master/disease-medicine-map");
  const mapCard = document.createElement("div");
  mapCard.className = "card";
  mapCard.innerHTML = `
    <h2>Hastalık ↔ İlaç eşlemeleri</h2>
    <label>Hastalık</label>
    <select id="m_disease">${diseases.map(d => `<option value="${d.id}">${escape(d.name)}</option>`).join("")}</select>
    <label>İlaç</label>
    <select id="m_med">${medicines.map(m => `<option value="${m.id}">${escape(m.name)}</option>`).join("")}</select>
    <div style="height:12px;"></div>
    <button class="primary" id="m_map_add">Eşle</button>
    <div style="height:16px;"></div>
    ${map.length === 0 ? `<div class="empty">Henüz eşleme yok.</div>` :
      map.map(m => {
        const d = diseases.find(x => x.id === m.disease_id);
        const med = medicines.find(x => x.id === m.medicine_id);
        return `<div class="list-item">
          <div>${escape(d?.name ?? "?")} ↔ ${escape(med?.name ?? "?")}</div>
          <button class="danger" data-d="${m.disease_id}" data-m="${m.medicine_id}">Kaldır</button>
        </div>`;
      }).join("")
    }
  `;
  body.appendChild(mapCard);
  document.getElementById("m_map_add").onclick = async () => {
    const disease_id = Number(document.getElementById("m_disease").value);
    const medicine_id = Number(document.getElementById("m_med").value);
    try {
      await apiCall("/api/master/disease-medicine-map", {
        method: "POST", body: JSON.stringify({ disease_id, medicine_id }),
      });
      renderMedicinesSettings(body);
    } catch {}
  };
  mapCard.querySelectorAll("[data-d]").forEach(btn => {
    btn.onclick = async () => {
      await apiCall(`/api/master/disease-medicine-map?disease_id=${btn.dataset.d}&medicine_id=${btn.dataset.m}`, {
        method: "DELETE",
      });
      renderMedicinesSettings(body);
    };
  });
}

function renderPasswordSettings(body) {
  body.innerHTML = `
    <div class="card">
      <h2>Parola değiştir</h2>
      <label>Mevcut parola</label><input id="cur" type="password" autocomplete="current-password" />
      <label>Yeni parola</label><input id="next" type="password" autocomplete="new-password" />
      <div style="height:12px;"></div>
      <button class="primary" id="changeBtn">Değiştir</button>
    </div>
  `;
  document.getElementById("changeBtn").onclick = async () => {
    const current = document.getElementById("cur").value;
    const next = document.getElementById("next").value;
    if (!current || !next) return toast("Tüm alanlar gerekli", "error");
    try {
      await apiCall("/api/auth/change-password", {
        method: "POST", body: JSON.stringify({ current, next }),
      });
      toast("Parola güncellendi");
    } catch {}
  };
}

function escape(s) {
  const d = document.createElement("div");
  d.textContent = s;
  return d.innerHTML;
}

function render() {
  if (state.page === "loading") renderLoading();
  else if (state.page === "setup") renderSetup();
  else if (state.page === "login") renderLogin();
  else if (state.page === "home") renderHome();
}

async function bootstrap() {
  state.page = "loading";
  render();
  try {
    const me = await fetch("/api/me", { credentials: "same-origin" });
    if (me.status === 401) {
      const statusRes = await fetch("/api/setup-status");
      const status = await statusRes.json().catch(() => ({}));
      state.needsSetup = status.initialized === false;
      state.authed = false;
      state.page = state.needsSetup ? "setup" : "login";
    } else if (me.ok) {
      state.authed = true;
      state.page = "home";
      // aktif sezonu fetch et
      const seasons = await apiCall("/api/seasons").catch(() => []);
      state.activeSeason = seasons.find((s) => s.is_active) ?? null;
    }
  } catch (e) {
    state.page = "login";
  }
  render();
}

loadTheme();
bootstrap();

function loadTheme() {
  const t = localStorage.getItem("serapp_theme");
  if (t === "light" || t === "dark") {
    document.documentElement.setAttribute("data-theme", t);
  }
}
function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme")
    ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  const next = current === "dark" ? "light" : "dark";
  localStorage.setItem("serapp_theme", next);
  document.documentElement.setAttribute("data-theme", next);
  // Re-render current view so charts pick up the new colors
  if (state.page === "home") {
    if (state.settingsOpen) renderSettings(); else renderHome();
  }
}
function chartColors() {
  const cs = getComputedStyle(document.documentElement);
  return {
    text:  cs.getPropertyValue("--text").trim()  || "#e6efe7",
    muted: cs.getPropertyValue("--muted").trim() || "#8aa394",
    line:  cs.getPropertyValue("--line").trim()  || "#2a3b33",
  };
}

function seasonMonths(startDate, endDate) {
  // 'YYYY-MM-DD' → ['YYYY-MM', ...] inclusive of both boundary months
  const months = [];
  let [y, m] = startDate.slice(0, 7).split("-").map(Number);
  const [ey, em] = endDate.slice(0, 7).split("-").map(Number);
  while (y < ey || (y === ey && m <= em)) {
    months.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
    if (months.length > 120) break; // guard against bad input
  }
  return months;
}
