(() => {
  "use strict";

  const STORAGE_KEY = "dompet_ku_state_v1";
  const LEGACY_STORAGE_KEY = "dompet_pkl_state_v1";
  const SUPABASE_CFG_KEY = "dompet_ku_supabase_cfg_v1";

  const WALLETS = ["Tunai", "QRIS / E-Wallet", "Transfer Bank"];

  const WALLET_META = {
    Tunai: { cls: "wallet-cash", sub: "Dompet Fisik", icon: "💵", chip: false },
    "QRIS / E-Wallet": {
      cls: "wallet-ewallet",
      sub: "Dompet Digital",
      icon: "📲",
      chip: false,
    },
    "Transfer Bank": {
      cls: "wallet-bank",
      sub: "Rekening Utama",
      icon: "🏦",
      chip: true,
    },
  };

  const CATEGORIES = {
    income: [
      "Gaji / Honor",
      "Uang Saku",
      "Freelance / Proyek",
      "Bonus / Hadiah",
      "Pengembalian Hutang",
      "Lainnya",
    ],
    expense: [
      "Makan & Minum",
      "Transportasi",
      "Belanja Harian",
      "Tagihan & Kuota",
      "Kos / Rumah",
      "Hiburan & Nongkrong",
      "Kesehatan",
      "Kerja / PKL / Kuliah",
      "Tabungan",
      "Lainnya",
    ],
  };

  const DONUT_COLORS = [
    "#2563eb",
    "#e11d48",
    "#d97706",
    "#059669",
    "#7c3aed",
    "#0891b2",
  ];

  const DEFAULT_STATE = {
    transactions: [],
    debts: [],
    monthlyBudget: 1000000,
    goal: {
      name: "Dana Darurat / Kebutuhan",
      target: 500000,
      saved: 0,
    },
    theme: "light",
  };

  // DOM References
  const el = {
    monthFilter: document.getElementById("monthFilter"),
    allMonthsBtn: document.getElementById("allMonthsBtn"),
    themeToggle: document.getElementById("themeToggle"),
    themeIcon: document.getElementById("themeIcon"),

    balanceScopeBadge: document.getElementById("balanceScopeBadge"),
    totalBalance: document.getElementById("totalBalance"),
    totalIncome: document.getElementById("totalIncome"),
    totalExpense: document.getElementById("totalExpense"),
    incomeCount: document.getElementById("incomeCount"),
    expenseCount: document.getElementById("expenseCount"),
    budgetRemaining: document.getElementById("budgetRemaining"),
    budgetProgress: document.getElementById("budgetProgress"),
    budgetMeta: document.getElementById("budgetMeta"),
    dailySafeMeta: document.getElementById("dailySafeMeta"),
    editBudgetBtn: document.getElementById("editBudgetBtn"),

    walletsGrid: document.getElementById("walletsGrid"),
    quickTransferBtn: document.getElementById("quickTransferBtn"),

    formTitle: document.getElementById("formTitle"),
    cancelEditBtn: document.getElementById("cancelEditBtn"),
    transactionForm: document.getElementById("transactionForm"),
    editingId: document.getElementById("editingId"),
    txAmount: document.getElementById("txAmount"),
    standardFields: document.getElementById("standardFields"),
    transferFields: document.getElementById("transferFields"),
    txCategory: document.getElementById("txCategory"),
    txMethod: document.getElementById("txMethod"),
    txFromMethod: document.getElementById("txFromMethod"),
    txToMethod: document.getElementById("txToMethod"),
    txDate: document.getElementById("txDate"),
    txNote: document.getElementById("txNote"),
    submitBtn: document.getElementById("submitBtn"),

    goalName: document.getElementById("goalName"),
    goalSaved: document.getElementById("goalSaved"),
    goalTarget: document.getElementById("goalTarget"),
    goalPercent: document.getElementById("goalPercent"),
    goalProgress: document.getElementById("goalProgress"),
    editGoalBtn: document.getElementById("editGoalBtn"),
    customSaveBtn: document.getElementById("customSaveBtn"),

    debtSummary: document.getElementById("debtSummary"),
    debtList: document.getElementById("debtList"),
    addDebtBtn: document.getElementById("addDebtBtn"),

    exportCsvBtn: document.getElementById("exportCsvBtn"),
    exportJsonBtn: document.getElementById("exportJsonBtn"),
    importJsonInput: document.getElementById("importJsonInput"),
    seedDemoBtn: document.getElementById("seedDemoBtn"),
    clearAllBtn: document.getElementById("clearAllBtn"),

    cashflowChart: document.getElementById("cashflowChart"),
    categoryChart: document.getElementById("categoryChart"),
    donutScopeLabel: document.getElementById("donutScopeLabel"),

    historySummary: document.getElementById("historySummary"),
    searchInput: document.getElementById("searchInput"),
    typeFilter: document.getElementById("typeFilter"),
    categoryFilter: document.getElementById("categoryFilter"),
    transactionList: document.getElementById("transactionList"),

    cloudDot: document.getElementById("cloudDot"),
    cloudStatusText: document.getElementById("cloudStatusText"),
    cloudTelegramBtn: document.getElementById("cloudTelegramBtn"),
    cloudSyncBtn: document.getElementById("cloudSyncBtn"),
    cloudMigrateBtn: document.getElementById("cloudMigrateBtn"),
    cloudAuthBtn: document.getElementById("cloudAuthBtn"),
    cloudConfigBtn: document.getElementById("cloudConfigBtn"),

    appModal: document.getElementById("appModal"),
    modalTitle: document.getElementById("modalTitle"),
    modalBody: document.getElementById("modalBody"),
    modalFeedback: document.getElementById("modalFeedback"),
    modalForm: document.getElementById("modalForm"),
    modalCloseBtn: document.getElementById("modalCloseBtn"),
    modalCancelBtn: document.getElementById("modalCancelBtn"),
    modalSaveBtn: document.getElementById("modalSaveBtn"),

    toast: document.getElementById("toast"),
  };

  let state = loadState();
  let activeModalHandler = null;
  let toastTimer = null;
  let sbClient = null;
  let sbUser = null;
  let sbChannel = null;
  let realtimeConnected = false;
  let hasPendingLocalMigration = false;

  // Date & Format Helpers
  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getCurrentMonthISO() {
    return getTodayISO().slice(0, 7);
  }

  function getPrevMonthISO(monthIso) {
    const [y, m] = monthIso.split("-").map(Number);
    const d = new Date(y, m - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }

  function formatRupiah(amount) {
    const sign = amount < 0 ? "-" : "";
    const abs = Math.abs(Math.round(amount));
    return `${sign}Rp ${abs.toLocaleString("id-ID")}`;
  }

  function animateCurrency(node, targetValue) {
    if (!node) return;
    const target = Math.round(Number(targetValue) || 0);
    const start =
      typeof node._animValue === "number" ? node._animValue : 0;

    if (
      typeof requestAnimationFrame !== "function" ||
      typeof performance === "undefined" ||
      start === target
    ) {
      node._animValue = target;
      node.textContent = formatRupiah(target);
      return;
    }

    if (node._animFrame) cancelAnimationFrame(node._animFrame);
    const duration = 420;
    const t0 = performance.now();

    const step = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const curr = Math.round(start + (target - start) * eased);
      node._animValue = curr;
      node.textContent = formatRupiah(curr);
      if (p < 1) {
        node._animFrame = requestAnimationFrame(step);
      } else {
        node._animValue = target;
        node._animFrame = null;
        node.textContent = formatRupiah(target);
      }
    };
    node._animFrame = requestAnimationFrame(step);
  }

  function formatCompactRp(amount) {
    const abs = Math.abs(amount);
    if (abs >= 1_000_000) {
      return `${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}jt`;
    }
    if (abs >= 1_000) {
      return `${Math.round(abs / 1_000)}rb`;
    }
    return `${abs}`;
  }

  function formatDisplayDate(isoDate) {
    if (!isoDate) return "";
    const [y, m, d] = isoDate.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function formatMonthLabel(monthIso) {
    if (!monthIso) return "Semua Waktu";
    const [y, m] = monthIso.split("-").map(Number);
    const date = new Date(y, m - 1, 1);
    return date.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function generateId() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function isUuid(id) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      String(id || "")
    );
  }

  // Persistence & Legacy Migration
  function normalizeState(parsed) {
    return {
      transactions: Array.isArray(parsed?.transactions) ? parsed.transactions : [],
      debts: Array.isArray(parsed?.debts) ? parsed.debts : [],
      monthlyBudget:
        Number(parsed?.monthlyBudget) > 0
          ? Number(parsed.monthlyBudget)
          : DEFAULT_STATE.monthlyBudget,
      goal: {
        name: parsed?.goal?.name || DEFAULT_STATE.goal.name,
        target:
          Number(parsed?.goal?.target) > 0
            ? Number(parsed.goal.target)
            : DEFAULT_STATE.goal.target,
        saved: Math.max(0, Number(parsed?.goal?.saved) || 0),
      },
      theme: parsed?.theme === "dark" ? "dark" : "light",
    };
  }

  function loadState() {
    try {
      const raw =
        localStorage.getItem(STORAGE_KEY) ||
        localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      return normalizeState(JSON.parse(raw));
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  // Toast
  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add("hidden");
    }, 2600);
  }

  // Theme
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    el.themeIcon.textContent = theme === "dark" ? "☀️" : "🌙";
  }

  // Type Switch & Category Select Synchronization
  function getSelectedTxType() {
    const checked = document.querySelector('input[name="txType"]:checked');
    return checked ? checked.value : "expense";
  }

  function setSelectedTxType(type) {
    const target = document.querySelector(`input[name="txType"][value="${type}"]`);
    if (target) target.checked = true;
  }

  function populateTxCategoryOptions(type, selectedValue) {
    const list = CATEGORIES[type] || CATEGORIES.expense;
    el.txCategory.innerHTML = list
      .map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`)
      .join("");
    if (selectedValue && list.includes(selectedValue)) {
      el.txCategory.value = selectedValue;
    }
  }

  function syncTypeFields(type, selectedCategory) {
    if (type === "transfer") {
      el.standardFields.classList.add("hidden");
      el.transferFields.classList.remove("hidden");
    } else {
      el.standardFields.classList.remove("hidden");
      el.transferFields.classList.add("hidden");
      populateTxCategoryOptions(type, selectedCategory);
    }
  }

  function populateCategoryFilter() {
    const current = el.categoryFilter.value;
    const allCats = Array.from(new Set([...CATEGORIES.expense, ...CATEGORIES.income]));
    el.categoryFilter.innerHTML = [
      '<option value="all">Semua Kategori</option>',
      ...allCats.map(
        (cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`
      ),
    ].join("");
    if (allCats.includes(current)) {
      el.categoryFilter.value = current;
    }
  }

  // Filtering
  function getMonthScopedTransactions() {
    const month = el.monthFilter.value;
    if (!month) return state.transactions;
    return state.transactions.filter((tx) => tx.date && tx.date.startsWith(month));
  }

  function getFilteredTransactions() {
    const scoped = getMonthScopedTransactions();
    const q = el.searchInput.value.trim().toLowerCase();
    const type = el.typeFilter.value;
    const cat = el.categoryFilter.value;

    return scoped
      .filter((tx) => {
        if (type !== "all" && tx.type !== type) return false;
        if (cat !== "all" && tx.category !== cat) return false;
        if (q) {
          const hay = `${tx.note || ""} ${tx.category || ""} ${tx.method || ""} ${
            tx.fromMethod || ""
          } ${tx.toMethod || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
  }

  // Renderers
  function renderSummary() {
    const scoped = getMonthScopedTransactions();
    const selectedMonth = el.monthFilter.value;
    const scopeLabel = formatMonthLabel(selectedMonth);

    let income = 0;
    let expense = 0;
    let incCount = 0;
    let expCount = 0;

    for (const tx of scoped) {
      if (tx.type === "income") {
        income += tx.amount;
        incCount += 1;
      } else if (tx.type === "expense") {
        expense += tx.amount;
        expCount += 1;
      }
    }

    const balance = income - expense;
    el.balanceScopeBadge.textContent = scopeLabel;
    animateCurrency(el.totalBalance, balance);
    el.totalBalance.className = `card-value ${
      balance < 0 ? "text-expense" : balance > 0 ? "text-income" : ""
    }`;

    animateCurrency(el.totalIncome, income);
    el.incomeCount.textContent = `${incCount} transaksi`;

    animateCurrency(el.totalExpense, expense);

    let compareText = "";
    if (selectedMonth) {
      const prevMonth = getPrevMonthISO(selectedMonth);
      const prevExpense = state.transactions
        .filter((tx) => tx.type === "expense" && tx.date?.startsWith(prevMonth))
        .reduce((sum, tx) => sum + tx.amount, 0);
      if (prevExpense > 0) {
        const diffPct = Math.round(((expense - prevExpense) / prevExpense) * 100);
        if (diffPct > 0) compareText = ` • +${diffPct}% vs bln lalu`;
        else if (diffPct < 0) compareText = ` • ${Math.abs(diffPct)}% lebih hemat`;
        else compareText = " • Sama dgn bln lalu";
      }
    }
    el.expenseCount.textContent = `${expCount} transaksi${compareText}`;

    // Budget & Safe Daily Spend
    const budgetMonth = selectedMonth || getCurrentMonthISO();
    const monthExpense = state.transactions
      .filter((tx) => tx.type === "expense" && tx.date?.startsWith(budgetMonth))
      .reduce((sum, tx) => sum + tx.amount, 0);

    const remaining = state.monthlyBudget - monthExpense;
    const pct = Math.min(100, Math.round((monthExpense / state.monthlyBudget) * 100));

    animateCurrency(el.budgetRemaining, remaining);
    el.budgetRemaining.className = `card-value ${remaining < 0 ? "text-expense" : ""}`;
    el.budgetProgress.style.width = `${pct}%`;
    el.budgetProgress.classList.remove("warn", "danger");
    if (pct >= 100) {
      el.budgetProgress.classList.add("danger");
    } else if (pct >= 75) {
      el.budgetProgress.classList.add("warn");
    }
    el.budgetMeta.textContent = `${formatMonthLabel(budgetMonth)} • Terpakai ${pct}% dari ${formatRupiah(
      state.monthlyBudget
    )}`;

    // Safe Daily Spend calculation
    const [by, bm] = budgetMonth.split("-").map(Number);
    const daysInMonth = new Date(by, bm, 0).getDate();
    const currentMonth = getCurrentMonthISO();

    if (remaining <= 0) {
      el.dailySafeMeta.textContent = "Budget bulan ini sudah habis / melebihi batas";
    } else if (budgetMonth === currentMonth) {
      const todayDay = new Date().getDate();
      const daysLeft = Math.max(1, daysInMonth - todayDay + 1);
      const dailySafe = Math.floor(remaining / daysLeft);
      el.dailySafeMeta.textContent = `Jatah aman: ${formatRupiah(dailySafe)} / hari (${daysLeft} hari tersisa)`;
    } else if (budgetMonth < currentMonth) {
      el.dailySafeMeta.textContent = "Periode bulan sudah berakhir";
    } else {
      const dailySafe = Math.floor(remaining / daysInMonth);
      el.dailySafeMeta.textContent = `Rata-rata budget: ${formatRupiah(dailySafe)} / hari`;
    }
  }

  function renderWallets() {
    const balances = new Map(WALLETS.map((w) => [w, 0]));
    for (const tx of state.transactions) {
      if (tx.type === "income") {
        const w = balances.has(tx.method) ? tx.method : WALLETS[0];
        balances.set(w, balances.get(w) + tx.amount);
      } else if (tx.type === "expense") {
        const w = balances.has(tx.method) ? tx.method : WALLETS[0];
        balances.set(w, balances.get(w) - tx.amount);
      } else if (tx.type === "transfer") {
        if (balances.has(tx.fromMethod)) {
          balances.set(tx.fromMethod, balances.get(tx.fromMethod) - tx.amount);
        }
        if (balances.has(tx.toMethod)) {
          balances.set(tx.toMethod, balances.get(tx.toMethod) + tx.amount);
        }
      }
    }

    el.walletsGrid.innerHTML = WALLETS.map((w) => {
      const val = balances.get(w) || 0;
      const meta = WALLET_META[w] || {
        cls: "wallet-bank",
        sub: "Dompet",
        icon: "💳",
        chip: false,
      };
      const cls = val < 0 ? "negative" : "";
      return `
        <div class="wallet-card ${meta.cls}">
          <div class="wallet-top">
            <div>
              <div class="wallet-name">${escapeHtml(w)}</div>
              <div class="wallet-sub">${escapeHtml(meta.sub)}</div>
            </div>
            ${
              meta.chip
                ? '<div class="wallet-chip" aria-hidden="true"></div>'
                : `<span class="wallet-badge-icon" aria-hidden="true">${meta.icon}</span>`
            }
          </div>
          <div class="wallet-balance ${cls}">${formatRupiah(val)}</div>
        </div>
      `;
    }).join("");
  }

  function renderGoal() {
    const { name, target, saved } = state.goal;
    const pct = Math.min(100, Math.round((saved / Math.max(1, target)) * 100));
    el.goalName.textContent = name;
    el.goalSaved.textContent = formatRupiah(saved);
    el.goalTarget.textContent = formatRupiah(target);
    el.goalPercent.textContent = `${pct}%`;
    el.goalProgress.style.width = `${pct}%`;
  }

  function renderDebts() {
    const openReceivables = state.debts
      .filter((d) => !d.settled && d.kind === "receivable")
      .reduce((s, d) => s + d.amount, 0);
    const openDebts = state.debts
      .filter((d) => !d.settled && d.kind === "debt")
      .reduce((s, d) => s + d.amount, 0);

    if (state.debts.length === 0) {
      el.debtSummary.textContent = "Belum ada catatan talangan/pinjaman";
      el.debtList.innerHTML = `<div class="empty-state" style="padding:1rem;">Kosong — klik <strong>+ Catat</strong> untuk catat patungan atau pinjaman.</div>`;
      return;
    }

    el.debtSummary.textContent = `Piutang: ${formatRupiah(openReceivables)} • Hutang: ${formatRupiah(openDebts)}`;

    const sorted = state.debts
      .slice()
      .sort((a, b) => Number(a.settled) - Number(b.settled) || (b.createdAt || 0) - (a.createdAt || 0));

    el.debtList.innerHTML = sorted
      .map((item) => {
        const isReceivable = item.kind === "receivable";
        const label = isReceivable ? "Piutang" : "Hutang";
        const cls = isReceivable ? "text-income" : "text-expense";
        return `
          <div class="debt-item ${item.settled ? "settled" : ""}" data-id="${escapeHtml(item.id)}">
            <div class="debt-info">
              <div class="debt-title">${escapeHtml(item.person)}</div>
              <div class="debt-meta">${label}${item.note ? ` • ${escapeHtml(item.note)}` : ""}</div>
            </div>
            <div class="debt-right">
              <span class="debt-amount ${cls}">${formatRupiah(item.amount)}</span>
              <button type="button" class="tx-action-btn toggle-debt" title="${
                item.settled ? "Buka lagi" : "Tandai lunas"
              }" aria-label="Ubah status lunas">${item.settled ? "↺" : "✓"}</button>
              <button type="button" class="tx-action-btn delete delete-debt" title="Hapus" aria-label="Hapus catatan">🗑</button>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderCashflowChart() {
    const todayIso = getTodayISO();
    const selectedMonth = el.monthFilter.value;
    let anchorDate = new Date();

    if (selectedMonth && selectedMonth !== todayIso.slice(0, 7)) {
      const [y, m] = selectedMonth.split("-").map(Number);
      anchorDate = new Date(y, m, 0);
    }

    const days = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(anchorDate);
      d.setDate(anchorDate.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getDate()).padStart(2, "0")}`;
      const label = d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
      days.push({ iso, label, income: 0, expense: 0 });
    }

    const dayMap = new Map(days.map((d) => [d.iso, d]));
    for (const tx of state.transactions) {
      const bucket = dayMap.get(tx.date);
      if (bucket) {
        if (tx.type === "income") bucket.income += tx.amount;
        else if (tx.type === "expense") bucket.expense += tx.amount;
      }
    }

    const maxVal = Math.max(
      10000,
      ...days.flatMap((d) => [d.income, d.expense])
    );

    const width = 460;
    const height = 185;
    const padTop = 18;
    const padBottom = 28;
    const chartH = height - padTop - padBottom;
    const colW = width / days.length;

    const barsSvg = days
      .map((d, idx) => {
        const cx = idx * colW + colW / 2;
        const barW = 14;
        const incH = Math.round((d.income / maxVal) * chartH);
        const expH = Math.round((d.expense / maxVal) * chartH);
        const baseY = height - padBottom;

        const delayMs = idx * 45;
        return `
          <g>
            <rect class="chart-bar" style="animation-delay:${delayMs}ms" x="${cx - barW - 2}" y="${baseY - incH}" width="${barW}" height="${Math.max(
          incH,
          d.income > 0 ? 3 : 0
        )}" rx="4" fill="var(--income)">
              <title>${d.label} Masuk: ${formatRupiah(d.income)}</title>
            </rect>
            <rect class="chart-bar" style="animation-delay:${delayMs + 35}ms" x="${cx + 2}" y="${baseY - expH}" width="${barW}" height="${Math.max(
          expH,
          d.expense > 0 ? 3 : 0
        )}" rx="4" fill="var(--expense)">
              <title>${d.label} Keluar: ${formatRupiah(d.expense)}</title>
            </rect>
            <text x="${cx}" y="${height - 8}" text-anchor="middle" font-size="10" fill="var(--text-muted)">
              ${escapeHtml(d.label)}
            </text>
          </g>
        `;
      })
      .join("");

    el.cashflowChart.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Grafik arus kas 7 hari">
        <line x1="0" y1="${height - padBottom}" x2="${width}" y2="${height - padBottom}" stroke="var(--border)" stroke-width="1" />
        <text x="2" y="12" font-size="10" fill="var(--text-muted)">Maks ${formatCompactRp(maxVal)}</text>
        ${barsSvg}
      </svg>
    `;
  }

  function renderCategoryChart() {
    const scoped = getMonthScopedTransactions().filter((tx) => tx.type === "expense");
    el.donutScopeLabel.textContent = formatMonthLabel(el.monthFilter.value);

    if (scoped.length === 0) {
      el.categoryChart.innerHTML = `<div class="empty-state" style="width:100%">Belum ada pengeluaran pada periode ini.</div>`;
      return;
    }

    const totals = new Map();
    let grandTotal = 0;
    for (const tx of scoped) {
      totals.set(tx.category, (totals.get(tx.category) || 0) + tx.amount);
      grandTotal += tx.amount;
    }

    const sorted = Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 5);
    const restTotal = sorted.slice(5).reduce((sum, [, val]) => sum + val, 0);
    if (restTotal > 0) {
      top.push(["Lainnya", restTotal]);
    }

    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    const segments = top
      .map(([cat, val], i) => {
        const frac = val / grandTotal;
        const dash = frac * circumference;
        const color = DONUT_COLORS[i % DONUT_COLORS.length];
        const seg = `
          <circle
            class="donut-seg"
            cx="72"
            cy="72"
            r="${radius}"
            fill="none"
            stroke="${color}"
            stroke-width="20"
            stroke-dasharray="${dash} ${circumference - dash}"
            stroke-dashoffset="${-offset}"
            transform="rotate(-90 72 72)"
          >
            <title>${escapeHtml(cat)}: ${formatRupiah(val)} (${Math.round(frac * 100)}%)</title>
          </circle>
        `;
        offset += dash;
        return seg;
      })
      .join("");

    const legendRows = top
      .map(([cat, val], i) => {
        const pct = Math.round((val / grandTotal) * 100);
        const color = DONUT_COLORS[i % DONUT_COLORS.length];
        return `
          <div class="donut-legend-row">
            <div class="donut-legend-label">
              <i class="dot" style="background:${color}"></i>
              <span title="${escapeHtml(cat)}">${escapeHtml(cat)}</span>
            </div>
            <strong>${pct}%</strong>
          </div>
        `;
      })
      .join("");

    el.categoryChart.innerHTML = `
      <div class="donut-svg-wrap">
        <svg viewBox="0 0 144 144" role="img" aria-label="Proporsi pengeluaran">
          <circle cx="72" cy="72" r="${radius}" fill="none" stroke="var(--surface-soft)" stroke-width="20" />
          ${segments}
        </svg>
        <div class="donut-center">
          <span>Total Keluar</span>
          <strong>${formatCompactRp(grandTotal)}</strong>
        </div>
      </div>
      <div class="donut-legend">${legendRows}</div>
    `;
  }

  function renderTransactionList() {
    const items = getFilteredTransactions();
    el.historySummary.textContent = `Menampilkan ${items.length} transaksi`;

    if (items.length === 0) {
      el.transactionList.innerHTML = `
        <div class="empty-state">
          Belum ada catatan transaksi yang cocok. Catat uang masuk/keluarmu di sebelah kiri, atau klik <strong>Isi Contoh Data</strong>!
        </div>
      `;
      return;
    }

    el.transactionList.innerHTML = items
      .map((tx, idx) => {
        const isIncome = tx.type === "income";
        const isTransfer = tx.type === "transfer";
        const iconChar = isTransfer ? "⇄" : isIncome ? "↓" : "↑";
        const sign = isTransfer ? "" : isIncome ? "+" : "-";
        const amountCls = isTransfer ? "" : isIncome ? "text-income" : "text-expense";
        const title = isTransfer
          ? tx.note || `${tx.fromMethod} → ${tx.toMethod}`
          : tx.note || tx.category;
        const metaFirst = isTransfer
          ? `${tx.fromMethod} → ${tx.toMethod}`
          : `${tx.category} • ${tx.method || "Tunai"}`;
        const delayMs = Math.min(idx, 8) * 35;

        return `
          <article class="tx-item" data-id="${escapeHtml(tx.id)}" style="animation-delay:${delayMs}ms">
            <div class="tx-left">
              <div class="tx-icon ${escapeHtml(tx.type)}" aria-hidden="true">
                ${iconChar}
              </div>
              <div class="tx-info">
                <div class="tx-title">${escapeHtml(title)}</div>
                <div class="tx-meta">
                  <span>${escapeHtml(metaFirst)}</span>
                  <span>•</span>
                  <span>${escapeHtml(formatDisplayDate(tx.date))}</span>
                </div>
              </div>
            </div>
            <div class="tx-right">
              <div class="tx-amount ${amountCls}">
                ${sign ? `${sign} ` : ""}${formatRupiah(tx.amount)}
              </div>
              <div class="tx-actions">
                <button type="button" class="tx-action-btn edit" title="Edit" aria-label="Edit transaksi">✎</button>
                <button type="button" class="tx-action-btn delete" title="Hapus" aria-label="Hapus transaksi">🗑</button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderAll() {
    renderSummary();
    renderWallets();
    renderGoal();
    renderDebts();
    renderCashflowChart();
    renderCategoryChart();
    renderTransactionList();
  }

  // Form Actions
  function resetForm() {
    el.editingId.value = "";
    el.formTitle.textContent = "Catat Transaksi";
    el.submitBtn.textContent = "Simpan Transaksi";
    el.cancelEditBtn.classList.add("hidden");
    el.txAmount.value = "";
    el.txNote.value = "";
    el.txDate.value = getTodayISO();
    setSelectedTxType("expense");
    syncTypeFields("expense");
  }

  function startEditTransaction(id) {
    const tx = state.transactions.find((item) => item.id === id);
    if (!tx) return;

    el.editingId.value = tx.id;
    el.formTitle.textContent = "Edit Transaksi";
    el.submitBtn.textContent = "Update Transaksi";
    el.cancelEditBtn.classList.remove("hidden");

    setSelectedTxType(tx.type);
    syncTypeFields(tx.type, tx.category);

    el.txAmount.value = tx.amount;
    if (tx.type === "transfer") {
      el.txFromMethod.value = tx.fromMethod || "Transfer Bank";
      el.txToMethod.value = tx.toMethod || "QRIS / E-Wallet";
    } else {
      el.txMethod.value = tx.method || "Tunai";
    }
    el.txDate.value = tx.date;
    el.txNote.value = tx.note || "";
    el.txAmount.focus();
  }

  function deleteTransaction(id) {
    const idx = state.transactions.findIndex((item) => item.id === id);
    if (idx === -1) return;
    state.transactions.splice(idx, 1);
    if (el.editingId.value === id) resetForm();
    saveState();
    renderAll();
    sbDeleteTransaction(id);
    showToast("Transaksi dihapus.");
  }

  // Supabase Cloud Sync Helpers
  function getSupabaseConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(SUPABASE_CFG_KEY) || "null");
      if (saved?.url && saved?.anonKey) {
        return { url: saved.url.trim(), anonKey: saved.anonKey.trim() };
      }
    } catch {
      // ignore invalid saved config
    }
    const globalCfg =
      typeof window !== "undefined" ? window.DOMPETKU_SUPABASE : null;
    if (globalCfg?.url && globalCfg?.anonKey) {
      return { url: globalCfg.url.trim(), anonKey: globalCfg.anonKey.trim() };
    }
    return { url: "", anonKey: "" };
  }

  function renderCloudStatus() {
    const cfg = getSupabaseConfig();
    el.cloudDot.classList.remove("ready", "online");

    if (sbUser) {
      el.cloudDot.classList.add("online");
      el.cloudStatusText.textContent = realtimeConnected
        ? "Cloud Live • Tersinkron"
        : "Cloud Aktif • Tersinkron";
      el.cloudAuthBtn.textContent = "Keluar Cloud";
      el.cloudTelegramBtn.classList.remove("hidden");
      el.cloudSyncBtn.classList.remove("hidden");
      el.cloudMigrateBtn.classList.toggle("hidden", !hasPendingLocalMigration);
    } else if (cfg.url && cfg.anonKey) {
      el.cloudDot.classList.add("ready");
      el.cloudStatusText.textContent = "Cloud siap — silakan masuk untuk sinkronisasi";
      el.cloudAuthBtn.textContent = "Masuk Cloud";
      el.cloudTelegramBtn.classList.add("hidden");
      el.cloudSyncBtn.classList.add("hidden");
      el.cloudMigrateBtn.classList.add("hidden");
    } else {
      el.cloudStatusText.textContent = "Mode Lokal (tersimpan di browser)";
      el.cloudAuthBtn.textContent = "Masuk Cloud";
      el.cloudTelegramBtn.classList.add("hidden");
      el.cloudSyncBtn.classList.add("hidden");
      el.cloudMigrateBtn.classList.add("hidden");
    }
  }

  function toDbTransaction(tx) {
    return {
      id: isUuid(tx.id) ? tx.id : generateId(),
      user_id: sbUser.id,
      type: tx.type,
      amount: Math.round(tx.amount),
      category: tx.type === "transfer" ? null : tx.category || "Lainnya",
      method: tx.type === "transfer" ? null : tx.method || "Tunai",
      from_method: tx.type === "transfer" ? tx.fromMethod : null,
      to_method: tx.type === "transfer" ? tx.toMethod : null,
      date: tx.date,
      note: tx.note || "",
      created_at: Number(tx.createdAt) || Date.now(),
    };
  }

  function fromDbTransaction(row) {
    return {
      id: row.id,
      type: row.type,
      amount: Number(row.amount),
      category: row.category || "Lainnya",
      method: row.method || "Tunai",
      fromMethod: row.from_method || "Transfer Bank",
      toMethod: row.to_method || "QRIS / E-Wallet",
      date: row.date,
      note: row.note || "",
      createdAt: Number(row.created_at) || Date.now(),
    };
  }

  function toDbDebt(item) {
    return {
      id: isUuid(item.id) ? item.id : generateId(),
      user_id: sbUser.id,
      kind: item.kind === "debt" ? "debt" : "receivable",
      person: item.person,
      amount: Math.round(item.amount),
      note: item.note || "",
      settled: Boolean(item.settled),
      created_at: Number(item.createdAt) || Date.now(),
    };
  }

  function fromDbDebt(row) {
    return {
      id: row.id,
      kind: row.kind === "debt" ? "debt" : "receivable",
      person: row.person,
      amount: Number(row.amount),
      note: row.note || "",
      settled: Boolean(row.settled),
      createdAt: Number(row.created_at) || Date.now(),
    };
  }

  async function sbUpsertTransaction(tx) {
    if (!sbClient || !sbUser) return;
    const { error } = await sbClient
      .from("transactions")
      .upsert(toDbTransaction(tx), { onConflict: "id" });
    if (error) showToast(`Gagal sinkron transaksi: ${error.message}`);
  }

  async function sbDeleteTransaction(id) {
    if (!sbClient || !sbUser || !isUuid(id)) return;
    const { error } = await sbClient
      .from("transactions")
      .delete()
      .eq("id", id)
      .eq("user_id", sbUser.id);
    if (error) showToast(`Gagal hapus di cloud: ${error.message}`);
  }

  async function sbUpsertDebt(item) {
    if (!sbClient || !sbUser) return;
    const { error } = await sbClient
      .from("debts")
      .upsert(toDbDebt(item), { onConflict: "id" });
    if (error) showToast(`Gagal sinkron hutang/piutang: ${error.message}`);
  }

  async function sbDeleteDebt(id) {
    if (!sbClient || !sbUser || !isUuid(id)) return;
    const { error } = await sbClient
      .from("debts")
      .delete()
      .eq("id", id)
      .eq("user_id", sbUser.id);
    if (error) showToast(`Gagal hapus catatan di cloud: ${error.message}`);
  }

  async function sbSaveSettings() {
    if (!sbClient || !sbUser) return;
    const { error } = await sbClient.from("user_settings").upsert(
      {
        user_id: sbUser.id,
        monthly_budget: state.monthlyBudget,
        goal_name: state.goal.name,
        goal_target: state.goal.target,
        goal_saved: state.goal.saved,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
    if (error) showToast(`Gagal simpan pengaturan cloud: ${error.message}`);
  }

  async function sbUploadLocalData() {
    if (!sbClient || !sbUser) return;
    try {
      if (state.transactions.length > 0) {
        const rows = state.transactions.map((tx) => {
          const row = toDbTransaction(tx);
          tx.id = row.id;
          return row;
        });
        const { error } = await sbClient
          .from("transactions")
          .upsert(rows, { onConflict: "id" });
        if (error) throw error;
      }
      if (state.debts.length > 0) {
        const rows = state.debts.map((d) => {
          const row = toDbDebt(d);
          d.id = row.id;
          return row;
        });
        const { error } = await sbClient
          .from("debts")
          .upsert(rows, { onConflict: "id" });
        if (error) throw error;
      }
      await sbSaveSettings();
      hasPendingLocalMigration = false;
      saveState();
      renderCloudStatus();
      showToast("Data lokal berhasil di-upload ke Supabase!");
    } catch (err) {
      showToast(`Upload gagal: ${err.message}`);
    }
  }

  async function loadFromCloud(silent = false) {
    if (!sbClient || !sbUser) return;
    try {
      const [txRes, debtRes, setRes] = await Promise.all([
        sbClient
          .from("transactions")
          .select("*")
          .order("date", { ascending: false }),
        sbClient
          .from("debts")
          .select("*")
          .order("created_at", { ascending: false }),
        sbClient
          .from("user_settings")
          .select("*")
          .eq("user_id", sbUser.id)
          .maybeSingle(),
      ]);

      if (txRes.error) throw txRes.error;
      if (debtRes.error) throw debtRes.error;
      if (setRes.error) throw setRes.error;

      const cloudEmpty =
        txRes.data.length === 0 && debtRes.data.length === 0 && !setRes.data;
      const localHasData =
        state.transactions.length > 0 || state.debts.length > 0;

      if (cloudEmpty && localHasData) {
        hasPendingLocalMigration = true;
        renderCloudStatus();
        if (!silent) {
          showToast(
            "Cloud masih kosong — klik 'Upload Data Lokal' untuk memindahkan datamu."
          );
        }
        return;
      }

      hasPendingLocalMigration = false;
      state.transactions = txRes.data.map(fromDbTransaction);
      state.debts = debtRes.data.map(fromDbDebt);
      if (setRes.data) {
        state.monthlyBudget =
          Number(setRes.data.monthly_budget) || DEFAULT_STATE.monthlyBudget;
        state.goal = {
          name: setRes.data.goal_name || DEFAULT_STATE.goal.name,
          target: Number(setRes.data.goal_target) || DEFAULT_STATE.goal.target,
          saved: Math.max(0, Number(setRes.data.goal_saved) || 0),
        };
      }
      saveState();
      renderAll();
      renderCloudStatus();
      if (!silent) showToast("Data cloud berhasil disinkronkan.");
    } catch (err) {
      showToast(`Gagal memuat cloud: ${err.message}`);
    }
  }

  function isSameTx(a, b) {
    return (
      a.id === b.id &&
      a.type === b.type &&
      a.amount === b.amount &&
      a.category === b.category &&
      a.method === b.method &&
      a.fromMethod === b.fromMethod &&
      a.toMethod === b.toMethod &&
      a.date === b.date &&
      a.note === b.note
    );
  }

  function isSameDebt(a, b) {
    return (
      a.id === b.id &&
      a.kind === b.kind &&
      a.person === b.person &&
      a.amount === b.amount &&
      a.note === b.note &&
      Boolean(a.settled) === Boolean(b.settled)
    );
  }

  function handleRealtimeTransaction(payload) {
    if (hasPendingLocalMigration) return;
    if (payload.eventType === "DELETE") {
      const deletedId = payload.old?.id;
      if (!deletedId) return;
      const idx = state.transactions.findIndex((t) => t.id === deletedId);
      if (idx === -1) return;
      state.transactions.splice(idx, 1);
      if (el.editingId.value === deletedId) resetForm();
      saveState();
      renderAll();
      return;
    }
    if (!payload.new) return;
    const incoming = fromDbTransaction(payload.new);
    const idx = state.transactions.findIndex((t) => t.id === incoming.id);
    if (idx !== -1) {
      if (isSameTx(state.transactions[idx], incoming)) return;
      state.transactions[idx] = incoming;
    } else {
      state.transactions.unshift(incoming);
    }
    saveState();
    renderAll();
  }

  function handleRealtimeDebt(payload) {
    if (hasPendingLocalMigration) return;
    if (payload.eventType === "DELETE") {
      const deletedId = payload.old?.id;
      if (!deletedId) return;
      const idx = state.debts.findIndex((d) => d.id === deletedId);
      if (idx === -1) return;
      state.debts.splice(idx, 1);
      saveState();
      renderDebts();
      return;
    }
    if (!payload.new) return;
    const incoming = fromDbDebt(payload.new);
    const idx = state.debts.findIndex((d) => d.id === incoming.id);
    if (idx !== -1) {
      if (isSameDebt(state.debts[idx], incoming)) return;
      state.debts[idx] = incoming;
    } else {
      state.debts.unshift(incoming);
    }
    saveState();
    renderDebts();
  }

  function handleRealtimeSettings(payload) {
    if (hasPendingLocalMigration || !payload.new) return;
    const row = payload.new;
    const nextBudget = Number(row.monthly_budget) || DEFAULT_STATE.monthlyBudget;
    const nextGoal = {
      name: row.goal_name || DEFAULT_STATE.goal.name,
      target: Number(row.goal_target) || DEFAULT_STATE.goal.target,
      saved: Math.max(0, Number(row.goal_saved) || 0),
    };
    if (
      nextBudget === state.monthlyBudget &&
      nextGoal.name === state.goal.name &&
      nextGoal.target === state.goal.target &&
      nextGoal.saved === state.goal.saved
    ) {
      return;
    }
    state.monthlyBudget = nextBudget;
    state.goal = nextGoal;
    saveState();
    renderSummary();
    renderGoal();
  }

  function stopRealtimeSubscription() {
    realtimeConnected = false;
    if (sbChannel && sbClient && typeof sbClient.removeChannel === "function") {
      sbClient.removeChannel(sbChannel);
    }
    sbChannel = null;
  }

  function startRealtimeSubscription() {
    stopRealtimeSubscription();
    if (!sbClient || !sbUser || typeof sbClient.channel !== "function") {
      renderCloudStatus();
      return;
    }

    sbChannel = sbClient
      .channel(`dompetku_live_${sbUser.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transactions" },
        handleRealtimeTransaction
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "debts" },
        handleRealtimeDebt
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_settings" },
        handleRealtimeSettings
      )
      .subscribe((status) => {
        realtimeConnected = status === "SUBSCRIBED";
        renderCloudStatus();
      });
  }

  async function initSupabaseClient() {
    const cfg = getSupabaseConfig();
    stopRealtimeSubscription();
    sbClient = null;
    sbUser = null;
    hasPendingLocalMigration = false;

    if (
      !cfg.url ||
      !cfg.anonKey ||
      typeof window === "undefined" ||
      !window.supabase?.createClient
    ) {
      renderCloudStatus();
      return;
    }

    try {
      sbClient = window.supabase.createClient(cfg.url, cfg.anonKey);
      const { data } = await sbClient.auth.getSession();
      sbUser = data?.session?.user || null;
      renderCloudStatus();
      if (sbUser) {
        await loadFromCloud(true);
        startRealtimeSubscription();
      }

      sbClient.auth.onAuthStateChange(async (_event, session) => {
        const nextUser = session?.user || null;
        const changed = nextUser?.id !== sbUser?.id;
        sbUser = nextUser;
        if (!sbUser) {
          hasPendingLocalMigration = false;
          stopRealtimeSubscription();
          renderCloudStatus();
          return;
        }
        renderCloudStatus();
        if (changed) {
          await loadFromCloud(false);
          startRealtimeSubscription();
        }
      });
    } catch {
      renderCloudStatus();
    }
  }

  // Modal Helper
  function setModalFeedback(message) {
    if (!el.modalFeedback) return;
    if (!message) {
      el.modalFeedback.textContent = "";
      el.modalFeedback.classList.add("hidden");
      return;
    }
    el.modalFeedback.textContent = message;
    el.modalFeedback.classList.remove("hidden");
  }

  function openModal(title, bodyHtml, onSubmit, saveLabel = "Simpan") {
    el.modalTitle.textContent = title;
    el.modalBody.innerHTML = bodyHtml;
    setModalFeedback("");
    if (el.modalSaveBtn) {
      el.modalSaveBtn.textContent = saveLabel;
      el.modalSaveBtn.disabled = false;
    }
    activeModalHandler = onSubmit;
    el.appModal.showModal();
  }

  function closeModal() {
    activeModalHandler = null;
    setModalFeedback("");
    el.appModal.close();
  }

  // Export / Import / Demo
  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCsv() {
    if (state.transactions.length === 0) {
      showToast("Belum ada data untuk diexport.");
      return;
    }
    const header = ["Tanggal", "Jenis", "Kategori", "Dompet", "Nominal", "Catatan"];
    const rows = state.transactions
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((tx) => {
        const typeLabel =
          tx.type === "transfer"
            ? "Pindah Saldo"
            : tx.type === "income"
            ? "Uang Masuk"
            : "Uang Keluar";
        const catLabel = tx.type === "transfer" ? "Pindah Saldo" : tx.category;
        const walletLabel =
          tx.type === "transfer"
            ? `${tx.fromMethod} -> ${tx.toMethod}`
            : tx.method || "Tunai";
        return [tx.date, typeLabel, catLabel, walletLabel, tx.amount, tx.note || ""];
      });
    const csvEscape = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const csv =
      "\uFEFF" +
      [header, ...rows].map((row) => row.map(csvEscape).join(",")).join("\r\n");
    downloadFile(`dompetku-${getTodayISO()}.csv`, csv, "text/csv;charset=utf-8");
    showToast("CSV berhasil didownload.");
  }

  function exportJson() {
    downloadFile(
      `dompetku-backup-${getTodayISO()}.json`,
      JSON.stringify(state, null, 2),
      "application/json"
    );
    showToast("Backup JSON berhasil didownload.");
  }

  function seedDemoData() {
    const today = new Date();
    const dayIso = (offset) => {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
    };

    const samples = [
      {
        id: generateId(),
        type: "income",
        amount: 650000,
        category: "Gaji / Honor",
        method: "Transfer Bank",
        date: dayIso(6),
        note: "Uang bulanan / honor masuk",
        createdAt: Date.now() - 7000,
      },
      {
        id: generateId(),
        type: "transfer",
        amount: 150000,
        fromMethod: "Transfer Bank",
        toMethod: "QRIS / E-Wallet",
        date: dayIso(5),
        note: "Top-up saldo e-wallet buat jajan",
        createdAt: Date.now() - 6000,
      },
      {
        id: generateId(),
        type: "transfer",
        amount: 100000,
        fromMethod: "Transfer Bank",
        toMethod: "Tunai",
        date: dayIso(4),
        note: "Tarik tunai ATM",
        createdAt: Date.now() - 5000,
      },
      {
        id: generateId(),
        type: "expense",
        amount: 22000,
        category: "Makan & Minum",
        method: "QRIS / E-Wallet",
        date: dayIso(3),
        note: "Makan siang & es teh",
        createdAt: Date.now() - 4000,
      },
      {
        id: generateId(),
        type: "expense",
        amount: 25000,
        category: "Transportasi",
        method: "Tunai",
        date: dayIso(2),
        note: "Isi bensin full",
        createdAt: Date.now() - 3000,
      },
      {
        id: generateId(),
        type: "expense",
        amount: 15000,
        category: "Kerja / PKL / Kuliah",
        method: "Tunai",
        date: dayIso(1),
        note: "Print dokumen & alat tulis",
        createdAt: Date.now() - 2000,
      },
      {
        id: generateId(),
        type: "expense",
        amount: 18000,
        category: "Hiburan & Nongkrong",
        method: "QRIS / E-Wallet",
        date: dayIso(0),
        note: "Ngopi sore",
        createdAt: Date.now() - 1000,
      },
    ];

    state.transactions = [...samples, ...state.transactions];
    if (state.debts.length === 0) {
      state.debts.push(
        {
          id: generateId(),
          kind: "receivable",
          person: "Rizky (Patungan Makan)",
          amount: 25000,
          note: "Talangin bakso kemarin",
          settled: false,
          createdAt: Date.now() - 2000,
        },
        {
          id: generateId(),
          kind: "debt",
          person: "Dina",
          amount: 15000,
          note: "Bayar parkir & fotokopi",
          settled: false,
          createdAt: Date.now() - 1000,
        }
      );
    }
    if (state.goal.saved === 0) state.goal.saved = 100000;
    el.monthFilter.value = getCurrentMonthISO();
    saveState();
    renderAll();
    if (sbUser) {
      sbUploadLocalData();
    } else {
      showToast("Contoh data harian ditambahkan.");
    }
  }

  // Event Wiring
  function bindEvents() {
    el.themeToggle.addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      applyTheme(state.theme);
      saveState();
    });

    el.monthFilter.addEventListener("change", renderAll);
    el.allMonthsBtn.addEventListener("click", () => {
      el.monthFilter.value = "";
      renderAll();
    });

    el.quickTransferBtn.addEventListener("click", () => {
      setSelectedTxType("transfer");
      syncTypeFields("transfer");
      el.txAmount.focus();
    });

    document.querySelectorAll('input[name="txType"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        syncTypeFields(getSelectedTxType());
      });
    });

    document.querySelectorAll(".quick-amounts .chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const add = Number(btn.dataset.add) || 0;
        const curr = Number(el.txAmount.value) || 0;
        el.txAmount.value = curr + add;
      });
    });

    el.cancelEditBtn.addEventListener("click", resetForm);

    el.transactionForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const type = getSelectedTxType();
      const amount = Number(el.txAmount.value);
      const date = el.txDate.value;
      const note = el.txNote.value.trim();

      if (!amount || amount <= 0) {
        showToast("Nominal harus lebih dari Rp 0.");
        el.txAmount.focus();
        return;
      }
      if (!date) {
        showToast("Tanggal wajib diisi.");
        el.txDate.focus();
        return;
      }

      let payload;
      if (type === "transfer") {
        const fromMethod = el.txFromMethod.value;
        const toMethod = el.txToMethod.value;
        if (fromMethod === toMethod) {
          showToast("Dompet asal dan tujuan tidak boleh sama.");
          return;
        }
        payload = { type, amount, fromMethod, toMethod, date, note };
      } else {
        payload = {
          type,
          amount,
          category: el.txCategory.value,
          method: el.txMethod.value,
          date,
          note,
        };
      }

      const editId = el.editingId.value;
      let savedTx;
      if (editId) {
        const idx = state.transactions.findIndex((tx) => tx.id === editId);
        if (idx !== -1) {
          state.transactions[idx] = {
            ...state.transactions[idx],
            ...payload,
          };
          savedTx = state.transactions[idx];
          showToast("Transaksi berhasil diperbarui.");
        }
      } else {
        savedTx = {
          id: generateId(),
          ...payload,
          createdAt: Date.now(),
        };
        state.transactions.push(savedTx);
        showToast("Transaksi berhasil dicatat!");
      }

      if (el.monthFilter.value && !date.startsWith(el.monthFilter.value)) {
        el.monthFilter.value = date.slice(0, 7);
      }

      saveState();
      resetForm();
      renderAll();
      if (savedTx) sbUpsertTransaction(savedTx);
    });

    el.transactionList.addEventListener("click", (e) => {
      const card = e.target.closest(".tx-item");
      if (!card) return;
      const id = card.dataset.id;
      if (e.target.closest(".edit")) {
        startEditTransaction(id);
      } else if (e.target.closest(".delete")) {
        card.classList.add("removing");
        setTimeout(() => deleteTransaction(id), 170);
      }
    });

    el.searchInput.addEventListener("input", renderTransactionList);
    el.typeFilter.addEventListener("change", renderTransactionList);
    el.categoryFilter.addEventListener("change", renderTransactionList);

    // Budget Modal
    el.editBudgetBtn.addEventListener("click", () => {
      openModal(
        "Atur Budget Bulanan",
        `
          <div class="form-group">
            <label for="modalBudgetInput">Batas Pengeluaran per Bulan (Rp)</label>
            <input type="number" id="modalBudgetInput" min="10000" step="10000" value="${state.monthlyBudget}" required />
          </div>
        `,
        () => {
          const val = Number(document.getElementById("modalBudgetInput").value);
          if (!val || val <= 0) {
            showToast("Nominal budget harus lebih dari Rp 0.");
            return false;
          }
          state.monthlyBudget = val;
          saveState();
          renderSummary();
          sbSaveSettings();
          showToast("Budget bulanan diperbarui.");
          return true;
        }
      );
    });

    // Goal Modal & Quick Save
    el.editGoalBtn.addEventListener("click", () => {
      openModal(
        "Atur Target Tabungan",
        `
          <div class="form-group">
            <label for="modalGoalName">Nama Target</label>
            <input type="text" id="modalGoalName" maxlength="50" value="${escapeHtml(
              state.goal.name
            )}" required />
          </div>
          <div class="form-group">
            <label for="modalGoalTarget">Target Nominal (Rp)</label>
            <input type="number" id="modalGoalTarget" min="10000" step="10000" value="${
              state.goal.target
            }" required />
          </div>
          <div class="form-group">
            <label for="modalGoalSaved">Sudah Terkumpul (Rp)</label>
            <input type="number" id="modalGoalSaved" min="0" step="5000" value="${
              state.goal.saved
            }" required />
          </div>
        `,
        () => {
          const name = document.getElementById("modalGoalName").value.trim();
          const target = Number(document.getElementById("modalGoalTarget").value);
          const saved = Math.max(
            0,
            Number(document.getElementById("modalGoalSaved").value) || 0
          );
          if (!name || !target || target <= 0) {
            showToast("Nama dan target tabungan wajib diisi.");
            return false;
          }
          state.goal = { name, target, saved };
          saveState();
          renderGoal();
          sbSaveSettings();
          showToast("Target tabungan disimpan.");
          return true;
        }
      );
    });

    document.querySelectorAll(".goal-actions .chip[data-save]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const add = Number(btn.dataset.save) || 0;
        state.goal.saved += add;
        saveState();
        renderGoal();
        sbSaveSettings();
        showToast(`+${formatRupiah(add)} masuk ke target tabungan!`);
      });
    });

    el.customSaveBtn.addEventListener("click", () => {
      openModal(
        "Tambah Setoran Tabungan",
        `
          <div class="form-group">
            <label for="modalCustomSave">Nominal Setoran (Rp)</label>
            <input type="number" id="modalCustomSave" min="1000" step="1000" placeholder="20000" required />
          </div>
        `,
        () => {
          const val = Number(document.getElementById("modalCustomSave").value);
          if (!val || val <= 0) {
            showToast("Nominal setoran harus lebih dari Rp 0.");
            return false;
          }
          state.goal.saved += val;
          saveState();
          renderGoal();
          sbSaveSettings();
          showToast(`+${formatRupiah(val)} masuk ke target tabungan!`);
          return true;
        }
      );
    });

    // Debts & Receivables
    el.addDebtBtn.addEventListener("click", () => {
      openModal(
        "Catat Hutang / Piutang",
        `
          <div class="form-group">
            <label for="modalDebtKind">Jenis</label>
            <select id="modalDebtKind">
              <option value="receivable">Piutang (Orang pinjam / saya nalangin)</option>
              <option value="debt">Hutang (Saya pinjam ke orang)</option>
            </select>
          </div>
          <div class="form-group">
            <label for="modalDebtPerson">Nama Orang</label>
            <input type="text" id="modalDebtPerson" maxlength="40" placeholder="cth: Budi" required />
          </div>
          <div class="form-group">
            <label for="modalDebtAmount">Nominal (Rp)</label>
            <input type="number" id="modalDebtAmount" min="500" step="500" placeholder="25000" required />
          </div>
          <div class="form-group">
            <label for="modalDebtNote">Keterangan (opsional)</label>
            <input type="text" id="modalDebtNote" maxlength="60" placeholder="cth: Patungan makan siang" />
          </div>
        `,
        () => {
          const kind = document.getElementById("modalDebtKind").value;
          const person = document.getElementById("modalDebtPerson").value.trim();
          const amount = Number(document.getElementById("modalDebtAmount").value);
          const note = document.getElementById("modalDebtNote").value.trim();
          if (!person || !amount || amount <= 0) {
            showToast("Nama orang dan nominal wajib diisi.");
            return false;
          }
          const newDebt = {
            id: generateId(),
            kind: kind === "debt" ? "debt" : "receivable",
            person,
            amount,
            note,
            settled: false,
            createdAt: Date.now(),
          };
          state.debts.push(newDebt);
          saveState();
          renderDebts();
          sbUpsertDebt(newDebt);
          showToast("Catatan hutang/piutang disimpan.");
          return true;
        }
      );
    });

    el.debtList.addEventListener("click", (e) => {
      const row = e.target.closest(".debt-item");
      if (!row) return;
      const id = row.dataset.id;
      const idx = state.debts.findIndex((d) => d.id === id);
      if (idx === -1) return;

      if (e.target.closest(".toggle-debt")) {
        const item = state.debts[idx];
        if (item.settled) {
          item.settled = false;
          saveState();
          renderDebts();
          sbUpsertDebt(item);
          showToast("Status dibuka kembali.");
          return;
        }
        openSettleDebtModal(item);
      } else if (e.target.closest(".delete-debt")) {
        const deletedId = state.debts[idx].id;
        state.debts.splice(idx, 1);
        saveState();
        renderDebts();
        sbDeleteDebt(deletedId);
        showToast("Catatan dihapus.");
      }
    });

    // Cloud Sync Controls
    el.cloudTelegramBtn.addEventListener("click", openTelegramModal);
    el.cloudConfigBtn.addEventListener("click", openSupabaseConfigModal);
    el.cloudSyncBtn.addEventListener("click", () => loadFromCloud(false));
    el.cloudMigrateBtn.addEventListener("click", sbUploadLocalData);
    el.cloudAuthBtn.addEventListener("click", async () => {
      if (sbUser && sbClient) {
        stopRealtimeSubscription();
        await sbClient.auth.signOut();
        sbUser = null;
        hasPendingLocalMigration = false;
        renderCloudStatus();
        showToast("Keluar dari akun cloud (kembali ke mode lokal).");
        return;
      }
      const cfg = getSupabaseConfig();
      if (!cfg.url || !cfg.anonKey) {
        showToast("Isi Project URL & Anon Key Supabase dulu.");
        openSupabaseConfigModal();
        return;
      }
      if (!sbClient) {
        showToast("Library Supabase belum termuat (cek koneksi internet).");
        return;
      }
      openAuthModal();
    });

    // Modal Controls
    el.modalForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!activeModalHandler) return;
      setModalFeedback("");
      const prevLabel = el.modalSaveBtn ? el.modalSaveBtn.textContent : "Simpan";
      if (el.modalSaveBtn) {
        el.modalSaveBtn.disabled = true;
        el.modalSaveBtn.textContent = "Memproses...";
      }
      try {
        if (await activeModalHandler()) {
          closeModal();
        }
      } finally {
        if (el.modalSaveBtn) {
          el.modalSaveBtn.disabled = false;
          if (el.modalSaveBtn.textContent === "Memproses...") {
            el.modalSaveBtn.textContent = prevLabel;
          }
        }
      }
    });
    el.modalCloseBtn.addEventListener("click", closeModal);
    el.modalCancelBtn.addEventListener("click", closeModal);

    // Backup & Data
    el.exportCsvBtn.addEventListener("click", exportCsv);
    el.exportJsonBtn.addEventListener("click", exportJson);

    el.importJsonInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(String(reader.result));
          if (!Array.isArray(imported.transactions)) {
            throw new Error("Format tidak valid");
          }
          state = normalizeState(imported);
          applyTheme(state.theme);
          saveState();
          renderAll();
          if (sbUser) sbUploadLocalData();
          showToast("Data backup berhasil dipulihkan!");
        } catch {
          showToast("File JSON tidak valid.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    el.seedDemoBtn.addEventListener("click", seedDemoData);

    el.clearAllBtn.addEventListener("click", async () => {
      if (!confirm("Yakin ingin menghapus seluruh catatan dan reset data?")) {
        return;
      }
      state = {
        ...structuredClone(DEFAULT_STATE),
        theme: state.theme,
      };
      saveState();
      resetForm();
      renderAll();
      if (sbClient && sbUser) {
        await Promise.all([
          sbClient.from("transactions").delete().eq("user_id", sbUser.id),
          sbClient.from("debts").delete().eq("user_id", sbUser.id),
          sbSaveSettings(),
        ]);
      }
      showToast("Semua data telah dihapus.");
    });
  }

  function openSettleDebtModal(item) {
    const isDebt = item.kind === "debt";
    const desc = isDebt
      ? `Bayar hutang ke <strong>${escapeHtml(item.person)}</strong> sebesar <strong>${formatRupiah(item.amount)}</strong>.`
      : `Terima pengembalian piutang dari <strong>${escapeHtml(item.person)}</strong> sebesar <strong>${formatRupiah(item.amount)}</strong>.`;

    openModal(
      isDebt ? "Lunasi Hutang" : "Lunasi Piutang",
      `
        <p class="muted-text" style="margin-bottom:0.85rem;">${desc}</p>
        <div class="form-group">
          <label for="modalSettleMode">Tindakan</label>
          <select id="modalSettleMode">
            <option value="record">Lunas &amp; catat ke transaksi dompet (${isDebt ? "Uang Keluar" : "Uang Masuk"})</option>
            <option value="only">Tandai lunas saja (tanpa ubah saldo)</option>
          </select>
        </div>
        <div class="form-group" id="modalSettleWalletGroup">
          <label for="modalSettleWallet">Pilih Dompet</label>
          <select id="modalSettleWallet">
            ${WALLETS.map(
              (w) => `<option value="${escapeHtml(w)}">${escapeHtml(w)}</option>`
            ).join("")}
          </select>
        </div>
      `,
      async () => {
        const mode = document.getElementById("modalSettleMode").value;
        const wallet = document.getElementById("modalSettleWallet").value;

        item.settled = true;
        let createdTx = null;

        if (mode === "record") {
          createdTx = {
            id: generateId(),
            type: isDebt ? "expense" : "income",
            amount: item.amount,
            category: isDebt ? "Lainnya" : "Pengembalian Hutang",
            method: wallet,
            date: getTodayISO(),
            note: isDebt
              ? `Bayar hutang: ${item.person}`
              : `Piutang lunas: ${item.person}`,
            createdAt: Date.now(),
          };
          state.transactions.push(createdTx);
          if (el.monthFilter.value && !createdTx.date.startsWith(el.monthFilter.value)) {
            el.monthFilter.value = createdTx.date.slice(0, 7);
          }
        }

        saveState();
        renderAll();
        await sbUpsertDebt(item);
        if (createdTx) await sbUpsertTransaction(createdTx);
        showToast(
          createdTx
            ? "Dilunasi & dicatat ke transaksi dompet!"
            : "Ditandai lunas!"
        );
        return true;
      },
      "Konfirmasi"
    );

    const modeSelect = document.getElementById("modalSettleMode");
    const walletGroup = document.getElementById("modalSettleWalletGroup");
    if (modeSelect && walletGroup) {
      modeSelect.addEventListener("change", () => {
        walletGroup.classList.toggle("hidden", modeSelect.value === "only");
      });
    }
  }

  async function openTelegramModal() {
    if (!sbClient || !sbUser) {
      showToast("Silakan masuk ke Cloud terlebih dahulu.");
      return;
    }

    openModal(
      "Bot Telegram DompetKu",
      `<p class="muted-text">Memeriksa status koneksi Telegram...</p>`,
      () => true,
      "Tutup"
    );

    const { data: linkRow, error } = await sbClient
      .from("telegram_links")
      .select("telegram_chat_id, telegram_username, linked_at")
      .eq("user_id", sbUser.id)
      .maybeSingle();

    if (error) {
      setModalFeedback(`Gagal cek status: ${error.message}`);
      return;
    }

    const examplesHtml = `
      <div class="tg-examples">
        <strong>Contoh chat ke Bot Telegram:</strong><br/>
        • <code>keluar qris 15k ayam geprek</code><br/>
        • <code>makan siang 18rb</code> <em>(otomatis Tunai)</em><br/>
        • <code>masuk bank 500rb gaji pkl</code><br/>
        • <code>pindah bank ke qris 100k topup</code><br/>
        • <code>/saldo</code> &nbsp;•&nbsp; <code>/batal</code>
      </div>
    `;

    if (linkRow) {
      const handle = linkRow.telegram_username
        ? `@${escapeHtml(linkRow.telegram_username)}`
        : `Chat ID ${escapeHtml(linkRow.telegram_chat_id)}`;
      el.modalBody.innerHTML = `
        <p class="muted-text">
          Status: <strong style="color:var(--income)">Terhubung</strong> ke <strong>${handle}</strong>.
        </p>
        ${examplesHtml}
        <button type="button" id="tgUnlinkBtn" class="btn btn-danger-ghost btn-sm btn-block mt-sm">
          Putuskan Koneksi Telegram
        </button>
      `;
      document.getElementById("tgUnlinkBtn")?.addEventListener("click", async () => {
        const { error: delErr } = await sbClient
          .from("telegram_links")
          .delete()
          .eq("user_id", sbUser.id);
        if (delErr) {
          setModalFeedback(delErr.message);
          return;
        }
        showToast("Koneksi Telegram diputus.");
        closeModal();
      });
      return;
    }

    const renderCodeUI = (code) => {
      const cmd = `/link ${code}`;
      el.modalBody.innerHTML = `
        <p class="muted-text">
          Kirim perintah ini ke Bot Telegram kamu (berlaku 10 menit):
        </p>
        <div class="tg-code-box">
          <span>${escapeHtml(cmd)}</span>
          <button type="button" id="tgCopyCmdBtn" class="btn btn-secondary btn-sm">Salin</button>
        </div>
        <button type="button" id="tgNewCodeBtn" class="btn btn-ghost btn-sm btn-block">
          Buat Kode Baru
        </button>
        ${examplesHtml}
      `;
      document.getElementById("tgCopyCmdBtn")?.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(cmd);
          showToast("Perintah /link disalin!");
        } catch {
          showToast(`Salin manual: ${cmd}`);
        }
      });
      document.getElementById("tgNewCodeBtn")?.addEventListener("click", generateAndShowCode);
    };

    const generateAndShowCode = async () => {
      setModalFeedback("");
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let code = "";
      for (let i = 0; i < 6; i += 1) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      await sbClient.from("telegram_link_codes").delete().eq("user_id", sbUser.id);
      const { error: insErr } = await sbClient.from("telegram_link_codes").insert({
        code,
        user_id: sbUser.id,
        expires_at: expiresAt,
      });
      if (insErr) {
        setModalFeedback(`Gagal membuat kode: ${insErr.message}`);
        return;
      }
      renderCodeUI(code);
    };

    await generateAndShowCode();
  }

  function openSupabaseConfigModal() {
    const cfg = getSupabaseConfig();
    openModal(
      "Konfigurasi Supabase",
      `
        <p class="muted-text" style="margin-bottom:0.8rem;">
          Ambil <strong>Project URL</strong> dan <strong>Anon Key</strong> dari dashboard Supabase → <em>Project Settings → API</em>.
        </p>
        <div class="form-group">
          <label for="modalSbUrl">Project URL</label>
          <input type="url" id="modalSbUrl" value="${escapeHtml(
            cfg.url
          )}" placeholder="https://xxxxxx.supabase.co" required />
        </div>
        <div class="form-group">
          <label for="modalSbKey">Anon / Publishable Key</label>
          <input type="text" id="modalSbKey" value="${escapeHtml(
            cfg.anonKey
          )}" placeholder="eyJhbGciOi..." required />
        </div>
      `,
      async () => {
        const url = document.getElementById("modalSbUrl").value.trim().replace(/\/+$/, "");
        const anonKey = document.getElementById("modalSbKey").value.trim();
        if (!url || !anonKey) {
          showToast("URL dan Anon Key wajib diisi.");
          return false;
        }
        localStorage.setItem(SUPABASE_CFG_KEY, JSON.stringify({ url, anonKey }));
        await initSupabaseClient();
        showToast("Konfigurasi Supabase disimpan.");
        return true;
      }
    );
  }

  function formatAuthError(err, isSignup) {
    const msg = String(err?.message || "");
    const lower = msg.toLowerCase();
    if (err?.status === 429 || lower.includes("security purposes") || lower.includes("rate limit")) {
      return "Terlalu banyak percobaan. Tunggu ~1 menit lalu coba lagi.";
    }
    if (
      isSignup &&
      (lower.includes("already registered") ||
        lower.includes("duplicate") ||
        err?.status === 500)
    ) {
      return "Email ini sudah terdaftar. Silakan pindah ke tab 'Masuk' (dan cek email konfirmasi jika belum aktif).";
    }
    if (lower.includes("email not confirmed")) {
      return "Email belum dikonfirmasi. Cek inbox/Spam Gmail, atau matikan 'Confirm email' di Supabase Auth.";
    }
    if (lower.includes("invalid login credentials")) {
      return "Email atau password salah.";
    }
    return msg || "Terjadi kesalahan. Coba lagi.";
  }

  function openAuthModal() {
    let mode = "login";
    openModal(
      "Masuk / Daftar Cloud",
      `
        <div class="auth-tabs">
          <button type="button" class="auth-tab active" data-auth-mode="login">Masuk</button>
          <button type="button" class="auth-tab" data-auth-mode="signup">Daftar Baru</button>
        </div>
        <div class="form-group">
          <label for="modalAuthEmail">Email</label>
          <input type="email" id="modalAuthEmail" placeholder="nama@email.com" required />
        </div>
        <div class="form-group">
          <label for="modalAuthPassword">Password (min. 6 karakter)</label>
          <input type="password" id="modalAuthPassword" minlength="6" placeholder="••••••" required />
        </div>
      `,
      async () => {
        const email = document.getElementById("modalAuthEmail").value.trim();
        const password = document.getElementById("modalAuthPassword").value;
        if (!email || password.length < 6) {
          setModalFeedback("Email valid dan password minimal 6 karakter wajib diisi.");
          return false;
        }
        if (mode === "signup") {
          const { data, error } = await sbClient.auth.signUp({ email, password });
          if (error) {
            setModalFeedback(formatAuthError(error, true));
            return false;
          }
          if (!data.session) {
            showToast(
              "Akun dibuat! Cek email untuk konfirmasi, atau matikan Confirm Email di Supabase."
            );
            return true;
          }
          sbUser = data.session.user;
          await loadFromCloud(false);
          startRealtimeSubscription();
          showToast("Akun dibuat & terhubung ke cloud!");
          return true;
        }
        const { data, error } = await sbClient.auth.signInWithPassword({
          email,
          password,
        });
        if (error) {
          setModalFeedback(formatAuthError(error, false));
          return false;
        }
        sbUser = data.user;
        await loadFromCloud(false);
        startRealtimeSubscription();
        showToast("Berhasil masuk ke cloud!");
        return true;
      },
      "Masuk"
    );

    el.modalBody.querySelectorAll("[data-auth-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mode = btn.dataset.authMode;
        setModalFeedback("");
        if (el.modalSaveBtn) {
          el.modalSaveBtn.textContent = mode === "signup" ? "Daftar" : "Masuk";
        }
        el.modalBody.querySelectorAll("[data-auth-mode]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
      });
    });
  }

  // Initialize
  function init() {
    applyTheme(state.theme);
    el.monthFilter.value = getCurrentMonthISO();
    el.txDate.value = getTodayISO();
    syncTypeFields("expense");
    populateCategoryFilter();
    bindEvents();
    renderAll();
    initSupabaseClient();

    if (typeof document !== "undefined" && document.addEventListener) {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && sbClient && sbUser) {
          loadFromCloud(true);
        }
      });
    }

    if (
      typeof navigator !== "undefined" &&
      "serviceWorker" in navigator &&
      typeof location !== "undefined" &&
      location.protocol.startsWith("http")
    ) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  init();
})();
