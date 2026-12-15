import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";

const WALLETS = ["Tunai", "QRIS / E-Wallet", "Transfer Bank"] as const;

const WALLET_ALIASES: Array<{ wallet: (typeof WALLETS)[number]; words: string[] }> = [
  {
    wallet: "QRIS / E-Wallet",
    words: ["qris", "dana", "gopay", "ovo", "shopeepay", "ewallet", "e-wallet", "linkaja"],
  },
  {
    wallet: "Transfer Bank",
    words: ["bank", "transfer", "tf", "bca", "bri", "bni", "mandiri", "bsi", "seabank", "jago", "rekening", "atm"],
  },
  {
    wallet: "Tunai",
    words: ["tunai", "cash", "kontan"],
  },
];

const EXPENSE_KEYWORDS: Array<{ category: string; words: string[] }> = [
  {
    category: "Makan & Minum",
    words: [
      "makan", "minum", "nasi", "ayam", "mie", "bakso", "soto", "sate", "warteg",
      "geprek", "kopi", "ngopi", "teh", "es", "boba", "sarapan", "maksi", "malam",
      "lauk", "gorengan", "snack", "roti", "minuman", "air", "galon", "kantin",
    ],
  },
  {
    category: "Transportasi",
    words: [
      "bensin", "pertalite", "pertamax", "solar", "bbm", "ojol", "gojek", "grab",
      "maxim", "parkir", "tol", "bus", "kereta", "angkot", "servis", "oli", "tambal",
    ],
  },
  {
    category: "Tagihan & Kuota",
    words: [
      "kuota", "pulsa", "paket", "internet", "wifi", "listrik", "token", "pln",
      "pdam", "air", "iuran", "gas", "lpg", "tagihan", "cicilan", "spotify", "netflix",
    ],
  },
  {
    category: "Kos / Rumah",
    words: ["kos", "kost", "kontrakan", "sewa", "kamar", "laundry"],
  },
  {
    category: "Belanja Harian",
    words: [
      "belanja", "sabun", "shampoo", "odol", "detergen", "indomaret", "alfamart",
      "plastik", "tisu", "parfum", "skincare", "baju", "celana", "sepatu",
    ],
  },
  {
    category: "Kerja / PKL / Kuliah",
    words: [
      "pkl", "kuliah", "kerja", "print", "fotokopi", "fotocopy", "jilid", "kertas",
      "pulpen", "buku", "alat", "atk", "tugas", "laporan", "materai",
    ],
  },
  {
    category: "Kesehatan",
    words: ["obat", "dokter", "klinik", "apotek", "vitamin", "sakit", "periksa"],
  },
  {
    category: "Hiburan & Nongkrong",
    words: ["nongkrong", "cafe", "kafe", "nonton", "bioskop", "game", "topup", "jajan"],
  },
  {
    category: "Tabungan",
    words: ["tabung", "tabungan", "nabung", "simpan", "investasi", "emas", "reksadana"],
  },
];

const INCOME_KEYWORDS: Array<{ category: string; words: string[] }> = [
  { category: "Gaji / Honor", words: ["gaji", "honor", "upah", "uang makan", "transport pkl"] },
  { category: "Uang Saku", words: ["saku", "ortu", "orang tua", "kiriman", "bulanan", "jajan"] },
  { category: "Freelance / Proyek", words: ["freelance", "proyek", "project", "desain", "jasa", "jualan"] },
  { category: "Bonus / Hadiah", words: ["bonus", "hadiah", "thr", "cashback", "rejeki"] },
  { category: "Pengembalian Hutang", words: ["hutang", "piutang", "balikin", "bayar utang"] },
];

function getTodayWitaISO(): string {
  // UTC+8 (WITA)
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

function formatRupiah(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  return `${sign}Rp${Math.abs(Math.round(amount)).toLocaleString("id-ID")}`;
}

async function sbFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

async function sendTelegram(chatId: number, text: string): Promise<void> {
  if (!BOT_TOKEN) return;
  await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
    }),
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function parseAmountToken(raw: string): number | null {
  const clean = raw.toLowerCase().trim();
  const match = clean.match(/^(\d+(?:[.,]\d+)?)(jt|juta|rb|ribu|k)?$/);
  if (!match) return null;

  let numStr = match[1];
  const unit = match[2] ?? "";

  if (unit) {
    // 1.5jt or 1,5jt -> 1500000
    numStr = numStr.replace(",", ".");
    const num = Number(numStr);
    if (!Number.isFinite(num) || num <= 0) return null;
    if (unit === "jt" || unit === "juta") return Math.round(num * 1_000_000);
    return Math.round(num * 1_000);
  }

  // Plain digits like 15.000 or 15,000 or 15000
  if (/^\d{1,3}([.,]\d{3})+$/.test(numStr)) {
    const val = Number(numStr.replace(/[.,]/g, ""));
    return val > 0 ? val : null;
  }
  const val = Number(numStr.replace(/[.,]/g, ""));
  return Number.isFinite(val) && val > 0 ? Math.round(val) : null;
}

