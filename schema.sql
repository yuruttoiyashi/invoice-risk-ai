DROP TABLE IF EXISTS invoices;

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vendor TEXT NOT NULL,
  amount INTEGER NOT NULL,
  due_date TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'その他',
  status TEXT NOT NULL DEFAULT '未払い',
  memo TEXT NOT NULL DEFAULT '',
  risk_level TEXT,
  ai_summary TEXT,
  ai_next_action TEXT,
  ai_analyzed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_invoices_due_date
ON invoices (due_date);

CREATE INDEX IF NOT EXISTS idx_invoices_status
ON invoices (status);

CREATE INDEX IF NOT EXISTS idx_invoices_risk_level
ON invoices (risk_level);

INSERT INTO invoices (
  vendor,
  amount,
  due_date,
  category,
  status,
  memo,
  risk_level,
  ai_summary,
  ai_next_action,
  ai_analyzed_at,
  created_at,
  updated_at
) VALUES
(
  '株式会社サンプル物流',
  185000,
  '2026-06-10',
  '外注費',
  '未払い',
  '月次請求。金額が大きいため承認確認が必要。',
  NULL,
  NULL,
  NULL,
  NULL,
  datetime('now'),
  datetime('now')
),
(
  'クラウド通信サービス',
  12800,
  '2026-06-05',
  '通信費',
  '確認中',
  '請求書は届いているが、契約プランの確認待ち。',
  NULL,
  NULL,
  NULL,
  NULL,
  datetime('now'),
  datetime('now')
),
(
  '文具・備品ストア',
  6400,
  '2026-06-20',
  '消耗品費',
  '支払済み',
  '通常購入分。',
  '低',
  '支払済みのため、現時点で大きなリスクはありません。',
  '証憑を保管してください。',
  datetime('now'),
  datetime('now'),
  datetime('now')
);