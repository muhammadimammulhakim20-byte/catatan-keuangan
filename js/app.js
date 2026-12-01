(function () {
  "use strict";

  /* ================= Data & helper ================= */
  var TITLE = "Catatan Keuangan";
  var DEFAULT_INCOME = ["Gaji", "Bonus", "Investasi", "Lainnya"];
  var DEFAULT_EXPENSE = ["Makanan", "Transport", "Belanja", "Tagihan", "Hiburan", "Kesehatan", "Lainnya"];
  var TX_KEY = "finance_transactions";
  var CAT_KEY = "finance_categories";
  var THEME_KEY = "finance-theme";
  var BUDGET_KEY = "finance_budget";
  var WALLET_KEY = "finance_wallets";
  var REC_KEY = "finance_recurring";
  var GOAL_KEY = "finance_goals";
  var CAT_COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#9333ea", "#0891b2", "#6b7280"];
  var PHRASES = ["M. Imam Mulhakim", "Uang tidak hilang tanpa jejak, hanya lupa dicatat"];
  /* Logo: kosongkan "logo" untuk badge warna, atau isi mis. logo: "img/bca.png" untuk logo resmi. */
  var WALLETS = [
    { id: "bri", name: "BRI", mark: "BRI", bg: "#00529C", fg: "#ffffff", logo: "" },
    { id: "bca", name: "BCA", mark: "BCA", bg: "#0066B3", fg: "#ffffff", logo: "" },
    { id: "mandiri", name: "Mandiri", mark: "M", bg: "#0D3B70", fg: "#FDB913", logo: "img/mandiri.png", wide: true },
    { id: "seabank", name: "SeaBank", mark: "Sea", bg: "#ffffff", fg: "#ffffff", logo: "img/seabank.png" },
    { id: "shopeepay", name: "ShopeePay", mark: "SPay", bg: "#EE4D2D", fg: "#ffffff", logo: "" },
    { id: "dana", name: "DANA", mark: "DANA", bg: "#118EEA", fg: "#ffffff", logo: "" },
    { id: "gopay", name: "GoPay", mark: "GoPay", bg: "#00AED6", fg: "#ffffff", logo: "" },
    { id: "ovo", name: "OVO", mark: "OVO", bg: "#4C3494", fg: "#ffffff", logo: "" }
  ];
  function loadOpening() {
    try {
      var o = JSON.parse(localStorage.getItem(WALLET_KEY) || "{}");
      return o && typeof o === "object" && !Array.isArray(o) ? o : {};
    } catch (e) { return {}; }
  }
  function saveOpening(o) {
    try { localStorage.setItem(WALLET_KEY, JSON.stringify(o)); } catch (e) {}
  }
  function walletName(id) {
    var w = WALLETS.filter(function (x) { return x.id === id; })[0];
    return w ? w.name : "";
  }
  function loadBudget() {
    try { return Math.round(Number(localStorage.getItem(BUDGET_KEY))) || 0; } catch (e) { return 0; }
  }
  function saveBudget(v) {
    try { if (v) localStorage.setItem(BUDGET_KEY, String(v)); else localStorage.removeItem(BUDGET_KEY); } catch (e) {}
  }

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
    if (period.indexOf("m:") === 0) return date.slice(0, 7) === period.slice(2);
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

  function chartSeries(list, span, anchor) {
    anchor = anchor || new Date();
    var expenses = list.filter(function (t) { return t.type === "pengeluaran"; });
    var sum = function (arr) { return arr.reduce(function (s, t) { return s + t.amount; }, 0); };
    var i, d;
    if (span === "daily") {
      var days = [];
      for (i = 13; i >= 0; i--) { d = new Date(anchor); d.setDate(d.getDate() - i); days.push(iso(d)); }
      return {
        labels: days.map(function (day) { return toDate(day).toLocaleDateString("id-ID", { day: "2-digit", month: "short" }); }),
        data: days.map(function (day) { return sum(expenses.filter(function (t) { return t.date === day; })); })
      };
    }
    if (span === "weekly") {
      var starts = [];
      for (i = 7; i >= 0; i--) {
        d = new Date(anchor); d.setHours(0, 0, 0, 0);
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
      d = new Date(anchor); d.setDate(1); d.setMonth(d.getMonth() - i);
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
    var headers = ["Tanggal", "Tipe", "Kategori", "Catatan", "Metode", "Dompet", "Jumlah"];
    var rows = list.map(function (t) {
      return [t.date, t.type === "pemasukan" ? "Pemasukan" : "Pengeluaran", '"' + t.category.replace(/"/g, '""') + '"',
        '"' + (t.note || "").replace(/"/g, '""') + '"', t.method === "cash" ? "Cash" : "Cashless", walletName(t.wallet), String(t.amount)];
    });
    var csv = [headers.join(",")].concat(rows.map(function (r) { return r.join(","); })).join("\n");
    download("﻿" + csv, "catatan-keuangan-" + todayISO() + ".csv", "text/csv;charset=utf-8");
  }
  function exportExcel(list) {
    var rows = list.map(function (t) {
      return "<tr><td>" + t.date + "</td><td>" + (t.type === "pemasukan" ? "Pemasukan" : "Pengeluaran") + "</td><td>" +
        escapeHtml(t.category) + "</td><td>" + escapeHtml(t.note || "") + "</td><td>" +
        (t.method === "cash" ? "Cash" : "Cashless") + "</td><td>" + escapeHtml(walletName(t.wallet)) + "</td><td>" + t.amount + "</td></tr>";
    }).join("");
    var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">' +
      '<head><meta charset="utf-8"></head><body><table>' +
      "<tr><th>Tanggal</th><th>Tipe</th><th>Kategori</th><th>Catatan</th><th>Metode</th><th>Dompet</th><th>Jumlah</th></tr>" +
      rows + "</table></body></html>";
    download(html, "catatan-keuangan-" + todayISO() + ".xls", "application/vnd.ms-excel");
  }

  /* ================= State ================= */
  var state = {
    txs: loadList(TX_KEY),
    cats: loadList(CAT_KEY),
    theme: "light",
    view: "dash",
    budget: loadBudget(),
    opening: loadOpening(),
    recs: loadList(REC_KEY),
    goals: loadList(GOAL_KEY),
    period: "all",
    span: "daily",
    query: "",
    typeFilter: "all",
    editId: null,
    form: { type: "pengeluaran", amount: "", category: "", date: todayISO(), method: "cash", wallet: "", note: "" }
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
    fDate: $("f-date"), fNote: $("f-note"), toast: $("toast"),
    nav: $("nav"), sidebar: $("sidebar"), scrim: $("scrim"), menuBtn: $("menu-btn"),
    views: { dash: $("view-dash"), "in": $("view-in"), out: $("view-out"), rec: $("view-rec"), goal: $("view-goal") },
    listIn: $("list-in"), listOut: $("list-out"),
    walletGrids: document.querySelectorAll(".wallet-grid"), walletEdits: document.querySelectorAll(".js-wallet-edit"),
    catatBtns: document.querySelectorAll(".catat[data-type]"),
    heroTyped: $("hero-typed"), heroSizer: $("hero-sizer"),
    catatIn: $("catat-in"), catatOut: $("catat-out"),
    budgetEdit: $("budget-edit"), budgetBody: $("budget-body"),
    bOverlay: $("budget-overlay"), bForm: $("budget-form"), bAmount: $("b-amount"), bClose: $("budget-close"), bClear: $("budget-clear"),
    walletField: $("wallet-field"), walletPick: $("wallet-pick"),
    wOverlay: $("wallet-overlay"), wForm: $("wallet-form"), wInputs: $("wallet-inputs"), wClose: $("wallet-close"),
    importFile: $("import-file"), backupBtn: $("backup-btn"), restoreBtn: $("restore-btn"),
    catBody: $("cat-body"), monthPick: $("month-pick"), recBody: $("rec-body"), recAdd: $("rec-add"),
    rOverlay: $("rec-overlay"), rForm: $("rec-form"), rType: $("r-type"), rAmount: $("r-amount"), rCategory: $("r-category"),
    rDay: $("r-day"), rMethod: $("r-method"), rWalletField: $("r-wallet-field"), rWallet: $("r-wallet"), rNote: $("r-note"), rClose: $("rec-close"),
    goalBody: $("goal-body"), goalAdd: $("goal-add"), gOverlay: $("goal-overlay"), gForm: $("goal-form"),
    gName: $("g-name"), gTarget: $("g-target"), gSaved: $("g-saved"), gClose: $("goal-close")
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
  function toast(msg, ms) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, ms || 2200);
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
    renderCats();
  }

  function renderTabs() {
    Array.prototype.forEach.call(el.periodChips.children, function (b) {
      b.classList.toggle("active", b.dataset.period === state.period);
    });
    Array.prototype.forEach.call(el.spanSeg.children, function (b) {
      b.classList.toggle("active", b.dataset.span === state.span);
    });
  }

  function sortTx(rows) {
    return rows.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id; });
  }
  function renderList() {
    var q = state.query.trim().toLowerCase();
    var rows = sortTx(state.txs
      .filter(function (t) { return state.typeFilter === "all" ? true : t.type === state.typeFilter; })
      .filter(function (t) { return !q || t.category.toLowerCase().indexOf(q) > -1 || (t.note || "").toLowerCase().indexOf(q) > -1; }));
    fillList(el.list, rows, "Belum ada transaksi. Tekan Tambah data.");
    renderTypeLists();
  }
  function renderTypeLists() {
    fillList(el.listIn, sortTx(state.txs.filter(function (t) { return t.type === "pemasukan"; })), "Belum ada pemasukan. Tekan Catat pemasukan.");
    fillList(el.listOut, sortTx(state.txs.filter(function (t) { return t.type === "pengeluaran"; })), "Belum ada pengeluaran. Tekan Catat pengeluaran.");
  }
  function fillList(target, rows, emptyMsg) {
    if (!rows.length) {
      target.innerHTML = '<p class="empty">' + emptyMsg + '</p>';
      return;
    }
    target.innerHTML = '<ul class="tx-list">' + rows.map(function (tx) {
      return '<li>' +
        '<div class="tx-main">' +
          '<div class="tx-meta">' +
            '<span class="tx-badge">' + (tx.type === "pemasukan" ? "Masuk" : "Keluar") + '</span>' +
            '<span class="muted">' + escapeHtml(formatDate(tx.date)) + '</span>' +
            '<span class="muted">' + (tx.method === "cash" ? "Cash" : "Cashless" + (walletName(tx.wallet) ? " · " + escapeHtml(walletName(tx.wallet)) : "")) + '</span>' +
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
    var s = chartSeries(filtered(), state.span, chartAnchor());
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
    renderTheme(); renderTabs(); renderSummary(); renderChart(); renderList(); renderHome();
  }

  /* ================= Beranda ================= */
  function monthTotal(type, wallet) {
    var now = new Date();
    return state.txs.reduce(function (s, t) {
      var d = toDate(t.date);
      var ok = t.type === type && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() && (!wallet || t.wallet === wallet);
      return ok ? s + t.amount : s;
    }, 0);
  }
  function walletBalance(id) {
    return state.txs.reduce(function (s, t) {
      return t.wallet === id ? s + (t.type === "pemasukan" ? t.amount : -t.amount) : s;
    }, Number(state.opening[id]) || 0);
  }
  function openWallets() {
    el.wInputs.innerHTML = WALLETS.map(function (w) {
      return '<label class="field">' + escapeHtml(w.name) + '<input class="input" type="number" inputmode="numeric" min="0" data-wallet="' + w.id + '" value="' + (state.opening[w.id] || "") + '" /></label>';
    }).join("");
    el.wOverlay.hidden = false;
  }
  function closeWallets() { el.wOverlay.hidden = true; }
  function walletBadge(w, small) {
    var n = w.mark.length;
    var k = n === 1 ? 0.5 : n <= 3 ? 0.3 : n === 4 ? 0.26 : 0.23;
    var inner = w.logo ? '<img src="' + escapeHtml(w.logo) + '" alt="" />' : escapeHtml(w.mark);
    return '<span class="wl' + (small ? " sm" : "") + (w.logo ? " has-logo" : "") + (w.wide ? " wide" : "") + '" aria-hidden="true" style="--bg:' + w.bg + ";--fg:" + w.fg + ";--k:" + k + '">' + inner + "</span>";
  }
  function renderBudget() {
    var spent = monthTotal("pengeluaran"), limit = state.budget;
    el.budgetEdit.textContent = limit ? "Ubah batas" : "Atur batas";
    if (!limit) {
      el.budgetBody.innerHTML = '<p class="note">Belum ada batas. Terpakai bulan ini ' + formatRp(spent) + ".</p>";
      return;
    }
    var pct = (spent / limit) * 100, left = limit - spent;
    var cls = pct >= 100 ? "over" : pct >= 80 ? "warn" : "";
    var status = left < 0 ? "Melebihi batas " + formatRp(-left) : pct >= 100 ? "Batas tercapai" :
      (pct >= 80 ? "Hampir habis" : "Aman") + " · sisa " + formatRp(left);
    var nowD = new Date(), daysLeft = new Date(nowD.getFullYear(), nowD.getMonth() + 1, 0).getDate() - nowD.getDate() + 1;
    var daily = left > 0 ? '<p class="note">Jatah aman ' + formatRp(left / daysLeft) + " per hari untuk " + daysLeft + " hari tersisa.</p>" :
      '<p class="note">Batas bulan ini sudah terlewati.</p>';
    el.budgetBody.innerHTML =
      '<p class="budget-main">' + formatRp(spent) + " <small>dari " + formatRp(limit) + "</small></p>" +
      '<div class="track lg" role="progressbar" aria-label="Pemakaian batas pengeluaran" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
      Math.min(100, Math.round(pct)) + '"><div class="fill ' + cls + '" style="width:' + Math.min(100, pct) + '%"></div></div>' +
      '<p class="budget-status' + (cls ? " is-" + cls : "") + '"><strong>' + status + "</strong><span>" + Math.round(pct) + "% terpakai</span></p>" + daily;
  }
  function renderHome() {
    el.catatIn.textContent = "Bulan ini " + formatRp(monthTotal("pemasukan"));
    el.catatOut.textContent = "Bulan ini " + formatRp(monthTotal("pengeluaran"));
    var walletHtml = WALLETS.map(function (w) {
      return '<button type="button" class="wallet" data-wallet="' + w.id + '">' + walletBadge(w) +
        '<span class="wallet-text"><span class="wallet-name">' + escapeHtml(w.name) + '</span><span class="wallet-sub">' +
        formatRp(walletBalance(w.id)) + "</span></span></button>";
    }).join("");
    Array.prototype.forEach.call(el.walletGrids, function (g) { g.innerHTML = walletHtml; });
    renderBudget(); renderRecs(); renderGoals();
  }
  function budgetAlert(item) {
    var now = new Date(), d = toDate(item.date);
    if (!state.budget || item.type !== "pengeluaran" || d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear()) return "";
    var spent = monthTotal("pengeluaran");
    if (spent > state.budget) return "Pengeluaran bulan ini melewati batas!";
    if (spent >= state.budget * 0.8) return "Pengeluaran sudah " + Math.round((spent / state.budget) * 100) + "% dari batas.";
    return "";
  }
  function setView(v) {
    state.view = v;
    Object.keys(el.views).forEach(function (k) { el.views[k].hidden = k !== v; });
    Array.prototype.forEach.call(el.nav.children, function (b) {
      if (b.dataset.view === v) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    closeSidebar();
    window.scrollTo(0, 0);
    if (v === "dash") renderChart();
  }
  function openSidebar() {
    el.sidebar.classList.add("open");
    el.scrim.hidden = false;
    el.menuBtn.setAttribute("aria-expanded", "true");
  }
  function closeSidebar() {
    el.sidebar.classList.remove("open");
    el.scrim.hidden = true;
    if (!window.matchMedia("(min-width: 1024px)").matches) el.menuBtn.setAttribute("aria-expanded", "false");
  }
  function openBudget() {
    el.bAmount.value = state.budget || "";
    el.bClear.hidden = !state.budget;
    el.bOverlay.hidden = false;
    el.bAmount.focus();
  }
  function closeBudget() { el.bOverlay.hidden = true; }

  /* ================= Berulang, target, rekap ================= */
  function ymOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1); }
  function runRecurring() {
    var today = todayISO(), cur = ymOf(new Date()), added = 0;
    state.recs.forEach(function (r) {
      var y = Number(r.from.slice(0, 4)), m = Number(r.from.slice(5, 7)) - 1;
      for (;;) {
        var ym = y + "-" + pad(m + 1);
        if (ym > cur) break;
        if (!r.last || ym > r.last) {
          var dim = new Date(y, m + 1, 0).getDate();
          var date = ym + "-" + pad(Math.min(r.day, dim));
          if (date > today) break;
          state.txs.unshift({ id: Date.now() + added, type: r.type, amount: r.amount, category: r.category, date: date,
            method: r.method, wallet: r.wallet || "", note: r.note || "", rid: r.id });
          r.last = ym;
          added++;
        }
        m++;
        if (m > 11) { m = 0; y++; }
      }
    });
    if (added) { saveList(TX_KEY, state.txs); saveList(REC_KEY, state.recs); }
    return added;
  }
  function renderRecs() {
    if (!state.recs.length) {
      el.recBody.innerHTML = '<p class="empty">Belum ada. Tambahkan tagihan atau gaji rutin agar tercatat otomatis tiap bulan.</p>';
      return;
    }
    el.recBody.innerHTML = '<ul class="tx-list">' + state.recs.map(function (r) {
      var via = r.method === "cash" ? "Cash" : "Cashless" + (walletName(r.wallet) ? " · " + escapeHtml(walletName(r.wallet)) : "");
      return '<li><div class="tx-main"><div class="tx-meta"><span class="tx-badge">' + (r.type === "pemasukan" ? "Masuk" : "Keluar") +
        '</span><span class="muted">Tiap tanggal ' + r.day + '</span><span class="muted">' + via + '</span></div><p class="tx-cat">' +
        escapeHtml(r.category) + "</p>" + (r.note ? '<p class="tx-note">' + escapeHtml(r.note) + "</p>" : "") +
        '</div><div class="tx-side"><p class="tx-amount">' + (r.type === "pemasukan" ? "+" : "−") + " " + formatRp(r.amount) +
        '</p><button type="button" class="round-btn" aria-label="Hapus aturan berulang" data-rdel="' + r.id + '">' + ICON_TRASH + "</button></div></li>";
    }).join("") + "</ul>";
  }
  function renderGoals() {
    if (!state.goals.length) {
      el.goalBody.innerHTML = '<p class="empty">Belum ada target. Buat target seperti dana darurat atau beli HP.</p>';
      return;
    }
    el.goalBody.innerHTML = '<ul class="goal-list">' + state.goals.map(function (g) {
      var pct = Math.min(100, (g.saved / g.target) * 100), done = g.saved >= g.target, nm = escapeHtml(g.name);
      return '<li><div class="goal-top"><p class="tx-cat">' + nm + '</p><button type="button" class="round-btn" aria-label="Hapus target ' + nm +
        '" data-gdel="' + g.id + '">' + ICON_TRASH + "</button></div>" +
        '<p class="goal-amt">' + formatRp(g.saved) + " <small>dari " + formatRp(g.target) + "</small></p>" +
        '<div class="track lg" role="progressbar" aria-label="Progres ' + nm + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
        Math.round(pct) + '"><div class="fill" style="width:' + pct + '%"></div></div>' +
        '<p class="budget-status"><strong>' + (done ? "Target tercapai" : "Kurang " + formatRp(g.target - g.saved)) + "</strong><span>" + Math.round(pct) + "%</span></p>" +
        '<div class="cat-add"><input class="input" type="number" inputmode="numeric" min="1" placeholder="Setor (Rp)" aria-label="Jumlah setoran untuk ' + nm +
        '" /><button type="button" class="opt small" data-gadd="' + g.id + '">Setor</button></div></li>';
    }).join("") + "</ul>";
  }
  function renderCats() {
    var map = {}, total = 0;
    filtered().forEach(function (t) {
      if (t.type !== "pengeluaran") return;
      map[t.category] = (map[t.category] || 0) + t.amount;
      total += t.amount;
    });
    if (!total) { el.catBody.innerHTML = '<p class="empty">Belum ada pengeluaran pada periode ini.</p>'; return; }
    var rows = Object.keys(map).map(function (k) { return { name: k, v: map[k] }; }).sort(function (a, b) { return b.v - a.v; });
    if (rows.length > 6) {
      var rest = rows.slice(6).reduce(function (s, r) { return s + r.v; }, 0);
      rows = rows.slice(0, 6).concat([{ name: "Kategori lain", v: rest }]);
    }
    var off = 0;
    var segs = rows.map(function (r, i) {
      var p = (r.v / total) * 100;
      var s = '<circle cx="21" cy="21" r="15.9155" fill="none" stroke="' + CAT_COLORS[i] + '" stroke-width="6" stroke-dasharray="' + p + " " + (100 - p) + '" stroke-dashoffset="' + (25 - off) + '"/>';
      off += p;
      return s;
    }).join("");
    el.catBody.innerHTML = '<p class="note">Total ' + formatRp(total) + '</p><div class="cat-wrap">' +
      '<svg class="donut" viewBox="0 0 42 42" role="img" aria-label="Diagram pengeluaran per kategori">' + segs + "</svg>" +
      '<ul class="cat-legend">' + rows.map(function (r, i) {
        return '<li><span class="cat-dot" style="background:' + CAT_COLORS[i] + '"></span><span class="cat-name">' + escapeHtml(r.name) +
          '</span><span class="cat-val">' + formatRp(r.v) + " · " + Math.round((r.v / total) * 100) + "%</span></li>";
      }).join("") + "</ul></div>";
  }
  function chartAnchor() {
    if (state.period.indexOf("m:") !== 0) return new Date();
    var y = Number(state.period.slice(2, 6)), m = Number(state.period.slice(7, 9));
    var now = new Date();
    return y === now.getFullYear() && m === now.getMonth() + 1 ? now : new Date(y, m, 0);
  }
  function fillRecCats() {
    el.rCategory.innerHTML = '<option value="">Pilih kategori</option>' + categoriesFor(el.rType.value, state.cats).map(function (c) {
      return '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + "</option>";
    }).join("");
  }
  function openRec() {
    el.rType.value = "pengeluaran";
    fillRecCats();
    el.rAmount.value = "";
    el.rDay.value = String(new Date().getDate());
    el.rMethod.value = "cash";
    el.rWallet.value = "";
    el.rNote.value = "";
    el.rWalletField.hidden = true;
    el.rOverlay.hidden = false;
    el.rAmount.focus();
  }
  function closeRec() { el.rOverlay.hidden = true; }
  function openGoal() {
    el.gName.value = ""; el.gTarget.value = ""; el.gSaved.value = "";
    el.gOverlay.hidden = false;
    el.gName.focus();
  }
  function closeGoal() { el.gOverlay.hidden = true; }

  function startTyper() {
    var longest = PHRASES.reduce(function (a, b) { return b.length > a.length ? b : a; }, "");
    el.heroSizer.textContent = longest;
    var i = 0, n = 0, deleting = false;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.heroTyped.textContent = PHRASES[0];
      setInterval(function () { i = (i + 1) % PHRASES.length; el.heroTyped.textContent = PHRASES[i]; }, 3500);
      return;
    }
    function tick() {
      var full = PHRASES[i];
      if (!deleting) {
        n++;
        el.heroTyped.textContent = full.slice(0, n);
        if (n === full.length) { deleting = true; setTimeout(tick, 2000); return; }
        setTimeout(tick, 55);
      } else {
        n--;
        el.heroTyped.textContent = full.slice(0, n);
        if (n === 0) { deleting = false; i = (i + 1) % PHRASES.length; setTimeout(tick, 400); return; }
        setTimeout(tick, 28);
      }
    }
    tick();
  }

  /* ================= Form ================= */
  function syncFormButtons() {
    Array.prototype.forEach.call(el.typeBtns.children, function (b) {
      b.classList.toggle("active", b.dataset.type === state.form.type);
    });
    Array.prototype.forEach.call(el.methodBtns.children, function (b) {
      b.classList.toggle("active", b.dataset.method === state.form.method);
    });
    el.walletField.hidden = state.form.method !== "cashless";
    Array.prototype.forEach.call(el.walletPick.children, function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.wallet === state.form.wallet));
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
  function openNew(preset) {
    state.editId = null;
    state.form = Object.assign({ type: "pengeluaran", amount: "", category: "", date: todayISO(), method: "cash", wallet: "", note: "" }, preset || {});
    el.sheetTitle.textContent = "Tambah transaksi";
    fillForm();
    el.overlay.hidden = false;
  }
  function openEdit(tx) {
    state.editId = tx.id;
    state.form = { type: tx.type, amount: String(tx.amount), category: tx.category, date: tx.date, method: tx.method, wallet: tx.wallet || "", note: tx.note || "" };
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
      type: f.type, amount: amount, category: f.category, date: f.date, method: f.method, wallet: f.method === "cashless" ? f.wallet : "", note: f.note.trim()
    };
    var editing = state.editId != null;
    var next = editing
      ? state.txs.map(function (t) { return t.id === state.editId ? item : t; })
      : [item].concat(state.txs);
    persist(next);
    closeForm();
    renderAll();
    var warn = budgetAlert(item);
    toast((editing ? "Transaksi diubah" : "Transaksi ditambahkan") + (warn ? ". " + warn : ""), warn ? 4500 : 2200);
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

  el.addBtn.addEventListener("click", function () { openNew(); });

  el.periodChips.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-period]");
    if (!b) return;
    state.period = b.dataset.period;
    el.monthPick.value = "";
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

  function onListClick(e) {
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
  }
  [el.list, el.listIn, el.listOut].forEach(function (n) { n.addEventListener("click", onListClick); });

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
    if (b.dataset.method === "cash") state.form.wallet = "";
    syncFormButtons();
  });
  el.addCat.addEventListener("click", addCategory);

  el.walletPick.innerHTML = WALLETS.map(function (w) {
    return '<button type="button" class="wpick" data-wallet="' + w.id + '" aria-pressed="false">' + walletBadge(w, true) + "<span>" + escapeHtml(w.name) + "</span></button>";
  }).join("");
  el.walletPick.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-wallet]");
    if (!b) return;
    state.form.wallet = state.form.wallet === b.dataset.wallet ? "" : b.dataset.wallet;
    syncFormButtons();
  });

  el.nav.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-view]");
    if (b) setView(b.dataset.view);
  });
  var desktopMq = window.matchMedia("(min-width: 1024px)");
  function setDesktopSidebar(hidden) {
    document.documentElement.classList.toggle("side-hidden", hidden);
    try { localStorage.setItem("finance-sidebar", hidden ? "hidden" : "shown"); } catch (e) {}
    el.menuBtn.setAttribute("aria-expanded", String(!hidden));
  }
  function toggleSidebar() {
    if (desktopMq.matches) setDesktopSidebar(!document.documentElement.classList.contains("side-hidden"));
    else if (el.sidebar.classList.contains("open")) closeSidebar(); else openSidebar();
  }
  el.menuBtn.addEventListener("click", toggleSidebar);
  $("side-close").addEventListener("click", function () {
    if (desktopMq.matches) setDesktopSidebar(true); else closeSidebar();
  });
  el.menuBtn.setAttribute("aria-expanded", String(desktopMq.matches ? !document.documentElement.classList.contains("side-hidden") : false));
  el.scrim.addEventListener("click", closeSidebar);
  Array.prototype.forEach.call(el.catatBtns, function (b) {
    b.addEventListener("click", function () { openNew({ type: b.dataset.type }); });
  });
  Array.prototype.forEach.call(el.walletGrids, function (g) {
    g.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-wallet]");
      if (b) openNew({ type: g.dataset.type, method: "cashless", wallet: b.dataset.wallet });
    });
  });

  el.budgetEdit.addEventListener("click", openBudget);
  el.bClose.addEventListener("click", closeBudget);
  el.bOverlay.addEventListener("click", function (e) { if (e.target === el.bOverlay) closeBudget(); });
  el.bForm.addEventListener("submit", function (e) {
    e.preventDefault();
    state.budget = Math.round(Number(el.bAmount.value));
    saveBudget(state.budget);
    closeBudget();
    renderHome();
    toast("Batas pengeluaran disimpan");
  });
  el.bClear.addEventListener("click", function () {
    state.budget = 0;
    saveBudget(0);
    closeBudget();
    renderHome();
    toast("Batas dihapus");
  });

  Array.prototype.forEach.call(el.walletEdits, function (b) { b.addEventListener("click", openWallets); });
  el.wClose.addEventListener("click", closeWallets);
  el.wOverlay.addEventListener("click", function (e) { if (e.target === el.wOverlay) closeWallets(); });
  el.wForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var o = {};
    Array.prototype.forEach.call(el.wInputs.querySelectorAll("input"), function (inp) {
      var v = Math.round(Number(inp.value));
      if (inp.value !== "" && v > 0) o[inp.dataset.wallet] = v;
    });
    state.opening = o;
    saveOpening(o);
    closeWallets();
    renderHome();
    toast("Saldo awal disimpan");
  });

  el.backupBtn.addEventListener("click", function () {
    el.exportMenu.hidden = true;
    download(JSON.stringify({ app: "catatan-keuangan", version: 1, exportedAt: new Date().toISOString(),
      txs: state.txs, cats: state.cats, budget: state.budget, opening: state.opening, recs: state.recs, goals: state.goals }, null, 2),
      "cadangan-catatan-keuangan-" + todayISO() + ".json", "application/json");
    toast("Cadangan diunduh");
  });
  el.restoreBtn.addEventListener("click", function () {
    el.exportMenu.hidden = true;
    el.importFile.value = "";
    el.importFile.click();
  });
  el.importFile.addEventListener("change", function () {
    var file = el.importFile.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try { data = JSON.parse(String(reader.result)); } catch (e) { toast("File tidak valid"); return; }
      if (!data || data.app !== "catatan-keuangan" || !Array.isArray(data.txs)) { toast("Bukan file cadangan Catatan Keuangan"); return; }
      var ids = WALLETS.map(function (w) { return w.id; });
      var txs = data.txs.filter(function (t) {
        return t && (t.type === "pemasukan" || t.type === "pengeluaran") && typeof t.amount === "number" && t.amount > 0 &&
          typeof t.category === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && (t.method === "cash" || t.method === "cashless");
      }).map(function (t, i) {
        return { id: t.id != null ? t.id : Date.now() + i, type: t.type, amount: t.amount, category: t.category, date: t.date,
          method: t.method, wallet: ids.indexOf(t.wallet) > -1 ? t.wallet : "", note: typeof t.note === "string" ? t.note : "" };
      });
      if (!window.confirm("Pulihkan " + txs.length + " transaksi? Data saat ini akan diganti.")) return;
      var cats = Array.isArray(data.cats) ? data.cats.filter(function (c) {
        return c && typeof c.name === "string" && (c.kind === "pemasukan" || c.kind === "pengeluaran");
      }) : [];
      var recs = Array.isArray(data.recs) ? data.recs.filter(function (r) {
        return r && (r.type === "pemasukan" || r.type === "pengeluaran") && typeof r.amount === "number" && r.amount > 0 && typeof r.category === "string" &&
          r.day >= 1 && r.day <= 31 && /^\d{4}-\d{2}$/.test(r.from) && (r.method === "cash" || r.method === "cashless");
      }).map(function (r, i) {
        return { id: r.id != null ? r.id : Date.now() + i, type: r.type, amount: r.amount, category: r.category, day: Math.round(r.day), method: r.method,
          wallet: ids.indexOf(r.wallet) > -1 ? r.wallet : "", note: typeof r.note === "string" ? r.note : "", from: r.from, last: /^\d{4}-\d{2}$/.test(r.last) ? r.last : "" };
      }) : [];
      var goals = Array.isArray(data.goals) ? data.goals.filter(function (g) {
        return g && typeof g.name === "string" && typeof g.target === "number" && g.target > 0 && typeof g.saved === "number" && g.saved >= 0;
      }).map(function (g, i) { return { id: g.id != null ? g.id : Date.now() + i, name: g.name, target: g.target, saved: g.saved }; }) : [];
      var opening = {};
      ids.forEach(function (id) { var v = data.opening && Math.round(Number(data.opening[id])); if (v > 0) opening[id] = v; });
      state.txs = txs; state.cats = cats; state.opening = opening; state.recs = recs; state.goals = goals;
      state.budget = Math.max(0, Math.round(Number(data.budget)) || 0);
      saveList(TX_KEY, txs); saveList(CAT_KEY, cats); saveBudget(state.budget); saveOpening(opening); saveList(REC_KEY, recs); saveList(GOAL_KEY, goals);
      renderAll();
      toast("Data dipulihkan");
    };
    reader.readAsText(file);
  });

  document.addEventListener("click", function (e) {
    if (!el.exportMenu.hidden && !e.target.closest(".relative")) el.exportMenu.hidden = true;
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    el.exportMenu.hidden = true;
    closeSidebar();
    if (!el.overlay.hidden) closeForm();
    if (!el.bOverlay.hidden) closeBudget();
    if (!el.wOverlay.hidden) closeWallets();
    if (!el.rOverlay.hidden) closeRec();
    if (!el.gOverlay.hidden) closeGoal();
  });

  el.monthPick.addEventListener("change", function () {
    state.period = el.monthPick.value ? "m:" + el.monthPick.value : "all";
    renderTabs(); renderSummary(); renderChart();
  });

  el.rWallet.innerHTML = '<option value="">Tanpa dompet</option>' + WALLETS.map(function (w) {
    return '<option value="' + w.id + '">' + escapeHtml(w.name) + "</option>";
  }).join("");
  el.recAdd.addEventListener("click", openRec);
  el.rClose.addEventListener("click", closeRec);
  el.rOverlay.addEventListener("click", function (e) { if (e.target === el.rOverlay) closeRec(); });
  el.rType.addEventListener("change", fillRecCats);
  el.rMethod.addEventListener("change", function () { el.rWalletField.hidden = el.rMethod.value !== "cashless"; });
  el.rForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var nowD = new Date(), day = Math.round(Number(el.rDay.value)), method = el.rMethod.value;
    state.recs.push({ id: Date.now(), type: el.rType.value, amount: Math.round(Number(el.rAmount.value)), category: el.rCategory.value,
      day: day, method: method, wallet: method === "cashless" ? el.rWallet.value : "", note: el.rNote.value.trim(),
      from: day >= nowD.getDate() ? ymOf(nowD) : ymOf(new Date(nowD.getFullYear(), nowD.getMonth() + 1, 1)), last: "" });
    var added = runRecurring();
    saveList(REC_KEY, state.recs);
    closeRec();
    renderAll();
    toast(added ? "Aturan disimpan, transaksi bulan ini dicatat" : "Aturan berulang disimpan");
  });
  el.recBody.addEventListener("click", function (e) {
    var b = e.target.closest("[data-rdel]");
    if (!b) return;
    state.recs = state.recs.filter(function (r) { return String(r.id) !== b.dataset.rdel; });
    saveList(REC_KEY, state.recs);
    renderRecs();
    toast("Aturan dihapus, transaksi lama tetap ada");
  });

  el.goalAdd.addEventListener("click", openGoal);
  el.gClose.addEventListener("click", closeGoal);
  el.gOverlay.addEventListener("click", function (e) { if (e.target === el.gOverlay) closeGoal(); });
  el.gForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = el.gName.value.trim();
    if (!name) return;
    state.goals.push({ id: Date.now(), name: name, target: Math.round(Number(el.gTarget.value)), saved: Math.max(0, Math.round(Number(el.gSaved.value)) || 0) });
    saveList(GOAL_KEY, state.goals);
    closeGoal();
    renderGoals();
    toast("Target ditambahkan");
  });
  el.goalBody.addEventListener("click", function (e) {
    var del = e.target.closest("[data-gdel]"), add = e.target.closest("[data-gadd]");
    var id = del ? del.dataset.gdel : add ? add.dataset.gadd : null;
    if (id === null) return;
    var g = state.goals.filter(function (x) { return String(x.id) === id; })[0];
    if (!g) return;
    if (del) {
      if (!window.confirm("Hapus target " + g.name + "?")) return;
      state.goals = state.goals.filter(function (x) { return x !== g; });
      saveList(GOAL_KEY, state.goals);
      renderGoals();
      toast("Target dihapus");
    } else {
      var amt = Math.round(Number(add.parentNode.querySelector("input").value));
      if (!(amt > 0)) { toast("Isi jumlah setoran"); return; }
      g.saved += amt;
      saveList(GOAL_KEY, state.goals);
      renderGoals();
      toast(g.saved >= g.target ? "Target tercapai!" : "Setoran dicatat");
    }
  });

  if (window.ResizeObserver) new ResizeObserver(function () { renderChart(); }).observe(el.chart);
  else window.addEventListener("resize", renderChart);

  /* ================= Mulai ================= */
  state.theme = readTheme();
  document.documentElement.classList.toggle("dark", state.theme === "dark");
  var autoAdded = runRecurring();
  renderAll();
  if (autoAdded) toast(autoAdded + " transaksi berulang dicatat otomatis", 3500);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && runRecurring()) renderAll(); });
  startTyper();
})();