function detectCategory(type: "income" | "expense", text: string): string {
  const lower = text.toLowerCase();
  const table = type === "income" ? INCOME_KEYWORDS : EXPENSE_KEYWORDS;
  for (const item of table) {
    if (item.words.some((w) => lower.includes(w))) {
      return item.category;
    }
  }
  return "Lainnya";
}

function findWalletTokens(words: string[]): Array<{ idx: number; wallet: (typeof WALLETS)[number] }> {
  const hits: Array<{ idx: number; wallet: (typeof WALLETS)[number] }> = [];
  words.forEach((w, idx) => {
    const clean = w.toLowerCase().replace(/[^a-z0-9-]/g, "");
    for (const entry of WALLET_ALIASES) {
      if (entry.words.includes(clean)) {
        hits.push({ idx, wallet: entry.wallet });
        break;
      }
    }
  });
  return hits;
}

type ParsedTx =
  | {
      type: "transfer";
      amount: number;
      fromMethod: (typeof WALLETS)[number];
      toMethod: (typeof WALLETS)[number];
      note: string;
    }
  | {
      type: "income" | "expense";
      amount: number;
      method: (typeof WALLETS)[number];
      category: string;
      note: string;
    };

function parseMessage(text: string): ParsedTx | null {
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith("/")) return null;

  const tokens = trimmed.split(/\s+/);
  let amount: number | null = null;
  let amountIdx = -1;

  for (let i = 0; i < tokens.length; i += 1) {
    const parsed = parseAmountToken(tokens[i]);
    if (parsed !== null && parsed >= 100) {
      amount = parsed;
      amountIdx = i;
      break;
    }
  }

  if (!amount) return null;

  const firstLower = tokens[0].toLowerCase();
  let type: "income" | "expense" | "transfer" = "expense";
  const usedIndices = new Set<number>([amountIdx]);

  if (["masuk", "pemasukan", "terima", "dapat", "in", "+"].includes(firstLower)) {
    type = "income";
    usedIndices.add(0);
  } else if (["keluar", "pengeluaran", "beli", "bayar", "jajan", "out", "-"].includes(firstLower)) {
    type = "expense";
    usedIndices.add(0);
  } else if (["pindah", "transfer", "tf", "topup", "tarik"].includes(firstLower)) {
    type = "transfer";
    usedIndices.add(0);
  } else {
    const lowerAll = trimmed.toLowerCase();
    if (/\b(gaji|honor|uang saku|bonus|freelance|kiriman)\b/.test(lowerAll)) {
      type = "income";
    }
  }

  const walletHits = findWalletTokens(tokens);

  if (type === "transfer" && walletHits.length >= 2) {
    usedIndices.add(walletHits[0].idx);
    usedIndices.add(walletHits[1].idx);
    const noteTokens = tokens.filter((t, i) => {
      if (usedIndices.has(i)) return false;
      const lw = t.toLowerCase();
      return lw !== "ke" && lw !== "dari";
    });
    return {
      type: "transfer",
      amount,
      fromMethod: walletHits[0].wallet,
      toMethod: walletHits[1].wallet,
      note: noteTokens.join(" ").trim(),
    };
  }

  // Fallback to expense if user typed "transfer" without 2 distinct wallets
  if (type === "transfer") type = "expense";

  let method: (typeof WALLETS)[number] = "Tunai";
  if (walletHits.length >= 1) {
    method = walletHits[0].wallet;
    usedIndices.add(walletHits[0].idx);
  }

  const noteTokens = tokens.filter((_, i) => !usedIndices.has(i));
  const note = noteTokens.join(" ").trim();
  const category = detectCategory(type, note || trimmed);

  return {
    type,
    amount,
    method,
    category,
    note,
  };
}

