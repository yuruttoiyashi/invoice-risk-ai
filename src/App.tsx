import type { FormEvent, ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";

type InvoiceStatus = "未払い" | "支払済み" | "確認中";
type RiskLevel = "低" | "中" | "高" | null;

type Invoice = {
  id: number;
  vendor: string;
  amount: number;
  due_date: string;
  category: string;
  status: InvoiceStatus;
  memo: string;
  risk_level: RiskLevel;
  ai_summary: string | null;
  ai_next_action: string | null;
  ai_analyzed_at: string | null;
  created_at: string;
  updated_at: string;
};

type InvoiceForm = {
  vendor: string;
  amount: string;
  due_date: string;
  category: string;
  status: InvoiceStatus;
  memo: string;
};

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

const emptyForm: InvoiceForm = {
  vendor: "",
  amount: "",
  due_date: "",
  category: "仕入・外注費",
  status: "未払い",
  memo: "",
};

const statusOptions: InvoiceStatus[] = ["未払い", "確認中", "支払済み"];

const categoryOptions = [
  "仕入・外注費",
  "通信費",
  "水道光熱費",
  "消耗品費",
  "広告宣伝費",
  "交通費",
  "その他",
];

function yen(value: number) {
  return new Intl.NumberFormat("ja-JP", {
    style: "currency",
    currency: "JPY",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function getDaysLeft(dueDate: string) {
  const today = new Date();
  const due = new Date(`${dueDate}T00:00:00`);

  today.setHours(0, 0, 0, 0);

  return Math.ceil((due.getTime() - today.getTime()) / 86400000);
}

function riskClass(level: RiskLevel) {
  if (level === "高") return "bg-rose-100 text-rose-700 border-rose-200";
  if (level === "中") return "bg-amber-100 text-amber-700 border-amber-200";
  if (level === "低") return "bg-emerald-100 text-emerald-700 border-emerald-200";

  return "bg-slate-100 text-slate-600 border-slate-200";
}

function statusClass(status: InvoiceStatus) {
  if (status === "未払い") {
    return "border-rose-400/40 text-rose-100 bg-rose-500/10";
  }

  if (status === "確認中") {
    return "border-amber-400/40 text-amber-100 bg-amber-500/10";
  }

  return "border-emerald-400/40 text-emerald-100 bg-emerald-500/10";
}

export default function App() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [form, setForm] = useState<InvoiceForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  const stats = useMemo(() => {
    const unpaid = invoices.filter((item) => item.status !== "支払済み");

    const overdue = unpaid.filter((item) => getDaysLeft(item.due_date) < 0);

    const dueSoon = unpaid.filter((item) => {
      const days = getDaysLeft(item.due_date);
      return days >= 0 && days <= 7;
    });

    const highRisk = invoices.filter((item) => item.risk_level === "高");

    return {
      totalAmount: invoices.reduce((sum, item) => sum + Number(item.amount), 0),
      unpaidAmount: unpaid.reduce((sum, item) => sum + Number(item.amount), 0),
      unpaidCount: unpaid.length,
      overdueCount: overdue.length,
      dueSoonCount: dueSoon.length,
      highRiskCount: highRisk.length,
    };
  }, [invoices]);

  async function fetchInvoices() {
    setLoading(true);
    setMessage("");

    try {
      const res = await fetch(`${API_BASE}/api/invoices`);

      if (!res.ok) {
        throw new Error("データ取得に失敗しました。");
      }

      const data = (await res.json()) as Invoice[];
      setInvoices(data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "エラーが発生しました。");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchInvoices();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!form.vendor.trim()) {
      setMessage("取引先名を入力してください。");
      return;
    }

    if (!form.amount || Number(form.amount) <= 0) {
      setMessage("金額を正しく入力してください。");
      return;
    }

    if (!form.due_date) {
      setMessage("支払期限を入力してください。");
      return;
    }

    const payload = {
      ...form,
      vendor: form.vendor.trim(),
      memo: form.memo.trim(),
      amount: Number(form.amount),
    };

    try {
      const url = editingId
        ? `${API_BASE}/api/invoices/${editingId}`
        : `${API_BASE}/api/invoices`;

      const res = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.message || "保存に失敗しました。");
      }

      setForm(emptyForm);
      setEditingId(null);

      await fetchInvoices();

      setMessage(editingId ? "更新しました。" : "登録しました。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存中にエラーが発生しました。");
    }
  }

  function startEdit(invoice: Invoice) {
    setEditingId(invoice.id);

    setForm({
      vendor: invoice.vendor,
      amount: String(invoice.amount),
      due_date: invoice.due_date,
      category: invoice.category,
      status: invoice.status,
      memo: invoice.memo || "",
    });

    window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
  }

  async function deleteInvoice(id: number) {
    const ok = window.confirm("この請求データを削除しますか？");

    if (!ok) return;

    try {
      const res = await fetch(`${API_BASE}/api/invoices/${id}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        throw new Error("削除に失敗しました。");
      }

      await fetchInvoices();

      setMessage("削除しました。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "削除中にエラーが発生しました。");
    }
  }

  async function analyzeInvoice(id: number) {
    setAnalyzingId(id);
    setMessage("");

    try {
      const res = await fetch(`${API_BASE}/api/invoices/${id}/analyze`, {
        method: "POST",
      });

      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.message || "AI分析に失敗しました。");
      }

      await fetchInvoices();

      setMessage("AI分析が完了しました。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "AI分析中にエラーが発生しました。");
    } finally {
      setAnalyzingId(null);
    }
  }

  function exportCsv() {
    const header = [
      "ID",
      "取引先",
      "金額",
      "支払期限",
      "カテゴリ",
      "ステータス",
      "AIリスク",
      "AI要約",
      "次の対応",
      "メモ",
    ];

    const rows = invoices.map((item) => [
      item.id,
      item.vendor,
      item.amount,
      item.due_date,
      item.category,
      item.status,
      item.risk_level || "",
      item.ai_summary || "",
      item.ai_next_action || "",
      item.memo || "",
    ]);

    const csv = [header, ...rows]
      .map((row) =>
        row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","),
      )
      .join("\n");

    const blob = new Blob(["\ufeff" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;
    a.download = "invoice-risk-ai.csv";
    a.click();

    URL.revokeObjectURL(url);
  }

  return (
    <main className="min-h-screen w-full overflow-x-hidden bg-slate-950 text-slate-100">
      <section className="mx-auto max-w-7xl px-5 py-8">
        <div className="mb-8 rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 to-slate-800 p-6 shadow-2xl">
          <p className="mb-2 text-sm font-semibold text-cyan-300">
            Cloudflare Workers AI × D1
          </p>

          <h1 className="text-3xl font-bold tracking-tight md:text-5xl">
            Invoice Risk AI
          </h1>

          <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-300 md:text-base">
            請求書・支払予定を管理し、Workers AIで支払遅延・高額支出・確認漏れリスクを判定する経理業務改善アプリです。
          </p>
        </div>

        {message && (
          <div className="mb-6 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-100">
            {message}
          </div>
        )}

        <div className="mb-8 grid gap-4 md:grid-cols-3 lg:grid-cols-6">
          <StatCard title="登録金額合計" value={yen(stats.totalAmount)} />
          <StatCard title="未払い金額" value={yen(stats.unpaidAmount)} />
          <StatCard title="未払い件数" value={`${stats.unpaidCount}件`} />
          <StatCard title="期限超過" value={`${stats.overdueCount}件`} danger />
          <StatCard title="7日以内期限" value={`${stats.dueSoonCount}件`} warn />
          <StatCard title="AI高リスク" value={`${stats.highRiskCount}件`} danger />
        </div>

        <div className="grid gap-6 lg:grid-cols-[420px_minmax(0,1fr)]">
          <section className="rounded-3xl border border-slate-800 bg-slate-900 p-5 shadow-xl">
            <h2 className="mb-4 text-xl font-bold">
              {editingId ? "請求データを編集" : "請求データを登録"}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <Label title="取引先">
                <input
                  className="input"
                  value={form.vendor}
                  onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                  placeholder="例：株式会社サンプル"
                />
              </Label>

              <Label title="金額">
                <input
                  className="input"
                  type="number"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  placeholder="例：120000"
                />
              </Label>

              <Label title="支払期限">
                <input
                  className="input"
                  type="date"
                  value={form.due_date}
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                />
              </Label>

              <Label title="カテゴリ">
                <select
                  className="input"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  {categoryOptions.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </Label>

              <Label title="ステータス">
                <select
                  className="input"
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as InvoiceStatus })
                  }
                >
                  {statusOptions.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </Label>

              <Label title="メモ">
                <textarea
                  className="input min-h-24 resize-y"
                  value={form.memo}
                  onChange={(e) => setForm({ ...form, memo: e.target.value })}
                  placeholder="例：請求書到着済み。上長確認待ち。"
                />
              </Label>

              <div className="flex gap-3">
                <button className="btn-primary flex-1" type="submit">
                  {editingId ? "更新する" : "登録する"}
                </button>

                {editingId && (
                  <button className="btn-secondary" type="button" onClick={cancelEdit}>
                    取消
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="min-w-0 overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 p-5 shadow-xl">
            <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-xl font-bold">請求・支払予定一覧</h2>
                <p className="text-sm text-slate-400">
                  AI分析ボタンで、リスク理由と次の対応を自動生成します。
                </p>
              </div>

              <div className="flex shrink-0 gap-2">
                <button className="btn-secondary" onClick={exportCsv}>
                  CSV出力
                </button>

                <button className="btn-secondary" onClick={() => window.print()}>
                  印刷
                </button>
              </div>
            </div>

            {loading ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-300">
                読み込み中...
              </div>
            ) : invoices.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-300">
                まだデータがありません。左のフォームから登録してください。
              </div>
            ) : (
              <div className="max-w-full overflow-x-auto">
                <table className="w-full min-w-[1180px] table-fixed border-separate border-spacing-y-3">
                  <colgroup>
                    <col className="w-[220px]" />
                    <col className="w-[120px]" />
                    <col className="w-[120px]" />
                    <col className="w-[110px]" />
                    <col className="w-[110px]" />
                    <col className="w-[360px]" />
                    <col className="w-[160px]" />
                  </colgroup>

                  <thead>
                    <tr className="text-left text-xs text-slate-400">
                      <th className="px-3 whitespace-nowrap">取引先</th>
                      <th className="px-3 whitespace-nowrap">金額</th>
                      <th className="px-3 whitespace-nowrap">期限</th>
                      <th className="px-3 whitespace-nowrap">状態</th>
                      <th className="px-3 whitespace-nowrap">AIリスク</th>
                      <th className="px-3 whitespace-nowrap">AIコメント</th>
                      <th className="px-3 whitespace-nowrap">操作</th>
                    </tr>
                  </thead>

                  <tbody>
                    {invoices.map((invoice) => {
                      const daysLeft = getDaysLeft(invoice.due_date);

                      return (
                        <tr key={invoice.id} className="rounded-2xl bg-slate-950">
                          <td className="rounded-l-2xl px-3 py-4 align-top">
                            <div className="font-semibold text-white">
                              {invoice.vendor}
                            </div>

                            <div className="mt-1 text-xs text-slate-500">
                              {invoice.category}
                            </div>

                            {invoice.memo && (
                              <div className="mt-2 line-clamp-2 text-xs leading-5 text-slate-400">
                                {invoice.memo}
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-4 align-top font-semibold whitespace-nowrap">
                            {yen(invoice.amount)}
                          </td>

                          <td className="px-3 py-4 align-top whitespace-nowrap">
                            <div>{invoice.due_date}</div>

                            <div
                              className={`mt-1 text-xs ${
                                daysLeft < 0
                                  ? "text-rose-300"
                                  : daysLeft <= 7
                                    ? "text-amber-300"
                                    : "text-slate-400"
                              }`}
                            >
                              {daysLeft < 0
                                ? `${Math.abs(daysLeft)}日超過`
                                : `あと${daysLeft}日`}
                            </div>
                          </td>

                          <td className="px-3 py-4 align-top whitespace-nowrap">
                            <span
                              className={`inline-flex min-w-[76px] items-center justify-center rounded-full border px-3 py-1 text-xs whitespace-nowrap ${statusClass(
                                invoice.status,
                              )}`}
                            >
                              {invoice.status}
                            </span>
                          </td>

                          <td className="px-3 py-4 align-top whitespace-nowrap">
                            <span
                              className={`inline-flex min-w-[72px] items-center justify-center rounded-full border px-3 py-1 text-xs whitespace-nowrap ${riskClass(
                                invoice.risk_level,
                              )}`}
                            >
                              {invoice.risk_level || "未分析"}
                            </span>
                          </td>

                          <td className="px-3 py-4 align-top text-sm text-slate-300">
                            {invoice.ai_summary ? (
                              <div className="space-y-2 leading-6">
                                <p className="line-clamp-3">{invoice.ai_summary}</p>

                                {invoice.ai_next_action && (
                                  <p className="line-clamp-3 text-cyan-200">
                                    <span className="font-semibold">次の対応：</span>
                                    {invoice.ai_next_action}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-500">AI分析なし</span>
                            )}
                          </td>

                          <td className="rounded-r-2xl px-3 py-4 align-top">
                            <div className="flex flex-wrap gap-2">
                              <button
                                className="btn-mini bg-cyan-500 text-slate-950"
                                onClick={() => analyzeInvoice(invoice.id)}
                                disabled={analyzingId === invoice.id}
                              >
                                {analyzingId === invoice.id ? "分析中" : "AI分析"}
                              </button>

                              <button
                                className="btn-mini bg-slate-700 text-white"
                                onClick={() => startEdit(invoice)}
                              >
                                編集
                              </button>

                              <button
                                className="btn-mini bg-rose-600 text-white"
                                onClick={() => deleteInvoice(invoice.id)}
                              >
                                削除
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </section>
    </main>
  );
}

function StatCard({
  title,
  value,
  danger,
  warn,
}: {
  title: string;
  value: string;
  danger?: boolean;
  warn?: boolean;
}) {
  return (
    <div
      className={`rounded-3xl border p-4 shadow-xl ${
        danger
          ? "border-rose-500/30 bg-rose-500/10"
          : warn
            ? "border-amber-500/30 bg-amber-500/10"
            : "border-slate-800 bg-slate-900"
      }`}
    >
      <p className="text-xs text-slate-400">{title}</p>
      <p className="mt-2 text-xl font-bold">{value}</p>
    </div>
  );
}

function Label({ title, children }: { title: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-slate-300">
        {title}
      </span>
      {children}
    </label>
  );
}