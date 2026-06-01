type D1RunResult = {
  meta: {
    last_row_id?: number | string;
    [key: string]: unknown;
  };
};

type D1AllResult<T> = {
  results: T[];
};

type D1PreparedStatement = {
  bind: (...values: unknown[]) => D1PreparedStatement;
  all: <T = unknown>() => Promise<D1AllResult<T>>;
  first: <T = unknown>() => Promise<T | null>;
  run: () => Promise<D1RunResult>;
};

type MiniD1Database = {
  prepare: (query: string) => D1PreparedStatement;
};

type MiniAi = {
  run: (model: string, input: unknown) => Promise<unknown>;
};

export interface Env {
  DB: MiniD1Database;
  AI: MiniAi;
}

type InvoiceStatus = "未払い" | "支払済み" | "確認中";
type RiskLevel = "低" | "中" | "高";

type InvoiceInput = {
  vendor?: string;
  amount?: number | string;
  due_date?: string;
  category?: string;
  status?: InvoiceStatus;
  memo?: string;
};

type Invoice = {
  id: number;
  vendor: string;
  amount: number;
  due_date: string;
  category: string;
  status: InvoiceStatus;
  memo: string;
  risk_level: RiskLevel | null;
  ai_summary: string | null;
  ai_next_action: string | null;
  ai_analyzed_at: string | null;
  created_at: string;
  updated_at: string;
};

type AiAnalysis = {
  risk_level: RiskLevel;
  summary: string;
  next_action: string;
};

const LIST_INVOICES_SQL = [
  "SELECT",
  "  id,",
  "  vendor,",
  "  amount,",
  "  due_date,",
  "  category,",
  "  status,",
  "  memo,",
  "  risk_level,",
  "  ai_summary,",
  "  ai_next_action,",
  "  ai_analyzed_at,",
  "  created_at,",
  "  updated_at",
  "FROM invoices",
  "ORDER BY",
  "  CASE status",
  "    WHEN '未払い' THEN 1",
  "    WHEN '確認中' THEN 2",
  "    WHEN '支払済み' THEN 3",
  "    ELSE 4",
  "  END,",
  "  due_date ASC,",
  "  id DESC",
].join("\n");

const GET_INVOICE_SQL = [
  "SELECT",
  "  id,",
  "  vendor,",
  "  amount,",
  "  due_date,",
  "  category,",
  "  status,",
  "  memo,",
  "  risk_level,",
  "  ai_summary,",
  "  ai_next_action,",
  "  ai_analyzed_at,",
  "  created_at,",
  "  updated_at",
  "FROM invoices",
  "WHERE id = ?",
].join("\n");

const INSERT_INVOICE_SQL = [
  "INSERT INTO invoices (",
  "  vendor,",
  "  amount,",
  "  due_date,",
  "  category,",
  "  status,",
  "  memo,",
  "  created_at,",
  "  updated_at",
  ") VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
].join("\n");

const UPDATE_INVOICE_SQL = [
  "UPDATE invoices",
  "SET",
  "  vendor = ?,",
  "  amount = ?,",
  "  due_date = ?,",
  "  category = ?,",
  "  status = ?,",
  "  memo = ?,",
  "  updated_at = ?",
  "WHERE id = ?",
].join("\n");

const UPDATE_AI_SQL = [
  "UPDATE invoices",
  "SET",
  "  risk_level = ?,",
  "  ai_summary = ?,",
  "  ai_next_action = ?,",
  "  ai_analyzed_at = ?,",
  "  updated_at = ?",
  "WHERE id = ?",
].join("\n");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: corsHeaders,
  });
}

function error(message: string, status = 400) {
  return json({ message }, status);
}

function nowIso() {
  return new Date().toISOString();
}

function normalizeStatus(value: unknown): InvoiceStatus {
  if (value === "支払済み" || value === "確認中" || value === "未払い") {
    return value;
  }
  return "未払い";
}