async function getWalletSummaryText(userId: string): Promise<string> {
  const res = await sbFetch(
    `transactions?user_id=eq.${userId}&select=type,amount,method,from_method,to_method`
  );
  if (!res.ok) return "";
  const rows = (await res.json()) as Array<{
    type: string;
    amount: number;
    method: string | null;
    from_method: string | null;
    to_method: string | null;
  }>;

  const balances: Record<string, number> = {
    Tunai: 0,
    "QRIS / E-Wallet": 0,
    "Transfer Bank": 0,
  };

  for (const tx of rows) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === "income") {
      const w = tx.method && wIn(balances, tx.method) ? tx.method : "Tunai";
      balances[w] += amt;
    } else if (tx.type === "expense") {
      const w = tx.method && wIn(balances, tx.method) ? tx.method : "Tunai";
      balances[w] -= amt;
    } else if (tx.type === "transfer") {
      if (tx.from_method && wIn(balances, tx.from_method)) balances[tx.from_method] -= amt;
      if (tx.to_method && wIn(balances, tx.to_method)) balances[tx.to_method] += amt;
    }
  }

  const total =
    balances["Tunai"] + balances["QRIS / E-Wallet"] + balances["Transfer Bank"];

  return [
    "<b>Saldomu sekarang:</b>",
    `• Tunai: <b>${formatRupiah(balances["Tunai"])}</b>`,
    `• QRIS / E-Wallet: <b>${formatRupiah(balances["QRIS / E-Wallet"])}</b>`,
    `• Transfer Bank: <b>${formatRupiah(balances["Transfer Bank"])}</b>`,
    `• Total Bersih: <b>${formatRupiah(total)}</b>`,
  ].join("\n");
}

