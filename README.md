# 旅行分帳

由 [yitinguseai](https://github.com/yitinguseai) 維護。
儲存庫：https://github.com/yitinguseai/en_travel_table

## 網站功能

- 不需註冊即可建立記帳本，透過連結分享給旅伴。
- 管理成員、幣別與匯率，記錄付款人、收據及私人／共享費用。
- 支援平均、自訂金額與比例分攤。
- 計算收支與轉帳清單，匯出 Excel 結算明細。
- 管理收款帳號、QR Code、匯款憑證與付款確認狀態。
- 建立記帳本時透過 Resend 寄出連結。

技術：Next.js 16、React 19、TypeScript、Tailwind CSS 4、Supabase 與 Resend。

## 本機啟動

```bash
cd /Users/changyiting/Documents/分攤網站/en_travel_table
npm ci
cp .env.example .env.local
```

填入自己的 Supabase 與 Resend 設定，再執行 `npm run dev`，開啟 http://localhost:3000。
`.env.local` 不會提交到 GitHub。

開發與建置使用 Webpack，避開目前 Turbopack 在中文資料夾路徑編譯 API 時的崩潰問題。

## 更新到 GitHub

本機已設定提交者為 `yitinguseai <yiting.useai@gmail.com>`。
`origin` 是 `https://github.com/yitinguseai/en_travel_table.git`，也是預設推送目標；`main` 追蹤 `origin/main`。
`upstream` 保留原始來源，本機已停用對它的推送。

修改程式後需提交並推送，GitHub 才會更新：

```bash
git add <要提交的檔案>
git commit -m "說明這次修改"
git push
```

推送需使用有此儲存庫寫入權限的 GitHub 憑證。本機 Git 設定不隨 clone 傳遞，換電腦時需重新設定提交者。

## 雲端服務設定

GitHub、Supabase、Resend 與部署平台分開管理。Fork 不會轉移金鑰或雲端資源。

1. 在自己的 Supabase 專案檢查並執行 `supabase-schema.sql`，建立資料表與公開 Storage buckets：`yt001-receipts`、`yt001-proofs`、`yt001-qrcodes`。正式啟用前需核對資料庫結構與程式使用的欄位。
2. 在 `.env.local` 與部署平台設定 `.env.example` 列出的變數；service role key 與 Resend API key 僅供伺服器使用。
3. 目前寄件者為 Resend 測試地址 `onboarding@resend.dev`。正式寄送需驗證自己的寄件網域並調整寄件者。
4. 部署平台需連接 `yitinguseai/en_travel_table` 的 `main` 分支並設定環境變數；推送是否自動部署由平台設定決定。
5. 保活工作流程在 `.github/workflows/supabase-keepalive.yml`。在自己的 GitHub 儲存庫 Actions secrets 設定 `SUPABASE_URL` 與 `SUPABASE_ANON_KEY`（Publishable / anon key），執行下方健康檢查 SQL，並在 fork 啟用工作流程。
6. 一般記帳本 14 天未開啟自動刪除需另行啟用 Supabase `pg_cron`；`yiting.useai@gmail.com` 建立的記帳本排除在清理之外（信箱比對忽略大小寫與頭尾空白）。SQL 檔提供設定範例。

目前儲存庫未包含實際服務金鑰或部署專案綁定。

## 資料表命名

本專案固定代碼為 **YT001**，名稱為旅行分帳，擁有者為 yitinguseai。程式設定集中在 `src/lib/project.ts`；資料表使用 `yt001_` 前綴，Storage 使用 `yt001-` 前綴。代碼不隨擁有者或網站名稱改變。Supabase 專案建議命名為 `yt001-travel-split`。

| 資料表 | 用途 |
| --- | --- |
| `yt001_notebooks` | 旅行記帳本 |
| `yt001_members` | 記帳本成員 |
| `yt001_currencies` | 幣別與匯率 |
| `yt001_expenses` | 支出紀錄 |
| `yt001_expense_splits` | 支出分攤明細 |
| `yt001_settlement_items` | 結算與匯款狀態 |
| `yt001_collection_info` | 收款帳號與 QR Code |

每張表皆有專案與中文用途註解。最新 `supabase-schema.sql` 已包含幣別小數位、RLS 與後端角色授權，空白資料庫只需執行這一份建表檔。
若已執行舊版 `tp_` 或 `en_travel_` 建表檔，先確認資料是否屬於本專案，再安排更名遷移；不要直接重複建表或刪除舊資料。
本專案的 Storage buckets 為 `yt001-receipts`、`yt001-proofs`、`yt001-qrcodes`。

`YT001` 是公開專案識別碼，不是密碼或連線憑證。資料表及 Storage 名稱由固定程式設定產生，仍須在 Supabase 建立相同名稱。不要只改環境變數來切換專案代碼。

## 圖片上傳限制

`yt001-receipts`、`yt001-proofs`、`yt001-qrcodes` 統一設定為 Public bucket，檔案大小上限 2 MB，允許 MIME types 為 `image/*`。前端提示、選檔檢查與後端 API 共用 `src/lib/upload.ts` 的限制；調整 Storage 限制時需同步更新。

## 擁有者資料保留

`yiting.useai@gmail.com` 建立的記帳本不因 14 天未開啟而自動刪除，包括它的成員、支出、分攤及結算資料。此規則依已儲存的 `creator_email` 判定，並非登入身分驗證。

若曾啟用舊的自動清理排程，請在 Supabase SQL Editor 執行 `supabase/migrations/20261118_yt001_preserve_owner_notebooks.sql`。此檔只更新既有、已知名稱且操作 YT001 記帳本的清理排程，保留原本時間與啟用狀態；不會立即刪除資料或建立新排程。若沒有排程則不做變更。自訂名稱或由其他服務執行的清理作業需要另行檢查。

只更新 GitHub 或 Vercel 不會更新 Supabase 既有排程。空白資料庫使用最新版建表 SQL 中的清理範例即可，不需重新執行建表檔。

## 免費方案的定期健康檢查

工作流程 `.github/workflows/supabase-keepalive.yml` 每週一、四台灣時間 09:17 查詢一次 `yt001_health_check`（GitHub 排程可能延遲）。只讀取公開的 `YT001 / ok`，不存取帳目、不寫入假資料、不修改記帳本存取時間。

設定步驟：

1. 既有資料庫在 Supabase SQL Editor 執行 `supabase/migrations/20261214_yt001_health_check.sql`；不要重新執行整份建表檔。新資料庫的建表檔已包含相同設定。
2. GitHub 儲存庫 → Settings → Secrets and variables → Actions → New repository secret，設定 `SUPABASE_URL`（與本機 `NEXT_PUBLIC_SUPABASE_URL` 相同）及 `SUPABASE_ANON_KEY`（與本機 `NEXT_PUBLIC_SUPABASE_ANON_KEY` 相同）。**不要填入 Secret / service role key。** Vercel 的環境變數不會自動同步到 GitHub。
3. 上傳程式後，在 Actions 啟用工作流程，選擇 **YT001 Supabase Health Check → Run workflow**，確認成功。新的 Publishable key 透過 `apikey` 標頭使用，不當作 Bearer JWT。
4. 在 GitHub 個人通知設定確認 Actions 失敗通知已開啟，每月至少檢查一次排程狀態。公開儲存庫 60 天無活動可能停用排程，不能依賴它永遠執行。

檢查會驗證 HTTP 狀態與實際回傳的 YT001 狀態列（空陣列也算失敗），設定逾時並最多嘗試三次。工作流程不需安裝專案依賴，失敗時不輸出金鑰與回應內容。

這是低頻健康檢查，不能保證 Supabase 免費專案永不暫停；仍需留意平台通知、實際使用並另外備份資料表及圖片。

## 航班／飯店及 Checklist

既有資料庫先在 SQL Editor 執行 `supabase/migrations/20261214_yt001_trip_planning.sql`，再部署程式；不要重新執行整份建表檔。

- 記帳本頁面新增「航班資訊」「Checklist」入口，手機可水平滑動頁面入口與航班表格。
- `yt001_flights` 記錄人員姓名、去回程當地日期時間、去回程機場與居住飯店。回程日期時間與機場必須一起填寫，飯店可留空。
- `yt001_checklist_items` 為每本記帳本的共用清單，支援新增、勾選及刪除確認；每本不是每位成員各自一份。
- 既有及新建立的記帳本各初始化 12 個預設項目；`checklist_seeded` 記錄初始化狀態，即使全部刪除或重複執行遷移也不重建項目。
- 兩張資料表啟用 RLS，無公開直接讀寫權限，由網站伺服器 API 操作；API 以 notebook_id 限定讀寫範圍，關閉的記帳本只能查看。沿用現有記帳本連結分享模式，未新增帳號登入驗證。
- 航班與清單會隨所屬記帳本刪除而移除，擁有者的 14 天清理排除規則仍適用。

驗證：`node --test tests/trip-planning.test.cjs`、`npx tsc --noEmit`、`npm run build`。

## 分攤確認

全員轉帳一覽放在個人操作區上方，以唯讀表格及三段進度顯示「待付款 → 待收款確認 → 已完成」。橘色付款、藍色收款分頁各顯示紅色待辦筆數。電腦／平板採個人款項表格，手機採清楚標示付款人及收款人的卡片；確認區只在被選取的款項正下方展開。

付款人可將 unpaid 標記 paid（可選擇附加圖片憑證）；收款人可將 paid 確認為 confirmed，也可透過灰色「退回待確認」將 confirmed 改回 paid。退回時保留原憑證。狀態變更須再次確認，API 依原狀態條件更新，遇到過期狀態回傳 409，避免覆蓋他人的變更。

身分沿用記帳本的成員選擇與連結分享模式；API 會核對送入的成員與該款項的收付角色，但這並非帳號登入驗證。付款狀態追蹤可在記帳本關閉後繼續處理。未儲存的試算結算不可操作。

驗證：`node --test tests/*.test.cjs`、`npm run build`。

## 記帳本密碼與防重複結算

部署前先在 Supabase SQL Editor 執行 `supabase/migrations/20261214_yt001_access_and_settlement.sql`。可重複執行，不會清除既有付款或憑證；未設定函式時，解鎖／儲存結算會停止並提示設定未完成。

- 所有記帳本頁面、帳目與付款 API、航班、Checklist、收款資訊及圖片上傳均經伺服器 Proxy 檢查。無密碼記帳本維持連結分享；有密碼者先解鎖，建立者建立成功時會取得解鎖 Cookie。
- 密碼以 bcrypt 驗證，Cookie 使用 HttpOnly、SameSite=Lax、HTTPS 時 Secure；24 小時到期，且綁定記帳本與密碼雜湊指紋。回傳的記帳本資料不含 password_hash。
- 可設定伺服器 Secret `NOTEBOOK_SESSION_SECRET`；若未設定，簽章使用既有服務金鑰加用途字串後衍生的金鑰，因此既有部署不必另外輸入新金鑰。更換簽章金鑰或記帳本密碼會使舊 Cookie 失效。
- 解鎖限流保存於資料庫，不靠單一伺服器記憶體：每本記帳本／來源識別每 15 分鐘最多五次，來源僅保存不可逆的 HMAC 識別。
- 現有公開 Storage 圖片網址仍維持公開，新增記帳本密碼不會撤銷已分享的圖片連結。若需要圖片本身也受密碼保護，需另行遷移私人 bucket 與授權圖片讀取。
- 儲存結算由後端重新計算，不信任前端送來的金額。資料庫交易鎖定同本記帳本與現有付款列：同一結算重送回傳原列；未付款且無憑證的結算才可因費用變更重新計算；任何已付款、已確認或有憑證的結算不得直接覆寫。
- 偵測到舊的重複付款列時回傳衝突，保留原資料供人工核對。更新費用與儲存之間若快照已改變，同樣回傳衝突。

安全修正驗證：`node --test tests/*.test.cjs`；安裝 PGlite 後使用 `PGLITE_MODULE` 指定套件路徑執行 `node tests/database-safety.cjs`；安裝 Playwright／Chromium 後使用 `PLAYWRIGHT_MODULE`、`CHROMIUM_EXECUTABLE` 指定路徑執行 `node tests/notebook-access-browser.cjs`。後兩者只使用本機測試資料，瀏覽器測試會啟動本機模擬 API 與測試網站，不修改正式資料庫。