function cleanText(value: unknown, max = 1000) {
  return String(value ?? "").trim().slice(0, max);
}

function validateInput(input: InvoiceInput) {
  const vendor = cleanText(input.vendor, 120);
  const amount = Number(input.amount);
  const due_date = cleanText(input.due_date, 20);
  const category = cleanText(input.category || "その他", 80);
  const status = normalizeStatus(input.status);
  const memo = cleanText(input.memo, 1000);

  if (!vendor) {
    throw new Error("取引先名を入力してください。");
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("金額を正しく入力してください。");
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(due_date)) {
    throw new Error("支払期限は YYYY-MM-DD 形式で入力してください。");
  }

  return {
    vendor,
    amount,
    due_date,
    category,
    status,
    memo,
  };
}

async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new Error("JSONの読み取りに失敗しました。");
  }
}

async function getInvoice(env: Env, id: number) {
  return await env.DB.prepare(GET_INVOICE_SQL).bind(id).first<Invoice>();
}

function daysLeft(dueDate: string) {
  const today = new Date();
  const due = new Date(`${dueDate}T00:00:00`);
  today.setHours(0, 0, 0, 0);
  return Math.ceil((due.getTime() - today.getTime()) / 86400000);
}

function fallbackRisk(invoice: Invoice): AiAnalysis {
  const days = daysLeft(invoice.due_date);

  if (invoice.status !== "支払済み" && days < 0) {
    return {
      risk_level: "高",
      summary: "支払期限を過ぎている未払いデータです。早急な確認が必要です。",
      next_action: "請求書・承認状況を確認し、支払予定日を確定してください。",
    };
  }

  if (invoice.status !== "支払済み" && days <= 3) {
    return {
      risk_level: "高",
      summary: "支払期限が非常に近い未払いデータです。支払漏れリスクがあります。",
      next_action: "本日中に担当者へ確認し、支払処理の進捗を記録してください。",
    };
  }

  if (invoice.amount >= 100000 || invoice.status === "確認中") {
    return {
      risk_level: "中",
      summary: "金額または確認状況の面で注意が必要なデータです。",
      next_action: "承認者・請求書原本・支払予定日を確認してください。",
    };
  }

  return {
    risk_level: "低",
    summary: "現時点で大きな支払遅延リスクは低いと考えられます。",
    next_action: "期限前に通常の支払確認を行ってください。",
  };
}

function parseAiJson(text: string): AiAnalysis | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;

  try {
    const parsed = JSON.parse(match[0]) as {
      risk_level?: string;
      summary?: string;
      next_action?: string;
    };

    if (
      parsed.risk_level !== "低" &&
      parsed.risk_level !== "中" &&
      parsed.risk_level !== "高"
    ) {
      return null;
    }

    return {
      risk_level: parsed.risk_level,
      summary: cleanText(parsed.summary, 800),
      next_action: cleanText(parsed.next_action, 800),
    };
  } catch {
    return null;
  }
}

function getAiResponseText(aiResult: unknown) {
  if (typeof aiResult === "string") return aiResult;

  if (aiResult && typeof aiResult === "object") {
    const result = aiResult as {
      response?: unknown;
      result?: unknown;
      text?: unknown;
    };

    if (typeof result.response === "string") return result.response;
    if (typeof result.text === "string") return result.text;
    if (typeof result.result === "string") return result.result;
  }

  return "";
}