function wIn(obj: Record<string, number>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

const HELP_TEXT = [
  "<b>DompetKu Bot</b> — Catat keuangan langsung dari Telegram!",
  "",
  "<b>Contoh format chat:</b>",
  "• <code>keluar qris 15k ayam geprek</code>",
  "• <code>makan siang 18rb</code> <i>(otomatis Tunai)</i>",
  "• <code>masuk bank 500rb gaji pkl</code>",
  "• <code>pindah bank ke qris 100k topup</code>",
  "",
  "<b>Perintah lain:</b>",
  "• /saldo — Cek saldo per dompet",
  "• /batal — Hapus transaksi terakhir",
  "• /link KODE — Hubungkan akun web DompetKu",
  "• /unlink — Putuskan koneksi Telegram",
].join("\n");

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("OK", { status: 200 });
  }

  if (WEBHOOK_SECRET) {
    const hdr = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
    if (hdr !== WEBHOOK_SECRET) {
      return new Response("Unauthorized", { status: 401 });
    }
  }

  try {
    const update = await req.json();
    const message = update?.message;
    const chatId = message?.chat?.id as number | undefined;
    const text = (message?.text as string | undefined)?.trim() ?? "";
    const username = (message?.from?.username as string | undefined) ?? "";

    if (!chatId || !text) {
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // Handle /start CODE or /link CODE
    const linkMatch = text.match(/^\/(?:start|link)(?:@\w+)?\s+([A-Za-z0-9]{4,12})$/);
    if (linkMatch) {
      const code = linkMatch[1].toUpperCase();
      const codeRes = await sbFetch(
        `telegram_link_codes?code=eq.${encodeURIComponent(code)}&select=code,user_id,expires_at`
      );
      const codes = await codeRes.json();
      const found = Array.isArray(codes) ? codes[0] : null;

      if (!found || new Date(found.expires_at).getTime() < Date.now()) {
        await sendTelegram(
          chatId,
          "❌ Kode tidak ditemukan atau sudah kedaluwarsa. Buat kode baru di web DompetKu → tombol <b>Telegram</b>."
        );
        return new Response(JSON.stringify({ ok: true }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      // Remove existing link for this user or chat, then insert new
      await sbFetch(`telegram_links?user_id=eq.${found.user_id}`, { method: "DELETE" });
      await sbFetch(`telegram_links?telegram_chat_id=eq.${chatId}`, { method: "DELETE" });
      await sbFetch("telegram_links", {
        method: "POST",
        body: JSON.stringify({
          telegram_chat_id: chatId,
          user_id: found.user_id,
          telegram_username: username || null,
        }),
      });
      await sbFetch(`telegram_link_codes?code=eq.${encodeURIComponent(code)}`, {
        method: "DELETE",
      });

      const summary = await getWalletSummaryText(found.user_id);
      await sendTelegram(
        chatId,
        `✅ <b>Telegram berhasil terhubung ke DompetKu!</b>\n\n${summary}\n\n${HELP_TEXT}`
      );
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    if (/^\/(?:start|help)(?:@\w+)?$/i.test(text)) {
      await sendTelegram(
        chatId,
        `${HELP_TEXT}\n\nJika belum terhubung, buka web <b>DompetKu</b> → klik <b>Telegram</b> untuk membuat kode pairing.`
      );
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // Lookup linked DompetKu user
    const linkRes = await sbFetch(
      `telegram_links?telegram_chat_id=eq.${chatId}&select=user_id`
    );
    const links = await linkRes.json();
    const userId = Array.isArray(links) && links[0]?.user_id ? links[0].user_id : null;

    if (!userId) {
      await sendTelegram(
        chatId,
        "⚠️ Akun Telegram ini belum terhubung.\nBuka web <b>DompetKu</b> → klik <b>Telegram → Buat Kode Hubungkan</b>, lalu kirim <code>/link KODE</code> ke sini."
      );
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    if (/^\/unlink(?:@\w+)?$/i.test(text)) {
      await sbFetch(`telegram_links?telegram_chat_id=eq.${chatId}`, { method: "DELETE" });
      await sendTelegram(chatId, "✅ Koneksi Telegram diputus dari akun DompetKu.");
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    if (/^\/saldo(?:@\w+)?$/i.test(text)) {
      const summary = await getWalletSummaryText(userId);
      await sendTelegram(chatId, summary || "Belum ada transaksi.");
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    if (/^\/(?:batal|hapus)(?:@\w+)?$/i.test(text)) {
      const lastRes = await sbFetch(
        `transactions?user_id=eq.${userId}&order=created_at.desc&limit=1&select=id,type,amount,category,note`
      );
      const lastRows = await lastRes.json();
      const last = Array.isArray(lastRows) ? lastRows[0] : null;
      if (!last) {
        await sendTelegram(chatId, "Tidak ada transaksi untuk dibatalkan.");
        return new Response(JSON.stringify({ ok: true }), {
          headers: { "Content-Type": "application/json" },
        });
      }
      await sbFetch(`transactions?id=eq.${last.id}`, { method: "DELETE" });
      const summary = await getWalletSummaryText(userId);
      await sendTelegram(
        chatId,
        `🗑 Transaksi terakhir dihapus: <b>${formatRupiah(last.amount)}</b> (${escapeHtml(
          last.note || last.category || last.type
        )})\n\n${summary}`
      );
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const parsed = parseMessage(text);
    if (!parsed) {
      await sendTelegram(
        chatId,
        "🤔 Format belum terbaca. Contoh:\n• <code>keluar qris 15k ayam geprek</code>\n• <code>masuk bank 200rb uang saku</code>\n• <code>pindah bank ke qris 100k topup</code>"
      );
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const row =
      parsed.type === "transfer"
        ? {
            id: crypto.randomUUID(),
            user_id: userId,
            type: "transfer",
            amount: parsed.amount,
            category: null,
            method: null,
            from_method: parsed.fromMethod,
            to_method: parsed.toMethod,
            date: getTodayWitaISO(),
            note: parsed.note,
            created_at: Date.now(),
          }
        : {
            id: crypto.randomUUID(),
            user_id: userId,
            type: parsed.type,
            amount: parsed.amount,
            category: parsed.category,
            method: parsed.method,
            from_method: null,
            to_method: null,
            date: getTodayWitaISO(),
            note: parsed.note,
            created_at: Date.now(),
          };

    const insertRes = await sbFetch("transactions", {
      method: "POST",
      body: JSON.stringify(row),
    });

    if (!insertRes.ok) {
      const errText = await insertRes.text();
      await sendTelegram(chatId, `❌ Gagal menyimpan: ${escapeHtml(errText)}`);
      return new Response(JSON.stringify({ ok: false }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const summary = await getWalletSummaryText(userId);
    const detail =
      parsed.type === "transfer"
        ? [
            "✅ <b>Pindah Saldo dicatat!</b>",
            `Dari: <b>${escapeHtml(parsed.fromMethod)}</b> → <b>${escapeHtml(parsed.toMethod)}</b>`,
            `Nominal: <b>${formatRupiah(parsed.amount)}</b>`,
            parsed.note ? `Catatan: ${escapeHtml(parsed.note)}` : "",
          ]
        : [
            `✅ <b>${parsed.type === "income" ? "Uang Masuk" : "Uang Keluar"} — ${escapeHtml(
              parsed.method
            )}</b>`,
            `Kategori: <b>${escapeHtml(parsed.category)}</b>`,
            `Nominal: <b>${formatRupiah(parsed.amount)}</b>`,
            parsed.note ? `Catatan: ${escapeHtml(parsed.note)}` : "",
          ];

    await sendTelegram(
      chatId,
      `${detail.filter(Boolean).join("\n")}\n\n${summary}\n\n<i>Salah catat? Balas /batal</i>`
    );

    return new Response(JSON.stringify({ ok: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("telegram-webhook error:", err);
    return new Response(JSON.stringify({ ok: false }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
});
