import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Check,
  FileUp,
  Loader2,
  Plus,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";
import type { FinanceEntry, FinanceEntryType } from "../types/project.ts";

interface FinanceLedgerPanelProps {
  entries: FinanceEntry[];
  onSaveEntry: (entry: FinanceEntry) => void;
  onDeleteEntry: (id: string) => void;
}

interface ParsedPdfEntry {
  title: string;
  amount: number;
  currency?: string;
  entryType: "expense" | "income";
  category?: string;
  dateIso?: string;
  note?: string;
}

export function FinanceLedgerPanel({
  entries,
  onSaveEntry,
  onDeleteEntry,
}: FinanceLedgerPanelProps) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<FinanceEntry["currency"]>("تومان");
  const [entryType, setEntryType] = useState<FinanceEntryType>("expense");
  const [category, setCategory] = useState("تولید موسیقی و استودیو");
  const [dateIso, setDateIso] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const [filterCurrency, setFilterCurrency] = useState<string>("all");

  // PDF statement import preview
  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const [pdfSummary, setPdfSummary] = useState("");
  const [pendingPdfRows, setPendingPdfRows] = useState<ParsedPdfEntry[]>([]);

  const handleManualAdd = () => {
    const num = Number(amount.replace(/,/g, ""));
    if (!title.trim() || !Number.isFinite(num) || num <= 0) return;
    onSaveEntry({
      id: `fin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      amount: num,
      currency,
      entryType,
      category: category.trim() || "سایر",
      dateIso,
      source: "manual",
      note: note.trim() || undefined,
      createdAt: Date.now(),
    });
    setTitle("");
    setAmount("");
    setNote("");
  };

  const handlePdfUpload = async (file: File | undefined) => {
    if (!file) return;
    setIsParsingPdf(true);
    setPdfError("");
    setPdfSummary("");
    setPendingPdfRows([]);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const str = typeof reader.result === "string" ? reader.result : "";
          const idx = str.indexOf(",");
          resolve(idx >= 0 ? str.slice(idx + 1) : str);
        };
        reader.onerror = () => reject(new Error("خطا در خواندن فایل PDF"));
        reader.readAsDataURL(file);
      });

      const res = await fetch("/api/finance/parse-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pdfBase64: base64,
          mimeType: file.type || "application/pdf",
          filename: file.name,
        }),
      });
      const data = (await res.json()) as {
        summaryFa?: string;
        entries?: ParsedPdfEntry[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "تحلیل PDF ناموفق بود.");
      setPdfSummary(data.summaryFa || "");
      setPendingPdfRows(Array.isArray(data.entries) ? data.entries : []);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "خطا در تحلیل PDF");
    } finally {
      setIsParsingPdf(false);
    }
  };

  const confirmPdfBatch = () => {
    const now = Date.now();
    pendingPdfRows.forEach((row, idx) => {
      const cur: FinanceEntry["currency"] =
        row.currency === "دلار" || row.currency === "یورو"
          ? row.currency
          : "تومان";
      onSaveEntry({
        id: `fin_pdf_${now}_${idx}`,
        title: row.title || `ردیف ${idx + 1}`,
        amount: Math.max(0, Number(row.amount) || 0),
        currency: cur,
        entryType: row.entryType === "income" ? "income" : "expense",
        category: row.category || "صورتحساب PDF",
        dateIso: row.dateIso || new Date().toISOString().slice(0, 10),
        source: "pdf_import",
        note: row.note,
        createdAt: now + idx,
      });
    });
    setPendingPdfRows([]);
    setPdfSummary("");
  };

  const totalsByCurrency = useMemo(() => {
    const out: Record<string, { income: number; expense: number }> = {
      تومان: { income: 0, expense: 0 },
      دلار: { income: 0, expense: 0 },
      یورو: { income: 0, expense: 0 },
    };
    entries.forEach((e) => {
      if (!out[e.currency]) out[e.currency] = { income: 0, expense: 0 };
      out[e.currency][e.entryType] += e.amount;
    });
    return out;
  }, [entries]);

  const chartData = useMemo(() => {
    const map = new Map<string, { cat: string; income: number; expense: number }>();
    entries
      .filter((e) => e.currency === (filterCurrency === "all" ? "تومان" : filterCurrency))
      .forEach((e) => {
        const cur = map.get(e.category) || {
          cat: e.category,
          income: 0,
          expense: 0,
        };
        cur[e.entryType] += e.amount;
        map.set(e.category, cur);
      });
    return Array.from(map.values()).slice(0, 8);
  }, [entries, filterCurrency]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (filterCurrency !== "all" && e.currency !== filterCurrency) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.note || "").toLowerCase().includes(q)
      );
    });
  }, [entries, search, filterCurrency]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <Wallet className="w-6 h-6 text-emerald-400" />
            <span>دفترچه مالی و تحلیل صورتحساب PDF</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            ثبت دستی، ثبت خودکار از طریق گفتگوی سارا، یا استخراج مستقیم تراکنش‌ها از فایل PDF بانکی و فاکتور.
          </p>
        </div>

        <label className="h-9 px-4 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs hover:bg-amber-300 cursor-pointer flex items-center gap-1.5">
          {isParsingPdf ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FileUp className="w-4 h-4" />
          )}
          <span>{isParsingPdf ? "در حال خواندن PDF..." : "ورود صورتحساب PDF"}</span>
          <input
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => void handlePdfUpload(e.target.files?.[0])}
          />
        </label>
      </div>

      {pdfError && (
        <div className="rounded-xl bg-rose-500/12 border border-rose-500/35 p-3 text-xs text-rose-200">
          {pdfError}
        </div>
      )}

      {/* Pending PDF Preview */}
      {pendingPdfRows.length > 0 && (
        <div className="portal-card-gold rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-amber-200">
                پیش‌نمایش تراکنش‌های استخراج‌شده از PDF ({pendingPdfRows.length.toLocaleString("fa-IR")} ردیف)
              </h2>
              {pdfSummary && (
                <p className="text-xs text-slate-300 mt-0.5">{pdfSummary}</p>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingPdfRows([])}
                className="h-8 px-3 rounded-lg bg-white/10 text-xs text-slate-200"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={confirmPdfBatch}
                className="h-8 px-4 rounded-lg bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>تایید و افزودن همه</span>
              </button>
            </div>
          </div>
          <div className="max-h-48 overflow-y-auto space-y-1.5">
            {pendingPdfRows.map((row, idx) => (
              <div
                key={idx}
                className="rounded-lg bg-black/35 px-3 py-2 flex items-center justify-between text-xs gap-3"
              >
                <span className="text-white truncate">{row.title}</span>
                <span
                  className={`font-mono font-bold tabular-nums shrink-0 ${
                    row.entryType === "income"
                      ? "text-emerald-300"
                      : "text-rose-300"
                  }`}
                >
                  {row.entryType === "income" ? "+" : "-"}
                  {Number(row.amount || 0).toLocaleString("fa-IR")}{" "}
                  {row.currency || "تومان"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Currency Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {(["تومان", "دلار", "یورو"] as FinanceEntry["currency"][]).map((cur) => {
          const stat = totalsByCurrency[cur] || { income: 0, expense: 0 };
          const net = stat.income - stat.expense;
          return (
            <div key={cur} className="portal-3d-card rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>خلاصه {cur}</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    net >= 0 ? "text-emerald-300" : "text-rose-300"
                  }`}
                >
                  خالص: {net.toLocaleString("fa-IR")}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="portal-subsurface rounded-xl p-2 flex items-center gap-1.5">
                  <ArrowUpCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="font-mono font-bold text-emerald-200 tabular-nums truncate">
                    {stat.income.toLocaleString("fa-IR")}
                  </span>
                </div>
                <div className="portal-subsurface rounded-xl p-2 flex items-center gap-1.5">
                  <ArrowDownCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="font-mono font-bold text-rose-200 tabular-nums truncate">
                    {stat.expense.toLocaleString("fa-IR")}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Add Manual Entry Form */}
        <div className="xl:col-span-5 portal-3d-card rounded-2xl p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-white">ثبت دستی هزینه یا درآمد</h2>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setEntryType("expense")}
              className={`h-9 rounded-xl border text-xs font-bold ${
                entryType === "expense"
                  ? "border-rose-400 bg-rose-500/20 text-rose-200"
                  : "border-white/12 text-slate-400"
              }`}
            >
              هزینه
            </button>
            <button
              type="button"
              onClick={() => setEntryType("income")}
              className={`h-9 rounded-xl border text-xs font-bold ${
                entryType === "income"
                  ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                  : "border-white/12 text-slate-400"
              }`}
            >
              درآمد
            </button>
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="شرح هزینه یا درآمد..."
            className="w-full h-9 px-3 rounded-xl bg-[#060f1b] border border-white/15 text-xs text-white placeholder:text-slate-500"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="مبلغ عددی"
              className="h-9 px-3 rounded-xl bg-[#060f1b] border border-white/15 text-xs text-white font-mono"
            />
            <select
              value={currency}
              onChange={(e) =>
                setCurrency(e.target.value as FinanceEntry["currency"])
              }
              className="h-9 px-2.5 rounded-xl bg-[#060f1b] border border-white/15 text-xs text-slate-200"
            >
              <option value="تومان">تومان</option>
              <option value="دلار">دلار</option>
              <option value="یورو">یورو</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="دسته‌بندی..."
              className="h-9 px-3 rounded-xl bg-[#060f1b] border border-white/15 text-xs text-white"
            />
            <input
              type="date"
              value={dateIso}
              onChange={(e) => setDateIso(e.target.value)}
              className="h-9 px-2.5 rounded-xl bg-[#060f1b] border border-white/15 text-xs text-slate-200 font-mono"
            />
          </div>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="یادداشت کوتاه (اختیاری)"
            className="w-full h-9 px-3 rounded-xl bg-[#060f1b] border border-white/15 text-xs text-white placeholder:text-slate-500"
          />
          <button
            type="button"
            onClick={handleManualAdd}
            disabled={!title.trim() || !amount}
            className="w-full h-10 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-xs hover:bg-emerald-300 disabled:opacity-40 flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>ثبت در دفترچه مالی</span>
          </button>
        </div>

        {/* Category Chart */}
        <div className="xl:col-span-7 portal-3d-card rounded-2xl p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-white">
            مقایسه درآمد و هزینه به تفکیک دسته‌بندی (
            {filterCurrency === "all" ? "تومان" : filterCurrency})
          </h2>
          {chartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              با ثبت اولین ردیف یا ورود فایل PDF، نمودار مالی به‌صورت زنده رسم می‌شود.
            </div>
          ) : (
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid
                    stroke="rgba(148,163,184,0.1)"
                    vertical={false}
                  />
                  <XAxis dataKey="cat" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                  <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#081421",
                      border: "1px solid rgba(16,185,129,0.4)",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="income" name="درآمد" fill="#10B981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expense" name="هزینه" fill="#EF4444" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Ledger Table */}
      <div className="portal-3d-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو در شرح یا دسته‌بندی..."
              className="w-full h-9 pr-9 pl-3 rounded-xl bg-[#060f1b] border border-white/15 text-xs text-white"
            />
          </div>
          <select
            value={filterCurrency}
            onChange={(e) => setFilterCurrency(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[#060f1b] border border-white/15 text-xs text-slate-200"
          >
            <option value="all">همه ارزها</option>
            <option value="تومان">تومان</option>
            <option value="دلار">دلار</option>
            <option value="یورو">یورو</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="text-slate-400 border-b border-white/10">
              <tr>
                <th className="py-2.5 px-2">شرح</th>
                <th className="py-2.5 px-2">دسته</th>
                <th className="py-2.5 px-2">منبع</th>
                <th className="py-2.5 px-2">تاریخ</th>
                <th className="py-2.5 px-2">مبلغ</th>
                <th className="py-2.5 px-2 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    ردیفی پیدا نشد.
                  </td>
                </tr>
              ) : (
                filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-2 font-bold text-white">
                      {entry.title}
                      {entry.note && (
                        <div className="text-[10px] font-normal text-slate-400">
                          {entry.note}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-slate-300">{entry.category}</td>
                    <td className="py-2.5 px-2 text-[11px] text-amber-300">
                      {entry.source === "sara_agent"
                        ? "سارا (هوش مصنوعی)"
                        : entry.source === "pdf_import"
                        ? "PDF"
                        : "دستی"}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-slate-400 tabular-nums">
                      {entry.dateIso}
                    </td>
                    <td
                      className={`py-2.5 px-2 font-mono font-bold tabular-nums ${
                        entry.entryType === "income"
                          ? "text-emerald-300"
                          : "text-rose-300"
                      }`}
                    >
                      {entry.entryType === "income" ? "+" : "-"}
                      {entry.amount.toLocaleString("fa-IR")} {entry.currency}
                    </td>
                    <td className="py-2.5 px-2">
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        className="p-1 text-slate-500 hover:text-rose-300"
                        aria-label="حذف سند مالی"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
