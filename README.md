# Invoice Risk AI

Cloudflare Workers AI と Cloudflare D1 を活用した、請求・支払予定のリスク判定アプリです。

請求データを登録すると、支払期限・金額・ステータス・メモ内容をもとに、AIが支払遅延や確認漏れのリスクを判定します。

## 公開URL

- フロントエンド: https://invoice-risk-ai-ui.pages.dev
- API: https://invoice-risk-ai.yuruttoiyashi-apps.workers.dev/api/health

## 概要

Invoice Risk AI は、経理・事務業務における支払漏れや期限超過を防ぐための業務改善アプリです。

請求・支払予定データを Cloudflare D1 に保存し、Cloudflare Workers AI を使って、リスクレベルや次に取るべき対応を自動生成します。

## 主な機能

- 請求・支払予定データの登録
- 請求データの編集・削除
- 支払期限、金額、ステータスの管理
- 未払い金額・期限超過件数・AI高リスク件数の集計
- Cloudflare Workers AI によるリスク判定
- AIコメント・次の対応案の自動生成
- CSV出力
- 印刷対応
- Cloudflare D1 へのデータ保存

## 使用技術

### フロントエンド

- React
- TypeScript
- Vite
- Tailwind CSS
- Cloudflare Pages

### バックエンド

- Cloudflare Workers
- Cloudflare D1
- Cloudflare Workers AI

## 技術構成

```txt
React + Vite + TypeScript
        ↓
Cloudflare Pages
        ↓
Cloudflare Workers API
        ↓
Cloudflare D1
        ↓
Cloudflare Workers AI