async function analyzeWithAi(env: Env, invoice: Invoice): Promise<AiAnalysis> {
  const rule = fallbackRisk(invoice);

  const messages = [
    {
      role: "system",
      content:
        "あなたは日本語で回答する経理業務アシスタントです。支払漏れ、期限超過、高額支出、確認待ちリスクを簡潔に判定します。",
    },
    {
      role: "user",
      content: `
以下の請求・支払予定データを分析してください。

今日: ${new Date().toISOString().slice(0, 10)}
取引先: ${invoice.vendor}
金額: ${invoice.amount}円
支払期限: ${invoice.due_date}
カテゴリ: ${invoice.category}
ステータス: ${invoice.status}
メモ: ${invoice.memo || "なし"}

必ず次のJSONのみで返してください。
{
  "risk_level": "低 または 中 または 高",
  "summary": "リスク理由を80文字以内で説明",
  "next_action": "次に取るべき対応を80文字以内で提案"
}
`,
    },
  ];

  try {
    const aiResult = await env.AI.run("@cf/meta/llama-3.2-3b-instruct", {
      messages,
      max_tokens: 500,
      temperature: 0.2,
    });

    const aiText = getAiResponseText(aiResult);
    const parsed = parseAiJson(aiText);

    return parsed || rule;
  } catch {
    return rule;
  }
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path === "/api/health") {
        return json({
          ok: true,
          app: "Invoice Risk AI",
          time: nowIso(),
        });
      }

      if (path === "/api/invoices" && request.method === "GET") {
        const { results } = await env.DB.prepare(LIST_INVOICES_SQL).all<Invoice>();
        return json(results);
      }

      if (path === "/api/invoices" && request.method === "POST") {
        const input = validateInput(await readJson<InvoiceInput>(request));
        const now = nowIso();

        const result = await env.DB.prepare(INSERT_INVOICE_SQL)
          .bind(
            input.vendor,
            input.amount,
            input.due_date,
            input.category,
            input.status,
            input.memo,
            now,
            now,
          )
          .run();

        const id = Number(result.meta.last_row_id ?? 0);

        if (!id) {
          return error("登録後のID取得に失敗しました。", 500);
        }

        const invoice = await getInvoice(env, id);
        return json(invoice, 201);
      }

      const invoiceMatch = path.match(/^\/api\/invoices\/(\d+)$/);

      if (invoiceMatch) {
        const id = Number(invoiceMatch[1]);

        if (request.method === "GET") {
          const invoice = await getInvoice(env, id);

          if (!invoice) {
            return error("データが見つかりません。", 404);
          }

          return json(invoice);
        }

        if (request.method === "PUT") {
          const existing = await getInvoice(env, id);

          if (!existing) {
            return error("データが見つかりません。", 404);
          }

          const input = validateInput(await readJson<InvoiceInput>(request));
          const now = nowIso();

          await env.DB.prepare(UPDATE_INVOICE_SQL)
            .bind(
              input.vendor,
              input.amount,
              input.due_date,
              input.category,
              input.status,
              input.memo,
              now,
              id,
            )
            .run();

          const invoice = await getInvoice(env, id);
          return json(invoice);
        }

        if (request.method === "DELETE") {
          const existing = await getInvoice(env, id);

          if (!existing) {
            return error("データが見つかりません。", 404);
          }

          await env.DB.prepare("DELETE FROM invoices WHERE id = ?").bind(id).run();

          return json({ ok: true });
        }
      }

      const analyzeMatch = path.match(/^\/api\/invoices\/(\d+)\/analyze$/);

      if (analyzeMatch && request.method === "POST") {
        const id = Number(analyzeMatch[1]);
        const invoice = await getInvoice(env, id);

        if (!invoice) {
          return error("データが見つかりません。", 404);
        }

        const ai = await analyzeWithAi(env, invoice);
        const analyzedAt = nowIso();

        await env.DB.prepare(UPDATE_AI_SQL)
          .bind(
            ai.risk_level,
            ai.summary,
            ai.next_action,
            analyzedAt,
            analyzedAt,
            id,
          )
          .run();

        const updated = await getInvoice(env, id);

        return json({
          ok: true,
          invoice: updated,
        });
      }

      return error("Not Found", 404);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "サーバーエラーが発生しました。";

      return error(message, 500);
    }
  },
};

export default worker;