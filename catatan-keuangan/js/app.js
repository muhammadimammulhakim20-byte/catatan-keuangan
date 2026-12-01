(function () {
  "use strict";

  /* ================= Data & helper ================= */
  var TITLE = "Catatan Keuangan";
  var DEFAULT_INCOME = ["Gaji", "Bonus", "Investasi", "Lainnya"];
  var DEFAULT_EXPENSE = ["Makanan", "Transport", "Belanja", "Tagihan", "Hiburan", "Kesehatan", "Lainnya"];
  var TX_KEY = "finance_transactions";
  var CAT_KEY = "finance_categories";
  var THEME_KEY = "finance-theme";

  function loadList(key) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }
  function saveList(key, list) {
    try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) {}
  }

  function pad(n) { return String(n).padStart(2, "0"); }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function todayISO() { return iso(new Date()); }
  function toDate(s) { return new Date(s + "T00:00:00"); }

  function categoriesFor(kind, custom) {
    var base = kind === "pemasukan" ? DEFAULT_INCOME : DEFAULT_EXPENSE;
    var extra = custom.filter(function (c) { return c.kind === kind; }).map(function (c) { return c.name; });
    return base.concat(extra.filter(function (n) { return base.indexOf(n) === -1; }));
  }

  function inPeriod(date, period) {
    if (period === "all") return true;
    var d = toDate(date);
    var now = new Date();
    if (period === "today") return date === todayISO();
    if (period === "week") {
      var start = new Date(now);
      start.setHours(0, 0, 0, 0);
      start.setDate(now.getDate() - now.getDay());
      return d >= start;
    }
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }

  function formatRp(n) { return "Rp " + Math.round(n).toLocaleString("id-ID"); }
  function formatDate(date) {
    return toDate(date).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
  }

  function chartSeries(list, span) {
    var expenses = list.filter(function (t) { return t.type === "pengeluaran"; });
    var sum = function (arr) { return arr.reduce(function (s, t) { return s + t.amount; }, 0); };
    var i, d;
    if (span === "daily") {
      var days = [];
      for (i = 13; i >= 0; i--) { d = new Date(); d.setDate(d.getDate() - i); days.push(iso(d)); }
      return {
        labels: days.map(function (day) { return toDate(day).toLocaleDateString("id-ID", { day: "2-digit", month: "short" }); }),
        data: days.map(function (day) { return sum(expenses.filter(function (t) { return t.date === day; })); })
      };
    }
    if (span === "weekly") {
      var starts = [];
      for (i = 7; i >= 0; i--) {
        d = new Date(); d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - i * 7 - d.getDay());
        starts.push(d);
      }
      return {
        labels: starts.map(function (_, idx) { return "M" + (idx + 1); }),
        data: starts.map(function (start) {
          var end = new Date(start); end.setDate(start.getDate() + 7);
          return sum(expenses.filter(function (t) { var x = toDate(t.date); return x >= start && x < end; }));
        })
      };
    }
    var months = [];
    for (i = 5; i >= 0; i--) {
      d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
      months.push({ y: d.getFullYear(), m: d.getMonth() });
    }
    return {
      labels: months.map(function (m) { return new Date(m.y, m.m, 1).toLocaleDateString("id-ID", { month: "short", year: "2-digit" }); }),
      data: months.map(function (m) {
        return sum(expenses.filter(function (t) { var x = toDate(t.date); return x.getFullYear() === m.y && x.getMonth() === m.m; }));
      })
    };
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function download(content, name, type) {
    var blob = new Blob([content], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  }
  function exportCSV(list) {
    var headers = ["Tanggal", "Tipe", "Kategori", "Catatan", "Metode", "Jumlah"];
    var rows = list.map(function (t) {
      return [t.date, t.type === "pemasukan" ? "Pemasukan" : "Pengeluaran", t.category,
        '"' + (t.note || "").replace(/"/g, '""') + '"', t.method === "cash" ? "Cash" : "Cashless", String(t.amount)];
    });
    var csv = [headers.join(",")].concat(rows.map(function (r) { return r.join(","); })).join("\n");
    download("﻿" + csv, "catatan-keuangan-" + todayISO() + ".csv", "text/csv;charset=utf-8");
  }
  function exportExcel(list) {
    var rows = list.map(function (t) {
      return "<tr><td>" + t.date + "</td><td>" + (t.type === "pemasukan" ? "Pemasukan" : "Pengeluaran") + "</td><td>" +
        escapeHtml(t.category) + "</td><td>" + escapeHtml(t.note || "") + "</td><td>" +
        (t.method === "cash" ? "Cash" : "Cashless") + "</td><td>" + t.amount + "</td></tr>";
    }).join("");
    var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">' +
      '<head><meta charset="utf-8"></head><body><table>' +
      "<tr><th>Tanggal</th><th>Tipe</th><th>Kategori</th><th>Catatan</th><th>Metode</th><th>Jumlah</th></tr>" +
      rows + "</table></body></html>";
    download(html, "catatan-keuangan-" + todayISO() + ".xls", "application/vnd.ms-excel");
  }

  /* ================= State ================= */
  var state = {
    txs: loadList(TX_KEY),
    cats: loadList(CAT_KEY),
    theme: "light",
    period: "all",
    span: "daily",
    query: "",
    typeFilter: "all",
    editId: null,
    form: { type: "pengeluaran", amount: "", category: "", date: todayISO(), method: "cash", note: "" }
  };

  function readTheme() {
    try {
      var t = localStorage.getItem(THEME_KEY);
      if (t === "dark" || t === "light") return t;
    } catch (e) {}
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  function writeTheme(theme) {
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
    document.documentElement.classList.toggle("dark", theme === "dark");
  }

  /* ================= Elemen ================= */
  var $ = function (id) { return document.getElementById(id); };
  var el = {
    title: $("title"), themeBtn: $("theme-btn"), themeIcon: $("theme-icon"), themeLabel: $("theme-label"),
    exportBtn: $("export-btn"), exportMenu: $("export-menu"), exportXls: $("export-xls"), exportCsv: $("export-csv"),
    addBtn: $("add-btn"),
    income: $("s-income"), expense: $("s-expense"), balance: $("s-balance"), notes: $("s-notes"),
    cash: $("s-cash"), cashless: $("s-cashless"), barCash: $("bar-cash"), barCashless: $("bar-cashless"),
    periodChips: $("period-chips"), spanSeg: $("span-seg"), chart: $("chart"),
    search: $("search"), typeFilter: $("type-filter"), list: $("list"),
    overlay: $("overlay"), form: $("form"), sheetTitle: $("sheet-title"), closeBtn: $("close-btn"),
    typeBtns: $("type-btns"), methodBtns: $("method-btns"),
    fAmount: $("f-amount"), fCategory: $("f-category"), fNewCat: $("f-newcat"), addCat: $("add-cat"),
    fDate: $("f-date"), fNote: $("f-note"), toast: $("toast")
  };

  var ICON_SUN = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
  var ICON_MOON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
  var ICON_PENCIL = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/></svg>';
  var ICON_TRASH = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>';

  /* ================= Judul beranimasi ================= */
  TITLE.split("").forEach(function (ch, i) {
    var s = document.createElement("span");
    s.className = "letter-in";
    s.style.animationDelay = i * 70 + "ms";
    s.textContent = ch;
    el.title.appendChild(s);
  });

  /* ================= Toast ================= */
  var toastTimer;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2200);
  }

  /* ================= Render ================= */
  function persist(next) { state.txs = next; saveList(TX_KEY, next); }
  function filtered() { return state.txs.filter(function (t) { return inPeriod(t.date, state.period); }); }

  function renderTheme() {
    var dark = state.theme === "dark";
    el.themeIcon.innerHTML = dark ? ICON_SUN : ICON_MOON;
    el.themeLabel.textContent = dark ? "Terang" : "Gelap";
    el.themeBtn.setAttribute("aria-label", dark ? "Mode terang" : "Mode gelap");
  }

  function renderSummary() {
    var inc = 0, exp = 0, cash = 0, cashless = 0, list = filtered();
    list.forEach(function (t) {
      if (t.type === "pemasukan") inc += t.amount; else exp += t.amount;
      if (t.method === "cash") cash += t.amount; else cashless += t.amount;
    });
    var total = cash + cashless;
    var pct = total ? (cash / total) * 100 : 0;
    el.income.textContent = formatRp(inc);
    el.expense.textContent = formatRp(exp);
    el.balance.textContent = formatRp(inc - exp);
    el.notes.textContent = String(list.length);
    el.cash.textContent = formatRp(cash);
    el.cashless.textContent = formatRp(cashless);
    var clamp = function (v) { return Math.max(0, Math.min(100, v)); };
    el.barCash.style.width = clamp(pct) + "%";
    el.barCashless.style.width = clamp(100 - pct) + "%";
  }

  function renderTabs() {
    Array.prototype.forEach.call(el.periodChips.children, function (b) {
      b.classList.toggle("active", b.dataset.period === state.period);
    });
    Array.prototype.forEach.call(el.spanSeg.children, function (b) {
      b.classList.toggle("active", b.dataset.span === state.span);
    });
  }

  function renderList() {
    var q = state.query.trim().toLowerCase();
    var rows = state.txs.slice()
      .filter(function (t) { return state.typeFilter === "all" ? true : t.type === state.typeFilter; })
      .filter(function (t) { return !q || t.category.toLowerCase().indexOf(q) > -1 || (t.note || "").toLowerCase().indexOf(q) > -1; })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id; });

    if (!rows.length) {
      el.list.innerHTML = '<p class="empty">Belum ada transaksi. Tekan Tambah data.</p>';
      return;
    }
    el.list.innerHTML = '<ul class="tx-list">' + rows.map(function (tx) {
      return '<li>' +
        '<div class="tx-main">' +
          '<div class="tx-meta">' +
            '<span class="tx-badge">' + (tx.type === "pemasukan" ? "Masuk" : "Keluar") + '</span>' +
            '<span class="muted">' + escapeHtml(formatDate(tx.date)) + '</span>' +
            '<span class="muted">' + (tx.method === "cash" ? "Cash" : "Cashless") + '</span>' +
          '</div>' +
          '<p class="tx-cat">' + escapeHtml(tx.category) + '</p>' +
          (tx.note ? '<p class="tx-note">' + escapeHtml(tx.note) + '</p>' : '') +
        '</div>' +
        '<div class="tx-side">' +
          '<p class="tx-amount">' + (tx.type === "pemasukan" ? "+" : "−") + ' ' + formatRp(tx.amount) + '</p>' +
          '<button type="button" class="round-btn" aria-label="Ubah" data-edit="' + tx.id + '">' + ICON_PENCIL + '</button>' +
          '<button type="button" class="round-btn" aria-label="Hapus" data-del="' + tx.id + '">' + ICON_TRASH + '</button>' +
        '</div>' +
      '</li>';
    }).join("") + '</ul>';
  }

  /* ---------- Grafik (SVG) ---------- */
  var NS = "http://www.w3.org/2000/svg";
  function niceTicks(max) {
    if (!(max > 0)) return [0, 1, 2, 3, 4];
    var raw = max / 4;
    var pow = Math.pow(10, Math.floor(Math.log10(raw)));
    var f = raw / pow;
    var step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
    var top = Math.ceil(max / step) * step;
    var ticks = [];
    for (var v = 0; v <= top + step / 1000; v += step) ticks.push(Math.round(v * 1000) / 1000);
    return ticks;
  }
  function yLabel(v) { return v >= 1000 ? Math.round(v / 1000) + "rb" : String(v); }
  function svgEl(name, attrs) {
    var n = document.createElementNS(NS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }

  function renderChart() {
    var s = chartSeries(filtered(), state.span);
    var W = el.chart.clientWidth, H = el.chart.clientHeight;
    if (!W || !H) return;
    var M = { top: 8, right: 4, left: 0, bottom: 0 }, YW = 48, XH = 30;
    var x0 = M.left + YW, x1 = W - M.right, y0 = M.top, y1 = H - M.bottom - XH;
    var ticks = niceTicks(Math.max.apply(null, s.data));
    var top = ticks[ticks.length - 1];
    var yOf = function (v) { return y1 - (v / top) * (y1 - y0); };
    var n = s.data.length, band = (x1 - x0) / n;

    var svg = svgEl("svg", { width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Grafik pengeluaran" });
    ticks.forEach(function (t) {
      var y = yOf(t) + 0.5;
      svg.appendChild(svgEl("line", { x1: x0, x2: x1, y1: y, y2: y, class: "grid-line" }));
      var txt = svgEl("text", { x: x0 - 8, y: yOf(t), "text-anchor": "end", dy: "0.355em", class: "tick" });
      txt.textContent = yLabel(t);
      svg.appendChild(txt);
    });

    var cursor = svgEl("rect", { class: "cursor", y: y0, height: y1 - y0, width: band, x: 0, visibility: "hidden" });
    svg.appendChild(cursor);

    var barW = Math.min(36, band * 0.8);
    s.data.forEach(function (v, i) {
      var cx = x0 + band * i + band / 2;
      var h = y1 - yOf(v);
      if (h > 0) {
        var r = Math.min(8, barW / 2, h), bx = cx - barW / 2, by = yOf(v);
        var d = "M" + bx + "," + y1 + " L" + bx + "," + (by + r) + " Q" + bx + "," + by + " " + (bx + r) + "," + by +
          " L" + (bx + barW - r) + "," + by + " Q" + (bx + barW) + "," + by + " " + (bx + barW) + "," + (by + r) +
          " L" + (bx + barW) + "," + y1 + " Z";
        svg.appendChild(svgEl("path", { d: d, class: "bar" }));
      }
    });

    var labelW = state.span === "daily" ? 52 : 34;
    var step = Math.max(1, Math.ceil(labelW / band));
    s.labels.forEach(function (lb, i) {
      if ((n - 1 - i) % step !== 0) return;
      var t = svgEl("text", { x: x0 + band * i + band / 2, y: y1 + 18, "text-anchor": "middle", class: "tick" });
      t.textContent = lb;
      svg.appendChild(t);
    });

    el.chart.innerHTML = "";
    el.chart.appendChild(svg);
    var tip = document.createElement("div");
    tip.className = "tooltip";
    tip.hidden = true;
    el.chart.appendChild(tip);

    function show(evt) {
      var rect = svg.getBoundingClientRect();
      var px = evt.clientX - rect.left;
      var i = Math.floor((px - x0) / band);
      if (i < 0 || i >= n || evt.clientY - rect.top > y1) { hide(); return; }
      cursor.setAttribute("x", x0 + band * i);
      cursor.setAttribute("visibility", "visible");
      tip.innerHTML = '<p class="t-label"></p><p></p>';
      tip.children[0].textContent = s.labels[i];
      tip.children[1].textContent = "Pengeluaran : " + formatRp(s.data[i]);
      tip.hidden = false;
      var tx = x0 + band * i + band / 2 + 10;
      if (tx + tip.offsetWidth > W) tx = x0 + band * i + band / 2 - 10 - tip.offsetWidth;
      tip.style.left = Math.max(0, tx) + "px";
      tip.style.top = Math.max(0, y0 + 10) + "px";
    }
    function hide() { cursor.setAttribute("visibility", "hidden"); tip.hidden = true; }
    svg.addEventListener("pointermove", show);
    svg.addEventListener("pointerdown", show);
    svg.addEventListener("pointerleave", hide);
  }

  function renderAll() {
    renderTheme(); renderTabs(); renderSummary(); renderChart(); renderList();
  }

  /* ================= Form ================= */
  function syncFormButtons() {
    Array.prototype.forEach.call(el.typeBtns.children, function (b) {
      b.classList.toggle("active", b.dataset.type === state.form.type);
    });
    Array.prototype.forEach.call(el.methodBtns.children, function (b) {
      b.classList.toggle("active", b.dataset.method === state.form.method);
    });
  }
  function renderCategoryOptions() {
    var opts = categoriesFor(state.form.type, state.cats);
    el.fCategory.innerHTML = '<option value="">Pilih kategori</option>' +
      opts.map(function (c) { return '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + "</option>"; }).join("");
    el.fCategory.value = state.form.category;
  }
  function fillForm() {
    var f = state.form;
    el.fAmount.value = f.amount;
    el.fDate.value = f.date;
    el.fNote.value = f.note;
    el.fNewCat.value = "";
    syncFormButtons();
    renderCategoryOptions();
  }
  function openNew() {
    state.editId = null;
    state.form = { type: "pengeluaran", amount: "", category: "", date: todayISO(), method: "cash", note: "" };
    el.sheetTitle.textContent = "Tambah transaksi";
    fillForm();
    el.overlay.hidden = false;
  }
  function openEdit(tx) {
    state.editId = tx.id;
    state.form = { type: tx.type, amount: String(tx.amount), category: tx.category, date: tx.date, method: tx.method, note: tx.note || "" };
    el.sheetTitle.textContent = "Ubah transaksi";
    fillForm();
    el.overlay.hidden = false;
  }
  function closeForm() { el.overlay.hidden = true; }

  function saveForm(e) {
    e.preventDefault();
    var f = state.form;
    f.amount = el.fAmount.value; f.date = el.fDate.value; f.note = el.fNote.value; f.category = el.fCategory.value;
    var amount = Number(f.amount);
    if (!amount || amount <= 0 || !f.category || !f.date) {
      el.form.reportValidity();
      return;
    }
    var item = {
      id: state.editId != null ? state.editId : Date.now(),
      type: f.type, amount: amount, category: f.category, date: f.date, method: f.method, note: f.note.trim()
    };
    var editing = state.editId != null;
    var next = editing
      ? state.txs.map(function (t) { return t.id === state.editId ? item : t; })
      : [item].concat(state.txs);
    persist(next);
    closeForm();
    renderAll();
    toast(editing ? "Transaksi diubah" : "Transaksi ditambahkan");
  }

  function addCategory() {
    var name = el.fNewCat.value.trim();
    if (!name) return;
    state.form.amount = el.fAmount.value; state.form.date = el.fDate.value; state.form.note = el.fNote.value;
    var exists = categoriesFor(state.form.type, state.cats).some(function (c) { return c.toLowerCase() === name.toLowerCase(); });
    if (exists) {
      state.form.category = name;
      el.fNewCat.value = "";
      renderCategoryOptions();
      return;
    }
    state.cats = state.cats.concat([{ id: Date.now(), name: name, kind: state.form.type }]);
    saveList(CAT_KEY, state.cats);
    state.form.category = name;
    el.fNewCat.value = "";
    renderCategoryOptions();
    toast("Kategori ditambahkan");
  }

  /* ================= Event ================= */
  el.themeBtn.addEventListener("click", function () {
    state.theme = state.theme === "dark" ? "light" : "dark";
    writeTheme(state.theme);
    renderTheme();
    renderChart();
  });

  el.exportBtn.addEventListener("click", function () { el.exportMenu.hidden = !el.exportMenu.hidden; });
  function doExport(fn, msg) {
    el.exportMenu.hidden = true;
    if (!state.txs.length) { toast("Belum ada data"); return; }
    fn(state.txs);
    toast(msg);
  }
  el.exportXls.addEventListener("click", function () { doExport(exportExcel, "File Excel diunduh"); });
  el.exportCsv.addEventListener("click", function () { doExport(exportCSV, "File CSV diunduh"); });

  el.addBtn.addEventListener("click", openNew);

  el.periodChips.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-period]");
    if (!b) return;
    state.period = b.dataset.period;
    renderTabs(); renderSummary(); renderChart();
  });
  el.spanSeg.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-span]");
    if (!b) return;
    state.span = b.dataset.span;
    renderTabs(); renderChart();
  });

  el.search.addEventListener("input", function () { state.query = el.search.value; renderList(); });
  el.typeFilter.addEventListener("change", function () { state.typeFilter = el.typeFilter.value; renderList(); });

  el.list.addEventListener("click", function (e) {
    var ed = e.target.closest("[data-edit]");
    var del = e.target.closest("[data-del]");
    if (ed) {
      var tx = state.txs.filter(function (t) { return String(t.id) === ed.dataset.edit; })[0];
      if (tx) openEdit(tx);
    } else if (del) {
      persist(state.txs.filter(function (t) { return String(t.id) !== del.dataset.del; }));
      renderAll();
      toast("Transaksi dihapus");
    }
  });

  el.overlay.addEventListener("click", function (e) { if (e.target === el.overlay) closeForm(); });
  el.closeBtn.addEventListener("click", closeForm);
  el.form.addEventListener("submit", saveForm);
  el.typeBtns.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-type]");
    if (!b) return;
    state.form.amount = el.fAmount.value; state.form.date = el.fDate.value; state.form.note = el.fNote.value;
    state.form.type = b.dataset.type;
    state.form.category = "";
    syncFormButtons();
    renderCategoryOptions();
  });
  el.methodBtns.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-method]");
    if (!b) return;
    state.form.method = b.dataset.method;
    syncFormButtons();
  });
  el.addCat.addEventListener("click", addCategory);

  if (window.ResizeObserver) new ResizeObserver(function () { renderChart(); }).observe(el.chart);
  else window.addEventListener("resize", renderChart);

  /* ================= Mulai ================= */
  state.theme = readTheme();
  document.documentElement.classList.toggle("dark", state.theme === "dark");
  renderAll();
})();
